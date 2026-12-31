/*
 * loyalty-db.mjs — prove LOYALTY against a real PostgreSQL: three days of drip collected brings the
 * reward once, and from then on a window is a week that pays the same wei per millisecond as a day.
 *
 * Needs an EMPTY database (this test TRUNCATEs identities and everything that references it):
 *   export DATABASE_URL=postgres://luv@127.0.0.1:55432/luvtest
 *   node test/loyalty-db.mjs
 * No chain is needed: with no distributor configured the day's amount is DRIP_DAILY_LUV.
 * Time is moved by shifting the window's own timestamps back, never by sleeping.
 */
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);

Object.assign(process.env, {
  NODE_ENV: 'test', JWT_SECRET: 'x'.repeat(32), SESSION_SECRET: 'y'.repeat(32), IP_SALT: 'z'.repeat(32),
  DATABASE_URL: process.env.DATABASE_URL || 'postgres://luv@127.0.0.1:55432/luvtest',
  RPC_URL: 'http://127.0.0.1:1', CHAIN_ID: '1',
  LUV_TOKEN_ADDRESS: '0x2711111111683B8708cb9a48cBf36a51315F8254',
  AIRDROP_CONTRACT_ADDRESS: '0x0000000000000000000000000000000000000001',
  WALLET_ENCRYPTION_KEY: 'a'.repeat(64), GESTURE_MODE: 'voucher',
});
if (!/luvtest/.test(process.env.DATABASE_URL)) { console.error('refusing: DATABASE_URL must name a luvtest database'); process.exit(2); }

const db = require('../src/db.js');
const drip = require('../src/actions/drip.js');
const settings = require('../src/settings.js');

let failures = 0;
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); failures++; } else console.log('ok  -', msg); };
const LUV = 10n ** 18n, M = 1_000_000n * LUV, DAY = 86_400_000;

await db.query(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
await db.query('TRUNCATE identities CASCADE'); await db.query('TRUNCATE reward_settings, admin_audit');
const person = async (key) => { const [p, id] = key.split(':'); await db.query('INSERT INTO identities (provider, provider_user_id, identity_key) VALUES ($1,$2,$3)', [p, id, key]); return key; };
const back = (key, ms) => db.query(`UPDATE drip_state SET window_started_at = window_started_at - make_interval(secs => $2), window_ends_at = window_ends_at - make_interval(secs => $2) WHERE identity_key = $1`, [key, ms / 1000]);
const row = async (key) => (await db.query('SELECT banked_wei::text b, dripped_wei::text d, loyalty_wei::text l, cap_wei::text c, loyal_at, windows, EXTRACT(EPOCH FROM (window_ends_at - window_started_at))::bigint len FROM drip_state WHERE identity_key=$1', [key])).rows[0];

// ── the arithmetic: a week is seven days, to the wei, at every millisecond ──
const t0 = 1_800_000_000_000;
let same = true;
for (const x of [1, 999, 86_399_999, DAY, DAY + 1, 3 * DAY + 12_345_678, 7 * DAY - 1, 7 * DAY, 9 * DAY]) {
  const week = drip.windowEarned(t0, 7n * M, t0 + x, t0 + 7 * DAY);
  const want = (M * BigInt(Math.min(x, 7 * DAY))) / BigInt(DAY);
  if (week !== want) { same = false; console.error('  week', x, week, want); }
}
assert(same, 'a 7-day window pays cap × elapsed ÷ 24h exactly, at nine marks from 1 ms to past its end');
assert(drip.windowEarned(t0, M, t0 + DAY / 2) === M / 2n && drip.windowEarned(t0, M, t0 + DAY / 2, t0 + DAY) === M / 2n, 'a day window is unchanged, with or without its end given');
assert(drip.windowEarned(t0, 0n, t0 + 5, t0) === 0n, 'a share-only row (no window) earns nothing and divides by nothing');

// ── three days of collecting ──
const A = await person('google:loyal-a');
assert((await drip.armOnLogin(A)).armed === true, 'the first sign-in arms a one-day window');
let r = await row(A);
assert(r.len === '86400' && r.c === M.toString(), 'that window is 24 hours holding 1,000,000 LUV');
let s = await drip.status(A);
assert(s.loyal === false && s.loyaltyNeedWei === (3n * M).toString() && s.loyaltyBonusWei === M.toString() && s.windowDays === 1, 'status: not loyal, the mark is 3,000,000 LUV, the reward 1,000,000, the window one day');

await back(A, DAY); let c = await drip.collect(A);
assert(c.collected === M.toString() && !c.loyaltyAwarded && c.windowDays === 1, 'day 1: COLLECT banks 1,000,000 and starts another day, no reward yet');
await back(A, DAY); c = await drip.collect(A);
assert(c.collected === M.toString() && !c.loyaltyAwarded && c.loyal === false, 'day 2: 2,000,000 dripped, still no reward');
await back(A, DAY); c = await drip.collect(A);
assert(c.loyaltyAwarded === M.toString() && c.loyal === true && c.windowDays === 7, 'day 3: the mark is reached: LOYALTY reward of 1,000,000 LUV, and the next window is 7 days');
assert(c.accrued === (4n * M).toString(), 'the tally is 3,000,000 dripped + 1,000,000 reward = 4,000,000 LUV exactly');
r = await row(A);
assert(r.b === (4n * M).toString() && r.d === (3n * M).toString() && r.l === M.toString() && r.loyal_at !== null, 'the ledger row: banked 4M, dripped 3M (the reward is not counted as drip), reward 1M, loyal_at set');
assert(r.len === '604800' && r.c === (7n * M).toString(), 'the loyal window is 604,800 s holding 7,000,000 LUV');
const audits = (await db.query("SELECT detail FROM admin_audit WHERE event = 'loyalty'")).rows;
assert(audits.length === 1 && audits[0].detail.identityKey === A, 'the reward is written to the audit log, once');

// ── the week drips at the day's rate, and pays no second reward ──
await back(A, 3.5 * DAY); s = await drip.status(A);
const w = BigInt(s.windowWei);
assert(w >= 3n * M + M / 2n && w < 3n * M + M / 2n + 100n * LUV, 'half-way through the week the window holds 3,500,000 LUV (plus the moments since)');
assert(s.dailyWei === M.toString() && s.perSecondWei === '11574074074074074074' && s.windowDays === 7 && s.windowLuv === '7000000', 'status: one day is still 1,000,000 LUV = 11,574,074,074,074,074,074 wei/s; the window is 7 days, 7,000,000 LUV');
await back(A, 4 * DAY); c = await drip.collect(A);
assert(c.collected === (7n * M).toString() && !c.loyaltyAwarded && c.windowDays === 7, 'a full week COLLECTs 7,000,000 LUV, starts another week, and gives no second reward');
r = await row(A);
assert(r.b === (11n * M).toString() && r.l === M.toString(), 'banked 11,000,000 = 3M + 1M + 7M; the reward is still the one');

// a login that finds a finished window is recognised without a press
const B = await person('github:loyal-b');
await drip.armOnLogin(B);
for (let i = 0; i < 3; i++) { await back(B, DAY); const a = await drip.armOnLogin(B); if (i === 2) assert(a.armed && a.windowDays === 7 && a.loyaltyAwarded === M.toString(), 'three days by sign-in alone (no COLLECT press): the third login gives the reward and arms a week'); }

// share rewards do not reach the mark
const C = await person('google:sharer-c');
await drip.armOnLogin(C);
await db.withTransaction((client) => drip.creditIn(client, C, 50n * M));
await back(C, DAY); c = await drip.collect(C);
assert(!c.loyaltyAwarded && c.loyal === false && c.windowDays === 1, '50,000,000 LUV of share rewards and one day of drip: not loyal (only the drip counts)');

// the settings: off means off; the numbers are the operator's
await settings.save({ loyalty_enabled: false }, 'test');
const D = await person('google:off-d'); await drip.armOnLogin(D);
for (let i = 0; i < 4; i++) { await back(D, DAY); c = await drip.collect(D); }
assert(!c.loyaltyAwarded && c.windowDays === 1 && (await row(D)).loyal_at === null, 'with LOYALTY switched off: four days collected, no reward, day windows');
await back(A, 7 * DAY); c = await drip.collect(A);
assert(c.windowDays === 1, 'with LOYALTY switched off a loyal participant goes back to day windows (what they hold is untouched)');
await settings.save({ loyalty_enabled: true, loyalty_after_days: 2, loyalty_bonus_luv: 5, loyalty_window_days: 3 }, 'test');
await back(D, DAY); c = await drip.collect(D);
assert(c.loyaltyAwarded === (5n * LUV).toString() && c.windowDays === 3, 'retuned to 2 days / 5 LUV / 3-day windows: the next COLLECT pays exactly that');

await db.close();
console.log(failures ? `\n${failures} FAILED` : '\nall LOYALTY checks passed');
process.exit(failures ? 1 : 0);
