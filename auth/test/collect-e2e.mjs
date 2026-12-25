/*
 * collect-e2e.mjs — collect to an outside address, and an invite bonus delivered on-chain.
 * Real postgres, real (local) chain. Same prerequisites as drip-e2e.mjs: anvil on 18545, a deployed
 * RewardToken + IncentiveDistributor (TOKEN, DIST), and an EMPTY database in DATABASE_URL.
 * ⚠ It TRUNCATEs `identities` and everything under it. Never point it at production.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const TOKEN = process.env.TOKEN, DIST = process.env.DIST, RPC = 'http://127.0.0.1:18545';
Object.assign(process.env, { NODE_ENV: 'test', JWT_SECRET: 'x'.repeat(32), SESSION_SECRET: 'y'.repeat(32), IP_SALT: 'z'.repeat(32), RPC_URL: RPC, CHAIN_ID: '31337',
  LUV_TOKEN_ADDRESS: TOKEN, AIRDROP_CONTRACT_ADDRESS: '0x0000000000000000000000000000000000000001', WALLET_ENCRYPTION_KEY: 'a'.repeat(64), GESTURE_MODE: 'voucher',
  INCENTIVE_DISTRIBUTOR_ADDRESS: DIST, VOUCHER_SIGNER_PRIVATE_KEY: '0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
  RELAYER_PRIVATE_KEY: '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a', SPONSOR_MAX_GWEI: '10000', DRIP_SPONSOR: 'true',
  LUV_PAIR_ADDRESS: '0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31' });
const ethers = require('../src/ethers.js'), db = require('../src/db.js'), drip = require('../src/actions/drip.js'), invite = require('../src/actions/invite.js');
const { upsertIdentity } = require('../src/auth/identity.js'), fs = require('fs');
const LUV = 10n ** 18n, MILLION = 1_000_000n * LUV; let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('ok  -', m); } else { fail++; console.log('FAIL:', m, x === undefined ? '' : x); } };
const provider = new ethers.JsonRpcProvider(RPC, 31337);
const owner = new ethers.Wallet('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80', provider);
const participant = new ethers.Wallet('0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d', provider);
const token = new ethers.Contract(TOKEN, ['function balanceOf(address) view returns (uint256)'], provider);
const settle = async (t) => { const r = await (await t).wait(); await new Promise((x) => setTimeout(x, 300)); return r; };
const warp = (k, secs) => db.query(`UPDATE drip_state SET window_started_at = window_started_at - make_interval(secs => $2), window_ends_at = window_ends_at - make_interval(secs => $2), settled_at = settled_at - make_interval(secs => $2) WHERE identity_key = $1`, [k, secs]);
const send = async (v) => { const r = await (await participant.sendTransaction({ to: v.to, data: v.data, maxPriorityFeePerGas: 1_000_000_000n, maxFeePerGas: 5_000_000_000n })).wait(); await new Promise((x) => setTimeout(x, 300)); return r; };

await db.query(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
await db.query('TRUNCATE identities CASCADE');
await settle(new ethers.Contract(DIST, ['function setDrip(address token, uint256 perDay)'], owner).setDrip(TOKEN, MILLION));
const IDK = 'github:collector';
await upsertIdentity({ provider: 'github', providerUserId: 'collector', email: null });
await db.query(`INSERT INTO wallets (identity_key, address, enc_ciphertext, enc_iv, enc_tag) VALUES ($1,$2,'x','x','x')`, [IDK, participant.address]);
await drip.status(IDK); await warp(IDK, 86400);
let s = await drip.status(IDK); ok(BigInt(s.accrued) === MILLION, 'a million is in the tally');

// what is refused, before anything is held
for (const [to, want] of [['0x0000000000000000000000000000000000000000', 'recipient_refused'], ['0x000000000000000000000000000000000000dEaD', 'recipient_refused'], [TOKEN, 'recipient_refused'], [DIST, 'recipient_refused'],
  ['0x57D2085Aa859a145cB107845AD03c0eAAFBD8a31', 'recipient_refused'], ['not an address', 'bad_recipient'], ['0x57d2085aa859a145cb107845ad03c0eaafbd8a3', 'bad_recipient']]) {
  const r = await drip.issueVoucher(IDK, { payer: 'self', recipient: to }); ok(r.error === want, `${to.slice(0, 14)}… is answered ${want}`, r.error);
}
s = await drip.status(IDK); ok(BigInt(s.accrued) === MILLION && BigInt(s.heldWei) === 0n, 'a refusal holds nothing');

// collect to an outside address
const outside = ethers.Wallet.createRandom().address;
const v = await drip.issueVoucher(IDK, { payer: 'self', recipient: outside.toLowerCase() });
ok(v.ok && v.recipient === outside, 'the voucher names the outside address, checksummed', [v.error, v.recipient]);
const live = await drip.issueVoucher(IDK, { payer: 'self', recipient: participant.address });
ok(live.error === 'voucher_live' && live.recipient === outside, 'asking for another address while it lives is answered voucher_live', live.error);
const same = await drip.issueVoucher(IDK, { payer: 'self', recipient: outside });
ok(same.ok && same.reoffered && same.data === v.data, 'asking again for the same address re-offers the same voucher');
const plain = await drip.issueVoucher(IDK, { payer: 'self' });
ok(plain.ok && plain.reoffered && plain.recipient === outside, 'asking with no address re-offers it too, still to the outside address');
const b0 = await token.balanceOf(outside), own0 = await token.balanceOf(participant.address);
await send(v);
ok(await token.balanceOf(outside) - b0 === MILLION, 'the million arrived at the outside address on-chain');
ok(await token.balanceOf(participant.address) === own0, 'and nothing went to the own wallet');
await drip.reconcile(); s = await drip.status(IDK);
ok(BigInt(s.heldWei) === 0n && BigInt(s.redeemedWei) === MILLION, 'the ledger reconciled it from the chain');
const row = (await db.query('SELECT wallet, status FROM drip_redemptions WHERE identity_key = $1', [IDK])).rows[0];
ok(row.wallet === outside, 'the ledger records where it went', row);

// the next collection defaults back to the own wallet
await upsertIdentity({ provider: 'github', providerUserId: 'collector', email: null }); await drip.status(IDK); await warp(IDK, 86400); await drip.status(IDK);
const v2 = await drip.issueVoucher(IDK, { payer: 'self' }); ok(v2.ok && v2.recipient === participant.address, 'with no address, the next one pays the own wallet', [v2.error, v2.recipient]);
await send(v2); await drip.reconcile();

// an invite bonus, credited in the database, delivered on-chain through the same rail
await upsertIdentity({ provider: 'github', providerUserId: 'friend', email: null });
const link = await invite.create(IDK); ok(link.ok && link.supply.known === true && BigInt(link.supply.invitesLeft) > 0n, 'a link is made; the supply is read from the chain', link.error || link.supply);
const l = console.log; console.log = () => {}; const c = await invite.claim(link.code, 'github:friend'); console.log = l;
ok(c.ok, 'the friend is honoured', c.error);
s = await drip.status(IDK); const bonus = 50000000000n * LUV;
ok(BigInt(s.accrued) >= bonus, 'the inviter tally holds the bonus', s.accrued);
const o2 = ethers.Wallet.createRandom().address, v3 = await drip.issueVoucher(IDK, { payer: 'self', recipient: o2 });
ok(v3.ok && BigInt(v3.amount) >= bonus, 'a voucher carries it', v3.error);
await send(v3); ok(await token.balanceOf(o2) === BigInt(v3.amount), 'and it arrives on-chain at the address chosen');
// the friend has no wallet yet, and can still name where the bonus goes
const fr = await drip.issueVoucher('github:friend', { payer: 'self' }); ok(fr.error === 'no_wallet' || fr.error === 'no_drip' || fr.error === 'nothing_to_redeem', 'a newcomer with no wallet and no address is told so', fr.error);
console.log(`\n${pass} passed, ${fail} failed`); await db.close(); process.exit(fail ? 1 : 0);
