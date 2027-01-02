/*
 * ride-e2e.mjs: a redeem for friends, for a circle, and with riders, against a REAL postgres and a fork of Ethereum that
 * carries the real LUV and the LUVdrop launched at its own address by the LUV builder.
 *
 *   anvil --fork-url https://ethereum-rpc.publicnode.com --prune-history --no-storage-caching --port 8605
 *   export DATABASE_URL=postgres://…/luvride   (an EMPTY database: this test truncates `identities`)
 *   BUILDER=~/luv.contract.builder node test/ride-e2e.mjs          add SERVE=8807 to keep the page up for a browser
 */
import { createRequire } from 'node:module'; import { readFileSync, existsSync } from 'node:fs'; import { readFile } from 'node:fs/promises'; import http from 'node:http'; import { join, extname } from 'node:path';
const require = createRequire(import.meta.url), RPC = process.env.RPC_URL || 'http://127.0.0.1:8605', B = process.env.BUILDER || process.env.HOME + '/luv.contract.builder';
const LUV = '0x2711111111683B8708cb9a48cBf36a51315F8254', DROP = '0x77777777336F5798b66643f1958C52245B3590bC', CIRCLES = '0x274254B7be21F9923512EF69Ae3ef1C825858d79', OVER = '0x10f7Ee226B16bea7f365Dc1eDEF159Fc1957D169', PAIR = '0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31';
if (!/127\.0\.0\.1|localhost/.test(RPC) || !/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL || '')) throw new Error('local fork and local database only');
const ethersUmd = createRequire(B + '/x.js')(B + '/vendor/ethers.umd.min.js').ethers, signer = ethersUmd.Wallet.createRandom();
Object.assign(process.env, { NODE_ENV: 'test', PORT: '8806', JWT_SECRET: 'x'.repeat(40), SESSION_SECRET: 'y'.repeat(40), IP_SALT: 'z'.repeat(32), RPC_URL: RPC, CHAIN_ID: '1', LUV_TOKEN_ADDRESS: LUV,
  AIRDROP_CONTRACT_ADDRESS: '0x0000000000000000000000000000000000000001', WALLET_ENCRYPTION_KEY: 'a'.repeat(64), GESTURE_MODE: 'voucher', INCENTIVE_DISTRIBUTOR_ADDRESS: DROP, VOUCHER_SIGNER_PRIVATE_KEY: signer.privateKey, DRIP_SPONSOR: 'false' });
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok  - ' : 'FAIL: ') + m); if (!c) bad++; };
const p = new ethersUmd.JsonRpcProvider(RPC, 1, { staticNetwork: true, cacheTimeout: -1, pollingInterval: 100 }), M = 10n ** 24n, near = (a, b) => (a > b ? a - b : b - a) <= 1000n;
const as = async (a) => { await p.send('anvil_impersonateAccount', [a]); await p.send('anvil_setBalance', [a, '0x8AC7230489E80000']); return p.getSigner(a); };

// 1. the LUVdrop, launched as bankon.eth will launch it, by the builder's own engine and suite
const { launchOn } = await import(B + '/builder/test/launch-on.mjs'); const over = await as(OVER);
const rec = await launchOn({ provider: p, signer: over, deployer: OVER, answers: { signer: signer.address, redeemBudgetPerDay: (10n ** 31n).toString() } });
ok(rec.ok, 'the LUVdrop launches on the fork at ' + DROP);
const luv = new ethersUmd.Contract(LUV, ['function transfer(address,uint256) returns(bool)', 'function balanceOf(address) view returns(uint256)'], over); await (await luv.transfer(DROP, 10n ** 30n)).wait();

// 2. the participants: one driver, four riders (one of whom did not ask), all with something collected
const db = require('../src/db.js'), drip = require('../src/actions/drip.js'), { upsertIdentity } = require('../src/auth/identity.js'), { issueToken } = require('../src/auth/session.js');
await db.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8')); await db.query('TRUNCATE identities CASCADE');
const person = async (id, wei) => { await upsertIdentity({ provider: 'github', providerUserId: id, email: null }); const a = ethersUmd.Wallet.createRandom().address, k = 'github:' + id;
  await db.query(`INSERT INTO wallets (identity_key,address,enc_ciphertext,enc_iv,enc_tag) VALUES ($1,$2,'x','x','x') ON CONFLICT (identity_key) DO UPDATE SET address=$2`, [k, a]); await drip.armOnLogin(k); await db.query('UPDATE drip_state SET banked_wei=$2::numeric WHERE identity_key=$1', [k, wei.toString()]); return { k, a }; };
const me = await person('driver', 6n * M), r1 = await person('r1', 5n * M), r2 = await person('r2', 3n * M), r3 = await person('r3', 2n * M), shy = await person('shy', 9n * M), W = await as(me.a);
for (const r of [r1, r2, r3]) ok((await drip.wantRide(r.k, true)).wanted === true, 'a rider asks for a ride');

let st = await drip.status(me.k); ok(st.group.open && st.group.circles === CIRCLES, 'the server sees that this LUVdrop can redeem for a group, and its own circles'); ok(st.ride.waiting === 3, 'three are waiting; the one who did not ask is not counted');
ok((await drip.status(r1.k)).ride.wanted === true && st.ride.wanted === false, 'the page is told who asked for a ride and who did not');
ok((await drip.boardRiders(me.k, 2)).error === 'no_voucher', 'nobody boards without a redeem of their own');
const IF = new ethersUmd.Interface(['function redeemAndShare(address,uint256,bytes32,uint256,bytes,uint256[])', 'function redeemBatch((address,address,uint256,bytes32,uint256,bytes)[])', 'function multicall(bytes[])']);
if (!process.env.SERVE) {
  const v = await drip.issueVoucher(me.k, { payer: 'self' }), [x, y] = await Promise.all([drip.boardRiders(me.k, 2), drip.boardRiders(me.k, 2)]);
  const all = (await db.query("SELECT count(*)::int n FROM drip_redemptions WHERE payer='ride'")).rows[0].n; ok(x.riders.length === 2 && all === 2, 'two seats, two riders, even when pressed twice at once'); void y;
  ok(x.riders[0].recipient === r1.a && x.riders[1].recipient === r2.a && !x.riders.some((z) => z.recipient === shy.a), 'the largest balances first, each voucher naming the rider’s own wallet');
  ok((await drip.boardRiders(me.k, 10)).riders.length === 2, 'asking again gives the same riders, not more of them');
  const f = [1, 2].map(() => ethersUmd.Wallet.createRandom().address), q = v.voucher, head = [q.token, BigInt(q.amount), q.redemptionId, BigInt(q.deadline), q.signature];
  const data = IF.encodeFunctionData('multicall', [[IF.encodeFunctionData('redeemAndShare', [...head, f.map((a, i) => (BigInt(i + 1) << 160n) | BigInt(a))]), IF.encodeFunctionData('redeemBatch', [x.riders.map((r) => [r.recipient, r.token, BigInt(r.amount), r.redemptionId, BigInt(r.deadline), r.signature])])]]);
  const rc = await (await W.sendTransaction({ to: v.to, data })).wait(); ok(rc.status === 1, 'one transaction carries the friends and the riders: ' + rc.gasUsed + ' gas');
  const paid = BigInt(q.amount); ok(near(await luv.balanceOf(f[0]), paid / 3n) && near(await luv.balanceOf(f[1]), paid * 2n / 3n), 'each friend has their share'); ok(near(await luv.balanceOf(r1.a), BigInt(x.riders[0].amount)) && near(await luv.balanceOf(r2.a), BigInt(x.riders[1].amount)) && BigInt(x.riders[0].amount) >= 5n * M, 'each rider has everything they had collected');
  const next = await drip.issueVoucher(me.k, { payer: 'self' }); ok(next.error === 'nothing_to_redeem' || (next.ok && !next.reoffered), 'a voucher already paid is never offered again, even before the ledger has caught up');
  await drip.reconcile(); const s1 = await drip.status(r1.k), s0 = await drip.status(me.k); ok(s1.redeemedWei === x.riders[0].amount && s1.heldWei === '0' && s0.redeemedWei === q.amount, 'the ledger knows all three were paid');
  // a driver who never sends: the rider's LUV comes back
  await db.query('UPDATE drip_state SET banked_wei=$2::numeric WHERE identity_key=$1', [me.k, (2n * M).toString()]); await drip.issueVoucher(me.k, { payer: 'self' }); await db.query("UPDATE drip_state SET ride_wanted = true WHERE identity_key=$1", [r3.k]);
  const z = await drip.boardRiders(me.k, 1); ok(z.riders.length === 1 && z.riders[0].recipient === r3.a, 'the last rider boards'); const ttl = z.riders[0].deadline - Date.now() / 1000; ok(ttl > 800 && ttl <= 901, 'a boarded voucher lives fifteen minutes');
  await db.query("UPDATE drip_redemptions SET deadline = 1 WHERE payer='ride' AND status='pending'"); await p.send('evm_mine', []); await drip.reconcile(); const s3 = await drip.status(r3.k); ok(s3.heldWei === '0' && BigInt(s3.accrued) >= 2n * M, 'never sent: the LUV is back in the rider’s balance');
  ok((await drip.wantRide(r3.k, false)).wanted === false && (await drip.status(shy.k)).ride.waiting === 0, 'a rider who stops asking is not waiting any more');
  console.log(bad ? bad + ' FAILED' : 'all good'); await db.close(); process.exit(bad ? 1 : 0);
}
// 3. the page itself, for a browser: the site's files and the real server behind one origin, signed in as the driver
require('../src/server.js').start(); const root = new URL('../..', import.meta.url).pathname, token = issueToken({ identityKey: me.k, provider: 'github' }), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
http.createServer((q, s) => { const u = new URL(q.url, 'http://x'); if (/^\/(airdrop|auth|healthz)/.test(u.pathname)) { const r = http.request({ host: '127.0.0.1', port: 8806, path: q.url, method: q.method, headers: { ...q.headers, cookie: 'shambaluv_session=' + token } }, (a) => { s.writeHead(a.statusCode, a.headers); a.pipe(s); }); r.on('error', () => { s.writeHead(502); s.end(); }); q.pipe(r); return; }
  const f = join(root, decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !existsSync(f)) { s.writeHead(404); s.end(); return; } readFile(f).then((b) => { s.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(b); }, () => { s.writeHead(404); s.end(); }); }).listen(Number(process.env.SERVE), '127.0.0.1', () => console.log('READY ' + JSON.stringify({ me: me.a, r1: r1.a, r2: r2.a, r3: r3.a })));
