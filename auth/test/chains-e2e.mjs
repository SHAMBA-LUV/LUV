/*
 * chains-e2e.mjs — REDEEM on a chosen chain, end to end: a real postgres and TWO real chains.
 *
 * One chain stands in for the home chain (id 31337), the other carries Injective's chain id
 * (1776). The token and the distributor sit at the SAME addresses on both, as LUV does, so a
 * voucher's only protection against being replayed on the other chain is its signature.
 *
 *   anvil --port 18545 --chain-id 31337 --base-fee 2000000000 --silent &
 *   anvil --port 18546 --chain-id 1776  --base-fee 200000000  --silent &
 *   # on each: deploy RewardToken + IncentiveDistributor(token, signer = anvil #3), fund it
 *   export TOKEN=0x… DIST=0x…                # the same pair on both chains
 *   export DATABASE_URL=postgres://…/luvtest  # an EMPTY database: this test TRUNCATEs it
 *   node test/chains-e2e.mjs
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const RPC_A = process.env.RPC_URL || 'http://127.0.0.1:18545';
const RPC_B = process.env.RPC_B || 'http://127.0.0.1:18546';
const TOKEN = process.env.TOKEN; const DIST = process.env.DIST;
const SIGNER_PK = '0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6'; // anvil #3
const PARTICIPANT_PK = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d'; // anvil #1
const SPONSOR_PK = '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a'; // anvil #2
if (!/luvtest/.test(process.env.DATABASE_URL || '')) { console.error('refusing: DATABASE_URL must name luvtest'); process.exit(2); }

Object.assign(process.env, {
  NODE_ENV: 'test',
  JWT_SECRET: 'x'.repeat(32), SESSION_SECRET: 'y'.repeat(32), IP_SALT: 'z'.repeat(32),
  RPC_URL: RPC_A, CHAIN_ID: '31337', LUV_TOKEN_ADDRESS: TOKEN,
  AIRDROP_CONTRACT_ADDRESS: '0x0000000000000000000000000000000000000001',
  WALLET_ENCRYPTION_KEY: 'a'.repeat(64), GESTURE_MODE: 'voucher',
  INCENTIVE_DISTRIBUTOR_ADDRESS: DIST, VOUCHER_SIGNER_PRIVATE_KEY: SIGNER_PK,
  RELAYER_PRIVATE_KEY: SPONSOR_PK, SPONSOR_MAX_GWEI: '10000', DRIP_SPONSOR: 'true',
  // the registry: the home chain and Injective are open; BNB Chain is named but has nothing behind it
  REDEEM_CHAINS: 'ethereum,injective,bnb',
  REDEEM_INJECTIVE_RPC_URL: RPC_B, REDEEM_INJECTIVE_DISTRIBUTOR: DIST, REDEEM_INJECTIVE_TOKEN: TOKEN,
});

const ethers = require('../src/ethers.js');
const db = require('../src/db.js');
const chains = require('../src/chains.js');
const drip = require('../src/actions/drip.js');
const { upsertIdentity } = require('../src/auth/identity.js');

const LUV = 10n ** 18n; const MILLION = 1_000_000n * LUV;
let n = 0; let failures = 0;
const ok = (c, m) => { n += 1; if (c) console.log('ok  -', m); else { console.error('FAIL:', m); failures += 1; } };
const IDK = 'github:chains-participant';
const A = new ethers.JsonRpcProvider(RPC_A, 31337); const B = new ethers.JsonRpcProvider(RPC_B, 1776);
const erc = ['function balanceOf(address) view returns (uint256)'];
const luvA = new ethers.Contract(TOKEN, erc, A); const luvB = new ethers.Contract(TOKEN, erc, B);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const fees = { maxPriorityFeePerGas: 1_000_000_000n, maxFeePerGas: 5_000_000_000n };

/** A day passes for this identity, and they sign in again: another million is banked and armed. */
async function aDay() {
  await db.query(
    `UPDATE drip_state SET window_started_at = window_started_at - make_interval(secs => 86400),
            window_ends_at = window_ends_at - make_interval(secs => 86400),
            settled_at = settled_at - make_interval(secs => 86400) WHERE identity_key = $1`, [IDK]);
  await drip.status(IDK);
}
const rowOf = async (id) => (await db.query('SELECT status, chain_id, wallet FROM drip_redemptions WHERE redemption_id = $1', [id])).rows[0];

async function main() {
  const fs = require('fs');
  await db.query(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  await db.query('TRUNCATE identities CASCADE');

  const heldB = await luvB.balanceOf(new ethers.Wallet(PARTICIPANT_PK).address);   // the chains persist between runs: measure what arrives
  const heldA = await luvA.balanceOf(new ethers.Wallet(PARTICIPANT_PK).address);

  // the rate is an on-chain variable and another test may have retuned it: set the published million
  const owner = new ethers.Wallet('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80', A);
  await (await new ethers.Contract(DIST, ['function setDrip(address token, uint256 perDay)'], owner).setDrip(TOKEN, MILLION)).wait();
  await db.query("DELETE FROM reward_settings");
  await pause(300);

  // ── the registry ───────────────────────────────────────────────────────────
  ok(chains.enabled().map((c) => c.key).join() === 'ethereum,injective', 'two chains are open: the home chain and Injective');
  ok(chains.get('bnb').enabled === false, 'BNB Chain is named and stays closed: it has no distributor');
  ok((await A.getNetwork()).chainId === 31337n && (await B.getNetwork()).chainId === 1776n, 'the second chain carries Injective’s id, 1776');

  // ── a participant with a smart account on the home chain ───────────────────
  const participant = new ethers.Wallet(PARTICIPANT_PK);
  const smart = ethers.Wallet.createRandom().address;   // counterfactual: an address with no code anywhere
  await upsertIdentity({ provider: 'github', providerUserId: 'chains-participant', email: null });
  await db.query(
    `INSERT INTO wallets (identity_key, address, smart_account, enc_ciphertext, enc_iv, enc_tag)
     VALUES ($1,$2,$3,'x','x','x') ON CONFLICT (identity_key) DO NOTHING`, [IDK, participant.address, smart]);
  let s = await drip.status(IDK);
  if (!s.eligible) { await drip.armOnLogin(IDK); s = await drip.status(IDK); }
  ok(s.eligible === true, 'the participant has a drip');
  await aDay();
  s = await drip.status(IDK);
  ok(BigInt(s.accrued) === MILLION, 'a day later 1,000,000 LUV is in COLLECTED, on no chain yet');

  // ── what the page is told ──────────────────────────────────────────────────
  const onInj = s.redeemOn.find((o) => o.key === 'injective'); const onHome = s.redeemOn.find((o) => o.home);
  ok(s.redeemOn.length === 2 && onInj.state === 'ready' && onHome.state === 'ready', 'the status says the balance can be redeemed on either chain');
  ok(onInj.recipient === participant.address, 'on Injective it would land at the KEY address');
  ok(onHome.recipient === smart, 'on the home chain it would land at the smart account, as before');
  ok(!JSON.stringify(s.redeemChains).includes('127.0.0.1:18545') && !JSON.stringify(s.redeemChains).includes(RPC_B), 'the backend’s RPC URLs are not in what the page is told');

  // ── a closed or unknown chain is refused, and nothing is held ──────────────
  let v = await drip.issueVoucher(IDK, { payer: 'self', chain: 'bnb' });
  ok(v.error === 'chain_not_open', 'a redeem on BNB Chain is refused: not open');
  v = await drip.issueVoucher(IDK, { payer: 'self', chain: 'invalid' });
  ok(v.error === 'chain_not_open', 'a redeem on a chain nobody knows is refused, not sent to the home chain');
  ok((await drip.sponsorOne(IDK, { chain: 'zerog' })).error === 'chain_not_open', 'the gas-paid redeem refuses a closed chain too');
  s = await drip.status(IDK);
  ok(BigInt(s.accrued) === MILLION && BigInt(s.heldWei) === 0n, 'nothing was held by the refusals');

  // ── REDEEM ON INJECTIVE, paying one’s own gas ──────────────────────────────
  v = await drip.issueVoucher(IDK, { payer: 'self', chain: 'injective' });
  ok(v.ok === true && v.chainId === 1776 && v.chain === 'injective', 'a voucher is issued for Injective (chain 1776)');
  ok(v.voucher.recipient === participant.address, 'it pays the key address, never the smart account');
  ok(BigInt(v.amount) === MILLION, 'it carries the whole 1,000,000 LUV');
  let row = await rowOf(v.voucher.redemptionId);
  ok(Number(row.chain_id) === 1776 && row.wallet === participant.address, 'the ledger records the chain the voucher is for');

  const again = await drip.issueVoucher(IDK, { payer: 'self', chain: 'injective' });
  ok(again.ok && again.reoffered && again.voucher.redemptionId === v.voucher.redemptionId, 'asking again re-offers the same voucher');
  const other = await drip.issueVoucher(IDK, { payer: 'self' });
  ok(other.error === 'redeem_live_elsewhere' && other.chainId === 1776, 'while it is live, the same LUV cannot be offered on the home chain');
  s = await drip.status(IDK);
  ok(BigInt(s.accrued) === 0n && BigInt(s.heldWei) === MILLION, 'the 1,000,000 is held once, not twice');

  // the same contract address exists on the home chain: the voucher must not work there
  const onA = new ethers.Wallet(PARTICIPANT_PK, A); const onB = new ethers.Wallet(PARTICIPANT_PK, B);
  let replayed = true;
  try { await A.call({ from: participant.address, to: v.to, data: v.data }); } catch (e) { replayed = false; }
  ok(replayed === false, 'REPLAY: the Injective voucher is refused by the same contract address on the home chain');
  try { const t = await onA.sendTransaction({ to: v.to, data: v.data, gasLimit: 300000n, ...fees }); await t.wait(); } catch (e) { /* reverts */ }
  ok((await luvA.balanceOf(participant.address)) === heldA && (await luvA.balanceOf(smart)) === 0n, 'and sending it there anyway moves no LUV on the home chain');

  const tx = await onB.sendTransaction({ to: v.to, data: v.data, maxPriorityFeePerGas: 100_000_000n, maxFeePerGas: 1_000_000_000n });
  const rc = await tx.wait();
  ok((await luvB.balanceOf(participant.address)) - heldB === MILLION, 'sent on Injective, exactly 1,000,000 LUV arrives at the key address there');
  const spent = (await B.getBalance(participant.address, rc.blockNumber - 1)) - (await B.getBalance(participant.address, rc.blockNumber));
  ok(spent === rc.gasUsed * rc.gasPrice && spent > 0n, `the gas was paid in that chain’s coin (${rc.gasUsed} gas)`);
  await drip.reconcile();
  s = await drip.status(IDK); row = await rowOf(v.voucher.redemptionId);
  ok(row.status === 'paid' && BigInt(s.heldWei) === 0n && BigInt(s.redeemedWei) === MILLION, 'the ledger settled it by reading Injective, not the home chain');

  // ── REDEEM ON INJECTIVE, the gas paid for them ─────────────────────────────
  await upsertIdentity({ provider: 'github', providerUserId: 'chains-participant', email: null });
  await drip.armOnLogin(IDK); await aDay();
  s = await drip.status(IDK);
  ok(BigInt(s.accrued) >= MILLION, 'another day: another 1,000,000 LUV in COLLECTED');
  const banked = BigInt(s.accrued);
  const relayer = new ethers.Wallet(SPONSOR_PK).address;
  await pause(500);
  const relA = await A.getBalance(relayer); const relB = await B.getBalance(relayer); const partB = await B.getBalance(participant.address);
  const sp = await drip.sponsorOne(IDK, { chain: 'injective' });
  ok(sp.ok === true && sp.chain === 'injective' && sp.recipient === participant.address, 'the gas-paid redeem ran on Injective');
  await pause(500);
  ok((await luvB.balanceOf(participant.address)) - heldB === MILLION + banked, `the key address there has now received ${(MILLION + banked) / LUV} LUV`);
  ok((await B.getBalance(relayer)) < relB && (await A.getBalance(relayer)) === relA, 'the project paid the gas on Injective and spent nothing on the home chain');
  ok((await B.getBalance(participant.address)) === partB, 'the participant paid no gas');

  // ── no chain chosen: the home chain, exactly as before ─────────────────────
  await upsertIdentity({ provider: 'github', providerUserId: 'chains-participant', email: null });
  await drip.armOnLogin(IDK); await aDay();
  s = await drip.status(IDK);
  const third = BigInt(s.accrued);
  v = await drip.issueVoucher(IDK, { payer: 'self' });
  ok(v.ok && v.chainId === 31337 && v.voucher.recipient === smart, 'with no chain chosen the voucher is for the home chain and the smart account');
  const elsewhere = await drip.issueVoucher(IDK, { payer: 'self', chain: 'injective' });
  ok(elsewhere.error === 'redeem_live_elsewhere' && elsewhere.chainId === 31337, 'and that voucher cannot be moved to Injective while it is live');
  let crossed = true;
  try { await B.call({ from: participant.address, to: v.to, data: v.data }); } catch (e) { crossed = false; }
  ok(crossed === false, 'REPLAY: the home-chain voucher is refused on Injective');
  await pause(300);
  await (await new ethers.Wallet(PARTICIPANT_PK, A).sendTransaction({ to: v.to, data: v.data, ...fees })).wait();
  await pause(500);
  ok(BigInt(v.amount) >= third && (await luvA.balanceOf(smart)) === BigInt(v.amount), 'sent on the home chain, the LUV arrives at the smart account there');
  ok((await luvB.balanceOf(smart)) === 0n, 'nothing was ever sent to the smart account’s address on Injective');
  await drip.reconcile();
  ok((await rowOf(v.voucher.redemptionId)).status === 'paid', 'the ledger settled it from the home chain');

  // ── an unsent voucher: its LUV comes back only after its own chain is read ──
  await upsertIdentity({ provider: 'github', providerUserId: 'chains-participant', email: null });
  await drip.armOnLogin(IDK); await aDay();
  const before = BigInt((await drip.status(IDK)).accrued);
  v = await drip.issueVoucher(IDK, { payer: 'self', chain: 'injective' });
  await db.query('UPDATE drip_redemptions SET deadline = 1 WHERE redemption_id = $1', [v.voucher.redemptionId]);
  // and a voucher for a chain the registry cannot read
  await db.query('UPDATE drip_redemptions SET chain_id = 999 WHERE redemption_id = $1', [v.voucher.redemptionId]);
  await drip.reconcile();
  ok((await rowOf(v.voucher.redemptionId)).status === 'pending', 'a voucher whose chain cannot be read stays held: nothing is handed back on a guess');
  await db.query('UPDATE drip_redemptions SET chain_id = 1776 WHERE redemption_id = $1', [v.voucher.redemptionId]);
  await drip.reconcile();
  s = await drip.status(IDK);
  ok((await rowOf(v.voucher.redemptionId)).status === 'expired' && BigInt(s.accrued) >= before && BigInt(s.heldWei) === 0n, 'expired and unsent on Injective, its LUV returns to COLLECTED');

  console.log(failures ? `\n${failures} of ${n} FAILED` : `\nall ${n} chain redeem checks passed`);
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
