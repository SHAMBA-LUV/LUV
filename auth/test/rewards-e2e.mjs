/*
 * rewards-e2e.mjs — settings, admin access, shares and delivery, against a real postgres, a real
 * chain and the real HTTP server.
 *
 * PREREQUISITES (throwaway, local):
 *   anvil --port 18546 --chain-id 31337 --prune-history --silent &
 *   DATABASE_URL=postgres://…/luvadmin   an EMPTY database — this test TRUNCATEs it
 *   REWARD_TOKEN_ARTIFACT=…/RewardToken.json   (forge build output)
 *   node test/rewards-e2e.mjs
 *
 * ⚠ It TRUNCATEs `identities`. It refuses to run unless the database name is luvadmin.
 */
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);

const RPC = process.env.RPC_URL || 'http://127.0.0.1:18546';
const PORT = Number(process.env.PORT || 18791);
const ORIGIN = `http://localhost:${PORT}`;
if (!/\/luvadmin(\?|$)/.test(process.env.DATABASE_URL || '')) throw new Error('DATABASE_URL must name a throwaway database called luvadmin');

const ethers = require('../src/ethers.js');
const PK = [ // anvil's published development keys
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a',
  '0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
];
const provider = new ethers.JsonRpcProvider(RPC, 31337, { cacheTimeout: -1, pollingInterval: 100 });
const owner = new ethers.NonceManager(new ethers.Wallet(PK[0], provider));
const ownerWallet = new ethers.Wallet(PK[0]);
const signerPk = PK[2]; const relayerPk = PK[3];

const LUV = 10n ** 18n; const M = 1_000_000n * LUV;
const artifact = JSON.parse(fs.readFileSync(new URL('../../deploy/IncentiveDistributor.json', import.meta.url)));
const tokenArt = JSON.parse(fs.readFileSync(process.env.REWARD_TOKEN_ARTIFACT));
const token = await new ethers.ContractFactory(['constructor(uint256)', 'function transfer(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)'], tokenArt.bytecode.object, owner).deploy(10n ** 15n);
await token.waitForDeployment();
const dist = await new ethers.ContractFactory(artifact.abi, artifact.bytecode, owner).deploy(await token.getAddress(), new ethers.Wallet(signerPk).address);
await dist.waitForDeployment();
const DIST = await dist.getAddress(); const TOKEN = await token.getAddress();
const send = async (p) => (await p).wait();

Object.assign(process.env, {
  NODE_ENV: 'test', PORT: String(PORT), PUBLIC_BASE_URL: ORIGIN, JWT_SECRET: 'x'.repeat(32), SESSION_SECRET: 'y'.repeat(32),
  IP_SALT: 'z'.repeat(32), RPC_URL: RPC, CHAIN_ID: '31337', LUV_TOKEN_ADDRESS: TOKEN,
  AIRDROP_CONTRACT_ADDRESS: '0x0000000000000000000000000000000000000001', WALLET_ENCRYPTION_KEY: 'a'.repeat(64),
  GESTURE_MODE: 'voucher', AIRDROP_CLOSED: 'true', INCENTIVE_DISTRIBUTOR_ADDRESS: DIST,
  VOUCHER_SIGNER_PRIVATE_KEY: signerPk, RELAYER_PRIVATE_KEY: relayerPk,
});
for (const k of ['DRIP_SEASON_END', 'DRIP_SPONSOR', 'SPONSOR_MAX_GWEI', 'ACTIONS_AUTO_APPROVE']) delete process.env[k];

const db = require('../src/db.js');
const settings = require('../src/settings.js');
const drip = require('../src/actions/drip.js');
const actions = require('../src/actions/index.js');
const { upsertIdentity } = require('../src/auth/identity.js');
const { issueToken } = require('../src/auth/session.js');
const { createApp } = require('../src/server.js');

let failures = 0; let checks = 0;
const ok = (c, m) => { checks++; if (!c) failures++; console.log(`${c ? 'ok  -' : 'FAIL:'} ${m}`); };
const rejects = async (fn, m) => { let threw = false; try { await fn(); } catch (e) { threw = true; } ok(threw, m); };

const schema = fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8');
await db.query(schema); await db.query(schema); // applying it twice must be harmless
await db.query('TRUNCATE identities CASCADE'); await db.query('TRUNCATE reward_settings, admin_audit RESTART IDENTITY');
await settings.load(true);
const server = await new Promise((r) => { const s = createApp().listen(PORT, () => r(s)); });

const http = async (method, path, { body, cookie, origin = ORIGIN, type = 'application/json' } = {}) => {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  if (method === 'POST' && type) headers['content-type'] = type;
  const r = await fetch(ORIGIN + path, { method, headers, body: method === 'POST' ? JSON.stringify(body || {}) : undefined });
  const set = r.headers.getSetCookie();
  return { status: r.status, body: await r.json().catch(() => ({})), set };
};
const person = async (id, provider_ = 'github', email = null) => {
  await upsertIdentity({ provider: provider_, providerUserId: id, email });
  const key = `${provider_}:${id}`;
  const w = ethers.Wallet.createRandom();
  if (provider_ !== 'metamask') await db.query("INSERT INTO wallets (identity_key,address,enc_ciphertext,enc_iv,enc_tag) VALUES ($1,$2,'x','x','x') ON CONFLICT DO NOTHING", [key, w.address]);
  return { key, address: w.address, cookie: `shambaluv_session=${issueToken({ identityKey: key, provider: provider_ })}` };
};
const day = (key) => db.query("UPDATE drip_state SET window_started_at=window_started_at-interval '1 day', window_ends_at=window_ends_at-interval '1 day' WHERE identity_key=$1", [key]);
const share = (p, url, action = 'tweet') => actions.submitAction(p.key, action, url);
const banked = async (key) => BigInt((await db.query('SELECT banked_wei::text b FROM drip_state WHERE identity_key=$1', [key])).rows[0]?.b || 0);
const uncool = () => db.query("UPDATE action_submissions SET created_at = created_at - interval '9 hours'");

// ── 1. no season by default ─────────────────────────────────────────────────
console.log('\n— ongoing drip');
const ann = await person('ann');
let s = await drip.status(ann.key);
ok(s.eligible && s.flowing && s.dailyLuv === '1000000', 'a sign-in today starts a million, with no season configured');
ok(s.seasonEndsAt === null && s.seasonOver === false, 'the drip reports no end date');
ok(s.redeemState === 'below_minimum', 'under a day of drip reads "below_minimum"');
await settings.save({ drip_season_end: Math.floor(Date.now() / 1000) - 5 }, 'test');
await day(ann.key);
const over = await drip.armOnLogin(ann.key);
s = await drip.status(ann.key);
ok(over.seasonOver === true && BigInt(s.accrued) === M, 'after a set end date nothing new starts and the tally stays');
await settings.save({ drip_season_end: 0 }, 'test');
ok((await drip.armOnLogin(ann.key)).armed === true, 'clearing the end date starts the drip again, without a restart');
await settings.save({ drip_enabled: false }, 'test');
ok((await drip.collect(ann.key)).error === 'drip_paused' && (await drip.status(ann.key)).paused, 'pausing the drip applies at once');
await settings.save({ drip_enabled: true }, 'test');

// ── 2. settings validation ──────────────────────────────────────────────────
console.log('\n— settings');
await rejects(() => settings.save({ nope: 1 }, 't'), 'an unknown setting is refused');
await rejects(() => settings.save({ constructor: true }, 't'), 'a prototype name is refused');
await rejects(() => settings.save({ drip_enabled: 'yes' }, 't'), 'a wrong type is refused');
await rejects(() => settings.save({ sponsor_max_gwei: 9999 }, 't'), 'an out-of-range value is refused');
await rejects(() => settings.save({ sponsor_max_gwei: 5, drip_min_redeem_luv: 0 }, 't'), 'one bad value refuses the whole set');
ok(settings.current().sponsor_max_gwei === 10, 'and nothing from that set was saved');
ok((await settings.save({ sponsor_enabled: true }, 't')).changed.length === 0, 'saving the same value changes nothing');

// ── 3. admin access ─────────────────────────────────────────────────────────
console.log('\n— admin access');
const A = '/airdrop/admin';
for (const p of ['overview', 'settings', 'shares', 'delivery', 'history', 'session']) ok((await http('GET', `${A}/${p}`)).status === 401, `GET ${p} needs an admin session`);
for (const p of ['settings', 'shares/approve', 'shares/reject', 'sponsor', 'reconcile', 'transactions']) ok((await http('POST', `${A}/${p}`)).status === 401, `POST ${p} needs an admin session`);
ok((await http('GET', `${A}/overview`, { cookie: ann.cookie })).status === 401, 'a participant session is not an admin session');
ok((await http('GET', `${A}/overview`, { cookie: ann.cookie.replace('session', 'admin') })).status === 401, 'nor when renamed to the admin cookie');
const stranger = ethers.Wallet.createRandom();
ok((await http('POST', `${A}/challenge`, { body: { address: stranger.address } })).status === 403, 'another wallet gets no challenge');
ok((await http('POST', `${A}/challenge`, { body: { address: ownerWallet.address }, origin: 'https://evil.example' })).status === 403, 'another site cannot ask');
ok((await http('POST', `${A}/challenge`, { body: { address: ownerWallet.address }, origin: null })).status === 403, 'a request with no origin is refused');
let ch = (await http('POST', `${A}/challenge`, { body: { address: ownerWallet.address } })).body;
ok(/rewards admin/.test(ch.message) && ch.message.includes(ORIGIN) && ch.message.includes(DIST), 'the message names its purpose, the site and the contract');
ok((await http('POST', `${A}/verify`, { body: { nonce: ch.nonce, signature: await stranger.signMessage(ch.message) } })).status === 401, 'a stranger’s signature is refused');
ok((await http('POST', `${A}/verify`, { body: { nonce: ch.nonce, signature: await ownerWallet.signMessage(ch.message) } })).status === 400, 'a used challenge cannot be tried again');
ch = (await http('POST', `${A}/challenge`, { body: { address: ownerWallet.address } })).body;
const sig = await ownerWallet.signMessage(ch.message);
const signed = await http('POST', `${A}/verify`, { body: { nonce: ch.nonce, signature: sig } });
const raw = signed.set.find((c) => c.startsWith('shambaluv_admin='));
ok(signed.status === 200 && /HttpOnly/i.test(raw) && /SameSite=Strict/i.test(raw) && /Path=\/airdrop\/admin/i.test(raw), 'the owner signs in and gets a strict, http-only, admin-path cookie');
ok((await http('POST', `${A}/verify`, { body: { nonce: ch.nonce, signature: sig } })).status === 400, 'a successful challenge cannot be replayed');
const cookie = raw.split(';')[0];
const admin = (m, p, body, more) => http(m, `${A}/${p}`, { body, cookie, ...more });
ok((await admin('GET', 'overview')).status === 200, 'the overview opens');
ok((await admin('POST', 'settings', { changes: { sponsor_max_gwei: 3 } }, { origin: 'https://evil.example' })).status === 403, 'a signed-in write from another site is refused');
ok((await admin('POST', 'settings', { changes: { sponsor_max_gwei: 3 } }, { type: 'text/plain' })).status === 415, 'a form-style write is refused');
const saved = await admin('POST', 'settings', { changes: { sponsor_max_gwei: 50 } });
ok(saved.status === 200 && saved.body.values.sponsor_max_gwei === 50, 'a setting is saved');
const hist = (await admin('GET', 'history')).body.entries;
ok(hist[0].event === 'setting' && hist[0].actor === ownerWallet.address && hist[0].detail.from === 10 && hist[0].detail.to === 50, 'the audit log has who, old value and new value');
ok((await admin('POST', 'settings', { changes: { sponsor_max_gwei: -1 } })).body.key === 'sponsor_max_gwei', 'a refused setting names itself');

// ── 4. shares join the tally, once ──────────────────────────────────────────
console.log('\n— shares');
const bob = await person('bob');
ok((await http('GET', '/airdrop/actions')).body.actions.find((a) => a.name === 'tweet').held === true, 'the 500-billion seed reward is flagged as held');
let r = await share(bob, 'https://x.com/bob/status/111');
ok(!!r.submission, 'a share is recorded');
const id1 = r.submission.id;
ok((await actions.approveSubmission(id1, 't')).error === 'reward_over_max', 'approving at the seed reward is refused');
ok((await banked(bob.key)) < LUV, 'and nothing was credited');
await send(dist.setAction('tweet', TOKEN, M, 3, 28800, false, true));
const results = await Promise.all(Array.from({ length: 8 }, () => actions.approveSubmission(id1, 't')));
ok(results.filter((x) => x.ok).length === 1, 'eight approvals at once credit exactly one');
const b1 = await banked(bob.key);
ok(b1 >= M && b1 < M + 1000n * LUV, 'the tally grew by one million, once');
ok((await actions.rejectSubmission(id1, 'late', 't')).error === 'already_final', 'a credited share cannot be rejected');
for (const u of ['https://twitter.com/bob/status/111?s=20', 'https://mobile.x.com/other/status/111/', 'https://www.x.com/bob/status/111/photo/1']) ok((await share(bob, u)).error === 'already_submitted', `the same post is recognised as ${u}`);
ok((await share(bob, 'https://x.com/bob/status/111', 'post')).error === 'already_submitted', 'and under another action');
ok((await share(bob, 'https://x.com/bob/status/112')).error === 'cooldown', 'the cooldown is enforced here');
const burst = await (async () => { await uncool(); return Promise.all([113, 114, 115].map((n) => share(bob, `https://x.com/bob/status/${n}`))); })();
ok(burst.filter((x) => x.submission).length === 1, 'parallel submissions cannot slip past the cooldown');
const cat = await person('cat');
const copy = await share(cat, 'https://x.com/bob/status/111');
const row = (await actions.listSubmissions(['queued'])).find((x) => x.id === copy.submission.id);
ok(row.shared_by === 1, 'the review queue shows someone else sent the same post');
ok((await actions.approveSubmission(copy.submission.id, 't')).error === 'post_already_credited', 'one post is credited to one participant');
await db.query("UPDATE action_submissions SET created_at = date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' WHERE identity_key=$1", [cat.key]);
await send(dist.setAction('tweet', TOKEN, M, 1, 0, false, true));
await actions.registry(true);
ok((await share(cat, 'https://x.com/cat/status/9')).error === 'daily_limit', 'the daily limit is enforced here');
await send(dist.setAction('tweet', TOKEN, M, 3, 0, false, true));
await actions.registry(true);
const rej = await admin('POST', 'shares/reject', { ids: [copy.submission.id], note: 'not your post' });
ok(rej.body.results[0].ok && (await actions.mySubmissions(cat.key))[0].error === 'not your post', 'rejecting from the admin page shows the reason to the participant');

const wal = await person(ethers.Wallet.createRandom().address.toLowerCase(), 'metamask');
const ws = await share(wal, 'https://x.com/wal/status/1');
const viaHttp = await admin('POST', 'shares/approve', { ids: [ws.submission.id] });
ok(viaHttp.body.results[0].ok, 'a wallet sign-in can earn from a share, approved over HTTP');
s = await drip.status(wal.key);
ok(s.drips === false && BigInt(s.accrued) === M && s.redeemState === 'unfunded', 'its tally holds the share and does not drip');
ok((await drip.collect(wal.key)).error === 'no_drip', 'it cannot use COLLECT to start a drip');
await upsertIdentity({ provider: 'metamask', providerUserId: wal.key.split(':')[1] });
ok((await drip.status(wal.key)).drips === false, 'nor by signing in again');
await person('tw1', 'google', 'same@example.com'); const tw2 = await person('tw2', 'github', 'SAME@example.com');
const ts = await share(tw2, 'https://x.com/tw/status/5'); await actions.approveSubmission(ts.submission.id, 't');
ok((await drip.armOnLogin(tw2.key)).duplicate === true, 'a second account on a mailbox cannot turn share credit into a second drip');
const dan = await person('dan'); await db.query('DELETE FROM drip_state WHERE identity_key=$1', [dan.key]);
const ds = await share(dan, 'https://x.com/dan/status/6'); await actions.approveSubmission(ds.submission.id, 't');
ok((await drip.armOnLogin(dan.key)).armed && (await drip.status(dan.key)).drips, 'a social account with only share credit starts its drip at sign-in');

await settings.save({ share_auto_approve: true }, 't');
const eve = await person('eve'); const es = await share(eve, 'https://x.com/eve/status/7');
await Promise.all([actions.payoutSweep(), actions.payoutSweep()]);
ok(es.submission.status === 'approved' && (await actions.mySubmissions(eve.key))[0].status === 'credited' && (await banked(eve.key)) >= M, 'with auto-approve on, the sweep credits it once');
await settings.save({ share_auto_approve: false }, 't');

// ── 5. delivery ─────────────────────────────────────────────────────────────
console.log('\n— delivery');
const freshPay = () => new Promise((res) => setTimeout(res, 0)).then(() => { const real = Date.now; Date.now = () => real() + 21_000; return drip.payState().finally(() => { Date.now = real; }); });
ok((await drip.issueVoucher(bob.key, { payer: 'self' })).error === 'unfunded', 'an empty pool gives out no voucher');
await send(token.transfer(DIST, 3n * M)); await freshPay();
ok((await drip.status(bob.key)).redeemState === 'ready', 'a funded pool reads "ready"');
let gas = (await http('GET', '/airdrop/gas')).body;
ok(gas.sponsorActive === true, 'the page is told sponsoring is available');
await settings.save({ sponsor_enabled: false }, 't');
ok((await http('POST', '/airdrop/redeem', { cookie: bob.cookie })).body.error === 'sponsor_off', 'turning sponsoring off stops the sponsored redeem');
await settings.save({ sponsor_enabled: true }, 't');

// a voucher already in the participant's hands is never released early
const mine = await drip.issueVoucher(bob.key, { payer: 'self' });
await send(dist.setPaused(true));
const failed = await drip.sponsorOne(bob.key);
ok(failed.error === 'redeem_not_open' && BigInt((await drip.status(bob.key)).heldWei) === BigInt(mine.amount), 'a refused sponsored send keeps LUV held while the participant has the voucher');
await send(dist.setPaused(false)); await freshPay();
await send(new ethers.Wallet(PK[1], provider).sendTransaction({ to: mine.to, data: mine.data }));
ok((await token.balanceOf(bob.address)) === BigInt(mine.amount), 'the participant redeems it');
await drip.reconcile(); await freshPay();
s = await drip.status(bob.key);
ok(BigInt(s.heldWei) === 0n && BigInt(s.redeemedWei) === BigInt(mine.amount), 'and the ledger agrees: paid once');

// a voucher nobody saw goes straight back
await send(dist.setSigner(stranger.address));
ok((await drip.issueVoucher(eve.key, { payer: 'sponsor' })).error === undefined, 'a cached pool state still issues');
const back = await drip.sponsorOne(eve.key);
ok(!!back.error && BigInt((await drip.status(eve.key)).heldWei) === 0n, 'a refused voucher nobody has seen returns to the tally');
await send(dist.setSigner(new ethers.Wallet(signerPk).address)); await freshPay();

// a pool that covers only some of the batch still pays those it can
await day(ann.key);
const left = await token.balanceOf(DIST);
const out = (await admin('POST', 'sponsor', { everyone: true })).body;
ok(out.ok && out.sponsored >= 1, `a sponsored pass over HTTP paid ${out.sponsored} from a pool that could not cover everyone`);
ok((await token.balanceOf(DIST)) < left, 'and the pool paid for it');
ok((await admin('POST', 'sponsor', { identityKeys: [] })).status === 400, 'an empty selection is not "everyone"');
const pend = (await db.query("SELECT COUNT(*)::int n FROM drip_redemptions WHERE status='pending'")).rows[0].n;
ok(pend === 0, 'no voucher was left holding anyone’s LUV');
const sum = (await db.query("SELECT COALESCE(SUM(amount_wei),0)::text t FROM drip_redemptions WHERE status='paid'")).rows[0].t;
ok(3n * M - (await token.balanceOf(DIST)) === BigInt(sum), 'the ledger’s paid total equals what left the pool, to the wei');

// a participant who binds their own wallet keeps their drip
await send(token.transfer(DIST, 100n * M)); await freshPay();
const newAddr = ethers.Wallet.createRandom().address;
await db.query('UPDATE wallets SET address=$2 WHERE identity_key=$1', [dan.key, newAddr]);
const moved = await drip.sponsorOne(dan.key);
ok(moved.ok && (await token.balanceOf(newAddr)) >= M, 'after binding their own wallet, a participant’s redeem lands there');

// ten tasks at a tenth of a trillion make exactly one trillion, whatever the mix
const TENTH = 10n ** 29n;
for (const n of ['tweet', 'post']) await send(dist.setAction(n, TOKEN, TENTH, 10, 0, false, true));
await actions.registry(true);
const fay = await person('fay'); const fayBefore = BigInt((await drip.status(fay.key)).accrued); const ten = [];
for (let i = 0; i < 10; i++) ten.push(await share(fay, i < 6 ? `https://x.com/fay/status/90${i}` : `https://blog.example.com/fay/${i}`, i < 6 ? 'tweet' : 'post'));
ok(ten.every((x) => x.submission), 'ten shares in a day are accepted across two awards');
ok((await share(fay, 'https://blog.example.com/fay/eleven', 'post')).error === 'daily_total', 'the eleventh is refused');
for (const x of ten) await actions.approveSubmission(x.submission.id, 't');
const fayGain = BigInt((await drip.status(fay.key)).accrued) - fayBefore;
ok(fayGain >= 10n ** 30n && fayGain < 10n ** 30n + M, 'and the ten add up to one trillion LUV');
const pair = ethers.Wallet.createRandom().address; const gus = await person('gus'); const gusMm = await person(pair.toLowerCase(), 'metamask');
await db.query('UPDATE wallets SET address=$2 WHERE identity_key=$1', [gus.key, pair]);
const both = [];
for (let i = 0; i < 12; i++) both.push(share(i % 2 ? gus : gusMm, `https://blog.example.com/gus/${i}`, 'post'));
const got = await Promise.all(both);
ok(got.filter((x) => x.submission).length === 10 && got.filter((x) => x.error === 'daily_total').length === 2, 'two sign-ins on one wallet share one trillion a day, even at the same moment');
await settings.save({ share_daily_total: 0 }, 't');
ok((await share(fay, 'https://blog.example.com/fay/eleven', 'post')).submission, 'with no combined limit, only each award’s own limit applies');

// ── 6. the rest of the surface ──────────────────────────────────────────────
console.log('\n— surface');
const tx = await send(dist.setMaxRewardPerTx(10n ** 31n));
ok((await admin('POST', 'transactions', { hash: tx.hash, label: 'cap' })).body.ok, 'the owner’s contract transaction is recorded');
ok((await admin('POST', 'transactions', { hash: '0x' + '1'.repeat(64), label: 'x' })).status === 404, 'an unknown transaction is not');
let limited = 0; for (let i = 0; i < 30; i++) if ((await http('GET', '/auth/me', { cookie: ann.cookie })).status === 429) limited++;
ok(limited === 0, 'thirty page loads do not use up the sign-in limit');
ok((await http('POST', '/auth/wallet/challenge', { body: { address: stranger.address } })).status === 200, 'and signing in still works after them');
await send(dist.transferOwnership(stranger.address));
const paidStranger = new ethers.Wallet(stranger.privateKey, provider);
await send(new ethers.Wallet(PK[1], provider).sendTransaction({ to: stranger.address, value: 10n ** 18n }));
await send(new ethers.Contract(DIST, artifact.abi, paidStranger).acceptOwnership());
{ const real = Date.now; Date.now = () => real() + 31_000; const st = (await admin('GET', 'overview')).status; Date.now = real; ok(st === 403, 'transferring the contract locks the old owner out'); }
ok((await admin('GET', 'overview')).status === 401, 'and ends that session');

console.log(failures ? `\n${failures} of ${checks} FAILED` : `\nall ${checks} checks passed`);
server.close(); await db.close(); process.exit(failures ? 1 : 0);
