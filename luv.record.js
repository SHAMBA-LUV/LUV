/* luv.record.js: the wallet's own record, read from the public chain and kept in this browser.
 *
 * What it shows: the LUV transfers in and out of the signed-in wallet's address on Ethereum. That is public
 * data: anyone can read it for any address. This page reads it for the client's own address only, straight
 * from the browser to a public explorer (eth.blockscout.com), and saves it in this browser's storage so it is
 * there on the next visit. The LUV server is not asked and keeps no copy. "Forget" removes the saved copy;
 * it cannot remove anything from the chain.
 *
 * Amounts are whole numbers of wei (BigInt) from the log to the screen; nothing is rounded. */
(function (global) {
  'use strict';
  var LUV = '0x2711111111683B8708cb9a48cBf36a51315F8254';
  var API = 'https://eth.blockscout.com/api/v2/addresses/';
  var KEY = 'luv.record.v1.', MAX_PAGES = 6, STALE_MS = 10 * 60 * 1000, SHOWN = 12;
  var KNOWN = {
    '0x57d2085aa859a145cb107845ad03c0eaafbd8a31': 'the Uniswap pair', '0x2711111111683b8708cb9a48cbf36a51315f8254': 'the LUV token',
    '0x000000000000000000000000000000000000dead': 'the burn address', '0x0000000000000000000000000000000000000000': 'the zero address',
    '0x607e477ab12406a3294a7ba63817103f92d8f806': 'the distributor', '0xdf2c1836550c5711ef9c021cb0de86241dc1def3': 'the first airdrop',
    '0xc734e05a6e944d700fda948fe7b2d0bdf115b4dd': 'the LUVbus', '0x10f7ee226b16bea7f365dc1edef159fc1957d169': 'bankon.eth'
  };
  var isAddr = function (a) { return typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a); };

  /** wei (string or BigInt) as LUV, exact: grouped whole part, and the fraction with trailing zeros dropped. */
  function luvOf(wei) {
    var s = BigInt(wei).toString().padStart(19, '0'), whole = s.slice(0, -18).replace(/\B(?=(\d{3})+$)/g, ','), frac = s.slice(-18).replace(/0+$/, '');
    return whole + (frac ? '.' + frac : '');
  }
  /** One explorer row as the small row this page keeps, or null when it is not this address's LUV transfer. */
  function rowOf(item, me) {
    try {
      var from = item.from && item.from.hash, to = item.to && item.to.hash, v = item.total && item.total.value, tx = item.transaction_hash || item.tx_hash;
      if (!isAddr(from) || !isAddr(to) || !/^\d+$/.test(String(v)) || !/^0x[0-9a-fA-F]{64}$/.test(tx)) return null;
      if (item.token && item.token.address_hash && item.token.address_hash.toLowerCase() !== LUV.toLowerCase()) return null;
      var m = me.toLowerCase(), out = from.toLowerCase() === m, inn = to.toLowerCase() === m;
      if (!out && !inn) return null;
      var t = Date.parse(item.timestamp);
      return { t: isNaN(t) ? 0 : t, block: Number(item.block_number) || 0, log: Number(item.log_index) || 0, dir: out && inn ? 'self' : out ? 'out' : 'in',
        wei: String(v), other: out ? to : from, tx: tx };
    } catch (e) { return null; }
  }
  /** Old rows and new rows as one list, one row per (transaction, log), newest first. */
  function merge(a, b) {
    var seen = {}, out = [];
    (b || []).concat(a || []).forEach(function (r) { if (!r) return; var k = r.tx + ':' + r.log; if (!seen[k]) { seen[k] = 1; out.push(r); } });
    return out.sort(function (x, y) { return y.block - x.block || y.log - x.log; });
  }
  function load(addr) { try { var d = JSON.parse(localStorage.getItem(KEY + addr.toLowerCase()) || 'null'); return d && Array.isArray(d.rows) ? d : null; } catch (e) { return null; } }
  function save(addr, rows) { var d = { v: 1, address: addr, chainId: 1, token: LUV, savedAt: Date.now(), rows: rows }; try { localStorage.setItem(KEY + addr.toLowerCase(), JSON.stringify(d)); } catch (e) { /* storage off or full: shown, not kept */ } return d; }
  function forget(addr) { try { localStorage.removeItem(KEY + addr.toLowerCase()); } catch (e) { /* storage off */ } }

  async function read(addr, fetchImpl) {
    var f = fetchImpl || fetch, rows = [], q = '?type=ERC-20&token=' + LUV, next = null;
    for (var page = 0; page < MAX_PAGES; page++) {
      var url = API + addr + '/token-transfers' + q + (next ? '&' + Object.keys(next).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(next[k]); }).join('&') : '');
      var r = await f(url, { credentials: 'omit', cache: 'no-store' });
      if (!r.ok) throw new Error('explorer ' + r.status);
      var d = await r.json();
      (d.items || []).forEach(function (i) { var row = rowOf(i, addr); if (row) rows.push(row); });
      next = d.next_page_params; if (!next) return { rows: rows, whole: true };
    }
    return { rows: rows, whole: false };
  }

  // ── the page ────────────────────────────────────────────────────────────────
  function boot() {
    var box = document.getElementById('record'); if (!box) return;
    var list = document.getElementById('recordlist'), note = document.getElementById('recordnote'), more = document.getElementById('recordmore');
    var addr = null, all = false, busy = false, state = null;
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function who(a) { return KNOWN[a.toLowerCase()] || (a.slice(0, 6) + '…' + a.slice(-4)); }
    function paint() {
      var rows = state ? state.rows : [];
      list.replaceChildren.apply(list, (all ? rows : rows.slice(0, SHOWN)).map(function (r) {
        var li = el('li', 'rec ' + r.dir);
        li.appendChild(el('span', 'rec-when', r.t ? new Date(r.t).toISOString().slice(0, 16).replace('T', ' ') : 'block ' + r.block));
        li.appendChild(el('span', 'rec-amt', (r.dir === 'out' ? '− ' : r.dir === 'in' ? '+ ' : '') + luvOf(r.wei) + ' LUV'));
        var w = el('span', 'rec-who', r.dir === 'out' ? 'to ' + who(r.other) : r.dir === 'in' ? 'from ' + who(r.other) : 'to itself'); w.title = r.other; li.appendChild(w);
        var a = el('a', 'rec-tx', 'transaction'); a.href = 'https://etherscan.io/tx/' + r.tx; a.target = '_blank'; a.rel = 'noopener'; li.appendChild(a);
        return li;
      }));
      more.hidden = all || rows.length <= SHOWN; more.textContent = 'Show all ' + rows.length;
      document.getElementById('recordsave').disabled = !rows.length; document.getElementById('recordforget').disabled = !state;
      if (!state) note.textContent = 'Nothing is kept here yet.';
      else note.textContent = (rows.length ? rows.length + (rows.length === 1 ? ' transfer' : ' transfers') : 'No LUV transfers') + ' for this address, read from Ethereum ' + new Date(state.savedAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC and kept in this browser.' + (state.whole === false ? ' The list is long: the newest are shown.' : '');
    }
    async function update() {
      if (!addr || busy) return; busy = true; var b = document.getElementById('recordupdate'); b.disabled = true; note.textContent = 'Reading the chain…';
      try { var got = await read(addr); state = save(addr, merge(state && state.rows, got.rows)); state.whole = got.whole; paint(); }
      catch (e) { paint(); note.textContent = 'The public record could not be read just now. ' + (state ? 'What was kept earlier is shown.' : 'Try again in a moment.'); }
      busy = false; b.disabled = false;
    }
    function use(a) {
      if (!isAddr(a) || (addr && a.toLowerCase() === addr.toLowerCase())) return;
      addr = a; all = false; state = load(a); box.hidden = false; paint();
      if (!state || Date.now() - state.savedAt > STALE_MS) update();
    }
    document.getElementById('recordupdate').addEventListener('click', update);
    more.addEventListener('click', function () { all = true; paint(); });
    document.getElementById('recordforget').addEventListener('click', function () { if (!addr) return; forget(addr); state = null; paint(); note.textContent = 'The copy kept in this browser is removed. The chain keeps its own record.'; });
    document.getElementById('recordsave').addEventListener('click', function () {
      if (!state) return; var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'LUV-record-' + addr + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    var src = document.getElementById('youwallet');
    if (src) { var see = function () { use((src.textContent || '').trim()); }; new MutationObserver(see).observe(src, { childList: true, characterData: true, subtree: true }); see(); }
  }
  if (global.document) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot(); }
  global.LUVRecord = { luvOf: luvOf, rowOf: rowOf, merge: merge, read: read, LUV: LUV };
})(typeof window !== 'undefined' ? window : this);
