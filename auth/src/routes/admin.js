'use strict';

/*
 * routes/admin.js — the rewards admin API, mounted at /airdrop/admin.
 *
 * WHO: the wallet that owns the IncentiveDistributor, read from the chain. It signs a message
 * worded for this purpose only, once, and gets a 30-minute session cookie that the browser sends
 * nowhere but here. Ownership is re-read while the session lives, so a transferred contract
 * locks the old owner out.
 *
 * WHAT: off-chain settings, share review and sponsored delivery. Contract changes (amounts,
 * caps, funding, signer) are transactions the owner signs in their own wallet; this server
 * never holds that key and only records the hash afterwards.
 */

const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const ethers = require('../ethers');
const { config } = require('../config');
const db = require('../db');
const settings = require('../settings');
const actions = require('../actions');
const drip = require('../actions/drip');
const { getSignerAddress } = require('../signer-vault');

const router = express.Router();

const COOKIE = 'shambaluv_admin';
const COOKIE_PATH = '/airdrop/admin';
const ISSUER = 'shambaluv-admin';
const SESSION_S = 30 * 60;
const CHALLENGE_S = 300;
const OWNER_CACHE_MS = 30_000;

const DIST_ABI = [
  'function owner() view returns (address)',
  'function signer() view returns (address)',
  'function paused() view returns (bool)',
  'function maxRewardPerTx() view returns (uint256)',
  'function isDistributor(address) view returns (bool)',
  'function tokenBalance(address) view returns (uint256)',
  'function dripPerDay() view returns (uint256)',
  'function dripToken() view returns (address)',
  'function redeemBudgetPerDay() view returns (uint256)',
  'function redeemBudgetRemaining() view returns (uint256)',
  'function assetBalances() view returns (address[] tokens, uint256[] balances)',
];
const TOKEN_ABI = [
  'function isExcludedFromFee(address) view returns (bool)',
  'function isExcludedFromMaxTx(address) view returns (bool)',
  'function owner() view returns (address)',
];

const contract = () => (config.incentiveDistributorAddress
  ? new ethers.Contract(config.incentiveDistributorAddress, DIST_ABI, drip.provider()) : null);
const quiet = (p) => p.then((v) => v, () => null);
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

let _owner = { at: 0, address: null };
async function ownerAddress() {
  if (_owner.address && Date.now() - _owner.at < OWNER_CACHE_MS) return _owner.address;
  const c = contract();
  if (!c) return null;
  _owner = { at: Date.now(), address: await c.getFunction('owner')() };
  return _owner.address;
}
const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

// Single process, so single-use challenges and live sessions are kept in memory: a restart signs
// the admin out, and signing out here really ends the session.
const challenges = new Map(); // nonce → { address, exp }
const sessions = new Map();   // jti → exp
function prune(map, expOf) {
  const now = Date.now();
  for (const [k, v] of map) if (expOf(v) <= now) map.delete(k);
}

const message = (address, nonce, origin) =>
  'SHAMBA LUV rewards admin\n\n'
  + `Site: ${origin}\n`
  + `Owner wallet: ${address}\n`
  + `Contract: ${config.incentiveDistributorAddress}\n`
  + `Code: ${nonce}\n\n`
  + 'Signing opens the rewards admin page for 30 minutes. Only sign this on the site above. '
  + 'It sends no transaction and costs nothing.';

const siteOrigin = () => new URL(config.publicBaseUrl).origin;

// Every write must come from our own pages. Browsers always send Origin on a POST.
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'POST') return next();
  if (req.get('origin') !== siteOrigin()) return res.status(403).json({ error: 'bad_origin' });
  if (!req.is('application/json')) return res.status(415).json({ error: 'json_only' });
  return next();
});

const signInLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });

function cookieOptions() {
  return { httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', path: COOKIE_PATH };
}

const requireAdmin = wrap(async (req, res, next) => {
  let claim = null;
  try { claim = jwt.verify((req.cookies && req.cookies[COOKIE]) || '', config.jwtSecret, { issuer: ISSUER }); } catch (e) { /* signed out */ }
  prune(sessions, (exp) => exp);
  if (!claim || claim.sub !== 'admin' || !sessions.has(claim.jti)) return res.status(401).json({ error: 'admin_sign_in' });
  let owner;
  try { owner = await ownerAddress(); } catch (e) { return res.status(503).json({ error: 'chain_unavailable' }); }
  if (!same(owner, claim.address)) {
    sessions.delete(claim.jti);
    return res.status(403).json({ error: 'not_owner' });
  }
  req.admin = { address: claim.address, jti: claim.jti, expiresAt: claim.exp };
  return next();
});

// ── signing in ──────────────────────────────────────────────────────────────

router.post('/challenge', signInLimiter, wrap(async (req, res) => {
  const { address } = req.body || {};
  if (typeof address !== 'string' || !ethers.isAddress(address)) return res.status(400).json({ error: 'bad_address' });
  let owner;
  try { owner = await ownerAddress(); } catch (e) { return res.status(503).json({ error: 'chain_unavailable' }); }
  if (!owner) return res.status(503).json({ error: 'no_distributor' });
  if (!same(owner, address)) return res.status(403).json({ error: 'not_owner', owner });
  prune(challenges, (c) => c.exp);
  const nonce = crypto.randomBytes(16).toString('hex');
  const checksummed = ethers.getAddress(address);
  challenges.set(nonce, { address: checksummed, exp: Date.now() + CHALLENGE_S * 1000 });
  return res.json({ nonce, message: message(checksummed, nonce, siteOrigin()) });
}));

router.post('/verify', signInLimiter, wrap(async (req, res) => {
  const { nonce, signature } = req.body || {};
  if (typeof nonce !== 'string' || typeof signature !== 'string') return res.status(400).json({ error: 'invalid_request' });
  const c = challenges.get(nonce);
  challenges.delete(nonce); // one try per challenge, right or wrong
  if (!c || c.exp <= Date.now()) return res.status(400).json({ error: 'challenge_expired' });
  let recovered = null;
  try { recovered = ethers.verifyMessage(message(c.address, nonce, siteOrigin()), signature); } catch (e) { /* malformed */ }
  if (!same(recovered, c.address)) return res.status(401).json({ error: 'bad_signature' });
  _owner.at = 0; // read the owner now, not from the cache
  let owner;
  try { owner = await ownerAddress(); } catch (e) { return res.status(503).json({ error: 'chain_unavailable' }); }
  if (!same(owner, c.address)) return res.status(403).json({ error: 'not_owner' });

  const jti = crypto.randomUUID();
  sessions.set(jti, Date.now() + SESSION_S * 1000);
  const token = jwt.sign({ sub: 'admin', address: c.address, jti }, config.jwtSecret, { expiresIn: SESSION_S, issuer: ISSUER });
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: SESSION_S * 1000 });
  await settings.audit(null, c.address, 'admin_sign_in', {});
  return res.json({ ok: true, address: c.address, expiresAt: Math.floor(Date.now() / 1000) + SESSION_S });
}));

router.post('/sign-out', requireAdmin, (req, res) => {
  sessions.delete(req.admin.jti);
  res.clearCookie(COOKIE, cookieOptions());
  res.json({ ok: true });
});

// ── reading ─────────────────────────────────────────────────────────────────

router.get('/session', requireAdmin, (req, res) => {
  res.json({
    address: req.admin.address, expiresAt: req.admin.expiresAt, chainId: config.chainId,
    distributor: config.incentiveDistributorAddress, token: config.luvTokenAddress,
  });
});

/** Everything the overview and its readiness checklist need, in one read. */
router.get('/overview', requireAdmin, wrap(async (req, res) => {
  const c = contract();
  const read = (name, ...args) => quiet(c.getFunction(name)(...args));
  const luv = new ethers.Contract(config.luvTokenAddress, TOKEN_ABI, drip.provider());
  const relayer = config.relayerPrivateKey ? new ethers.Wallet(config.relayerPrivateKey).address : null;
  const set = await settings.load(true);

  const [chain, token, totals, redemptions, queue, platformSigner, sponsorBlocked, relayerWei, reg] = await Promise.all([
    Promise.all([read('owner'), read('signer'), read('paused'), read('maxRewardPerTx'), read('tokenBalance', config.luvTokenAddress),
      read('dripPerDay'), read('dripToken'), read('redeemBudgetPerDay'), read('redeemBudgetRemaining'), drip.railPresent(),
      relayer ? read('isDistributor', relayer) : null, read('assetBalances')]),
    Promise.all([quiet(luv.isExcludedFromFee(config.incentiveDistributorAddress)),
      quiet(luv.isExcludedFromMaxTx(config.incentiveDistributorAddress)), quiet(luv.getFunction('owner')())]),
    db.query(`SELECT COUNT(*)::int AS participants, COUNT(*) FILTER (WHERE window_ends_at > now() AND NOT share_only)::int AS dripping,
                     COALESCE(SUM(banked_wei),0)::text AS banked, COALESCE(SUM(held_wei),0)::text AS held,
                     COALESCE(SUM(redeemed_wei),0)::text AS redeemed FROM drip_state`),
    db.query("SELECT status, COUNT(*)::int AS n, COALESCE(SUM(amount_wei),0)::text AS total FROM drip_redemptions GROUP BY status"),
    db.query("SELECT COUNT(*)::int AS n FROM action_submissions WHERE status IN ('queued','approved','failed')"),
    quiet(getSignerAddress()),
    drip.sponsorBlock(set).catch(() => ({ error: 'chain_unavailable' })),
    relayer ? quiet(drip.provider().getBalance(relayer)) : null,
    actions.registry(true),
  ]);
  const [owner, signer, paused, maxPerTx, balance, perDay, dripToken, budget, budgetLeft, redeemRail, relayerIsDistributor, assets] = chain;
  const str = (v) => (v === null || v === undefined ? null : v.toString());
  res.json({
    chainId: config.chainId,
    contract: {
      address: config.incentiveDistributorAddress, owner, signer, paused, redeemRail,
      maxRewardPerTx: str(maxPerTx), luvBalance: str(balance), dripPerDay: str(perDay), dripToken,
      redeemBudgetPerDay: str(budget), redeemBudgetRemaining: str(budgetLeft), relayerIsDistributor,
      assets: assets ? assets.tokens.map((t, i) => ({ token: t, balance: assets.balances[i].toString() })) : null,
    },
    token: { address: config.luvTokenAddress, feeExempt: token[0], maxTxExempt: token[1], owner: token[2] },
    platformSigner,
    relayer: { address: relayer, wei: str(relayerWei), blocked: sponsorBlocked ? sponsorBlocked.error : null },
    tally: totals.rows[0],
    redemptions: redemptions.rows,
    awaitingReview: queue.rows[0].n,
    registry: { live: reg.live, actions: reg.actions },
    settings: set,
  });
}));

router.get('/settings', requireAdmin, wrap(async (req, res) => {
  res.json({ values: await settings.load(true), fields: settings.describe() });
}));

const STATUS_SETS = {
  waiting: ['queued', 'approved', 'failed'],
  done: ['credited', 'paid', 'rejected'],
};
router.get('/shares', requireAdmin, wrap(async (req, res) => {
  const list = STATUS_SETS[req.query.show] || STATUS_SETS.waiting;
  res.json({ shares: await actions.listSubmissions(list, 200) });
}));

router.get('/delivery', requireAdmin, wrap(async (req, res) => {
  const set = await settings.load();
  const [people, vouchers] = await Promise.all([
    db.query(
      `SELECT d.identity_key, d.banked_wei::text, d.held_wei::text, d.redeemed_wei::text, i.last_login_at,
              COALESCE(w.smart_account, w.address) AS wallet, d.banked_wei >= $1::numeric AS redeemable
         FROM drip_state d JOIN identities i USING (identity_key) LEFT JOIN wallets w USING (identity_key)
        ORDER BY d.banked_wei DESC LIMIT 200`, [settings.minRedeemWei(set).toString()]),
    db.query(
      `SELECT id, identity_key, wallet, amount_wei::text, payer, status, tx_hash, deadline, created_at
         FROM drip_redemptions ORDER BY id DESC LIMIT 100`),
  ]);
  res.json({ people: people.rows, vouchers: vouchers.rows });
}));

router.get('/history', requireAdmin, wrap(async (req, res) => {
  const before = /^\d{1,18}$/.test(String(req.query.before || '')) ? req.query.before : null;
  const r = await db.query(
    'SELECT id, at, actor, event, detail FROM admin_audit WHERE ($1::bigint IS NULL OR id < $1) ORDER BY id DESC LIMIT 100', [before]);
  res.json({ entries: r.rows });
}));

// ── writing ─────────────────────────────────────────────────────────────────

router.post('/settings', requireAdmin, wrap(async (req, res) => {
  const { changes } = req.body || {};
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) return res.status(400).json({ error: 'invalid_request' });
  try {
    return res.json({ ok: true, ...(await settings.save(changes, req.admin.address)) });
  } catch (e) {
    if (e.code === 'invalid_setting') return res.status(400).json({ error: 'invalid_setting', key: e.key, why: e.why });
    throw e;
  }
}));

function idList(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 100) return null;
  return raw.every((x) => /^\d{1,18}$/.test(String(x))) ? [...new Set(raw.map(String))] : null;
}

router.post('/shares/approve', requireAdmin, wrap(async (req, res) => {
  const ids = idList((req.body || {}).ids);
  if (!ids) return res.status(400).json({ error: 'invalid_request' });
  const results = [];
  for (const id of ids) results.push(await actions.approveSubmission(id, req.admin.address));
  return res.json({ results });
}));

router.post('/shares/reject', requireAdmin, wrap(async (req, res) => {
  const { ids: raw, note } = req.body || {};
  const ids = idList(raw);
  if (!ids || (note !== undefined && typeof note !== 'string')) return res.status(400).json({ error: 'invalid_request' });
  const results = [];
  for (const id of ids) results.push(await actions.rejectSubmission(id, note, req.admin.address));
  return res.json({ results });
}));

let _sponsoring = false;
router.post('/sponsor', requireAdmin, wrap(async (req, res) => {
  const { identityKeys, everyone } = req.body || {};
  const keys = Array.isArray(identityKeys) && identityKeys.length <= 200 && identityKeys.every((k) => typeof k === 'string' && k.length < 200)
    ? identityKeys : null;
  // "Everyone" is said out loud, so an empty selection can never turn into a pass for all.
  if (everyone !== true && !(keys && keys.length)) return res.status(400).json({ error: 'invalid_request' });
  if (_sponsoring) return res.status(409).json({ error: 'pass_running' });
  _sponsoring = true;
  try {
    const out = await drip.sponsorRedeem(everyone === true ? null : keys, {});
    await settings.audit(null, req.admin.address, 'sponsored_pass', { people: everyone === true ? 'everyone' : keys.length, ...out });
    return res.status(out.error && out.error !== 'redeem_pending' ? 409 : 200).json(out);
  } finally { _sponsoring = false; }
}));

router.post('/reconcile', requireAdmin, wrap(async (req, res) => {
  res.json({ ok: true, ...(await drip.reconcile()) });
}));

/** Record a contract transaction the owner sent from the page, after checking it on the chain. */
router.post('/transactions', requireAdmin, wrap(async (req, res) => {
  const { hash, label } = req.body || {};
  if (!/^0x[0-9a-fA-F]{64}$/.test(String(hash)) || typeof label !== 'string') return res.status(400).json({ error: 'invalid_request' });
  let rc;
  try { rc = await drip.provider().getTransactionReceipt(hash); } catch (e) { return res.status(503).json({ error: 'chain_unavailable' }); }
  if (!rc) return res.status(404).json({ error: 'not_found' });
  if (!same(rc.from, req.admin.address)) return res.status(403).json({ error: 'not_yours' });
  const seen = await db.query("SELECT 1 FROM admin_audit WHERE event='transaction' AND detail->>'hash' = $1", [hash.toLowerCase()]);
  if (!seen.rows[0]) {
    await settings.audit(null, req.admin.address, 'transaction', {
      hash: hash.toLowerCase(), label: label.slice(0, 200), to: rc.to || rc.contractAddress, ok: rc.status === 1,
    });
  }
  return res.json({ ok: true });
}));

module.exports = router;
