'use strict';

/*
 * actions/index.js — the share rail: earn LUV for posting about LUV.
 *
 * FLOW: a signed-in participant submits the link to their post → recorded 'queued' → approved
 * (admin page, `node src/actions/review.js`, or automatically when that setting is on) → the
 * reward is added ONCE to the same tally the LUVdrip fills → one REDEEM delivers both.
 *
 * The amount, daily limit and cooldown come from the distributor's on-chain registry. This
 * server enforces the limits when a share is submitted and again when it is credited, and it
 * refuses any registry reward above the "most LUV per share" setting.
 */

const crypto = require('crypto');
const ethers = require('../ethers');
const { config } = require('../config');
const db = require('../db');
const settings = require('../settings');
const drip = require('./drip');

const DIST_ABI = [
  'function getAllActions() view returns (string[] names, address[] tokens, uint256[] rewards, uint32[] dailyLimits, uint32[] cooldowns, bool[] oneTimes, bool[] actives, uint256[] completions)',
  'function getUserActionStats(address user, string actionType) view returns (uint256 earned, uint64 count, uint32 countToday, uint64 lastAt)',
  'function isActionClaimed(string actionId) view returns (bool)',
];

// Landing fallback while the distributor isn't deployed/configured. Phase-3 policy
// (operator, 2026-08-13): tweet = 1,000,000 LUV, limit 3/day, 8h cooldown timer —
// the rail supports both the trigger (proof submission → review → relay) and the
// timer (canPerform cooldown clock in the widget). NOTE: when the on-chain registry
// is live it ALWAYS wins; retune it with setAction("tweet", LUV, 5e28, 3, 3600,
// false, true) from the owner so chain and policy agree.
const SEED_ACTIONS = [
  // THE MILLION (operator, 2026-08-11 — supersedes the 1-billion figures): welcome = the
  // signup gesture, return = the day's LUVdrip, both 1,000,000 LUV = 1e24 wei. The drip no
  // longer pays through these actions (it accrues in drip_state and settles through the
  // REDEEM voucher rail), but they stay in the registry as the published daily figure.
  // Owner retunes the chain to agree:
  // setAction("welcome", LUV, 1e24, 0, 0, true, true) + setAction("return", LUV, 1e24, 1, 86400, false, true).
  { name: 'welcome', reward: (10n ** 24n).toString(), dailyLimit: 0, cooldown: 0, oneTime: true, active: true, completions: 0 },
  { name: 'return', reward: (10n ** 24n).toString(), dailyLimit: 1, cooldown: 86400, oneTime: false, active: true, completions: 0 },
  // A TENTH OF A TRILLION PER TASK (operator, 2026-12-22 — supersedes the million a tweet):
  // 100,000,000,000 LUV each, and ten shares a day across all of them (share_daily_total), so a
  // full day of ten earns exactly one trillion. The LUVdrip stays a million a day beside it.
  { name: 'tweet', reward: (10n ** 29n).toString(), dailyLimit: 10, cooldown: 300, oneTime: false, active: true, completions: 0 },
  { name: 'post', reward: (10n ** 29n).toString(), dailyLimit: 10, cooldown: 300, oneTime: false, active: true, completions: 0 },
  { name: 'interaction', reward: (10n ** 29n).toString(), dailyLimit: 10, cooldown: 300, oneTime: false, active: true, completions: 0 },
];

let _provider = null;
function provider() {
  if (!_provider) _provider = new ethers.JsonRpcProvider(config.rpcUrl, config.chainId);
  return _provider;
}
function distributor(runner) {
  if (!config.incentiveDistributorAddress) return null;
  return new ethers.Contract(config.incentiveDistributorAddress, DIST_ABI, runner || provider());
}

// ── registry (60s cache; on-chain when configured, seed fallback otherwise) ──
let _cache = { at: 0, live: false, actions: SEED_ACTIONS };
async function registry(fresh) {
  if (!fresh && Date.now() - _cache.at < 60_000) return _cache;
  const d = distributor();
  if (d) {
    try {
      const r = await d.getAllActions();
      _cache = {
        at: Date.now(),
        live: true,
        actions: r.names.map((name, i) => ({
          name,
          reward: r.rewards[i].toString(),
          dailyLimit: Number(r.dailyLimits[i]),
          cooldown: Number(r.cooldowns[i]),
          oneTime: r.oneTimes[i],
          active: r.actives[i],
          completions: Number(r.completions[i]),
        })),
      };
      return _cache;
    } catch (e) { /* fall through to seed */ }
  }
  _cache = { at: Date.now(), live: false, actions: SEED_ACTIONS };
  return _cache;
}

// Per-user on-chain stats for the widget (countToday vs dailyLimit, cooldown clock).
async function userStats(walletAddress, actionNames) {
  const d = distributor();
  if (!d || !walletAddress) return {};
  const out = {};
  await Promise.all(actionNames.map(async (name) => {
    try {
      const s = await d.getUserActionStats(walletAddress, name);
      out[name] = { earned: s.earned.toString(), count: Number(s.count), countToday: Number(s.countToday), lastAt: Number(s.lastAt) };
    } catch (e) { /* omit on read failure */ }
  }));
  return out;
}

// ── submission ──
const PLATFORM_HOSTS = [
  [/(^|\.)x\.com$|(^|\.)twitter\.com$/, 'x'],
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)t\.me$|(^|\.)telegram\.(me|org)$/, 'telegram'],
  [/(^|\.)github\.com$/, 'github'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)facebook\.com$/, 'facebook'],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, 'youtube'],
];
function detectPlatform(proofUrl) {
  try {
    const host = new URL(proofUrl).hostname.toLowerCase();
    for (const [re, p] of PLATFORM_HOSTS) if (re.test(host)) return p;
    return 'web';
  } catch (e) { return null; }
}

/**
 * The one canonical form of a link, so the same post is the same proof however it is written:
 * x.com and twitter.com, www/mobile hosts, tracking parameters, trailing slashes.
 */
function proofKey(proofUrl) {
  let u;
  try { u = new URL(proofUrl.trim()); } catch (e) { return null; }
  let host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
  if (host === 'twitter.com') host = 'x.com';
  const path = u.pathname.replace(/\/+$/, '');
  if (host === 'x.com') {
    const m = path.match(/\/status(?:es)?\/(\d+)/);
    if (m) return `x.com/status/${m[1]}`;
  }
  if (host === 'youtu.be') return `youtube.com/watch/${path.slice(1)}`;
  if (host === 'youtube.com' && u.searchParams.get('v')) return `youtube.com/watch/${u.searchParams.get('v')}`;
  // Known platforms identify a post by its path. Elsewhere the query may be the identity.
  return detectPlatform(proofUrl) === 'web' ? `${host}${path}${u.search}` : `${host}${path}`;
}

/** Has this identity reached the action's daily limit or cooldown? Returns the reason or null. */
/**
 * Every sign-in that resolves to this participant's wallet, their own first. The day's total is per
 * wallet: signing in with MetaMask and with GitHub on one address is still one trillion a day.
 */
async function sameWallet(client, identityKey) {
  const own = await client.query('SELECT lower(address) AS a, lower(smart_account) AS s FROM wallets WHERE identity_key = $1', [identityKey]);
  const addrs = own.rows.flatMap((r) => [r.a, r.s]).filter(Boolean);
  if (identityKey.startsWith('metamask:')) addrs.push(identityKey.slice(9).toLowerCase());
  const r = await client.query(
    `SELECT identity_key FROM wallets WHERE lower(address) = ANY($1) OR lower(smart_account) = ANY($1)
      UNION SELECT identity_key FROM identities WHERE provider = 'metamask' AND lower(provider_user_id) = ANY($1)`, [addrs]);
  return { keys: [...new Set([identityKey, ...r.rows.map((x) => x.identity_key)])], lock: addrs[0] || identityKey };
}

async function limitBlock(client, identityKey, a, dailyTotal) {
  if (dailyTotal) {
    const { keys, lock } = await sameWallet(client, identityKey);
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`wallet:${lock}`]);
    const all = await client.query(
      `SELECT COUNT(*)::int AS n FROM action_submissions
        WHERE identity_key = ANY($1) AND status <> 'rejected' AND action NOT IN ('welcome', 'return')
          AND (created_at AT TIME ZONE 'UTC')::date = (now() AT TIME ZONE 'UTC')::date`, [keys]);
    if (all.rows[0].n >= dailyTotal) return { error: 'daily_total' };
  }
  const r = await client.query(
    `SELECT COUNT(*) FILTER (WHERE (created_at AT TIME ZONE 'UTC')::date = (now() AT TIME ZONE 'UTC')::date)::int AS today,
            EXTRACT(EPOCH FROM now() - MAX(created_at))::float8 AS since
       FROM action_submissions
      WHERE identity_key = $1 AND action = $2 AND status <> 'rejected'`,
    [identityKey, a.name]
  );
  const { today, since } = r.rows[0];
  if (a.dailyLimit && today >= a.dailyLimit) return { error: 'daily_limit' };
  if (a.cooldown && since !== null && since < a.cooldown) {
    return { error: 'cooldown', retryAfter: Math.ceil(a.cooldown - since) };
  }
  return null;
}

/**
 * Record a proof-of-action submission. The actionId is derived from identity + action + the
 * canonical link, so one post can never be submitted twice by the same participant.
 */
async function submitAction(identityKey, action, proofUrl) {
  const { actions } = await registry();
  const a = actions.find((x) => x.name === action);
  if (!a) return { error: 'unknown_action' };
  if (!a.active) return { error: 'inactive_action' };
  // The daily-login timer (optional, ACTIONS_DAILY_LOGIN_GATE): earning starts with a
  // fresh sign-in each UTC day — a lingering session cookie is presence, not a return.
  // The consent click / wallet signature stamps identities.last_login_at.
  const set = await settings.load();
  if (set.share_daily_login) {
    const lr = await db.query(
      `SELECT (last_login_at AT TIME ZONE 'UTC')::date = (now() AT TIME ZONE 'UTC')::date AS today
         FROM identities WHERE identity_key = $1`,
      [identityKey]
    );
    if (!lr.rows[0] || lr.rows[0].today !== true) return { error: 'login_required_today' };
  }
  if (a.oneTime) return { error: 'not_submittable' }; // 'welcome' is the gesture, not a task
  if (a.name === 'return') return { error: 'not_submittable' }; // presence claim — automatic, no proof
  if (typeof proofUrl !== 'string' || proofUrl.length > 500 || !/^https?:\/\//i.test(proofUrl)) {
    return { error: 'bad_proof_url' };
  }
  const platform = detectPlatform(proofUrl);
  const key = platform && proofKey(proofUrl);
  if (!key) return { error: 'bad_proof_url' };

  const digest = crypto.createHash('sha256')
    .update(`${identityKey}\n${action}\n${key}`).digest('hex').slice(0, 32);
  const actionId = `luv:${action}:${digest}`;
  const status = set.share_auto_approve ? 'approved' : 'queued';

  try {
    return await db.withTransaction(async (client) => {
      // one submission at a time per participant, so parallel requests cannot slip past a limit
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`share:${identityKey}`]);
      const dup = await client.query(
        "SELECT 1 FROM action_submissions WHERE action_id = $1 OR (identity_key = $2 AND proof_key = $3 AND status <> 'rejected')",
        [actionId, identityKey, key]);
      if (dup.rows[0]) return { error: 'already_submitted' };
      const blocked = await limitBlock(client, identityKey, a, set.share_daily_total);
      if (blocked) return blocked;
      const r = await client.query(
        `INSERT INTO action_submissions (identity_key, action, action_id, proof_url, proof_key, platform, amount, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, action, proof_url, platform, status, created_at`,
        [identityKey, action, actionId, proofUrl.trim(), key, platform, a.reward, status]
      );
      return { submission: r.rows[0] };
    });
  } catch (err) {
    if (err && err.code === '23505') return { error: 'already_submitted' };
    throw err;
  }
}

async function mySubmissions(identityKey) {
  const r = await db.query(
    `SELECT id, action, proof_url, platform, amount, status, tx_hash, error, created_at
       FROM action_submissions WHERE identity_key = $1 ORDER BY id DESC LIMIT 50`,
    [identityKey]
  );
  return r.rows;
}

// ── review: approve → credit the tally, once ──────────────────────────────────

/**
 * Approve one share: add its reward to the participant's tally in one transaction.
 *
 * The row lock makes this exactly-once however many reviewers press at the same moment. Returns
 * { ok, amount } or { error }; on error nothing was credited and the share keeps its place in
 * the queue, except 'rejected'/'credited'/'paid' rows, which are already final.
 */
async function approveSubmission(id, actor) {
  const peek = await db.query('SELECT action, action_id FROM action_submissions WHERE id = $1', [id]);
  if (!peek.rows[0]) return { id, error: 'not_found' };
  const { action, action_id: actionId } = peek.rows[0];

  const reg = await registry(true);
  // With a distributor configured its registry is the authority; never credit from the fallback.
  if (config.incentiveDistributorAddress && !reg.live) return { id, error: 'registry_unavailable' };
  const a = reg.actions.find((x) => x.name === action);
  if (!a || a.oneTime || a.name === 'return') return { id, error: 'not_a_share' };
  if (!a.active) return { id, error: 'inactive_action' };
  const set = await settings.load(true);
  const amount = BigInt(a.reward);
  if (amount <= 0n) return { id, error: 'no_reward' };
  if (amount > settings.maxShareWei(set)) return { id, error: 'reward_over_max', amount: amount.toString() };

  // Anything the old direct payout already sent on chain is paid, not credited again.
  let onChain = false;
  if (config.incentiveDistributorAddress) {
    try { onChain = await distributor().isActionClaimed(actionId); }
    catch (e) { return { id, error: 'registry_unavailable' }; }
  }

  try {
    return await db.withTransaction(async (client) => {
      const r = await client.query('SELECT * FROM action_submissions WHERE id = $1 FOR UPDATE', [id]);
      const row = r.rows[0];
      if (!row) return { id, error: 'not_found' };
      if (!['queued', 'approved', 'failed'].includes(row.status)) return { id, error: 'already_final', status: row.status };
      if (onChain) {
        await client.query("UPDATE action_submissions SET status='paid', error='already_claimed_onchain', updated_at=now() WHERE id=$1", [id]);
        await settings.audit(client, actor, 'share_already_paid', { id: Number(id) });
        return { id, ok: true, amount: '0', alreadyPaid: true };
      }
      if (row.proof_key) {
        const other = await client.query(
          "SELECT id FROM action_submissions WHERE proof_key=$1 AND status='credited' LIMIT 1", [row.proof_key]);
        if (other.rows[0]) return { id, error: 'post_already_credited', by: Number(other.rows[0].id) };
      }
      if (a.dailyLimit) {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`share:${row.identity_key}`]);
        const day = await client.query(
          `SELECT COUNT(*)::int AS n FROM action_submissions
            WHERE identity_key=$1 AND action=$2 AND status IN ('credited','paid')
              AND (created_at AT TIME ZONE 'UTC')::date = ($3::timestamptz AT TIME ZONE 'UTC')::date`,
          [row.identity_key, row.action, row.created_at]);
        if (day.rows[0].n >= a.dailyLimit) return { id, error: 'daily_limit' };
      }
      await drip.creditIn(client, row.identity_key, amount);
      await client.query(
        "UPDATE action_submissions SET status='credited', amount=$2, error=NULL, updated_at=now() WHERE id=$1",
        [id, amount.toString()]);
      await settings.audit(client, actor, 'share_credited', { id: Number(id), action: row.action, amountWei: amount.toString() });
      return { id, ok: true, amount: amount.toString() };
    });
  } catch (err) {
    // two reviewers credited the same post for different participants at once: one of them wins
    if (err && err.code === '23505') return { id, error: 'post_already_credited' };
    throw err;
  }
}

/** Turn a share down, with the reason the participant will see. Credited shares stay credited. */
async function rejectSubmission(id, note, actor) {
  return db.withTransaction(async (client) => {
    const text = String(note || '').trim().slice(0, 200) || 'not accepted';
    const r = await client.query(
      `UPDATE action_submissions SET status='rejected', error=$2, updated_at=now()
        WHERE id=$1 AND status IN ('queued','approved','failed') RETURNING id`, [id, text]);
    if (!r.rows[0]) return { id, error: 'already_final' };
    await settings.audit(client, actor, 'share_rejected', { id: Number(id), note: text });
    return { id, ok: true };
  });
}

/** The review queue, oldest first. `sharedBy` counts other participants who sent the same post. */
async function listSubmissions(statuses, limit) {
  const r = await db.query(
    `SELECT s.id, s.identity_key, s.action, s.platform, s.proof_url, s.amount::text, s.status, s.error, s.created_at,
            (SELECT COUNT(DISTINCT o.identity_key)::int FROM action_submissions o
              WHERE o.proof_key = s.proof_key AND o.identity_key <> s.identity_key) AS shared_by
       FROM action_submissions s
      WHERE s.status = ANY($1::text[])
      ORDER BY s.id ${statuses.includes('queued') ? 'ASC' : 'DESC'} LIMIT $2`,
    [statuses, limit || 100]
  );
  return r.rows;
}

// ── worker: shares approved automatically are credited here ──
let _sweeping = false;
async function payoutSweep() {
  if (_sweeping) return;
  _sweeping = true;
  try {
    const r = await db.query("SELECT id, error FROM action_submissions WHERE status='approved' ORDER BY id LIMIT 50");
    for (const row of r.rows) {
      const out = await approveSubmission(row.id, 'auto');
      if (out.error && out.error !== row.error) {
        await db.query("UPDATE action_submissions SET error=$2, updated_at=now() WHERE id=$1 AND status='approved'", [row.id, out.error]);
        // eslint-disable-next-line no-console
        console.warn(`[actions] share #${row.id} not credited: ${out.error}`);
      }
    }
  } finally { _sweeping = false; }
}

let _timer = null;
function startPayoutWorker() {
  if (_timer) return;
  _timer = setInterval(() => { payoutSweep().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[actions] sweep error:', err.message);
  }); }, config.actionsPayoutIntervalMs);
  if (_timer.unref) _timer.unref();
}
function stopPayoutWorker() { if (_timer) { clearInterval(_timer); _timer = null; } }

module.exports = {
  registry, userStats, submitAction, mySubmissions, proofKey,
  approveSubmission, rejectSubmission, listSubmissions, payoutSweep,
  startPayoutWorker, stopPayoutWorker, detectPlatform,
};
