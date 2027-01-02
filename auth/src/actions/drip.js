'use strict';

/*
 * actions/drip.js — the LUVdrip: A MILLION LUV A DAY, EARNED BY LOGGING IN.
 *
 * THE RULE (operator, 2026-08-11):
 *   Sign in and 1,000,000 LUV begins to drip. It keeps dripping for the ENTIRE 24 HOURS —
 *   against the wall clock, whether or not the tab is open, whether or not the session is
 *   still alive — until that window's million is complete. The NEXT million starts on the
 *   NEXT login. Log in once a day and the drip never stops; stay away and the last million
 *   simply finishes and waits.
 *
 * THE RATE
 *   1,000,000 LUV / 86,400 s = 11.574074… LUV per second = one LUV every 86.4 ms
 *   = 11,574,074,074,074,074,074.074 wei/s — but nothing here is ever computed per-second:
 *   `window_wei` is a PURE FUNCTION OF ELAPSED TIME,
 *       window_wei = cap × min(now − window_started_at, 24h) ÷ 24h      (integer, floored)
 *   so settlement is idempotent and drift-free. Ticking often, rarely, or never gives the
 *   same number, and no schedule/cron is needed for LUV to accrue. Full 18-dp integer wei
 *   throughout — approximation is display-only (cypherpunk4096, precision without approximation).
 *
 * THE TALLY
 *   Settled LUV accumulates in `banked_wei` and KEEPS accumulating across windows. It is a
 *   value, not a queue of drops: one number that grows until the participant delivers it.
 *
 * DELIVERY — one transaction, two possible payers (the on-chain rail is one function):
 *   SELF-PAID   the backend signs a redemption voucher; the PARTICIPANT submits
 *               IncentiveDistributor.redeemWithSignature() from their own wallet and SPENDS
 *               THEIR OWN ETH. Their wallet requires ETH — that is the ordinary path.
 *   SPONSORED   the project submits the SAME voucher (redeemWithSignature) or a whole pass of
 *               them (redeemBatch) and pays the gas itself. The participant needs no ETH.
 *               Used periodically, for everyone or for a selected set (e.g. activity rewards).
 *   The voucher names the recipient, so the LUV lands on the participant either way.
 *
 * The amount leaves `banked_wei` for `held_wei` while a voucher is live and returns if the
 * voucher expires unspent — the same LUV can never be redeemed twice, and nothing is lost
 * when a participant walks away from a voucher they never sent.
 */

const crypto = require('crypto');
const ethers = require('../ethers');
const { config } = require('../config');
const chains = require('../chains');
const { getVoucherSigner } = require('../signer-vault');
const db = require('../db');
const settings = require('../settings');

const DAY_MS = 86_400_000n;
const DAY_SEC = 86400;

/** The day's million, in wei. 1,000,000 LUV × 1e18. */
const DAILY_WEI = BigInt(config.dripDailyLuv) * 10n ** 18n;

const DIST_ABI = [
  // the drip's rate and asset are ON-CHAIN VARIABLES the owner retunes live — the chain is the
  // final word, this backend only reads them (setDrip(token, perDay))
  'function dripPerDay() view returns (uint256)',
  'function dripToken() view returns (address)',
  'function isAsset(address token) view returns (bool)',
  'function redeemDigest(address user, address token, uint256 amount, bytes32 redemptionId, uint256 deadline) view returns (bytes32)',
  'function redeemWithSignature(address user, address token, uint256 amount, bytes32 redemptionId, uint256 deadline, bytes signature)',
  'function redeemBatch((address user,address token,uint256 amount,bytes32 redemptionId,uint256 deadline,bytes signature)[] rs) returns (uint256)',
  'function isRedeemed(bytes32 redemptionId) view returns (bool)',
  'function maxRewardPerTx() view returns (uint256)',
  'function redeemBudgetRemaining() view returns (uint256)',
  'function paused() view returns (bool)',
  'function signer() view returns (address)',
  'function tokenBalance(address token) view returns (uint256)',
  // named, so a refusal can be explained instead of guessed from its text
  'error IsPaused()', 'error TransferFailed()', 'error WrongSigner()', 'error UnknownAsset()',
  'error RedeemBudgetExhausted()', 'error ExceedsMaxReward()', 'error AlreadyRedeemed()', 'error Expired()',
];

/** Why the contract refused a redeem, as one of the errors the page can explain. */
function refusal(err) {
  const name = (err && err.revert && err.revert.name) || '';
  if (name === 'TransferFailed') return 'unfunded';
  if (name === 'RedeemBudgetExhausted') return 'budget_spent';
  if (['IsPaused', 'WrongSigner', 'UnknownAsset'].includes(name)) return 'redeem_not_open';
  return 'redeem_failed';
}

// The chain a redeem lands on comes from the registry (src/chains.js). One is open today: Ethereum.
// `rail()` is that chain; `railAddress()` is its distributor, or '' while the chain is closed.
// A function that takes a chain `c` works on that chain; with none it works on the home chain.
const rail = () => chains.redeemChain();
const addressOn = (c) => (c && c.enabled ? c.distributor : '');
const railAddress = () => addressOn(rail());
const _providers = new Map();
function providerFor(c) {
  const ch = c || rail();
  if (!_providers.has(ch.key)) _providers.set(ch.key, new ethers.JsonRpcProvider(ch.rpcUrl, ch.chainId));
  return _providers.get(ch.key);
}
function provider() { return providerFor(rail()); }
function distributorOn(c, runner) {
  const ch = c || rail();
  if (!addressOn(ch)) return null;
  return new ethers.Contract(addressOn(ch), DIST_ABI, runner || providerFor(ch));
}
function distributor(runner) { return distributorOn(rail(), runner); }
/**
 * The asset a redeem pays on chain `c`. On the home chain the distributor names it (setDrip);
 * elsewhere it is LUV at the address the registry holds for that chain.
 */
async function tokenOn(c) { return !c || c.home ? dripToken() : c.token; }

// ── the rate: an on-chain variable, read live ────────────────────────────────
//
// `setDrip(token, perDay)` on the distributor is the authority: the owner retunes the day's
// amount (and the asset it pays in) without a deploy or a restart. This backend caches the
// read for a minute and falls back to DRIP_DAILY_LUV when no distributor is configured.
// A window keeps the cap it was armed with, so a retune never rewrites a day already flowing —
// it takes effect on the next window a login arms.

let _rate = { at: 0, wei: null, token: null };
async function chainRate() {
  if (_rate.wei !== null && Date.now() - _rate.at < 60_000) return _rate;
  const fallback = { at: Date.now(), wei: BigInt(config.dripDailyLuv) * 10n ** 18n, token: config.luvTokenAddress };
  const d = distributor();
  if (d) {
    try {
      const [perDay, token] = await Promise.all([d.getFunction('dripPerDay')(), d.getFunction('dripToken')()]);
      _rate = { at: Date.now(), wei: BigInt(perDay), token };
      return _rate;
    } catch (e) { /* pre-drip distributor or RPC hiccup — the configured rate stands */ }
  }
  _rate = fallback;
  return _rate;
}
/** The day's amount for a NEW window, in wei. 0 ⇒ the owner has paused the drip on-chain. */
async function dailyWei() { return (await chainRate()).wei; }
/** The asset the drip pays in (must be a registered asset on the distributor). */
async function dripToken() { return (await chainRate()).token || config.luvTokenAddress; }

/**
 * THE END DATE (optional; the drip is ongoing by default).
 *
 * With one set, no login after it arms a new million. A window already armed runs its full 24
 * hours, and every accrued tally stays exactly where it is, redeemable. It bounds EARNING only.
 */
function seasonEnd() { return settings.current().drip_season_end || 0; }
function seasonOver(nowSec) { const e = seasonEnd(); return e !== 0 && (nowSec || Math.floor(Date.now() / 1000)) >= e; }

/** Only social sign-ins drip. A wallet is free to make by the thousand, so it cannot be the unit. */
function isSocial(identityKey) { return !identityKey.startsWith('metamask:'); }

/**
 * Does the configured distributor carry the REDEEM rail? A deployment made before the drip has
 * no redeemDigest, so no voucher it issued could ever be signed or submitted. Cached with the
 * rate read: while this is false the drip still ACCRUES for everyone — only delivery waits.
 */
const _rails = new Map();   // chain key → { at, ok }
async function railPresent(c) {
  const ch = c || rail();
  const had = _rails.get(ch.key);
  if (had && Date.now() - had.at < 60_000) return had.ok;
  const d = distributorOn(ch);
  let ok = false;
  if (d) {
    try {
      await d.getFunction('redeemDigest')('0x0000000000000000000000000000000000000001', ch.token, 1n, ethers.ZeroHash, 1n);
      ok = true;
    } catch (e) { ok = false; }
  }
  _rails.set(ch.key, { at: Date.now(), ok });
  return ok;
}

/** What the distributor can pay right now. Cached 20s; `known: false` when the chain can't be read. */
const _pays = new Map();    // chain key → { at, v }
async function payState(c) {
  const ch = c || rail();
  const had = _pays.get(ch.key);
  if (had && Date.now() - had.at < 20_000) return had.v;
  let v = { present: await railPresent(ch), known: false };
  if (v.present) {
    try {
      const d = distributorOn(ch);
      const token = await tokenOn(ch);
      const [paused, signer, balance, maxPerTx, budgetLeft, ours] = await Promise.all([
        d.getFunction('paused')(), d.getFunction('signer')(), d.getFunction('tokenBalance')(token),
        d.getFunction('maxRewardPerTx')(), d.getFunction('redeemBudgetRemaining')(), getVoucherSigner(),
      ]);
      v = {
        present: true, known: true, paused, balance: BigInt(balance), maxPerTx: BigInt(maxPerTx),
        budgetLeft: BigInt(budgetLeft), signerOk: signer.toLowerCase() === ours.address.toLowerCase(),
      };
    } catch (e) { /* chain unreadable: known stays false */ }
  }
  _pays.set(ch.key, { at: Date.now(), v });
  return v;
}

/**
 * One plain answer to "can this tally be redeemed now?":
 *   'ready' | 'below_minimum' | 'not_open' | 'unfunded' | 'budget_spent' | 'unknown'
 */
function redeemStateOf(accruedWei, pay, minWei) {
  if (!pay.present) return 'not_open';
  if (!pay.known) return 'unknown';
  if (pay.paused || !pay.signerOk) return 'not_open';
  if (accruedWei < minWei) return 'below_minimum';
  const amount = pay.maxPerTx !== 0n && accruedWei > pay.maxPerTx ? pay.maxPerTx : accruedWei;
  if (pay.balance < amount) return 'unfunded';
  if (pay.budgetLeft < amount) return 'budget_spent';
  return 'ready';
}

/** Can the project pay the gas now? Returns null when it can, else the reason. */
async function sponsorBlock(s, relayer, c) {
  if (!s.sponsor_enabled) return { error: 'sponsor_off' };
  if (!config.relayerPrivateKey) return { error: 'no_relayer' };
  const p = providerFor(c || rail());
  const fee = await p.getFeeData();
  const gp = fee.maxFeePerGas || fee.gasPrice || 0n;
  const gwei = Number(gp) / 1e9;
  if (gwei > s.sponsor_max_gwei) {
    return { error: 'gas_too_high', gwei: Math.round(gwei * 1000) / 1000, ceiling: s.sponsor_max_gwei };
  }
  const address = (relayer || new ethers.Wallet(config.relayerPrivateKey)).address;
  if ((await p.getBalance(address)) < gp * 200000n) return { error: 'relayer_empty' };
  return null;
}

/**
 * ONE LOGIN, ONE PARTICIPANT — the anti-gaming bindings.
 *
 * The drip is free money on a timer, so the only thing standing between it and a farm is how
 * strictly a "participant" is defined. Three bindings, each enforced by the database rather
 * than by a check that can be raced:
 *
 *   1. ONE DRIP PER IDENTITY — `drip_state.identity_key` is the primary key. Structural.
 *   2. ONE DRIP PER WALLET   — bound on first sight, then unique. Two identities can never
 *                              aim their drips at the same address, so a farm cannot pool.
 *   3. ONE DRIP PER EMAIL    — where the provider gives one. A second account on the same
 *                              mailbox arms nothing.
 *
 * And what is NOT claimed: this cannot see one human holding two unrelated social accounts.
 * Nothing on-chain or in a session can. That is precisely why the SOCIAL ACCOUNT is the Sybil
 * unit here and a wallet is not — a wallet is free to mint by the thousand, a social account
 * costs something to make and something to keep. The bindings raise the price of a farm; they
 * do not pretend to have abolished one.
 */
async function emailTwin(client, identityKey) {
  const r = await client.query(
    `SELECT d.identity_key
       FROM identities me
       JOIN identities other
         ON other.email IS NOT NULL AND me.email IS NOT NULL
        AND lower(other.email) = lower(me.email)
        AND other.identity_key <> me.identity_key
       JOIN drip_state d ON d.identity_key = other.identity_key AND NOT d.share_only
      WHERE me.identity_key = $1
      LIMIT 1`,
    [identityKey]
  );
  return r.rows[0] ? r.rows[0].identity_key : null;
}

/**
 * Bind this drip to its wallet the first time one exists. Returns:
 *   'bound'   — ours now (or already was). When the participant binds a wallet of their own the
 *               drip follows it: `wallets` holds one address per identity, and one identity per address.
 *   'shared'  — that wallet already earns for a DIFFERENT identity; this drip must not pay
 *   'pending' — no wallet provisioned yet; nothing to bind, nothing to refuse
 */
async function bindWallet(identityKey) {
  const wallet = await walletFor(identityKey);
  if (!wallet) return 'pending';
  const mine = await db.query('SELECT wallet FROM drip_state WHERE identity_key = $1', [identityKey]);
  if (!mine.rows[0]) return 'pending';
  const current = mine.rows[0].wallet;
  if (current && current.toLowerCase() === wallet.toLowerCase()) return 'bound';
  const taken = await db.query(
    'SELECT identity_key FROM drip_state WHERE lower(wallet) = lower($1) AND identity_key <> $2',
    [wallet, identityKey]
  );
  if (taken.rows[0]) return 'shared';
  try {
    await db.query('UPDATE drip_state SET wallet = $2, updated_at = now() WHERE identity_key = $1', [identityKey, wallet]);
    return 'bound';
  } catch (e) {
    // the unique index refused it — another identity bound the same wallet in the same breath
    return 'shared';
  }
}

// ── the meter ────────────────────────────────────────────────────────────────

/** LUV/s as a display number (11.574074…). The ledger never uses it. */
function perSecond(dailyLuvWei) {
  const wei = dailyLuvWei === undefined ? BigInt(config.dripDailyLuv) * 10n ** 18n : BigInt(dailyLuvWei);
  return Number(wei / 10n ** 18n) / DAY_SEC;
}

/**
 * What the window has earned by `nowMs`: cap × elapsed ÷ length, floored, capped.
 * A window is 24 hours unless `endsAtMs` says otherwise: a LOYAL participant's window is a week
 * holding seven days' LUV, and since 7·cap × elapsed ÷ (7·24h) = cap × elapsed ÷ 24h before the
 * floor, a week pays the same wei at every millisecond that seven back-to-back days would.
 */
function windowEarned(startedAtMs, capWei, nowMs, endsAtMs) {
  const length = endsAtMs === undefined ? DAY_MS : BigInt(endsAtMs) - BigInt(startedAtMs);
  if (length <= 0n) return 0n;               // a share-only row has no window
  let elapsed = BigInt(nowMs) - BigInt(startedAtMs);
  if (elapsed <= 0n) return 0n;
  if (elapsed > length) elapsed = length;
  return (capWei * elapsed) / length;
}

// ── LOYALTY (operator, 2026-12-31) ───────────────────────────────────────────
//
// When the drip itself has paid a participant three days' LUV (3,000,000 at a million a day:
// three days of collecting, since no window pays faster than a day per day), they are LOYAL:
//   • a LOYALTY reward joins their tally, once;
//   • from then on a window is a WEEK: seven days' LUV dripping at the same rate, so the drip
//     runs a whole week at a time instead of stopping each day to wait for a press or a login.
// `dripped_wei` is the measure: the lifetime LUV settled by the clock. Share rewards and the
// loyalty reward itself are not in it, so neither can be used to reach the mark sooner.
// The days, the reward and the length of a loyal window are admin settings (settings.js).

/** The window to arm now: its length in seconds and the LUV it holds. */
function windowFor(loyal, dailyCapWei, set) {
  const days = loyal && set.loyalty_enabled ? BigInt(set.loyalty_window_days) : 1n;
  return { secs: Number(days) * DAY_SEC, capWei: dailyCapWei * days, days: Number(days) };
}

/** The drip a participant must have been paid to become loyal, in wei (null when loyalty is off). */
function loyaltyNeedWei(dailyCapWei, set) {
  return set.loyalty_enabled ? dailyCapWei * BigInt(set.loyalty_after_days) : null;
}

/**
 * Inside the caller's transaction, on a row it has locked and settled: if the mark has been
 * reached and the reward not yet given, give it. The UPDATE's own `loyal_at IS NULL` makes it
 * once-only whatever races. Returns { loyal, awardedWei?, bankedWei? }.
 */
async function loyaltyIn(client, row, dailyCapWei, set) {
  if (row.loyal_ms) return { loyal: true };
  const need = loyaltyNeedWei(dailyCapWei, set);
  if (need === null || need === 0n || BigInt(row.dripped_wei) < need) return { loyal: false };
  const bonus = BigInt(set.loyalty_bonus_luv) * 10n ** 18n;
  const u = await client.query(
    `UPDATE drip_state
        SET loyal_at = now(), loyalty_wei = $2::numeric, banked_wei = banked_wei + $2::numeric, updated_at = now()
      WHERE identity_key = $1 AND loyal_at IS NULL
      RETURNING banked_wei::text`,
    [row.identity_key, bonus.toString()]
  );
  if (!u.rows[0]) return { loyal: true };
  await settings.audit(client, 'auto', 'loyalty', {
    identityKey: row.identity_key, bonusWei: bonus.toString(), drippedWei: String(row.dripped_wei), needWei: need.toString(),
  });
  return { loyal: true, awardedWei: bonus, bankedWei: u.rows[0].banked_wei };
}

const SELECT_STATE = `SELECT identity_key,
         (EXTRACT(EPOCH FROM window_started_at) * 1000)::bigint AS started_ms,
         (EXTRACT(EPOCH FROM window_ends_at) * 1000)::bigint    AS ends_ms,
         window_wei::text, cap_wei::text, banked_wei::text, held_wei::text,
         redeemed_wei::text, windows, share_only, ride_wanted, dripped_wei::text, loyalty_wei::text,
         (EXTRACT(EPOCH FROM loyal_at) * 1000)::bigint AS loyal_ms
    FROM drip_state WHERE identity_key = $1`;

function shape(row, nowMs) {
  const capWei = BigInt(row.cap_wei);
  const windowWei = BigInt(row.window_wei);
  return {
    identityKey: row.identity_key,
    windowStartedAt: Math.floor(Number(row.started_ms) / 1000),
    windowEndsAt: Math.floor(Number(row.ends_ms) / 1000),
    windowWei,
    capWei,
    windowRemainingWei: capWei > windowWei ? capWei - windowWei : 0n,
    bankedWei: BigInt(row.banked_wei),
    heldWei: BigInt(row.held_wei),
    redeemedWei: BigInt(row.redeemed_wei),
    windows: Number(row.windows),
    windowMs: Number(row.ends_ms) - Number(row.started_ms),
    drippedWei: BigInt(row.dripped_wei || 0),
    loyal: !!row.loyal_ms,
    loyalAt: row.loyal_ms ? Math.floor(Number(row.loyal_ms) / 1000) : null,
    loyaltyWei: BigInt(row.loyalty_wei || 0),
    shareOnly: row.share_only === true,
    full: windowWei >= capWei,
    flowing: windowWei < capWei && nowMs < Number(row.ends_ms),
  };
}

/**
 * Settle the drip up to now (inside an open transaction), crediting whatever the clock owes.
 * Idempotent. Returns the settled row, or null when the identity has no drip yet.
 */
async function settleIn(client, identityKey, nowMs) {
  const r = await client.query(`${SELECT_STATE} FOR UPDATE`, [identityKey]);
  if (!r.rows[0]) return null;
  const row = r.rows[0];
  const capWei = BigInt(row.cap_wei);
  const earned = windowEarned(Number(row.started_ms), capWei, nowMs, Number(row.ends_ms));
  const already = BigInt(row.window_wei);
  const delta = earned > already ? earned - already : 0n;
  if (delta > 0n) {
    const u = await client.query(
      `UPDATE drip_state
          SET window_wei = $2::numeric, banked_wei = banked_wei + $3::numeric,
              dripped_wei = dripped_wei + $3::numeric,
              settled_at = now(), updated_at = now()
        WHERE identity_key = $1
        RETURNING (EXTRACT(EPOCH FROM window_started_at) * 1000)::bigint AS started_ms,
                  (EXTRACT(EPOCH FROM window_ends_at) * 1000)::bigint    AS ends_ms,
                  window_wei::text, cap_wei::text, banked_wei::text, held_wei::text,
                  redeemed_wei::text, windows, share_only, ride_wanted, identity_key, dripped_wei::text, loyalty_wei::text,
                  (EXTRACT(EPOCH FROM loyal_at) * 1000)::bigint AS loyal_ms`,
      [identityKey, earned.toString(), delta.toString()]
    );
    return u.rows[0];
  }
  return row;
}

/**
 * A REAL sign-in arms a million. Called from upsertIdentity on every genuine login
 * (consent click / wallet signature) — never from a lingering session cookie.
 *
 * Settles first, then arms a FRESH 24-hour window only if the current one is finished
 * (its million is complete, or its 24 hours have run out). A login in the middle of a
 * live window changes nothing: that million is already flowing and keeps its own clock.
 */
async function armOnLogin(identityKey) {
  if (!isSocial(identityKey)) return { armed: false, social: false };
  const nowMs = Date.now();
  const set = await settings.load();
  const cap = await dailyWei();
  // paused by the owner on-chain, or switched off on the admin page
  if (cap === 0n || !set.drip_enabled) return { armed: false, paused: true };
  // The season is over: settle whatever is owed, arm nothing new, and leave every tally
  // untouched and redeemable. A participant logging in on day 101 loses nothing they earned.
  if (seasonOver(Math.floor(nowMs / 1000))) {
    await db.withTransaction((client) => settleIn(client, identityKey, nowMs));
    return { armed: false, seasonOver: true };
  }
  return db.withTransaction(async (client) => {
    const settled = await settleIn(client, identityKey, nowMs);
    if (!settled) {
      // a second account on a mailbox that already earns arms nothing at all
      const twin = await emailTwin(client, identityKey);
      if (twin) return { armed: false, duplicate: true, twin };
      // first ever sign-in: open the first window
      const ins = await client.query(
        `INSERT INTO drip_state (identity_key, window_started_at, window_ends_at, window_wei, cap_wei, settled_at, windows)
         VALUES ($1, now(), now() + make_interval(secs => $2), 0, $3::numeric, now(), 1)
         ON CONFLICT (identity_key) DO NOTHING
         RETURNING identity_key`,
        [identityKey, DAY_SEC, cap.toString()]
      );
      return { armed: !!ins.rows[0], firstWindow: true };
    }
    const capWei = BigInt(settled.cap_wei);
    // a row that so far only held share credit becomes a real drip, under the same mailbox rule
    if (settled.share_only) {
      const twin = await emailTwin(client, identityKey);
      if (twin) return { armed: false, duplicate: true, twin };
    }
    const complete = BigInt(settled.window_wei) >= capWei || nowMs >= Number(settled.ends_ms);
    if (!complete) return { armed: false, firstWindow: false }; // this million is still flowing
    // a login that finds the window complete is a collection in all but the press: the loyalty
    // mark is read here too, so nobody has to press COLLECT to be recognised
    const loy = settled.share_only ? { loyal: false } : await loyaltyIn(client, settled, cap, set);
    const win = windowFor(loy.loyal, cap, set);
    await client.query(
      `UPDATE drip_state
          SET window_started_at = now(), window_ends_at = now() + make_interval(secs => $2),
              window_wei = 0, cap_wei = $3::numeric, settled_at = now(), share_only = false,
              windows = windows + 1, updated_at = now()
        WHERE identity_key = $1`,
      [identityKey, win.secs, win.capWei.toString()]
    );
    return { armed: true, firstWindow: false, windowDays: win.days, loyaltyAwarded: loy.awardedWei ? loy.awardedWei.toString() : undefined };
  });
}

/**
 * COLLECT — bank what has flowed, and start the million over from this moment.
 *
 * The participant's own act. Whatever the window has dripped so far is settled into the
 * accumulated tally (where it waits for REDEEM), and a FRESH 24-hour million begins
 * immediately — the clock restarts on the press, not on the next login.
 *
 * It cannot be farmed, because the rate never changes: a window always pays 1,000,000 LUV
 * across 24 hours, so collecting hourly and collecting daily earn exactly the same LUV per
 * day. What COLLECT buys is not more LUV, it is CONTROL — the flow no longer stops at the
 * cap waiting for a login, and the participant decides when the meter turns over.
 */
async function collect(identityKey) {
  const nowMs = Date.now();
  const set = await settings.load();
  const cap = await dailyWei(); // read the chain BEFORE opening the transaction
  if (cap === 0n || !set.drip_enabled) return { error: 'drip_paused' };
  // After the season, COLLECT still banks what flowed — it simply cannot start another
  // million. Honouring what was earned is exactly what the season does not touch.
  const over = seasonOver(Math.floor(nowMs / 1000));
  return db.withTransaction(async (client) => {
    // settleIn has already moved everything this window owes into banked_wei; what it
    // credited is exactly this window's meter, which is what we report as collected.
    const row = await settleIn(client, identityKey, nowMs);
    if (!row || row.share_only) return { error: 'no_drip' };
    const collected = BigInt(row.window_wei);
    // A press must bank something worth a write. The meter is never truly empty — a
    // millisecond after the last collect it already holds wei — so the floor is ONE LUV,
    // which is also where the dashboard's button unlocks. Below that, pressing again is
    // refused rather than restarting the clock for dust and costing the participant the
    // fraction they had already earned.
    if (collected < MIN_COLLECT_WEI) return { error: 'nothing_to_collect', collectable: collected.toString() };

    // LOYALTY is read on the participant's own act, after this window's LUV is in the count
    const loy = await loyaltyIn(client, row, cap, set);
    const win = windowFor(loy.loyal, cap, set);
    if (!over) {
      await client.query(
        `UPDATE drip_state
            SET window_started_at = now(), window_ends_at = now() + make_interval(secs => $2),
                window_wei = 0, cap_wei = $3::numeric, settled_at = now(),
                windows = windows + 1, updated_at = now()
          WHERE identity_key = $1`,
        [identityKey, win.secs, win.capWei.toString()]
      );
    }
    return {
      ok: true,
      loyal: loy.loyal,
      // set on the one collection that crossed the mark: the reward, already in `accrued`
      loyaltyAwarded: loy.awardedWei ? loy.awardedWei.toString() : undefined,
      windowDays: over ? 0 : win.days,
      seasonOver: over,
      // What THIS window had dripped when the button was pressed. It was already banked as
      // it flowed — settlement is continuous — so this is a report of the window's
      // contribution, never a second credit of the same LUV.
      collected: collected.toString(),
      accrued: loy.bankedWei || row.banked_wei, // the whole tally, which already contains the above
      restarted: !over,
      note: over
        ? 'the season is complete — this is banked and stays redeemable, and no new million starts'
        : 'the clock restarts from this moment — a fresh million begins dripping',
    };
  });
}

/**
 * Add earned share LUV to a tally, inside the caller's transaction. An identity with no drip row
 * gets one that holds the credit and never drips (share_only).
 */
async function creditIn(client, identityKey, wei) {
  await client.query(
    `INSERT INTO drip_state (identity_key, window_started_at, window_ends_at, window_wei, cap_wei, settled_at, banked_wei, share_only)
     VALUES ($1, now(), now(), 0, 0, now(), $2::numeric, true)
     ON CONFLICT (identity_key) DO UPDATE
        SET banked_wei = drip_state.banked_wei + EXCLUDED.banked_wei, updated_at = now()`,
    [identityKey, wei.toString()]
  );
}

/** Settle and read the meter. Safe to call on every dashboard poll. */
async function status(identityKey) {
  const nowMs = Date.now();
  const row = await db.withTransaction((client) => settleIn(client, identityKey, nowMs));
  const now = Math.floor(nowMs / 1000);
  const set = await settings.load();
  const minRedeem = settings.minRedeemWei(set);
  const pay = await payState();
  if (!row) {
    const rate = await dailyWei();
    return {
      eligible: false, social: isSocial(identityKey), redeemState: redeemStateOf(0n, pay, minRedeem),
      seasonOver: seasonOver(now), dailyLuv: (rate / 10n ** 18n).toString(), perSecond: perSecond(rate),
      serverNow: now, needsLogin: true, paused: rate === 0n || !set.drip_enabled,
    };
  }
  const s = shape(row, nowMs);
  const live = await liveVoucher(identityKey);
  const nextWei = await dailyWei();
  const perDay = s.windowMs > 0 ? (s.capWei * DAY_MS) / BigInt(s.windowMs) : s.capWei;
  const need = loyaltyNeedWei(nextWei, set);
  const redeemOn = [];
  for (const c of chains.enabled()) {
    const cp = c.home ? pay : await payState(c);
    redeemOn.push({
      key: c.key, chainId: c.chainId, home: c.home,
      state: redeemStateOf(s.bankedWei, cp, minRedeem), selfState: redeemStateOf(s.bankedWei, cp, MIN_COLLECT_WEI),
      recipient: await walletFor(identityKey, null, c),
    });
  }
  return {
    eligible: true,
    social: isSocial(identityKey),
    drips: !s.shareOnly,          // false: this tally holds share rewards only
    paused: nextWei === 0n || !set.drip_enabled,
    redeemState: redeemStateOf(s.bankedWei, pay, minRedeem),
    // paying one's own gas, a redeem is open from one LUV: possible at any time, the participant's call
    selfRedeemState: redeemStateOf(s.bankedWei, pay, MIN_COLLECT_WEI),
    // where a redeem lands (one chain is open today), and every chain the registry knows
    redeemChain: (({ key, name, chainId, gasCoin, explorer }) => ({ key, name, chainId, gasCoin, explorer }))(rail()),
    redeemChains: chains.publicList(),
    // each open chain: can this balance be redeemed there now, and at which address it would land
    redeemOn,
    // the figure for THIS window is the cap it was armed with; a mid-window retune never
    // rewrites a day already flowing (`nextDailyWei` is what the next login will arm)
    // `dailyWei` is one day's share of it (a loyal window holds a week), `capWei` the whole window
    dailyLuv: (perDay / 10n ** 18n).toString(),
    dailyWei: perDay.toString(),
    nextDailyWei: nextWei.toString(),
    perSecond: perSecond(perDay),
    perSecondWei: (perDay / BigInt(DAY_SEC)).toString(), // display; the ledger uses cap×elapsed÷length
    // the window's own length and amount: what the meter divides by and counts up to
    windowMs: s.windowMs,
    windowDays: s.windowMs > 0 ? s.windowMs / Number(DAY_MS) : 0,
    windowLuv: (s.capWei / 10n ** 18n).toString(),
    // loyalty: the drip paid so far, the mark, and what reaching it brings
    drippedWei: s.drippedWei.toString(),
    loyal: s.loyal,
    loyalAt: s.loyalAt,
    loyaltyWei: s.loyaltyWei.toString(),
    loyaltyNeedWei: need === null ? null : need.toString(),
    loyaltyBonusWei: set.loyalty_enabled ? (BigInt(set.loyalty_bonus_luv) * 10n ** 18n).toString() : null,
    loyaltyWindowDays: set.loyalty_enabled ? set.loyalty_window_days : null,
    serverNow: now,
    // this window's million
    windowStartedAt: s.windowStartedAt,
    windowEndsAt: s.windowEndsAt,
    windowWei: s.windowWei.toString(),
    // what pressing COLLECT would bank this instant — the live meter, to the wei
    collectable: s.windowWei.toString(),
    windowRemainingWei: s.windowRemainingWei.toString(),
    capWei: s.capWei.toString(),
    flowing: s.flowing,
    full: s.full,
    // the accumulated tally
    accrued: s.bankedWei.toString(),        // what REDEEM would deliver
    heldWei: s.heldWei.toString(),          // inside a live voucher right now
    redeemedWei: s.redeemedWei.toString(),  // lifetime delivered on-chain
    windows: s.windows,
    // when the next million needs a login: the moment this one completes
    needsLogin: s.full || now >= s.windowEndsAt,
    minRedeemWei: minRedeem.toString(),
    minCollectWei: MIN_COLLECT_WEI.toString(),
    // the season: when earning ends. Honouring does not end with it.
    binding: await bindWallet(identityKey).catch(() => 'pending'),
    seasonEndsAt: seasonEnd() || null,
    seasonOver: seasonOver(now),
    seasonDaysLeft: seasonEnd() ? Math.max(0, Math.ceil((seasonEnd() - now) / 86400)) : null,
    // false while the configured distributor predates the REDEEM rail: the drip still accrues,
    // only delivery waits on the deployment — the dashboard says exactly that.
    redeemOpen: pay.present,
    voucher: live,
    // redeeming for friends and carrying riders: open when the chain's LUVdrop can do it
    group: await groupState(pay),
    ride: { wanted: !!row.ride_wanted, waiting: await ridersWaiting(identityKey, minRedeem), seats: config.rideSeats },
  };
}

// ── the LUVbus: one participant's redeem carries others ──────────────────────
//
// Two people opt in, separately: the driver, who offers seats and pays the gas, and the rider, who asked for a
// ride. A rider's voucher names the rider's own wallet, so a driver can deliver it and can do nothing else with it.

const GROUP_ABI = ['function MAX_FRIENDS() view returns (uint256)'];
const CIRCLES_ABI = ['function drop() view returns (address)'];
let _group = { at: 0, v: null };
/** Can the home chain's LUVdrop redeem for a group, and which circles contract is its own? Cached with the rail. */
async function groupState(pay) {
  if (!pay.present) return { open: false, circles: null };
  if (_group.v && Date.now() - _group.at < 60_000) return _group.v;
  const v = { open: false, circles: null };
  try {
    await new ethers.Contract(railAddress(), GROUP_ABI, provider()).MAX_FRIENDS(); v.open = true;
    const drop = await new ethers.Contract(config.luvCirclesAddress, CIRCLES_ABI, provider()).drop();
    if (ethers.getAddress(drop) === ethers.getAddress(railAddress())) v.circles = ethers.getAddress(config.luvCirclesAddress);
  } catch (e) { /* an older LUVdrop, or no circles there: the choice is not offered */ }
  _group = { at: Date.now(), v };
  return v;
}

const RIDER_SQL = `FROM drip_state s
   WHERE s.ride_wanted AND s.banked_wei >= $2::numeric AND s.identity_key <> $1
     AND NOT EXISTS (SELECT 1 FROM drip_redemptions r WHERE r.identity_key = s.identity_key AND r.status = 'pending')`;
async function ridersWaiting(identityKey, minWei) {
  const r = await db.query(`SELECT count(*)::int AS n ${RIDER_SQL}`, [identityKey, minWei.toString()]);
  return r.rows[0].n;
}

/** Ask for a ride, or stop asking. */
async function wantRide(identityKey, want) {
  const r = await db.query('UPDATE drip_state SET ride_wanted = $2, updated_at = now() WHERE identity_key = $1', [identityKey, want === true]);
  return r.rowCount ? { ok: true, wanted: want === true } : { error: 'no_drip' };
}

/**
 * Fill the driver's seats: the longest-saved balances first, never more than `seats`. The driver must hold a live
 * voucher of their own, and boards once per voucher, so nobody can keep other people's LUV held by boarding over and over.
 */
const _boarded = new Map();   // driver's redemptionId → the vouchers it was given
async function boardRiders(identityKey, seats) {
  const n = Math.min(Math.max(0, Math.floor(Number(seats) || 0)), config.rideSeats);
  if (!n) return { error: 'no_seats' };
  const pay = await payState();
  if (!(await groupState(pay)).open) return { error: 'redeem_not_open' };
  const own = await liveVoucher(identityKey);
  if (!own) return { error: 'no_voucher' };
  const now = Math.floor(Date.now() / 1000);
  for (const [k, x] of _boarded) if (x.until <= now) _boarded.delete(k);
  const b = _boarded.get(own.redemptionId);   // a new voucher means the last ride was delivered: new riders may board
  if (b) return { ok: true, riders: b.riders.filter((v) => v.deadline > now + 60).slice(0, n), reoffered: true };
  const entry = { until: now + config.rideTtlSeconds, riders: [] };
  _boarded.set(own.redemptionId, entry);   // taken before the first await below, so two presses cannot both board
  const min = settings.minRedeemWei(await settings.load());
  const r = await db.query(`SELECT s.identity_key ${RIDER_SQL} ORDER BY s.banked_wei DESC LIMIT $3`, [identityKey, min.toString(), n]);
  const room = pay.known ? { balance: pay.balance - BigInt(own.amount), budget: pay.budgetLeft - BigInt(own.amount) } : null;
  for (const row of r.rows) {
    const v = await issueVoucher(row.identity_key, { payer: 'ride', room });
    if (!v.ok) continue;
    entry.riders.push(v.voucher);
    if (room) { room.balance -= BigInt(v.amount); room.budget -= BigInt(v.amount); }
  }
  if (!entry.riders.length) _boarded.delete(own.redemptionId);   // nobody boarded: asking again is free
  return { ok: true, riders: entry.riders };
}

// ── redemption: the voucher, and who pays for it ─────────────────────────────

/** The smallest press worth a database write, and the button's unlock point: one LUV. */
const MIN_COLLECT_WEI = 10n ** 18n;

/** Never spend a transaction on less than this (default: one day's drip). */
const MIN_REDEEM_WEI = BigInt(config.dripMinRedeemLuv) * 10n ** 18n;

function newRedemptionId(identityKey) {
  return ethers.hexlify(
    crypto.createHash('sha256')
      .update(`${identityKey}\n${Date.now()}\n${crypto.randomBytes(16).toString('hex')}`)
      .digest()
  );
}

/** The participant's wallet: the smart account when the AA rail is on, else the EOA. */
/**
 * Away from the home chain it is ALWAYS the key address: the smart account is counterfactual, and
 * the factory that would create it exists on the home chain only, so LUV sent to that address on
 * another chain could not be moved. A key address is the same on every chain.
 */
async function walletFor(identityKey, client, c) {
  const q = client || db;
  const w = await q.query('SELECT address, smart_account FROM wallets WHERE identity_key = $1', [identityKey]);
  const row = w.rows[0] || {};
  if (c && !c.home) {
    if (row.address) return row.address;
  } else if (row.smart_account || row.address) return row.smart_account || row.address;
  if (identityKey.startsWith('metamask:')) return ethers.getAddress(identityKey.split(':')[1]);
  return null;
}

/** A still-valid, unsent voucher for this identity (so a retry re-offers the same one). */
async function liveVoucher(identityKey) {
  const now = Math.floor(Date.now() / 1000);
  const r = await db.query(
    `SELECT redemption_id, wallet, token, amount_wei::text, deadline, payer, tx_hash, status, chain_id
       FROM drip_redemptions
      WHERE identity_key = $1 AND status = 'pending' AND deadline > $2
      ORDER BY id DESC LIMIT 1`,
    [identityKey, now]
  );
  if (!r.rows[0]) return null;
  const v = r.rows[0];
  return {
    redemptionId: v.redemption_id, recipient: v.wallet, token: v.token,
    amount: v.amount_wei, deadline: Number(v.deadline), payer: v.payer, chainId: Number(v.chain_id),
  };
}

async function signVoucher(v, c) {
  const d = distributorOn(c || rail());
  const digest = await d.getFunction('redeemDigest')(v.recipient, v.token, BigInt(v.amount), v.redemptionId, BigInt(v.deadline));
  const wallet = await getVoucherSigner();
  return wallet.signingKey.sign(digest).serialized;
}

/** Pre-encoded calldata so the browser needs no ABI library (CSP: no CDNs). */
function encodeRedeem(v, signature) {
  const iface = new ethers.Interface(DIST_ABI);
  return iface.encodeFunctionData('redeemWithSignature', [
    v.recipient, v.token, BigInt(v.amount), v.redemptionId, BigInt(v.deadline), signature,
  ]);
}

/**
 * Issue (or re-offer) a redemption voucher for the accumulated tally.
 *
 * The amount is held out of `banked_wei` for the life of the voucher. Whoever submits the
 * returned transaction pays its gas: hand it to the participant's wallet and THEY pay the
 * ETH; hand it to the relayer and the project sponsors it.
 *
 * @param {string} identityKey
 * @param {{ payer?: 'self'|'sponsor', room?: {balance: bigint, budget: bigint} }} opts  `room` is what
 *        is left of the pool while a batch is being gathered
 */
async function issueVoucher(identityKey, options) {
  const opts = options || {};
  const payer = opts.payer === 'sponsor' || opts.payer === 'ride' ? opts.payer : 'self';
  // The chain the LUV lands on. No choice ⇒ the home chain. A closed or unknown choice is refused.
  const c = chains.redeemChain(opts.chain);
  if (!c) return { error: 'chain_not_open' };
  if (!addressOn(c)) return { error: 'redeem_not_open' };

  // Is the REDEEM rail actually there? A distributor deployed before the drip carries no
  // redeemDigest, so a voucher could never be signed — say so BEFORE holding anyone's LUV.
  // The drip keeps accruing meanwhile; only delivery waits on the deployment.
  if (!(await railPresent(c))) return { error: 'redeem_not_open' };

  // ONE DRIP PER WALLET, enforced where it matters most: nothing is signed for a wallet that
  // is already earning under another identity. Checked before any hold is taken.
  const binding = await bindWallet(identityKey);
  if (binding === 'shared') return { error: 'wallet_shared' };

  // Re-offer a live voucher rather than stranding its LUV in a second one.
  let existing = await liveVoucher(identityKey);
  if (existing && existing.chainId === c.chainId) {
    // Already paid on the chain, and the reconciler has not come round yet: book it now, and sign a new one below.
    let spent = false;
    try { spent = await distributorOn(c).getFunction('isRedeemed')(existing.redemptionId); } catch (e) { /* unread: offered again, and the chain refuses a second payment */ }
    if (spent) { await markPaid(existing.redemptionId, null); existing = null; }
  }
  if (existing && payer === 'ride') return { error: 'redeem_live' };   // already on its way by their own hand
  if (existing) {
    // A voucher is bound to one chain by its signature. While one is live, the LUV it holds cannot
    // be offered on another chain: it is sent there, or it expires and returns to the balance.
    if (existing.chainId !== c.chainId) {
      const on = chains.get(existing.chainId);
      return { error: 'redeem_live_elsewhere', chainId: existing.chainId, chain: on ? on.name : String(existing.chainId), deadline: existing.deadline };
    }
    let signature;
    try { signature = await signVoucher(existing, c); }
    catch (e) {
      // eslint-disable-next-line no-console
      console.warn(`[drip] could not sign the live voucher for ${identityKey}: ${e.shortMessage || e.message}`);
      return { error: 'redeem_not_open' };
    }
    if (payer === 'self' && !(await markShared(existing.redemptionId))) return { error: 'nothing_to_redeem' };
    return {
      ok: true, reoffered: true, payer: existing.payer,
      to: addressOn(c), data: encodeRedeem(existing, signature), chainId: c.chainId, chain: c.key,
      voucher: { ...existing, signature },
      amount: existing.amount,
    };
  }

  const nowMs = Date.now();
  const wallet = await walletFor(identityKey, null, c);
  if (!wallet) return { error: 'no_wallet' };

  // The per-transaction ceiling the contract itself enforces; anything above stays banked
  // and rides the next redemption.
  let cap = 0n;
  try { cap = BigInt(await distributorOn(c).getFunction('maxRewardPerTx')()); } catch (e) { cap = 0n; }

  const minRedeem = settings.minRedeemWei(await settings.load());
  // Never hand out a voucher the contract would refuse: it would only lock the tally until expiry.
  const pay = await payState(c);
  if (pay.known && (pay.paused || !pay.signerOk)) return { error: 'redeem_not_open' };

  const token = await tokenOn(c);
  const deadline = Math.floor(nowMs / 1000) + (payer === 'ride' ? config.rideTtlSeconds : config.dripVoucherTtlSeconds);
  const redemptionId = newRedemptionId(identityKey);

  const held = await db.withTransaction(async (client) => {
    const row = await settleIn(client, identityKey, nowMs);
    if (!row) return { error: 'no_drip' };
    let amount = BigInt(row.banked_wei);
    if (cap !== 0n && amount > cap) amount = cap;
    // REDEEM is possible at any time when the participant pays the gas themselves: the floor is one LUV.
    // The larger minimum (an admin setting) guards the project's own gas on a sponsored redeem.
    if (amount < (payer === 'self' ? MIN_COLLECT_WEI : minRedeem)) return { error: 'nothing_to_redeem', accrued: row.banked_wei };
    if (pay.known && (pay.balance < amount || (opts.room && opts.room.balance < amount))) return { error: 'unfunded' };
    if (pay.known && (pay.budgetLeft < amount || (opts.room && opts.room.budget < amount))) return { error: 'budget_spent' };
    await client.query(
      `UPDATE drip_state
          SET banked_wei = banked_wei - $2::numeric, held_wei = held_wei + $2::numeric, updated_at = now()
        WHERE identity_key = $1`,
      [identityKey, amount.toString()]
    );
    await client.query(
      `INSERT INTO drip_redemptions (identity_key, redemption_id, wallet, token, amount_wei, deadline, payer, chain_id)
       VALUES ($1, $2, $3, $4, $5::numeric, $6, $7, $8)`,
      [identityKey, redemptionId, wallet, token, amount.toString(), deadline, payer, c.chainId]
    );
    return { amount };
  });
  if (held.error) return held;

  const voucher = {
    redemptionId, recipient: wallet, token,
    amount: held.amount.toString(), deadline, payer, chainId: c.chainId,
  };
  let signature;
  try {
    signature = await signVoucher(voucher, c);
  } catch (e) {
    // The hold must never outlive the failure that caused it: hand the LUV straight back.
    await releaseUnshared(redemptionId);
    // eslint-disable-next-line no-console
    console.warn(`[drip] voucher signing failed for ${identityKey} (${e.shortMessage || e.message}) — tally restored`);
    return { error: 'redeem_not_open' };
  }
  if (payer !== 'sponsor' && !(await markShared(redemptionId))) return { error: 'nothing_to_redeem' };
  return {
    ok: true, payer,
    to: addressOn(c),
    data: encodeRedeem(voucher, signature),
    chainId: c.chainId, chain: c.key,
    voucher: { ...voucher, signature },
    amount: voucher.amount,
  };
}

/**
 * Record that a voucher's signature is leaving this server. False when the voucher is no longer
 * pending (it was released meanwhile), in which case it must not be handed out or sent.
 */
async function markShared(redemptionId) {
  const r = await db.query(
    "UPDATE drip_redemptions SET shared = true, updated_at = now() WHERE redemption_id = $1 AND status = 'pending'",
    [redemptionId]
  );
  return r.rowCount === 1;
}

/** Mark a voucher delivered (idempotent) and move its amount into the lifetime total. */
async function markPaid(redemptionId, txHash) {
  await db.withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE drip_redemptions SET status='paid', tx_hash=COALESCE($2, tx_hash), updated_at=now()
        WHERE redemption_id=$1 AND status='pending'
        RETURNING identity_key, amount_wei::text`,
      [redemptionId, txHash || null]
    );
    if (!r.rows[0]) return;
    await client.query(
      `UPDATE drip_state
          SET held_wei = GREATEST(held_wei - $2::numeric, 0), redeemed_wei = redeemed_wei + $2::numeric,
              updated_at = now()
        WHERE identity_key = $1`,
      [r.rows[0].identity_key, r.rows[0].amount_wei]
    );
  });
  _pays.clear(); // a pool just changed
}

/** Hand back a voucher nobody outside this server has seen (a refused preflight, a signing error). */
function releaseUnshared(redemptionId) { return release(redemptionId, true); }

/** Return an expired-unsent voucher's LUV to the tally — nothing is ever lost by not sending. */
function releaseExpired(redemptionId) { return release(redemptionId, false); }

async function release(redemptionId, unsharedOnly) {
  await db.withTransaction(async (client) => {
    const r = await client.query(
      `UPDATE drip_redemptions SET status='expired', updated_at=now()
        WHERE redemption_id=$1 AND status='pending' AND NOT (shared AND $2::boolean)
        RETURNING identity_key, amount_wei::text`,
      [redemptionId, unsharedOnly]
    );
    if (!r.rows[0]) return;
    await client.query(
      `UPDATE drip_state
          SET held_wei = GREATEST(held_wei - $2::numeric, 0), banked_wei = banked_wei + $2::numeric,
              updated_at = now()
        WHERE identity_key = $1`,
      [r.rows[0].identity_key, r.rows[0].amount_wei]
    );
  });
}

/**
 * Reconcile pending vouchers against the chain: delivered ones become 'paid', expired ones
 * hand their LUV back to the tally. The chain is the source of truth — a participant who
 * submits a voucher from their own wallet never tells us they did.
 */
const EXPIRY_GRACE_S = 300;
async function reconcile() {
  const now = Math.floor(Date.now() / 1000);
  const r = await db.query(
    `SELECT redemption_id, deadline, chain_id FROM drip_redemptions WHERE status='pending' ORDER BY id LIMIT 200`
  );
  let paid = 0; let expired = 0;
  for (const row of r.rows) {
    // Each voucher is settled against the chain it was signed for. A voucher whose chain cannot be
    // read (closed since, or unknown) is left held: LUV is never handed back on a guess.
    const on = chains.get(Number(row.chain_id));
    const d = on && on.rpcUrl && on.distributor ? new ethers.Contract(on.distributor, DIST_ABI, providerFor(on)) : null;
    if (!d) continue;
    let delivered = false;
    try { delivered = await d.getFunction('isRedeemed')(row.redemption_id); } catch (e) { continue; }
    if (delivered) { await markPaid(row.redemption_id, null); paid++; }
    // a few minutes past the deadline, so a transaction mined at the last moment is seen first
    else if (Number(row.deadline) + EXPIRY_GRACE_S <= now) { await releaseExpired(row.redemption_id); expired++; }
  }
  return { checked: r.rows.length, paid, expired };
}

// ── sponsorship: the project pays the gas and redeems on their behalf ────────
//
// Same voucher, same contract function — only the sender (and so the gas payer) differs.
// Periodic, and selectable: everyone with a redeemable tally, or a chosen set (activity
// rewards). Guardrails mirror the sponsored-claim path: gas ceiling + relayer balance.

/** Identities holding at least `min` accrued LUV — the candidate list for a sponsored pass. */
async function sponsorCandidates(limit) {
  const min = settings.minRedeemWei(await settings.load());
  const r = await db.query(
    `SELECT identity_key, banked_wei::text FROM drip_state
      WHERE banked_wei >= $1::numeric
      ORDER BY banked_wei DESC LIMIT $2`,
    [min.toString(), limit || 200]
  );
  return r.rows.map((x) => ({ identityKey: x.identity_key, accrued: x.banked_wei }));
}

/**
 * Sponsor a redemption pass: the project sends the transaction(s) and pays the gas for the
 * listed participants. Pass identity keys to sponsor a SELECTED set (e.g. the most active),
 * or omit them to sponsor EVERYONE currently holding a redeemable tally.
 *
 * One redeemBatch() clears config.dripSponsorBatchSize at a time. The contract takes 200, but Ethereum allows
 * 16,777,216 gas in one transaction and a hundred first redeems need 16,938,737, so the size is 75.
 */
async function sponsorRedeem(identityKeys, opts) {
  const o = opts || {};
  if (!railAddress()) return { error: 'redeem_not_open' };
  if (!config.relayerPrivateKey) return { error: 'no_relayer' };
  const set = await settings.load();
  if (!set.sponsor_enabled && !o.force) return { error: 'sponsor_off' };

  const keys = identityKeys && identityKeys.length
    ? identityKeys
    : (await sponsorCandidates(o.limit || config.dripSponsorBatchSize)).map((c) => c.identityKey);
  if (!keys.length) return { ok: true, sponsored: 0, note: 'nobody has a redeemable tally' };

  // Gas guardrails: the ceiling first, then the tank. --force skips the switch and the ceiling only.
  const relayer = new ethers.Wallet(config.relayerPrivateKey, provider());
  const block = await sponsorBlock(o.force ? { sponsor_enabled: true, sponsor_max_gwei: Infinity } : set, relayer);
  if (block) return block;

  // One entry the pool cannot cover would revert the whole batch, so gather only what it can pay.
  const pay = await payState();
  const room = pay.known ? { balance: pay.balance, budget: pay.budgetLeft } : null;
  const vouchers = [];
  let short = null;
  for (const key of keys.slice(0, config.dripSponsorBatchSize)) {
    const v = await issueVoucher(key, { payer: 'sponsor', room });
    if (['unfunded', 'budget_spent', 'redeem_not_open'].includes(v.error)) short = v.error;
    if (!v.ok) continue;
    vouchers.push(v.voucher);
    if (room) { room.balance -= BigInt(v.amount); room.budget -= BigInt(v.amount); }
  }
  if (!vouchers.length && short) return { error: short };
  if (!vouchers.length) return { ok: true, sponsored: 0, note: 'no redeemable tallies in the selection' };

  const d = distributor(relayer);
  const pack = (list) => list.map((v) => [v.recipient, v.token, BigInt(v.amount), v.redemptionId, BigInt(v.deadline), v.signature]);
  try {
    const would = await d.getFunction('redeemBatch').staticCall(pack(vouchers));
    if (BigInt(would) === 0n) throw new Error('no voucher in the batch would pay');
  } catch (err) {
    // Refused before anything was sent: hand back every voucher that never left this server.
    for (const v of vouchers) await releaseUnshared(v.redemptionId);
    const m = String((err && (err.shortMessage || err.message)) || err);
    // eslint-disable-next-line no-console
    console.warn(`[drip] sponsored redeem not clearable (${m})`);
    return { error: refusal(err) };
  }
  const sending = [];
  for (const v of vouchers) if (await markShared(v.redemptionId)) sending.push(v);
  if (!sending.length) return { ok: true, sponsored: 0, note: 'no redeemable tallies in the selection' };
  try {
    const tx = await d.getFunction('redeemBatch')(pack(sending));
    const rc = await tx.wait();
    const hash = rc.hash || tx.hash;
    // redeemBatch SKIPS unusable entries rather than reverting, so confirm each against the
    // chain instead of assuming the whole batch landed.
    let sponsored = 0;
    for (const v of sending) {
      let delivered = false;
      try { delivered = await distributor().getFunction('isRedeemed')(v.redemptionId); } catch (e) { /* recheck next reconcile */ }
      if (delivered) { await markPaid(v.redemptionId, hash); sponsored++; }
    }
    return { ok: true, txHash: hash, sponsored, offered: sending.length };
  } catch (err) {
    // The transaction may still land, so the LUV stays held; the reconciler settles it either way.
    // eslint-disable-next-line no-console
    console.warn(`[drip] sponsored pass unconfirmed (${String((err && (err.shortMessage || err.message)) || err)})`);
    return { error: 'redeem_pending' };
  }
}

/**
 * Sponsor ONE participant (the project pays their gas). The single-voucher form of the pass
 * above — used by POST /airdrop/redeem, the gas-free rail the dashboard falls back to.
 */
async function sponsorOne(identityKey, opts) {
  const o = opts || {};
  const c = chains.redeemChain(o.chain);
  if (!c) return { error: 'chain_not_open' };
  if (!addressOn(c)) return { error: 'redeem_not_open' };
  if (!config.relayerPrivateKey) return { error: 'no_relayer' };
  const set = await settings.load();
  const relayer = new ethers.Wallet(config.relayerPrivateKey, providerFor(c));
  const block = await sponsorBlock(o.force ? { sponsor_enabled: true, sponsor_max_gwei: Infinity } : set, relayer, c);
  if (block) return block;

  const v = await issueVoucher(identityKey, { payer: 'sponsor', chain: c.key });
  if (!v.ok) return v;
  const d = distributorOn(c, relayer);
  const args = [v.voucher.recipient, v.voucher.token, BigInt(v.voucher.amount), v.voucher.redemptionId,
    BigInt(v.voucher.deadline), v.voucher.signature];
  try {
    await d.getFunction('redeemWithSignature').staticCall(...args);
  } catch (err) {
    await releaseUnshared(v.voucher.redemptionId); // never sent: straight back to the tally
    const m = String((err && (err.shortMessage || err.message)) || err);
    // eslint-disable-next-line no-console
    console.warn(`[drip] sponsored redeem for ${identityKey} not clearable (${m})`);
    return { error: refusal(err) };
  }
  if (!(await markShared(v.voucher.redemptionId))) return { error: 'nothing_to_redeem' };
  try {
    const tx = await d.getFunction('redeemWithSignature')(...args);
    const rc = await tx.wait();
    const hash = rc.hash || tx.hash;
    await markPaid(v.voucher.redemptionId, hash);
    return { ok: true, txHash: hash, redeemed: v.voucher.amount, payer: 'sponsor', chain: c.key, chainId: c.chainId, recipient: v.voucher.recipient };
  } catch (err) {
    // Sent but unconfirmed: it may still land, so the LUV stays held until the chain decides.
    // eslint-disable-next-line no-console
    console.warn(`[drip] sponsored redeem for ${identityKey} unconfirmed (${String((err && (err.shortMessage || err.message)) || err)})`);
    return { error: 'redeem_pending' };
  }
}

// ── the workers ──────────────────────────────────────────────────────────────

let _timer = null;
function startReconciler() {
  if (_timer || !railAddress()) return;
  _timer = setInterval(() => {
    reconcile().catch((err) => {
      // eslint-disable-next-line no-console
      console.error('[drip] reconcile error:', err.message);
    });
  }, config.dripReconcileIntervalMs);
  if (_timer.unref) _timer.unref();
}
function stopReconciler() { if (_timer) { clearInterval(_timer); _timer = null; } }

/**
 * The PERIODIC SPONSORED PASS: at the interval set on the admin page the project redeems for
 * everyone holding a redeemable tally, paying the gas itself. OFF by default (0) — sponsorship
 * is the operator's decision, never a spend that starts by itself. Checked once a minute, so a
 * changed interval applies without a restart; the gas ceiling and the relayer's balance gate
 * every pass.
 */
let _sponsorTimer = null;
let _lastPass = Date.now();
let _passing = false;
async function sponsorTick() {
  if (_passing) return null;
  _passing = true;
  try {
    const s = await settings.load();
    if (!s.sponsor_enabled || !s.sponsor_auto_minutes) return null;
    if (Date.now() - _lastPass < s.sponsor_auto_minutes * 60000) return null;
    _lastPass = Date.now();
    const r = await sponsorRedeem(null, {});
    // eslint-disable-next-line no-console
    if (r && r.sponsored) console.log(`[drip] sponsored pass: ${r.sponsored} redeemed in ${r.txHash}`);
    return r;
  } finally { _passing = false; }
}
function startSponsorPass() {
  if (_sponsorTimer) return;
  _lastPass = Date.now(); // the first pass comes one full interval after a start
  _sponsorTimer = setInterval(() => {
    sponsorTick().catch((err) => {
      // eslint-disable-next-line no-console
      console.error('[drip] sponsored pass error:', err.message);
    });
  }, 60000);
  if (_sponsorTimer.unref) _sponsorTimer.unref();
}
function stopSponsorPass() { if (_sponsorTimer) { clearInterval(_sponsorTimer); _sponsorTimer = null; } }

module.exports = {
  DAILY_WEI, MIN_REDEEM_WEI, MIN_COLLECT_WEI, perSecond, windowEarned, windowFor, loyaltyNeedWei, dailyWei, dripToken, railPresent,
  armOnLogin, status, collect, wantRide, boardRiders, groupState, issueVoucher, liveVoucher, seasonEnd, seasonOver, bindWallet,
  markPaid, markShared, releaseExpired, releaseUnshared, reconcile,
  sponsorCandidates, sponsorRedeem, sponsorOne, sponsorBlock, sponsorTick,
  creditIn, isSocial, payState, redeemStateOf, distributor, provider, providerFor, walletFor,
  startReconciler, stopReconciler, startSponsorPass, stopSponsorPass,
};
