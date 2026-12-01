// parity.mjs — differential fuzzing: the client SDK vs the contracts, on the same inputs.
//
// Every value that is computed BOTH off-chain (to build a proof) and on-chain (to check it) is a
// place where a silent mismatch makes every proof fail — or, worse, makes the contract accept a
// statement the user never meant. This script runs random and edge-case inputs through both
// implementations and demands identical results, including identical REJECTIONS:
//
//   Poseidon(1), Poseidon(2)     js/sdk (circomlibjs)          vs generated/PoseidonT2/T3 contracts
//   extDataHash                  zk-client extDataHash()       vs VariablePool.extDataHashOf
//   publicAmount (+ its bounds)  zk-client publicAmount()      vs VariablePool.publicAmountOf
//   deployment-bound scope       zk-client deriveScope()       vs ZkAirdrop.boundScope (ScopeLib)
//
// Run (from docs/zk):  npm run parity        (also part of `npm test`)

import { randomBytes } from 'node:crypto';
import { poseidonContract } from 'circomlibjs';
import { compile, freshVM, deploy, call, encodeCall, decodeUint, word, encodeExtDataTuple, selector, common } from './lib.mjs';
import { ZkClient, FIELD, MAX_AMOUNT, extDataHash, publicAmount, deriveScope } from '../js/sdk/zk-client.mjs';

const N = Number(process.env.PARITY_N ?? 200);
const rnd = (bytes) => BigInt('0x' + randomBytes(bytes).toString('hex'));
const rField = () => rnd(32) % FIELD;
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
const selectorOf = (sig) => selector(sig).slice(2); // Poseidon contracts' ABI is fixed by circomlibjs: poseidon(uint256[n])

const { get, decodeRevert } = compile({ srcOnly: true, quiet: true });
const vm = await freshVM();
const zk = await ZkClient.create();
const t3 = await deploy(vm, poseidonContract.createCode(2));
const t2 = await deploy(vm, poseidonContract.createCode(1));
const VP = get('src/VariablePool.sol', 'VariablePool');
const AD = get('src/ZkAirdrop.sol', 'ZkAirdrop');
const vpool = await deploy(vm, VP.evm.bytecode.object, [1n, 2n, t3.toString()]); // token/verifier unused here
const airdrop = await deploy(vm, AD.evm.bytecode.object, [1n, 2n, 3n, 4n, 5n]);

let failed = 0;
function report(name, total, mismatches) {
  const ok = mismatches.length === 0;
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name.padEnd(46)} ${total - mismatches.length}/${total} identical`);
  for (const m of mismatches.slice(0, 3)) console.log('      mismatch:', m);
}

// ── Poseidon ────────────────────────────────────────────────────────────────
{
  const edge = [0n, 1n, 2n, FIELD - 1n, FIELD - 2n, 2n ** 128n, 2n ** 253n];
  const cases = [...edge.flatMap((a) => edge.map((b) => [a, b])), ...Array.from({ length: N }, () => [rField(), rField()])];
  const bad = [];
  for (const [a, b] of cases) {
    const r = await call(vm, t3, '0x' + selectorOf('poseidon(uint256[2])') + word(a) + word(b));
    if (!r.ok || decodeUint(r.ret) !== zk.hash(a, b)) bad.push({ a, b });
  }
  report('Poseidon(2): SDK vs PoseidonT3 contract', cases.length, bad);
}
{
  const cases = [0n, 1n, FIELD - 1n, ...Array.from({ length: N }, rField)];
  const bad = [];
  for (const a of cases) {
    const r = await call(vm, t2, '0x' + selectorOf('poseidon(uint256[1])') + word(a));
    if (!r.ok || decodeUint(r.ret) !== zk.hash(a)) bad.push({ a });
  }
  report('Poseidon(1): SDK vs PoseidonT2 contract', cases.length, bad);
}
// ── extDataHash ─────────────────────────────────────────────────────────────
{
  const signed = () => pick([0n, 1n, -1n, MAX_AMOUNT - 1n, -(MAX_AMOUNT - 1n), rnd(15), -rnd(15), rnd(31) - 2n ** 247n]);
  const bytes = () => '0x' + randomBytes(pick([0, 1, 31, 32, 33, 124, 200])).toString('hex');
  const cases = Array.from({ length: N }, () => ({
    recipient: rnd(20), extAmount: signed(), relayer: rnd(20), fee: pick([0n, 1n, rnd(15), rnd(32)]),
    encryptedOutput1: bytes(), encryptedOutput2: bytes(),
  }));
  const bad = [];
  const sel = VP.evm.methodIdentifiers['extDataHashOf((address,int256,address,uint256,bytes,bytes))'];
  for (const ext of cases) {
    const r = await call(vm, vpool, '0x' + sel + word(32) + encodeExtDataTuple(ext));
    if (!r.ok || decodeUint(r.ret) !== extDataHash(ext)) bad.push({ ...ext, encryptedOutput1: ext.encryptedOutput1.slice(0, 12) + '…' });
  }
  report('extDataHash: SDK vs VariablePool.extDataHashOf', cases.length, bad);

  // control: the comparison can actually FAIL — a 1-wei change must change both hashes,
  // and the contract's hash of one input must not equal the SDK's hash of its neighbour
  const e0 = cases[0], e1 = { ...e0, extAmount: e0.extAmount + 1n };
  const h0 = decodeUint((await call(vm, vpool, '0x' + sel + word(32) + encodeExtDataTuple(e0))).ret);
  const sensitive = h0 !== extDataHash(e1) && extDataHash(e0) !== extDataHash(e1);
  report('control: a 1-wei change is detected (not vacuous)', 1, sensitive ? [] : [{ e0 }]);
}

// ── publicAmount, including identical rejections ────────────────────────────
{
  const M = MAX_AMOUNT;
  const amounts = [0n, 1n, -1n, M - 1n, -(M - 1n), M, -M, M + 1n, -(M + 1n), 2n ** 255n - 1n, -(2n ** 255n)];
  const fees = [0n, 1n, M - 1n, M, 2n ** 256n - 1n];
  const cases = [...amounts.flatMap((e) => fees.map((f) => [e, f])),
    ...Array.from({ length: N }, () => [pick([rnd(15), -rnd(15), rnd(16), -rnd(16)]), pick([0n, rnd(14), rnd(16)])])];
  const bad = [];
  let rejectedBoth = 0;
  for (const [e, f] of cases) {
    const r = await call(vm, vpool, encodeCall(VP, 'publicAmountOf(int256,uint256)', [e, f]));
    let sdk;
    try { sdk = publicAmount(e, f); } catch { sdk = 'reject'; }
    const chain = r.ok ? decodeUint(r.ret) : (decodeRevert(r.ret).startsWith('AmountTooLarge') ? 'reject' : 'other-revert');
    if (sdk === 'reject' && chain === 'reject') rejectedBoth++;
    if (sdk !== chain) bad.push({ extAmount: e, fee: f, sdk, chain });
  }
  report(`publicAmount: SDK vs contract (${rejectedBoth} rejected by both)`, cases.length, bad);
}

// ── deployment-bound scope ──────────────────────────────────────────────────
{
  const cases = [0n, 1n, 2n ** 256n - 1n, ...Array.from({ length: N / 4 }, () => rnd(32))];
  const bad = [];
  for (const round of cases) {
    const r = await call(vm, airdrop, encodeCall(AD, 'boundScope(uint256)', [round]));
    if (!r.ok || decodeUint(r.ret) !== deriveScope(common.chainId(), airdrop.toString(), round)) bad.push({ round });
  }
  report('scope: SDK deriveScope vs ZkAirdrop.boundScope', cases.length, bad);
}

console.log(`\nparity: ${failed ? `${failed} check(s) FAILED` : 'SDK and contracts agree on every input'}`);
process.exit(failed ? 1 : 0);
