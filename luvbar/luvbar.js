// SPDX-License-Identifier: Apache-2.0
// LUVbar + LUVsearch: GATERAGE/ragebarclient set up for luv.pythai.net. Nothing typed leaves this site.
// The search reads /rage-index.json (written by tools/luvsearch-index.mjs). The rows added here are the things LUV is for.
(function () {
  'use strict';
  var LUV = '0x2711111111683B8708cb9a48cBf36a51315F8254';
  var BUY = 'https://app.uniswap.org/swap?chain=mainnet&inputCurrency=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48&outputCurrency=' + LUV;
  var WORDS = [
    [/\b(send|give|gift|pay|transfer)\b/i, 'GIVE: send LUV from your wallet', 'wallet to wallet there is no fee', 'dapp.html'],
    [/\b(shar(e|ing)|invite|tell|caring)\b/i, 'SHARE: sharing is caring', 'share LUV, earn LUV', 'dapp.html'],
    [/\b(take|receive|address|qr)\b/i, 'TAKE: your receive address and LUV card', 'in your wallet', 'dapp.html'],
    [/\b(earn|drip|collect|free|drop)\b/i, 'EARN: the LUVdrip, a million a day', 'sign in and press COLLECT', 'dapp.html'],
    [/\b(work|task|campaign|reward)\b/i, 'WORK: tasks that pay LUV', 'in your wallet, under Share', 'dapp.html'],
    [/\b(buy|purchase|get luv)\b/i, 'BUY LUV on Uniswap', 'set slippage to 10%', BUY, true],
    [/\b(trade|sell|swap|price|chart)\b/i, 'TRADE: the chart, read from the pair', 'market trades carry the 5% fee', 'chart.html'],
    [/\b(lock|locker|liquidity|fund)\b/i, 'LOCK: the liquidity locker, and the LUVfund to come', 'read it from the chain', 'liqlock.html'],
    [/\b(vote|govern|dao)\b/i, 'VOTE: no vote is open', 'the roadmap says what comes next', 'roadmap.html'],
    [/\b(kill|burn|dead|destroy)\b/i, 'KILL: LUV sent to dEaD is gone forever', 'read this before you do', 'faq.html#yours'],
  ];
  function luv(q, home) {
    var go = function (p) { return /^https:/.test(p) ? p : new URL(p, home).href; }, rows = [];
    if (/^0x[0-9a-fA-F]{40}$/.test(q)) return [
      { first: true, title: 'The LUV card of ' + q.slice(0, 6) + '…' + q.slice(-4), note: 'its LUV, read from the chain', url: go('card.html?a=' + q) },
      { first: true, title: 'GIVE LUV to ' + q.slice(0, 6) + '…' + q.slice(-4), note: 'open your wallet and press SEND', url: go('dapp.html') }];
    WORDS.forEach(function (w) { if (w[0].test(q) && rows.length < 2) rows.push({ first: true, title: w[1], note: w[2], url: go(w[3]), external: !!w[4] }); });
    // sharing is caring: one row hands this very search to someone else
    var here = go('faq.html?q=' + encodeURIComponent(q));
    rows.push({ title: 'SHARE this search', note: 'sharing is caring', external: true,
      url: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent('LUV is priceless ❤ ' + q) + '&url=' + encodeURIComponent(here) });
    return rows;
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[data-luvbar]'), function (input) {
    var bar = RagebarClient.attach(input, { home: '/', actions: [luv], perPage: 9, texts: {
      searching: 'looking through LUV…', empty: 'Nothing here says that yet. Ask it another way, or ask us: luv@pythai.net',
      error: 'The index could not be read. The pages are all still here.', more: 'keep going…' } });
    var q = new URLSearchParams(location.search).get('q');
    if (bar && q) { input.value = q.slice(0, 120); bar.search(input.value); }
  });
})();
