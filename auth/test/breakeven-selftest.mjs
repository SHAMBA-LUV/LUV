// breakeven-selftest.mjs: the redeem-gas reader, with the network stood in for. node test/breakeven-selftest.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const B = require('../src/breakeven.js');
let n = 0, bad = 0; const ok = (c, what) => { n++; if (!c) { bad++; console.log('not ok', what); } else console.log('ok', what); };
const chains = () => [
  { key: 'ethereum', name: 'Ethereum', chainId: 1, gasCoin: 'ETH', priceId: 'coingecko:ethereum', walletRpc: 'https://eth.example', enabled: true, market: true },
  { key: 'zerog', name: '0G Aristotle', chainId: 16661, gasCoin: '0G', priceId: 'coingecko:zero-gravity', walletRpc: 'https://0g.example' },
  { key: 'norpc', name: 'No node', chainId: 9, gasCoin: 'X', priceId: 'coingecko:x', walletRpc: '' }];
let t = 1_800_000_000_000, calls = 0, down = false, gas = { 'https://eth.example': '0x3b9aca00', 'https://0g.example': '0xee6b2800' };   // 1 gwei, 4 gwei
const fetchImpl = async (url) => { calls++; if (down) throw new Error('down');
  if (url.startsWith('https://coins.llama.fi')) return { ok: true, json: async () => ({ coins: { 'coingecko:ethereum': { price: 2000 }, 'coingecko:zero-gravity': { price: 0.05 } } }) };
  return { ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, result: gas[url] }) }; };
const be = B.make({ chains, redeemGas: 125000n, fetchImpl, now: () => t });

ok(B.coinOf(125000n * 10n ** 9n) === '0.000125', 'wei to coin is exact: 125,000 gas at 1 gwei is 0.000125');
ok(B.coinOf(1n) === '0.000000000000000001' && B.coinOf(0n) === '0' && B.coinOf(10n ** 18n) === '1', 'one wei, zero and one coin');
let r = await be.get(); const eth = r.chains[0], zg = r.chains[1], none = r.chains[2];
ok(eth.feeWei === '125000000000000' && eth.feeCoin === '0.000125' && Math.abs(eth.feeUsd - 0.25) < 1e-12, 'Ethereum: 0.000125 ETH at $2000 is $0.25');
ok(zg.feeCoin === '0.0005' && Math.abs(zg.feeUsd - 0.000025) < 1e-15 && zg.open === false, '0G: 0.0005 coin at $0.05 is $0.000025, and it is marked not open');
ok(eth.open === true && none.feeUsd === null && none.readAt === null, 'an open chain says so; a chain with no node is given as not read');
const c1 = calls; await be.get(); ok(calls === c1, 'a second ask inside the hour reads nothing');
t += B.TTL_MS; down = true; r = await be.get();
ok(r.chains[0].feeCoin === '0.000125' && r.chains[0].readAt === eth.readAt, 'when the network is down the last good reading is kept, with its own time');
down = false; gas['https://eth.example'] = '0x77359400'; t += B.TTL_MS; r = await be.get();   // 2 gwei
ok(r.chains[0].feeCoin === '0.00025' && r.chains[0].readAt !== eth.readAt, 'after an hour it is read again');
gas['https://0g.example'] = 'nonsense'; t += B.TTL_MS; r = await be.get();
ok(r.chains[1].feeCoin === '0.0005', 'an answer that is not a number changes nothing');
console.log(`\n${n - bad}/${n} passed`); process.exit(bad ? 1 : 0);
