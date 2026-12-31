// The chain registry: which chains a REDEEM can land on. Pure, no network.
//   node test/chains-selftest.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { build, LUV } = require('../src/chains.js');
let n = 0; let bad = 0;
const ok = (c, what) => { n += 1; if (c) console.log('ok  -', what); else { bad += 1; console.log('NOT OK -', what); } };
const D = '0x607E477AB12406A3294A7Ba63817103f92D8f806';
const cfg = { rpcUrl: 'https://rpc.example', chainId: 1, luvTokenAddress: LUV, incentiveDistributorAddress: D };

let r = build(cfg, {});
ok(r.enabled().length === 1 && r.enabled()[0].key === 'ethereum', 'by default one chain is open: Ethereum');
ok(r.redeemChain().key === 'ethereum' && r.redeemChain().distributor === D && r.redeemChain().chainId === 1, 'a redeem with no choice goes to Ethereum, on the settings the backend already had');
ok(r.all().length === 4 && r.get('bnb') && r.get(1776).key === 'injective' && r.get('zerog').chainId === 16661, 'BNB Chain, Injective and 0G Aristotle are known, by key or chain id');
ok(r.all().filter((c) => !c.home).every((c) => !c.enabled && c.token === LUV), 'the three are closed, with LUV at the same address');
ok(r.redeemChain('bnb') === null && r.redeemChain('nowhere') === null, 'choosing a closed or unknown chain is refused, not rerouted');
ok(r.redeemChain('ethereum').key === 'ethereum' && r.redeemChain(1).key === 'ethereum', 'choosing Ethereum by key or id works');

r = build(cfg, { REDEEM_CHAINS: 'ethereum,bnb' });
ok(!r.get('bnb').enabled && r.get('bnb').closedBecause.includes('no distributor'), 'naming BNB without a distributor does not open it');
r = build(cfg, { REDEEM_CHAINS: 'ethereum,bnb', REDEEM_BNB_RPC_URL: 'https://bsc.example', REDEEM_BNB_DISTRIBUTOR: 'not-an-address' });
ok(!r.get('bnb').enabled, 'a malformed distributor address does not open it');
r = build(cfg, { REDEEM_BNB_RPC_URL: 'https://bsc.example', REDEEM_BNB_DISTRIBUTOR: D });
ok(!r.get('bnb').enabled && r.get('bnb').closedBecause[0] === 'not named in REDEEM_CHAINS', 'a configured chain stays closed until it is named');
r = build(cfg, { REDEEM_CHAINS: ' Ethereum , BNB ', REDEEM_BNB_RPC_URL: 'https://bsc.example', REDEEM_BNB_DISTRIBUTOR: D });
ok(r.get('bnb').enabled && r.redeemChain('bnb').chainId === 56 && r.redeemChain().key === 'ethereum', 'named, with an RPC and a distributor, BNB opens; the default stays Ethereum');
r = build(cfg, { REDEEM_CHAINS: 'ethereum,solana' });
ok(r.unknown().join() === 'solana' && r.enabled().length === 1, 'an unknown name is reported and opens nothing');
r = build({ ...cfg, incentiveDistributorAddress: '' }, {});
ok(r.enabled().length === 0 && r.redeemChain().key === 'ethereum' && r.redeemChain().distributor === '', 'with no distributor configured nothing is open, as before');
r = build(cfg, { REDEEM_CHAINS: '' });
ok(r.enabled().length === 0, 'an empty REDEEM_CHAINS closes every chain');
r = build({ ...cfg, chainId: 31337 }, {});
ok(r.redeemChain().chainId === 31337 && r.enabled().length === 1, 'a test network stands in for the home chain');
r = build(cfg, { REDEEM_CHAINS: 'ethereum,bnb', REDEEM_BNB_RPC_URL: 'https://key:secret@bsc.example', REDEEM_BNB_DISTRIBUTOR: D });
ok(!JSON.stringify(r.publicList()).includes('secret') && !JSON.stringify(r.publicList()).includes('rpc.example'), 'the public list carries no RPC URL');
ok(Object.isFrozen(r.all()[0]), 'entries cannot be changed after the registry is built');

console.log(bad ? `\n${bad} of ${n} FAILED` : `\nall ${n} chain registry checks passed`);
process.exit(bad ? 1 : 0);
