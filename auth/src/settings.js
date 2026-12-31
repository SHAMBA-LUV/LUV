'use strict';

/*
 * settings.js — the reward settings the admin page edits.
 *
 * Each value has a type, bounds and a default taken from the environment (config.js). A value
 * saved here overrides the default and takes effect without a restart. The daily drip amount and
 * the per-action rewards are NOT here: those live on the distributor contract and only its owner
 * can change them.
 */

const { config } = require('./config');
const db = require('./db');

const WEI = 10n ** 18n;
const CACHE_MS = 5000; // the operator CLI is a separate process; its changes show up within this

const bool = (def, label) => ({ type: 'bool', def, label });
const int = (def, min, max, label) => ({ type: 'int', def, min, max, label });
const num = (def, min, max, label) => ({ type: 'number', def, min, max, label });

const SPEC = {
  drip_enabled: bool(() => true, 'LUVdrip on'),
  drip_season_end: int(() => config.dripSeasonEnd || 0, 0, 4102444800, 'Drip end date (epoch seconds, 0 = none)'),
  loyalty_enabled: bool(() => true, 'LOYALTY on (reward, then week-long drips)'),
  loyalty_after_days: int(() => 3, 1, 365, 'LOYALTY after this many days of drip collected'),
  loyalty_bonus_luv: int(() => 1000000, 0, 1e12, 'LOYALTY reward (LUV, once)'),
  loyalty_window_days: int(() => 7, 1, 31, 'A loyal drip runs this many days at a time'),
  drip_min_redeem_luv: int(() => Number(config.dripMinRedeemLuv), 1, 1e12, 'Minimum redeem (LUV)'),
  sponsor_enabled: bool(() => config.dripSponsor, 'Project pays redeem gas'),
  sponsor_max_gwei: num(() => config.sponsorMaxGwei, 0.01, 500, 'Gas ceiling (gwei)'),
  sponsor_auto_minutes: int(() => Math.round(config.dripSponsorAutoIntervalMs / 60000), 0, 10080, 'Automatic sponsored pass every (minutes, 0 = off)'),
  share_auto_approve: bool(() => config.actionsAutoApprove, 'Approve shares automatically'),
  share_daily_login: bool(() => config.dailyLoginGate, 'Shares need a sign-in that day'),
  share_max_reward_luv: int(() => config.shareMaxRewardLuv, 1, 1e12, 'Most LUV one share can credit'),
  share_daily_total: int(() => config.shareDailyTotal, 0, 1000, 'Shares per wallet per day, all awards together (0 = no limit)'),
};

/** Validate one value. Throws Error('invalid_setting') with .key when it does not fit. */
function parse(key, value) {
  const s = Object.prototype.hasOwnProperty.call(SPEC, key) ? SPEC[key] : null;
  const bad = (why) => Object.assign(new Error('invalid_setting'), { code: 'invalid_setting', key, why });
  if (!s) throw bad('unknown');
  if (s.type === 'bool') {
    if (typeof value !== 'boolean') throw bad('must be true or false');
    return value;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) throw bad('must be a number');
  if (s.type === 'int' && !Number.isInteger(value)) throw bad('must be a whole number');
  if (value < s.min || value > s.max) throw bad(`must be between ${s.min} and ${s.max}`);
  if (key === 'sponsor_auto_minutes' && value !== 0 && value < 10) throw bad('must be 0 or at least 10');
  return value;
}

let _saved = {};
let _at = 0;

/** Current values: saved ones over the environment defaults. Synchronous, from the last load. */
function current() {
  const out = {};
  for (const [k, s] of Object.entries(SPEC)) out[k] = k in _saved ? _saved[k] : s.def();
  return out;
}

/** Refresh from the database when the cache is stale, then return the current values. */
async function load(force) {
  if (!force && _at && Date.now() - _at < CACHE_MS) return current();
  let rows;
  try {
    rows = (await db.query('SELECT key, value FROM reward_settings')).rows;
  } catch (err) {
    // Before the migration has run there is no table: the environment defaults apply.
    // Any other failure keeps the last known values, and is an error if there are none.
    if (err.code !== '42P01' && !_at) throw err;
    // eslint-disable-next-line no-console
    console.warn(`[settings] could not refresh (${err.code || err.message})`);
    if (err.code === '42P01') { _saved = {}; _at = Date.now(); }
    return current();
  }
  const next = {};
  for (const r of rows) {
    try { next[r.key] = parse(r.key, r.value); } catch (e) {
      // eslint-disable-next-line no-console
      console.warn(`[settings] ignoring saved ${r.key}: ${e.why}`);
    }
  }
  _saved = next;
  _at = Date.now();
  return current();
}

/** Append to the audit log. Pass a client to record inside an open transaction. */
async function audit(client, actor, event, detail) {
  await (client || db).query(
    'INSERT INTO admin_audit (actor, event, detail) VALUES ($1, $2, $3)',
    [actor, event, JSON.stringify(detail || {})]
  );
}

/** Save a set of changes, all or nothing, each with its old and new value in the audit log. */
async function save(changes, actor) {
  const parsed = Object.entries(changes || {}).map(([k, v]) => [k, parse(k, v)]);
  if (!parsed.length) return { changed: [], values: await load(true) };
  const changed = await db.withTransaction(async (client) => {
    // one writer at a time, so every "old value" in the log is the value that was replaced
    await client.query('LOCK TABLE reward_settings IN SHARE ROW EXCLUSIVE MODE');
    const have = new Map((await client.query('SELECT key, value FROM reward_settings')).rows.map((r) => [r.key, r.value]));
    const done = [];
    for (const [key, value] of parsed) {
      const old = have.has(key) ? have.get(key) : SPEC[key].def();
      if (old === value) continue;
      await client.query(
        `INSERT INTO reward_settings (key, value, updated_by) VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [key, JSON.stringify(value), actor]
      );
      await audit(client, actor, 'setting', { key, from: old, to: value });
      done.push(key);
    }
    return done;
  });
  return { changed, values: await load(true) };
}

function describe() {
  return Object.entries(SPEC).map(([key, s]) => ({ key, type: s.type, label: s.label, min: s.min, max: s.max, default: s.def() }));
}

const minRedeemWei = (s) => BigInt(s.drip_min_redeem_luv) * WEI;
const maxShareWei = (s) => BigInt(s.share_max_reward_luv) * WEI;

module.exports = { SPEC, parse, current, load, save, audit, describe, minRedeemWei, maxShareWei };
