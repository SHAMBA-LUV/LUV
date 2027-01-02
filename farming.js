// SPDX-License-Identifier: Apache-2.0
// farming.js: the season calculator. Arithmetic only: no network, no wallet, nothing kept.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id), box = $('season'); if (!box) return;
  const usd = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (n) => (n * 100).toFixed(1) + '%';
  const num = (id) => { const v = Number($(id).value); return Number.isFinite(v) && v >= 0 ? v : NaN; };
  // LUV takes 5% of the LUV half. In by the router and out as WETH: 1.95 parts go in and 1.8525 come back. In without the fee: 2 and 1.95.
  const COST = { open: 1 - 1.8525 / 1.95, exempt: 1 - 1.95 / 2 };
  const draw = () => {
    const pool = num('s-pool'), mine = num('s-mine'), others = num('s-others'), budget = num('s-budget'), days = num('s-days'), buy = num('s-buy');
    const ok = [pool, mine, others, budget, days, buy].every(Number.isFinite) && pool > 0 && mine > 0 && days > 0;
    $('s-bad').hidden = ok; $('s-out').hidden = !ok; if (!ok) return;
    const c = $('s-exempt').checked ? COST.exempt : COST.open, all = mine + others, got = budget * mine / all, net = got - mine * c, after = pool + all;
    const put = (id, t) => { $(id).textContent = t; };
    put('o-got', usd(got)); put('o-cost', usd(mine * c) + ' (' + pct(c) + ')'); put('o-net', usd(net) + ' (' + pct(net / mine) + ' over ' + days + ' days)');
    put('o-even', usd(all * c)); put('o-pool', usd(pool) + ' to ' + usd(after));
    put('o-buy', pct(buy / (pool / 2)) + ' before, ' + pct(buy / (after / 2)) + ' during');
    put('o-say', net > 0 ? 'The reward covers LUV’s fee. Price changes can still turn this into a loss.' : 'The reward does not cover LUV’s fee. A provider would lose, even if the price stood still.');
  };
  box.addEventListener('input', draw); draw();
})();
