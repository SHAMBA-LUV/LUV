'use strict';

/*
 * actions/invite.js — INVITES: a few links a day, and a bonus for both sides.
 *
 * THE RULE (operator, 2026-12-24):
 *   A signed-in participant can make 3 invite links a day. When a NEW participant signs in for
 *   the first time through one, 50,000,000,000 LUV joins BOTH tallies: the inviter's and the
 *   newcomer's. Fifty billion is the 5% market fee on a trillion LUV, so the bonus pays that fee
 *   back to each side of a first trillion.
 *
 * WHEN IT ENDS: while supplies last. The supply is the LUV held by the distributor contract,
 *   read from the chain and shown on the dashboard; when it cannot pay one more invite, no new
 *   link is made and no bonus is credited.
 *
 * WHAT COUNTS
 *   - Only a social sign-in can MAKE links, so links are bounded at 3 a day per person.
 *   - The newcomer may sign in with Google or GitHub, or (operator, 2026-12-24) with a wallet
 *     alone, no email: MetaMask or any equivalent. A wallet newcomer receives the bonus in a
 *     tally that holds it and never drips; the daily LUVdrip itself stays one per social sign-in.
 *     KNOWN COST: wallets are free to make, so one person can invite their own wallets. The
 *     exposure is bounded at perDay x 2 x bonus per social account per day (300 billion LUV at
 *     the defaults) and by the distributor's on-chain budget. INVITE_WALLET_SIGNUPS=false closes it.
 *   - A link is honoured once. A participant is invited once, ever. Nobody invites themselves.
 *   - The bonus is credited to the drip tally (drip.creditIn), so it is delivered by the same
 *     redemption as everything else and is bounded by the same on-chain budget.
 *
 * Whole-wei integers throughout; the day is the trailing 24 hours, so there is no midnight to game.
 */

const crypto = require('crypto');
const { config } = require('../config');
const db = require('../db');
const drip = require('./drip');

const DAY_MS = 86_400_000;
const CODE_RE = /^[A-Za-z0-9_-]{12,32}$/;

/** The bonus each side receives, in wei. */
function bonusWei() { return BigInt(config.inviteBonusLuv) * 10n ** 18n; }
function perDay() { return Math.max(0, Math.floor(Number(config.inviteLinksPerDay) || 0)); }

/** How many more links may be made, given the creation times (ms) of the links already made. Pure. */
function linksLeft(createdAtMs, nowMs, limit) {
  const since = nowMs - DAY_MS;
  const used = createdAtMs.filter((t) => t > since && t <= nowMs).length;
  return Math.max(0, limit - used);
}

/** When the next link opens (ms), or 0 if one is available now. Pure. */
function nextLinkAt(createdAtMs, nowMs, limit) {
  if (limit <= 0) return 0;
  const recent = createdAtMs.filter((t) => t > nowMs - DAY_MS && t <= nowMs).sort((a, b) => a - b);
  if (recent.length < limit) return 0;
  return recent[recent.length - limit] + DAY_MS;
}

/** May this code be honoured for this newcomer? Pure: the whole decision in one place. */
function claimDecision(link, newcomerKey, walletInvites) {
  if (!link) return 'unknown_code';
  if (link.used_by) return 'already_used';
  if (link.inviter_key === newcomerKey) return 'own_link';
  // the INVITER is always a social sign-in (that is what bounds links to 3 a day per person);
  // the newcomer may arrive with a wallet alone when wallet invites are on
  if (!drip.isSocial(link.inviter_key)) return 'not_social';
  if (!drip.isSocial(newcomerKey) && !walletInvites) return 'not_social';
  return 'ok';
}

/**
 * WHILE SUPPLIES LAST. Invites end when the distributor contract can no longer pay one: the
 * supply is the LUV it holds, read from the chain. Pure: `balanceWei` is null when the chain
 * could not be read, and then nothing is claimed either way.
 */
function supplyState(balanceWei, bonus) {
  if (balanceWei === null || balanceWei === undefined) return { known: false, open: true, remainingWei: null, invitesLeft: null };
  const pair = bonus * 2n;
  const left = pair > 0n ? balanceWei / pair : 0n;
  return { known: true, open: pair > 0n && left > 0n, remainingWei: balanceWei.toString(), invitesLeft: left.toString() };
}
async function supply() {
  let balance = null;
  try { const pay = await drip.payState(); if (pay && pay.known) balance = BigInt(pay.balance); } catch (e) { balance = null; }
  return supplyState(balance, bonusWei());
}

function newCode() { return crypto.randomBytes(12).toString('base64url'); }
function linkUrl(code) { return `${config.publicBaseUrl || 'https://luv.pythai.net'}/app.html?invite=${code}`; }

function shape(rows, nowMs) {
  const limit = perDay();
  const times = rows.map((r) => new Date(r.created_at).getTime());
  const joined = rows.filter((r) => r.used_by).length;
  return {
    perDay: limit,
    left: linksLeft(times, nowMs, limit),
    nextAt: nextLinkAt(times, nowMs, limit),
    bonusWei: bonusWei().toString(),
    joined,
    earnedWei: rows.reduce((sum, r) => sum + (r.used_by && r.bonus_wei ? BigInt(r.bonus_wei) : 0n), 0n).toString(),
    links: rows.slice(0, 12).map((r) => ({
      code: r.code, url: linkUrl(r.code), createdAt: new Date(r.created_at).getTime(),
      used: !!r.used_by, usedAt: r.used_at ? new Date(r.used_at).getTime() : null,
    })),
  };
}

async function rowsFor(q, identityKey) {
  const r = await q.query(
    'SELECT code, created_at, used_by, used_at, bonus_wei FROM invite_links WHERE inviter_key = $1 ORDER BY created_at DESC LIMIT 200',
    [identityKey]
  );
  return r.rows;
}

/** The participant's invites: how many are left today, and what the past ones earned. */
async function list(identityKey) {
  if (!drip.isSocial(identityKey)) return { error: 'social_only' };
  return { ...shape(await rowsFor(db, identityKey), Date.now()), supply: await supply() };
}

/** Make one invite link, if today's allowance has room. */
async function create(identityKey) {
  if (!drip.isSocial(identityKey)) return { error: 'social_only' };
  const sup = await supply();
  if (!sup.open) return { error: 'supplies_ended', supply: sup };
  return db.withTransaction(async (client) => {
    // one participant, one decision at a time: two quick clicks cannot both pass the count
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`invite:${identityKey}`]);
    const nowMs = Date.now();
    const rows = await rowsFor(client, identityKey);
    const times = rows.map((r) => new Date(r.created_at).getTime());
    if (linksLeft(times, nowMs, perDay()) <= 0) {
      return { error: 'no_links_left', nextAt: nextLinkAt(times, nowMs, perDay()) };
    }
    const code = newCode();
    await client.query('INSERT INTO invite_links (code, inviter_key) VALUES ($1, $2)', [code, identityKey]);
    const after = shape(await rowsFor(client, identityKey), nowMs);
    return { ok: true, code, url: linkUrl(code), ...after, supply: sup };
  });
}

/**
 * Honour an invite for a participant who has just signed in for the first time. The caller
 * establishes "first time"; this guards everything else and credits both tallies in one
 * transaction, so a bonus is never paid to one side only.
 */
async function claim(code, newcomerKey) {
  if (typeof code !== 'string' || !CODE_RE.test(code)) return { error: 'unknown_code' };
  const wei = bonusWei();
  if (!(await supply()).open) return { error: 'supplies_ended' };
  try { return await claimIn(code, newcomerKey, wei); }
  catch (err) {
    // two links claimed at once by one newcomer: the database lets one through (UNIQUE used_by) and
    // the other is rolled back whole. Say what happened instead of throwing.
    if (err && err.code === '23505') return { error: 'already_invited' };
    throw err;
  }
}
function claimIn(code, newcomerKey, wei) {
  return db.withTransaction(async (client) => {
    const r = await client.query('SELECT code, inviter_key, used_by FROM invite_links WHERE code = $1 FOR UPDATE', [code]);
    const verdict = claimDecision(r.rows[0], newcomerKey, config.inviteWalletSignups);
    if (verdict !== 'ok') return { error: verdict };
    const invited = await client.query('SELECT 1 FROM invite_links WHERE used_by = $1', [newcomerKey]);
    if (invited.rowCount > 0) return { error: 'already_invited' };
    await client.query(
      'UPDATE invite_links SET used_by = $2, used_at = now(), bonus_wei = $3::numeric WHERE code = $1',
      [code, newcomerKey, wei.toString()]
    );
    if (wei > 0n) {
      await drip.creditIn(client, r.rows[0].inviter_key, wei);
      await drip.creditIn(client, newcomerKey, wei);
    }
    // eslint-disable-next-line no-console
    console.log(`[invite] ${code} honoured: ${wei} wei to each of ${r.rows[0].inviter_key} and ${newcomerKey}`);
    return { ok: true, bonusWei: wei.toString(), inviter: r.rows[0].inviter_key };
  });
}

module.exports = { list, create, claim, bonusWei, perDay, linksLeft, nextLinkAt, claimDecision, supplyState, CODE_RE };
