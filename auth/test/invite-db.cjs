'use strict';
/*
 * invite-db.cjs — invites, the tally credit and the key handoff against a REAL postgres.
 *
 *   export DATABASE_URL=postgres://…/luvtest   # an EMPTY database: this test TRUNCATEs it
 *   (plus the settings src/config.js requires)   node test/invite-db.cjs
 *
 * The chain read (the distributor's balance) is replaced; every query, lock, constraint and
 * transaction is real. ⚠ It TRUNCATEs `identities` and everything under it. Never point it at production.
 */
const A = '../src/';
const db = require(A + 'db'), drip = require(A + 'actions/drip'), invite = require(A + 'actions/invite'), { config } = require(A + 'config');
const crypto = require('crypto');
let pass = 0, fail = 0;
const ok = (c, name, extra) => { if (c) pass++; else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const BONUS = 50000000000n * 10n ** 18n;
const person = async (key) => { const [p, id] = key.split(':'); await db.query('INSERT INTO identities (provider, provider_user_id, identity_key) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [p, id, key]); return key; };
const banked = async (key) => { const r = await db.query('SELECT banked_wei, share_only FROM drip_state WHERE identity_key = $1', [key]); return r.rows[0] ? BigInt(r.rows[0].banked_wei) : null; };
const quiet = async (fn) => { const l = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = l; } };

(async () => {
  await db.query(require('fs').readFileSync(require('path').resolve(__dirname, '../db/schema.sql'), 'utf8'));
  await db.query('TRUNCATE identities CASCADE');
  await db.query("INSERT INTO identities (provider, provider_user_id, identity_key) VALUES ('github','1','github:1'),('google','2','google:2')");
  await db.query("INSERT INTO wallets (identity_key,address,enc_ciphertext,enc_iv,enc_tag) VALUES ('github:1','0x00000000000000000000000000000000000000A1','ct','iv','tag')");
  await db.query("INSERT INTO drip_state (identity_key, window_ends_at, cap_wei, banked_wei) VALUES ('github:1', now(), 0, 777)");
  let supplyBal = (BONUS * 2n * 1000n).toString();
  drip.payState = async () => ({ known: true, balance: supplyBal });   // the chain read is replaced; everything else is real

  // types through the driver
  const t = await db.query("SELECT 1::int AS i, 12345678901234567890123::numeric AS n, true AS b, now() AS d, $1::text AS s", ['x']);
  ok(t.rows[0].i === 1 && t.rows[0].n === '12345678901234567890123' && t.rows[0].b === true && t.rows[0].d instanceof Date && t.rows[0].s === 'x', 'driver types', t.rows[0]);

  // ── create: three a day ──
  const ann = await person('github:ann');
  const made = []; for (let i = 0; i < 3; i++) made.push(await invite.create(ann));
  ok(made.every((m) => m.ok && invite.CODE_RE.test(m.code)), 'three links made', made.map((m) => m.error));
  ok(made[2].left === 0 && made[0].left === 2, 'left counts down', made.map((m) => m.left));
  const fourth = await invite.create(ann);
  ok(fourth.error === 'no_links_left' && fourth.nextAt > Date.now(), 'the fourth is refused with a time', fourth);
  const L = await invite.list(ann);
  ok(L.left === 0 && L.links.length === 3 && L.joined === 0 && L.earnedWei === '0' && L.supply.invitesLeft === '1000', 'list', L);
  ok(L.links[0].url === 'https://luv.pythai.net/app.html?invite=' + L.links[0].code, 'link url', L.links[0]);
  ok((await invite.create('metamask:0xabc')).error === 'social_only', 'a wallet sign-in cannot make links');
  // yesterday's links do not count
  await db.query("UPDATE invite_links SET created_at = now() - interval '25 hours' WHERE code = $1", [made[0].code]);
  const again = await invite.create(ann); ok(again.ok && again.left === 0, 'a link older than 24 h frees one', again);
  // five clicks at once from someone new: exactly three pass
  const bob = await person('google:bob');
  const burst = await Promise.all([1, 2, 3, 4, 5].map(() => invite.create(bob)));
  ok(burst.filter((b) => b.ok).length === 3 && burst.filter((b) => b.error === 'no_links_left').length === 2, 'five at once: three made', burst.map((b) => b.error || 'ok'));
  ok((await db.query('SELECT count(*)::int AS n FROM invite_links WHERE inviter_key = $1', [bob])).rows[0].n === 3, 'three rows for bob');
  // an inviter who is not in identities is refused by the database
  let fk = null; try { await invite.create('github:ghost'); } catch (e) { fk = e.code; } ok(fk === '23503', 'unknown inviter: foreign key', fk);

  // ── claim ──
  const codes = burst.filter((b) => b.ok).map((b) => b.code);
  const cat = await person('github:cat');
  const c1 = await quiet(() => invite.claim(codes[0], cat));
  ok(c1.ok && c1.bonusWei === BONUS.toString() && c1.inviter === bob, 'claim ok', c1);
  ok(await banked(bob) === BONUS && await banked(cat) === BONUS, 'both tallies credited', [String(await banked(bob)), String(await banked(cat))]);
  ok((await invite.claim(codes[0], await person('github:dan'))).error === 'already_used', 'a link is honoured once');
  ok((await invite.claim(codes[1], cat)).error === 'already_invited', 'a participant is invited once');
  ok((await invite.claim(codes[1], bob)).error === 'own_link', 'nobody invites themselves');
  ok((await invite.claim('AAAAAAAAAAAAAAAA', 'github:dan')).error === 'unknown_code', 'unknown code');
  ok((await invite.claim("x'; DROP TABLE invite_links;--", 'github:dan')).error === 'unknown_code', 'a code that is not a code');
  ok(await banked('github:dan') === null && await banked(bob) === BONUS, 'refusals credit nothing');
  // a wallet newcomer
  const w = await person('metamask:0x00000000000000000000000000000000000000b2');
  const cw = await quiet(() => invite.claim(codes[1], w));
  ok(cw.ok && await banked(w) === BONUS && await banked(bob) === BONUS * 2n, 'a wallet newcomer is honoured', cw);
  ok((await db.query('SELECT share_only FROM drip_state WHERE identity_key = $1', [w])).rows[0].share_only === true, 'the wallet tally holds and never drips');
  config.inviteWalletSignups = false;
  ok((await invite.claim(codes[2], await person('metamask:0x00000000000000000000000000000000000000b3'))).error === 'not_social', 'wallet invites off: refused');
  config.inviteWalletSignups = true;
  // a tally that already holds LUV is added to, not replaced (github:1 came from the old schema with 777)
  const one = (await invite.create('github:1')).code; const eve = await person('github:eve'); await quiet(() => invite.claim(one, eve));
  ok(await banked('github:1') === BONUS + 777n, 'an existing tally is added to', String(await banked('github:1')));
  // two newcomers race for one link: exactly one wins, and the inviter is paid once
  const before = await banked(bob), f = await person('github:fay'), g = await person('github:gus');
  const race = await quiet(() => Promise.all([invite.claim(codes[2], f), invite.claim(codes[2], g)]));
  ok(race.filter((r) => r.ok).length === 1 && race.filter((r) => r.error === 'already_used').length === 1, 'two race for one link', race);
  ok(await banked(bob) === before + BONUS && ((await banked(f)) === null) !== ((await banked(g)) === null), 'the race pays once');
  // one newcomer races two links: paid once, never twice
  const hal = await person('github:hal'), two = [(await invite.create('github:eve')).code, (await invite.create('github:eve')).code];
  const race2 = await quiet(() => Promise.allSettled([invite.claim(two[0], hal), invite.claim(two[1], hal)]));
  const wins = race2.filter((r) => r.status === 'fulfilled' && r.value.ok).length;
  const outcomes = race2.map((r) => r.status === 'fulfilled' ? (r.value.error || 'ok') : 'threw ' + r.reason.code).sort();
  ok(wins === 1 && await banked(hal) === BONUS && await banked('github:eve') === BONUS * 2n, 'one newcomer, two links at once: paid once', outcomes);
  ok(outcomes[0] === 'already_invited' && outcomes[1] === 'ok', 'and the loser is told already_invited, not thrown at', outcomes);
  // a newcomer who is not in identities: nothing is half-paid
  const three = (await invite.create('github:eve')).code, eveBefore = await banked('github:eve');
  let threw = null; try { await quiet(() => invite.claim(three, 'github:nobody')); } catch (e) { threw = e.code; }
  ok(threw === '23503' && await banked('github:eve') === eveBefore && (await db.query('SELECT used_by FROM invite_links WHERE code = $1', [three])).rows[0].used_by === null, 'a failed claim rolls back whole', threw);
  // the books: every bonus credited is on a used link, twice
  const sumLinks = BigInt((await db.query('SELECT coalesce(sum(bonus_wei),0) AS s FROM invite_links WHERE used_by IS NOT NULL')).rows[0].s);
  const sumTally = BigInt((await db.query('SELECT coalesce(sum(banked_wei),0) AS s FROM drip_state')).rows[0].s);
  ok(sumTally === sumLinks * 2n + 777n, 'the tallies equal twice the bonuses on used links', [String(sumTally), String(sumLinks)]);

  // ── while supplies last ──
  supplyBal = (BONUS * 2n - 1n).toString();
  const end1 = await invite.create(await person('github:ian')); ok(end1.error === 'supplies_ended' && end1.supply.invitesLeft === '0', 'no link when the contract cannot pay one', end1);
  ok((await invite.claim(codes[2], 'github:ian')).error === 'supplies_ended', 'no claim either');
  drip.payState = async () => { throw new Error('rpc down'); };
  ok((await invite.list('github:ian')).supply.known === false, 'chain unreadable: said so');

  // ── the key handoff: the statements of POST /auth/wallet/relinquish, as written there ──
  const key = 'github:1', addr = '0x00000000000000000000000000000000000000A1';
  await db.query("UPDATE wallets SET enc_ciphertext = 'SECRET-CIPHERTEXT', enc_iv = 'IV', enc_tag = 'TAG' WHERE identity_key = $1", [key]);
  await db.query("INSERT INTO wallets (identity_key,address,enc_ciphertext,enc_iv,enc_tag) VALUES ('google:2','0x00000000000000000000000000000000000000A2','KEEP','KEEP','KEEP')");
  for (let i = 0; i < 7; i++) await db.query(`UPDATE wallets SET enc_ciphertext = $2, enc_iv = $3, enc_tag = $4 WHERE identity_key = $1 AND custody <> 'participant'`, [key, crypto.randomBytes(48).toString('base64'), crypto.randomBytes(12).toString('base64'), crypto.randomBytes(16).toString('base64')]);
  const fin = await db.query(`UPDATE wallets SET enc_ciphertext = '', enc_iv = '', enc_tag = '', custody = 'participant', relinquished_at = now() WHERE identity_key = $1 AND custody <> 'participant'`, [key]);
  let rewritten = false, checkpoint = false;
  try { await db.query('VACUUM FULL wallets'); rewritten = true; } catch (e) {}
  try { await db.query('CHECKPOINT'); checkpoint = true; } catch (e) {}
  const w1 = (await db.query('SELECT * FROM wallets WHERE identity_key = $1', [key])).rows[0], w2 = (await db.query("SELECT * FROM wallets WHERE identity_key = 'google:2'")).rows[0];
  ok(fin.rowCount === 1 && w1.enc_ciphertext === '' && w1.enc_iv === '' && w1.enc_tag === '' && w1.custody === 'participant' && w1.relinquished_at instanceof Date && w1.address === addr, 'handoff blanks one wallet and keeps its address', w1);
  ok(w2.enc_ciphertext === 'KEEP' && w2.custody === 'platform', 'another wallet is untouched', w2);
  ok(rewritten && checkpoint, 'the table is rewritten and checkpointed', [rewritten, checkpoint]);
  const twice = await db.query(`UPDATE wallets SET enc_ciphertext = 'x' WHERE identity_key = $1 AND custody <> 'participant'`, [key]);
  ok(twice.rowCount === 0, 'a second handoff touches nothing');

  console.log(`${pass} passed, ${fail} failed`);
  await db.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
