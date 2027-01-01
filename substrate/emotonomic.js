/*!
 * DeltaVerse — emotonomic substrate (DVEmotonomic): the dial of measured feeling.
 *
 * The measurement organ of the emotonomics program ("form follows field"): sentiment
 * is what the community verifiably DOES on-chain — never self-report. This substrate
 * reads seven sensors from same-origin files only (CSP connect-src 'self'; the collector and
 * the backend alone talk to the chain and the ledger):
 *
 *   momentum  — LUV/ETH against its mean over the sampled window. In ETH, not dollars: between
 *               LUV trades the dollar price is ETH's price rescaled, so a dollar reading would
 *               measure ETH's mood, not LUV's.
 *   24H       — the change in LUV/ETH over the last day.
 *   depth     — the pool's ETH leg against the seed (every trade deepens the pool).
 *   flow      — the buy share of traded dollars, over the most recent of 24 hours, 7 days or
 *               30 days that holds at least MIN_SAMPLE trades. Fewer than that is not scored.
 *   activity  — how long since the last trade; silence reads as fear. Halves every 7 days.
 *   attention — the share of LUVdrip participants whose drip is running now (the ledger,
 *               counts only). Fewer than MIN_SAMPLE participants is not scored.
 *   holders   — the count of wallets holding 1 LUV or more. Shown, not scored: growth needs
 *               a history that is not kept yet.
 *
 * Composite = the mean of the sensors that are scored, on a 0..100 dial. The paper's scale runs
 * from fear to LUV; the face of the dial names the low end by what is observed there, stillness
 * (operator, 2027-01-01): STILL, QUIET, STEADY, WARM, LUV. A
 * sensor with too little behind it is shown with what it read and left out of the mean; it is
 * never filled with a neutral 50. Weights are equal and published; the instrument is PROPOSED
 * (docs/SENTIMENT.md, IV.3 and the thin-market objection).
 *
 * Zero dependencies · CSP-safe · self-boots into [data-emotonomic] mounts.
 * Reduced motion: the needle draws at its value without animation.
 */
(function (global) {
  'use strict';

  var REFRESH_MS = 5 * 60e3;             // mirror-only cadence
  var MIN_SAMPLE = 3;                    // fewer acts than this is shown, not scored
  var SEED_WETH = 0.051922968585348276;  // the ETH leg of the seed — depth X baseline
  var INK = '#160a0f', WINE = '#2b111c', SEAM = '#4a1f30', DIM = '#b98da0',
      CREAM = '#f6e7eb', GOLD = '#e3b25f', ROSE = '#ff4d6d', PINK = '#ff006e', UP = '#7ee2a8';
  var BANDS = [
    { max: 20, label: 'STILL', col: '#3fa9ff' },
    { max: 40, label: 'QUIET', col: '#8fc6ff' },
    { max: 60, label: 'STEADY', col: DIM },
    { max: 80, label: 'WARM', col: GOLD },
    { max: 101, label: 'LUV', col: PINK }
  ];

  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }
  function band(v) { for (var i = 0; i < BANDS.length; i++) if (v < BANDS[i].max) return BANDS[i]; return BANDS[BANDS.length - 1]; }

  function Dial(mount) {
    this.mount = mount;
    this.value = null;
    this.parts = {};
    this.reduced = false;
    try { this.reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* older engines */ }
  }

  // ── the sensors — each { id, name, value: 0..100 or null, read: what it saw } ──────────
  function sense(mkt, points, trades, holders, pulse, now) {
    var out = [], DAY = 864e5; now = now || Date.now();
    function add(id, name, value, read) { out.push({ id: id, name: name, value: value == null || isNaN(value) ? null : clamp(value, 0, 100), read: read }); }
    function pct(x) { var t = (x * 100).toFixed(2); if (Number(t) === 0) return 'level'; return (x > 0 ? '+' : '') + t + '%'; }

    // momentum and 24H, both in ETH per LUV (points are [t, usd, native])
    var nat = (points || []).filter(function (p) { return p && p[2] > 0; });
    if (nat.length > 8) {
      var sum = 0; nat.forEach(function (p) { sum += p[2]; });
      var mean = sum / nat.length, last = nat[nat.length - 1], dev = last[2] / mean - 1;
      var hours = Math.round((last[0] - nat[0][0]) / 36e5);
      add('momentum', 'momentum', 50 + dev / 0.20 * 50, pct(dev) + ' with the ' + hours + '-hour mean, in ETH');
      var ago = null; for (var i = nat.length - 1; i >= 0; i--) { if (nat[i][0] <= last[0] - DAY) { ago = nat[i]; break; } }
      if (ago) { var ch = last[2] / ago[2] - 1; add('h24', '24H', 50 + ch / 0.50 * 50, pct(ch) + ' in ETH over 24 hours'); }
      else add('h24', '24H', null, 'less than a day of samples');
    } else { add('momentum', 'momentum', null, 'not enough samples'); add('h24', '24H', null, 'not enough samples'); }

    // depth: the ETH leg against the seed; 1× = 50, 4× saturates (log2)
    var lq = mkt && mkt.liquidity && Number(mkt.liquidity.quote);
    if (lq > 0) add('depth', 'depth', 50 + Math.log(lq / SEED_WETH) / Math.log(2) / 2 * 50, (lq / SEED_WETH).toFixed(2) + '× the seed');
    else add('depth', 'depth', null, 'not read');

    // flow and activity, from the pair's own swap log ([tsMs, block, 'b'|'s', luv, weth, usd, …])
    var tr = (trades || []).filter(function (t) { return t && t[0] > 0; });
    if (trades) {
      var picked = null;
      [[1, '24 hours'], [7, '7 days'], [30, '30 days']].some(function (w) {
        var inw = tr.filter(function (t) { return t[0] > now - w[0] * DAY; });
        if (inw.length >= MIN_SAMPLE) { picked = { rows: inw, label: w[1] }; return true; }
        return false;
      });
      if (picked) {
        var buy = 0, all = 0; picked.rows.forEach(function (t) { var u = Number(t[5]) || 0; all += u; if (t[2] === 'b') buy += u; });
        add('flow', 'flow', all > 0 ? buy / all * 100 : null, Math.round(all > 0 ? buy / all * 100 : 0) + '% of traded dollars were buys, ' + picked.rows.length + ' trades in ' + picked.label);
      } else {
        var n30 = tr.filter(function (t) { return t[0] > now - 30 * DAY; }).length;
        add('flow', 'flow', null, n30 + (n30 === 1 ? ' trade' : ' trades') + ' in 30 days: too few to score');
      }
      if (tr.length) {
        var lastT = 0; tr.forEach(function (t) { if (t[0] > lastT) lastT = t[0]; });
        var days = Math.max(0, (now - lastT) / DAY);
        add('activity', 'activity', 100 * Math.pow(2, -days / 7), 'last trade ' + (days < 1 ? Math.round(days * 24) + ' hours' : Math.round(days) + ' days') + ' ago');
      } else add('activity', 'activity', null, 'no trades read');
    } else { add('flow', 'flow', null, 'not read'); add('activity', 'activity', null, 'not read'); }

    // attention: the ledger's counts (no identities)
    if (pulse && pulse.participants != null) {
      var P = Number(pulse.participants), C = Number(pulse.collectingNow) || 0, S = Number(pulse.shares7d) || 0;
      var what = C + ' of ' + P + (P === 1 ? ' participant' : ' participants') + ' collecting now, ' + S + (S === 1 ? ' share' : ' shares') + ' in 7 days';
      add('attention', 'attention', P >= MIN_SAMPLE ? C / P * 100 : null, P >= MIN_SAMPLE ? what : what + ': too few to score');
    } else add('attention', 'attention', null, 'not read');

    // holders: a count, not a score
    var hc = holders && Number(holders.count);
    add('holders', 'holders', null, hc > 0 ? hc + ' wallets hold 1 LUV or more (a count; growth is not measured yet)' : 'not read');
    return out;
  }

  Dial.prototype.compute = function (mkt, points, trades, holders, pulse, now) {
    // The chart feeds the dial its market reading and its own visible points (two arguments). The dial
    // keeps what it last read for itself: the whole history, the swap log, the holders and the ledger.
    var k = this.kept || (this.kept = {});
    if (arguments.length > 2) { k.points = points || k.points; k.trades = trades || k.trades; k.holders = holders || k.holders; k.pulse = pulse || k.pulse; }
    var sensors = sense(mkt, k.points || points, k.trades, k.holders, k.pulse, now), parts = {}, sum = 0, n = 0;
    sensors.forEach(function (s) { if (s.value !== null) { parts[s.id] = s.value; sum += s.value; n++; } });
    this.sensors = sensors; this.parts = parts;
    this.value = n ? sum / n : null;
    return this.value;
  };

  // ── render: a semicircle gauge + the component line ─────────────────────────
  Dial.prototype.render = function () {
    var m = this.mount;
    if (!m.__built) {
      m.__built = true;
      m.style.cssText += ';max-width:460px;margin:0 auto;text-align:center;font-family:ui-monospace,Menlo,monospace';
      var cv = document.createElement('canvas');
      cv.width = 640; cv.height = 360;
      cv.style.cssText = 'width:100%;max-width:320px;height:auto;display:block;margin:0 auto';
      cv.setAttribute('role', 'img');
      m.appendChild(cv);
      var lab = document.createElement('div');
      lab.className = 'emoto-label';
      lab.style.cssText = 'font-size:13px;letter-spacing:.18em;margin-top:2px;font-weight:700';
      m.appendChild(lab);
      var comps = document.createElement('div');
      comps.className = 'emoto-comps';
      comps.style.cssText = 'font-size:11px;line-height:1.35;color:' + DIM + ';margin-top:8px;text-align:left;overflow-wrap:anywhere';
      m.appendChild(comps);
      var doc = document.createElement('div');
      doc.style.cssText = 'font-size:10px;color:' + DIM + ';margin-top:4px;font-style:italic';
      doc.textContent = 'sentiment is what the community verifiably does on-chain — a proposed instrument';
      m.appendChild(doc);
    }
    var cv = m.querySelector('canvas'), ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height, cx = W / 2, cy = H - 40, R = 240;
    ctx.clearRect(0, 0, W, H);

    // the arc, banded fear → LUV
    var segs = [['#3fa9ff', 0, .2], ['#8fc6ff', .2, .4], ['#6b5560', .4, .6], [GOLD, .6, .8], [PINK, .8, 1]];
    segs.forEach(function (sg) {
      ctx.beginPath();
      ctx.arc(cx, cy, R, Math.PI * (1 + sg[1]), Math.PI * (1 + sg[2]));
      ctx.strokeStyle = sg[0]; ctx.lineWidth = 26; ctx.globalAlpha = 0.85; ctx.stroke();
    });
    ctx.globalAlpha = 1;
    // ticks at the band edges
    for (var i = 0; i <= 5; i++) {
      var a = Math.PI * (1 + i / 5);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (R - 20), cy + Math.sin(a) * (R - 20));
      ctx.lineTo(cx + Math.cos(a) * (R + 20), cy + Math.sin(a) * (R + 20));
      ctx.strokeStyle = SEAM; ctx.lineWidth = 3; ctx.stroke();
    }
    var lab = m.querySelector('.emoto-label'), comps = m.querySelector('.emoto-comps');
    if (this.value === null) {
      lab.textContent = 'measuring…'; lab.style.color = DIM;
      cv.setAttribute('aria-label', 'emotonomic dial — measuring');
      return;
    }
    var v = this.value, b = band(v);
    // the needle
    var na = Math.PI * (1 + v / 100);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(na + Math.PI / 2) * 8, cy + Math.sin(na + Math.PI / 2) * 8);
    ctx.lineTo(cx + Math.cos(na) * (R - 34), cy + Math.sin(na) * (R - 34));
    ctx.lineTo(cx + Math.cos(na - Math.PI / 2) * 8, cy + Math.sin(na - Math.PI / 2) * 8);
    ctx.closePath();
    ctx.fillStyle = CREAM; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 2 * Math.PI); ctx.fillStyle = b.col; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 2 * Math.PI); ctx.fillStyle = INK; ctx.fill();
    // the number
    ctx.font = '700 44px ui-monospace,Menlo,monospace';
    ctx.fillStyle = b.col; ctx.textAlign = 'center';
    ctx.fillText(Math.round(v), cx, cy - 60);
    ctx.font = '20px ui-monospace,Menlo,monospace';
    ctx.fillStyle = DIM;
    ctx.fillText('STILL', cx - R, cy + 30); ctx.fillText('LUV ❤', cx + R, cy + 30);
    cv.setAttribute('aria-label', 'emotonomic dial — ' + Math.round(v) + ' of 100, ' + b.label);

    lab.textContent = '☯ ' + Math.round(v) + ' — ' + b.label;
    lab.style.color = b.col;
    var rows = this.sensors || [], scored = rows.filter(function (s) { return s.value !== null; }).length;
    var kids = rows.map(function (s) {
      var row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:6.2em 2.4em 1fr;gap:8px;align-items:baseline;padding:3px 0;border-top:1px solid ' + SEAM;
      var n = document.createElement('span'); n.textContent = s.name; n.style.color = CREAM;
      var v = document.createElement('span'); v.textContent = s.value === null ? '—' : String(Math.round(s.value)); v.style.cssText = 'text-align:right;font-weight:700;color:' + (s.value === null ? DIM : band(s.value).col);
      var r = document.createElement('span'); r.textContent = s.read;
      row.appendChild(n); row.appendChild(v); row.appendChild(r); return row;
    });
    var foot = document.createElement('div');
    foot.style.cssText = 'padding-top:5px;border-top:1px solid ' + SEAM;
    foot.textContent = 'the dial is the equal-weight mean of the ' + scored + ' scored of ' + rows.length + ' sensors; a dash is shown, not scored';
    comps.replaceChildren.apply(comps, kids.concat([foot]));
  };

  Dial.prototype.tick = function () {
    var self = this, bust = 'v=' + Date.now();
    function get(u) { return fetch(u, { cache: 'no-store', credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
    Promise.all([get('market.json?' + bust), get('market-history.json?' + bust), get('market-trades.json?' + bust), get('market-holders.json?' + bust), get('/airdrop/pulse')]).then(function (rs) {
      if (!rs[0]) return;
      self.compute(rs[0], rs[1] && rs[1].points ? rs[1].points : rs[1], rs[2] && rs[2].trades ? rs[2].trades : null, rs[3], rs[4]);
      self.render();
    }).catch(function () { /* keep the last good frame */ });
  };

  Dial.prototype.start = function () {
    var self = this;
    this.render();
    this.tick();
    setInterval(function () { if (!document.hidden) self.tick(); }, REFRESH_MS);
    return this;
  };

  function boot() {
    var mounts = document.querySelectorAll('[data-emotonomic]');
    mounts.forEach(function (m) {
      if (!m.__emoto) m.__emoto = new Dial(m).start();
    });
  }
  if (global.document) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  global.DVEmotonomic = { Dial: Dial, sense: sense, MIN_SAMPLE: MIN_SAMPLE, version: '2.0.0' };
})(typeof window !== 'undefined' ? window : this);
