/* breakeven.js: when a REDEEM pays for its gas, per chain, from live figures.
 * Two same-origin reads, no key: /market.json (the oracle: what 1 trillion LUV costs to buy, from the pair's
 * reserves) and /airdrop/breakeven (what one redeem costs in gas on each chain, read hourly by the server).
 * Everything shown is arithmetic on those two. Figures are rounded for reading only. */
(function () {
  'use strict';
  var box = document.querySelector('[data-breakeven]'); if (!box) return;
  var DRIP = 1000000, T = 1e12;   // LUV a day from the drip; one trillion
  function el(tag, attrs, kids) { var e = document.createElement(tag); for (var k in attrs || {}) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); } (kids || []).forEach(function (c) { e.appendChild(c); }); return e; }
  function usd(x) { if (x == null) return 'not read'; if (x >= 1) return '$' + x.toFixed(2); if (x >= 0.01) return '$' + x.toFixed(3); return '$' + Number(x.toPrecision(2)).toString(); }
  function luv(x) {   // a count of LUV, in words a person reads
    if (x >= 1e12) return (x / 1e12).toFixed(x >= 1e13 ? 0 : 2) + ' trillion';
    if (x >= 1e9) return (x / 1e9).toFixed(x >= 1e10 ? 0 : 1) + ' billion';
    if (x >= 1e6) return (x / 1e6).toFixed(x >= 1e7 ? 0 : 1) + ' million';
    return Math.ceil(x).toLocaleString('en-US');
  }
  function days(x) { var d = x / DRIP; return d >= 730 ? Math.round(d / 365).toLocaleString('en-US') + ' years' : Math.ceil(d).toLocaleString('en-US') + ' days'; }
  function get(u) { return fetch(u, { cache: 'no-store', credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); }

  function draw(m, b) {
    var p = m && m.quotes && m.quotes.buy1T && Number(m.quotes.buy1T.usd);   // dollars for 1 trillion LUV, bought
    if (!(p > 0) || !b || !b.chains) { box.textContent = 'The live figures could not be read just now. The price is on this page above; the gas is read again within the hour.'; return; }
    var steps = [p, 1.17, 11.17].filter(function (x, i) { return i === 0 || x > p; });
    var head = el('tr', {}, [el('th', { text: 'Chain' }), el('th', { text: 'One redeem costs' })].concat(steps.map(function (x, i) {
      return el('th', { text: i === 0 ? 'Pays for itself at (1T = ' + usd(x) + ', now)' : 'If 1T = ' + usd(x) + ' (' + (x / p).toFixed(1) + '× now)' }); })).concat([el('th', { text: 'The drip alone takes' })]));
    var rows = b.chains.map(function (c) {
      var fee = c.feeUsd, tds = [el('td', { text: c.name + (c.open ? '' : ' (redeem not open)') }), el('td', { class: 'n', text: fee == null ? 'not read' : usd(fee) + ' (' + Number(Number(c.feeCoin).toPrecision(3)) + ' ' + c.gasCoin + ')' })];
      steps.forEach(function (x) { tds.push(el('td', { class: 'n', text: fee == null ? '—' : luv(fee / x * T) + ' LUV' })); });
      tds.push(el('td', { class: 'n', text: fee == null ? '—' : days(fee / p * T) }));
      return el('tr', {}, tds);
    });
    var note = el('p', { class: 'small', text: 'Read now: 1 trillion LUV costs ' + usd(p) + ' to buy (from the pair\u2019s reserves, ' + new Date(m.t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC). Gas read '
      + (b.refreshedAt ? b.refreshedAt.slice(0, 16).replace('T', ' ') + ' UTC' : 'not yet') + ' for a redeem of ' + Number(b.redeemGas).toLocaleString('en-US') + ' gas, and read again every hour. "Pays for itself" is the balance whose market price equals the gas. The drip is ' + DRIP.toLocaleString('en-US') + ' LUV a day; shares and proven actions add to it.' });
    box.replaceChildren(el('div', { class: 'tblwrap' }, [el('table', { class: 'ledgertbl' }, [el('thead', {}, [head]), el('tbody', {}, rows)])]), note);
    box.dataset.ready = '1';
  }
  function load() { Promise.all([get('market.json'), get('/airdrop/breakeven')]).then(function (r) { draw(r[0], r[1]); }, function () { draw(null, null); }); }
  load(); setInterval(function () { if (!document.hidden) load(); }, 5 * 60 * 1000);
})();
