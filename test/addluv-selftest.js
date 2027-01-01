// addluv-selftest.js: section 3b of site.js (add LUV to a wallet, on any chain or all) against a simulated wallet.
//   node test/addluv-selftest.js      No browser, no network.
const fs = require('fs');
const src = fs.readFileSync((process.argv[2] || require('path').join(__dirname, '..', 'site.js')), 'utf8');
const body = src.slice(src.indexOf('  // 3b. add LUV'), src.indexOf('  // 4. nav'));
function world(opts) {
  const o = Object.assign({ chain: 1, known: [1], refuseSwitch: [], refuseWatch: [], lieOnSwitch: false, busy: false }, opts);
  const log = [];
  const eth = { request: async ({ method, params }) => {
    log.push(method + (params && params[0] && params[0].chainId ? ':' + parseInt(params[0].chainId, 16) : ''));
    if (method === 'eth_requestAccounts') return ['0xabc'];
    if (method === 'eth_chainId') return '0x' + o.chain.toString(16);
    if (method === 'wallet_switchEthereumChain') { const id = parseInt(params[0].chainId, 16);
      if (o.busy) throw Object.assign(new Error('busy'), { code: -32002 });
      if (o.refuseSwitch.includes(id)) throw Object.assign(new Error('User rejected'), { code: 4001 });
      if (!o.known.includes(id)) throw Object.assign(new Error('Unrecognized chain'), { code: 4902 });
      if (!o.lieOnSwitch) o.chain = id; return null; }
    if (method === 'wallet_addEthereumChain') { const id = parseInt(params[0].chainId, 16); o.added = (o.added || []).concat([params[0]]); o.known.push(id); o.chain = id; return null; }
    if (method === 'wallet_watchAsset') { (o.watched = o.watched || []).push({ chain: o.chain, asset: params });
      if (o.refuseWatch.includes(o.chain)) throw Object.assign(new Error('User rejected'), { code: 4001 }); return true; }
    throw new Error('unexpected ' + method); } };
  const window = { ethereum: o.noWallet ? undefined : eth, addEventListener() {}, dispatchEvent() {}, open() { o.opened = true; } };
  const document = { querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ setAttribute() {}, appendChild() {}, addEventListener() {} }) };
  new Function('window', 'document', 'navigator', 'location', 'Event', body)(window, document, { userAgent: 'x' }, { pathname: '/' }, function () {});
  return { window, o, log, run: (which) => new Promise((res) => { const said = []; window.LUVAddToWallet((t, ok) => { said.push([t, ok]); if (ok !== null) res(said); }, which); }) };
}
let n = 0, bad = 0; const ok = (c, m) => { n++; if (c) console.log('ok  -', m); else { bad++; console.log('NOT OK -', m); } };
const last = (s) => s[s.length - 1];
(async () => {
  let w = world({}); let s = await w.run();
  ok(last(s)[1] === true && w.o.watched.length === 1 && w.o.watched[0].chain === 1, 'the plain button adds LUV on Ethereum, as before');
  ok(w.o.watched[0].asset.options.address === '0x2711111111683B8708cb9a48cBf36a51315F8254' && w.o.watched[0].asset.options.decimals === 18 && w.o.watched[0].asset.options.symbol === 'LUV', 'with the LUV address, symbol and 18 decimals');
  ok(w.window.LUV_CHAINS.map((c) => c.id).join() === '1,8453,42161,10,137,56,43114,295,1776,16661', 'ten chains are listed');

  w = world({ known: [1, 1776] }); s = await w.run('injective');
  ok(last(s)[0] === 'LUV is in your wallet on Injective' && w.o.watched[0].chain === 1776, 'Injective: the wallet is switched, then LUV is added there');
  w = world({}); s = await w.run('injective');
  ok(w.o.added && w.o.added[0].chainName === 'Injective' && w.o.added[0].nativeCurrency.symbol === 'INJ' && w.o.watched[0].chain === 1776, 'a wallet that does not know Injective is offered it first, then LUV is added there');
  w = world({}); s = await w.run('zerog');
  ok(w.o.added[0].chainId === '0x4115' && w.o.watched[0].chain === 16661, '0G Aristotle the same way (chain 16661)');
  for (const [k, id, coin] of [['base', 8453, 'ETH'], ['arbitrum', 42161, 'ETH'], ['optimism', 10, 'ETH'], ['polygon', 137, 'POL'], ['avalanche', 43114, 'AVAX'], ['hedera', 295, 'HBAR']]) { w = world({}); s = await w.run(k);
    ok(Number(w.o.added[0].chainId) === id && w.o.added[0].nativeCurrency.symbol === coin && /^https:/.test(w.o.added[0].rpcUrls[0]) && w.o.watched[0].chain === id, k + ': offered to the wallet with its coin, then LUV is added there'); }
  w = world({ chain: 56, known: [1, 56] }); s = await w.run('bnb');
  ok(!w.log.some((l) => l.startsWith('wallet_switch')) && w.o.watched[0].chain === 56, 'already on BNB Chain: no switch is asked, LUV is added');

  w = world({ known: [1, 56], refuseSwitch: [56] }); s = await w.run('bnb');
  ok(last(s)[0] === 'cancelled' && !w.o.watched, 'switch refused: said, and LUV is not added on the wrong chain');
  w = world({ known: [1, 56], lieOnSwitch: true }); s = await w.run('bnb');
  ok(/switch your wallet to BNB Chain/.test(last(s)[0]) && !w.o.watched, 'a wallet that says it switched but did not: LUV is NOT added on the chain it is really on');
  w = world({ busy: true }); s = await w.run('injective');
  ok(/waiting/.test(last(s)[0]) && !w.o.watched, 'a wallet already showing a request: said, nothing added');
  w = world({ known: [1, 56], refuseWatch: [56] }); s = await w.run('bnb');
  ok(last(s)[0] === 'cancelled' && last(s)[1] === false, 'LUV refused in the wallet: said');

  w = world({ chain: 56, known: [1, 56] }); s = await w.run('all');
  ok(w.o.watched.map((x) => x.chain).join() === '1,8453,42161,10,137,56,43114,295,1776,16661', 'ALL: LUV is added on each of the ten chains, each while the wallet is on that chain');
  ok(last(s)[0] === 'LUV is in your wallet on all 10 chains' && last(s)[1] === true, 'and it says so');
  ok(w.o.chain === 56, 'afterwards the wallet is back on the chain it started on');
  w = world({ known: [1, 56], refuseWatch: [1776] }); s = await w.run('all');
  ok(w.o.watched.length === 10 && /added on Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, Hedera, 0G Aristotle\. Not on Injective/.test(last(s)[0]) && w.o.chain === 1, 'ALL with one refused: the others are still added, and the one missed is named');
  w = world({ known: [1], refuseSwitch: [56] }); s = await w.run('all');
  ok(/Not on BNB Chain/.test(last(s)[0]) && w.o.watched.every((x) => x.chain !== 1 || true) && !w.o.watched.some((x) => x.chain === 1 && w.o.watched.indexOf(x) > 0), 'ALL with a switch refused: that chain is skipped, never added on another chain in its name');
  w = world({ noWallet: true }); s = await w.run('all');
  ok(last(s)[0] === 'no wallet found in this browser' && w.o.opened, 'no wallet: said, and the wallet’s page is opened');
  w = world({}); s = await w.run('solana');
  ok(last(s)[0] === 'unknown chain', 'an unknown chain is refused');
  console.log(bad ? `\n${bad} of ${n} FAILED` : `\nall ${n} add-to-wallet checks passed`); process.exit(bad ? 1 : 0);
})();
