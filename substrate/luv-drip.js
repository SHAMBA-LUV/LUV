// SPDX-License-Identifier: GPL-3.0-or-later
/*!
 * SHAMBA LUV — luv-drip.js: the LUVdrip. A MILLION LUV A DAY, EARNED BY LOGGING IN.
 *
 * THE RULE. Sign in and 1,000,000 LUV begins to drip. It keeps dripping for the ENTIRE
 * 24 HOURS the login armed — against the wall clock, tab open or closed, session alive or
 * not — until that window's million is complete. The NEXT million starts on the NEXT login.
 *
 * THE RATE. One million LUV over one day:
 *     1,000,000 LUV / 86,400 s = 11.574074… LUV per second
 *   = one LUV every 86.4 ms  (a LUV lands ~11.57 times a second, all day long)
 *   = 11,574,074,074,074,074,074 wei/s and 2/27 of a wei more (cap ÷ 86,400; the ledger never uses this rate,
 *     it multiplies first and divides last: cap × elapsed ms ÷ 86,400,000, floored to the wei)
 *
 * THE METER NEVER COUNTS PER-SECOND. What the window has earned is a PURE FUNCTION OF TIME:
 *     earned = cap × min(now − windowStart, 24h) ÷ 24h
 * so a closed tab, a slow frame, or a page reload changes nothing — the display simply
 * re-reads the clock. The BACKEND ledger computes the identical function over the identical
 * window (auth/src/actions/drip.js); this meter shows what the server already owes you.
 *
 * ACCUMULATE, then REDEEM (the two are deliberately separate):
 *   the drip fills the window  →  settled LUV joins your accumulated TALLY (server-side,
 *   growing across windows, costing nothing)  →  REDEEM delivers the whole tally on-chain in
 *   ONE transaction: IncentiveDistributor.redeemWithSignature(). Whoever SENDS that
 *   transaction pays its gas — you, from your own wallet (it needs ETH), or the project,
 *   sponsoring it for you. The LUV lands on you either way.
 *
 * cypherpunk2048 / CSP-safe: external file, no inline JS, no third-party calls. Honors
 * prefers-reduced-motion. Full-width integer wei for the tally; rounding is display-only.
 */
(function (global) {
  'use strict';

  var DAY_SEC = 86400;
  var DAY_MS = 86400000;
  var DEFAULT_DAILY = 1000000;                       // ONE MILLION LUV per day
  var RATE = DEFAULT_DAILY / DAY_SEC;                // 11.574074… LUV/s
  var MS_PER_LUV = DAY_MS / DEFAULT_DAILY;           // 86.4 ms — one LUV at a time

  function now() { return Date.now(); }
  // SCIEN·TIFIC accuracy: an amount is a whole number of wei (10^-18 LUV). The figure on screen is
  // that number with the point put in and the digits past `dp` cut off, never rounded up: the meter
  // may show a hair less than the ledger holds, and never more.
  var WEI = BigInt('1000000000000000000');
  var DAY_MS_N = BigInt(DAY_MS);
  function toBig(v) { try { return BigInt(v || 0); } catch (e) { return BigInt(0); } }
  function fmtWei(wei, dp) {
    wei = toBig(wei); if (wei < 0) wei = BigInt(0);
    dp = dp === undefined ? 2 : dp;
    var whole = (wei / WEI).toLocaleString('en-US');
    if (!dp) return whole;
    var frac = (wei % WEI).toString().padStart(18, '0').slice(0, dp);
    return whole + '.' + frac;
  }
  function clock(s) {
    s = Math.max(0, Math.floor(s));
    var p = function (n) { return String(n).padStart(2, '0'); };
    var d = Math.floor(s / 86400), t = p(Math.floor((s % 86400) / 3600)) + ':' + p(Math.floor((s % 3600) / 60)) + ':' + p(s % 60);
    return d ? d + ' d ' + t : t;
  }

  /** The window's earned LUV at `atMs`: cap × elapsed ÷ 24h, clamped to [0, cap]. */
  function earnedAt(startMs, dailyLuv, atMs) {
    var elapsed = atMs - startMs;
    if (!(elapsed > 0)) return 0;
    if (elapsed > DAY_MS) elapsed = DAY_MS;
    return dailyLuv * (elapsed / DAY_MS);
  }

  /**
   * @param {object} opts
   *   mount      element or selector to render into
   *   dailyLuv   the day's amount (default 1,000,000)
   *   identity   label only — the ledger lives on the server
   *   sync       server state from GET /airdrop/drip:
   *              { windowStartedAt, windowEndsAt, serverNow, accrued, full, ... } (epoch seconds)
   */
  function Drip(opts) {
    opts = opts || {};
    this.dailyLuv = opts.dailyLuv || DEFAULT_DAILY;
    this.rate = this.dailyLuv / DAY_SEC;
    this.id = opts.identity || 'participant';
    this.mount = typeof opts.mount === 'string' ? document.querySelector(opts.mount) : opts.mount;
    this.dp = [0, 2, 6, 18].indexOf(opts.dp) >= 0 ? opts.dp : 18;  // decimal places shown. The standard is all 18; a press on the figure steps 18 → 0 → 2 → 6 → 18
    this._reduced = false;
    try { this._reduced = global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    // Until the server answers, the meter shows a window that has not been armed.
    this.state = { startMs: 0, endMs: 0, armed: false, accruedWei: '0', skewMs: 0, full: false, windowWei: BigInt(0), capWei: BigInt(0), syncMs: 0, windowMs: DAY_MS };
    this.windowLuv = this.dailyLuv;   // what this window holds: a day's LUV, or a week's for a loyal participant
    if (opts.sync) this.sync(opts.sync);
  }

  /**
   * Take the server's word for the window and the tally. Client clocks drift, so we keep the
   * server's skew and count against IT — the meter and the ledger never disagree.
   */
  Drip.prototype.sync = function (s) {
    if (!s || s.eligible === false) { this.state.armed = false; this.render(); return this; }
    // `receivedAt` is when the page got this reading; the same reading may be painted again later
    var localNow = s.receivedAt || now();
    this.state.skewMs = s.serverNow ? localNow - s.serverNow * 1000 : 0;
    this.state.startMs = (s.windowStartedAt || 0) * 1000;
    this.state.endMs = (s.windowEndsAt || 0) * 1000;
    this.state.accruedWei = s.accrued || '0';
    this.state.heldWei = s.heldWei || '0';
    this.state.full = !!s.full;
    this.state.armed = true;
    if (s.dailyLuv) { this.dailyLuv = Number(s.dailyLuv); this.rate = this.dailyLuv / DAY_SEC; }
    // The ledger's own figure for this window, to the wei, and the moment this page received it.
    // Between two readings the meter adds cap × (time since) ÷ 24h in whole wei, as the ledger does.
    this.state.capWei = s.capWei ? toBig(s.capWei) : BigInt(this.dailyLuv) * WEI;
    // A window is a day, or a week once the participant is loyal. The server says which; the
    // meter divides by the window's own length, exactly as the ledger does.
    var len = Number(s.windowMs) || (this.state.endMs - this.state.startMs);
    this.state.windowMs = len > 0 && s.windowMs !== undefined ? Math.round(len) : DAY_MS;
    this.windowLuv = Number(this.state.capWei / WEI);
    this.state.windowWei = s.windowWei !== undefined ? toBig(s.windowWei) : s.collectable !== undefined ? toBig(s.collectable) : null;
    this.state.syncMs = localNow;
    this.render();
    return this;
  };

  /** Server time, from the local clock corrected by the skew measured at the last sync. */
  Drip.prototype.serverNowMs = function () { return now() - this.state.skewMs; };

  /** What COLLECT would bank at this moment, in wei: the ledger's last figure plus what has dripped since, capped at the day's amount. */
  Drip.prototype.liveWei = function () {
    var st = this.state; if (!st.armed) return BigInt(0);
    var cap = st.capWei, w;
    if (st.windowWei === null) {              // an older server: count from the window's start
      var el = this.serverNowMs() - st.startMs; if (!(el > 0)) return BigInt(0);
      w = cap * BigInt(Math.min(st.windowMs, Math.floor(el))) / BigInt(st.windowMs);
    } else {
      var since = now() - st.syncMs; if (!(since > 0) || st.full) since = 0;
      if (st.endMs && this.serverNowMs() >= st.endMs) return cap;
      w = st.windowWei + cap * BigInt(Math.min(st.windowMs, Math.floor(since))) / BigInt(st.windowMs);
    }
    return w > cap ? cap : w;
  };
  /** LUV earned inside the current window, right now (a plain number, for the bar only). */
  Drip.prototype.windowLuv = function () {
    if (!this.state.armed) return 0;
    return Number(this.liveWei() / BigInt(1000000000000)) / 1e6;
  };
  /** Is the million still flowing, or is this window complete? */
  Drip.prototype.flowing = function () {
    return this.state.armed && this.liveWei() < this.state.capWei;
  };
  Drip.prototype.full = function () { return this.state.armed && !this.flowing(); };
  /** Seconds until this window's million completes. */
  Drip.prototype.remaining = function () {
    return Math.max(0, (this.state.endMs - this.serverNowMs()) / 1000);
  };
  /** The accumulated tally the server holds for this participant, in wei (a string). */
  Drip.prototype.accruedWei = function () { return this.state.accruedWei; };

  /** Build the meter once; after that only its text and the bar's width change. */
  Drip.prototype.build = function () {
    var el = function (tag, cls, parent) {
      var n = document.createElement(tag); n.className = cls; if (parent) parent.appendChild(n); return n;
    };
    var root = el('div', 'drip-flow');
    var parts = { root: root };
    parts.label = el('div', 'drip-label', root);
    var amt = el('div', 'drip-amt', root);
    parts.whole = el('span', 'drip-whole', amt);
    parts.frac = el('span', 'drip-frac', amt);
    // the 18 places in six groups of three, each one a thousand times finer than the one before:
    // milli · micro · nano · pico · femto · atto. The last digit is one wei.
    parts.dot = el('span', 'drip-dot', parts.frac);
    parts.g = [];
    for (var gi = 0; gi < 6; gi++) parts.g.push(el('span', 'drip-g drip-g' + gi, parts.frac));
    parts.unit = el('span', 'drip-unit', amt); parts.unit.textContent = 'LUV';
    // the amount ticks many times a second: screen readers get the progress bar, and this as a button
    var self = this;
    amt.setAttribute('role', 'button'); amt.tabIndex = 0;
    amt.addEventListener('click', function () { self.nextDp(); });
    amt.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); self.nextDp(); } });
    parts.amt = amt;
    parts.bar = el('div', 'drip-bar', root);
    parts.bar.setAttribute('role', 'progressbar');
    parts.bar.setAttribute('aria-label', 'LUVdrip today');
    parts.bar.setAttribute('aria-valuemin', '0'); parts.bar.setAttribute('aria-valuemax', '100');
    parts.fill = el('span', '', parts.bar);
    var foot = el('div', 'drip-meta', root);
    parts.of = el('span', '', foot); parts.left = el('span', 'drip-left', foot);
    this.mount.replaceChildren(root);
    this._parts = parts;
    this._last = {};
  };
  /** Step the decimal places full circle: whole number → 2 → 6 → 18 → whole number. Display only; the ledger keeps all 18. */
  Drip.prototype.nextDp = function () { return this.setDp(this.dp === 0 ? 2 : this.dp === 2 ? 6 : this.dp === 6 ? 18 : 0, true); };
  Drip.prototype.setDp = function (dp, tell) {
    this.dp = [0, 2, 6, 18].indexOf(dp) >= 0 ? dp : 18;
    this.render();
    if (tell && typeof this.onDp === 'function') { try { this.onDp(this.dp); } catch (e) {} }
    return this.dp;
  };
  Drip.prototype.put = function (key, node, text) {
    if (this._last[key] !== text) { this._last[key] = text; node.textContent = text; }
  };

  Drip.prototype.render = function () {
    if (!this.mount) return;
    if (!this._parts || this._parts.root.parentNode !== this.mount) this.build();
    var p = this._parts;
    var wei = this.liveWei(); this.shownWei = wei;   // one reading per frame: the bar, the figure and COLLECT all show it
    var luv = Number(wei / BigInt(1000000000000)) / 1e6;
    var pct = this.windowLuv ? Math.min(100, (luv / this.windowLuv) * 100) : 0;
    var days = Math.round(this.state.windowMs / DAY_MS);
    var flowing = this.flowing();
    var text = fmtWei(wei, this.dp);
    var cut = this.dp ? text.lastIndexOf('.') : text.length;
    if (this._last.dp !== this.dp) {
      this._last.dp = this.dp; p.amt.dataset.dp = String(this.dp);
      var said = this.dp ? this.dp + ' decimal places shown' : 'Whole LUV shown';
      p.amt.title = said + '. Press to change.'; p.amt.setAttribute('aria-label', 'LUVdrip amount. ' + said + '. Press to change.');
    }
    p.root.className = 'drip-flow' + (flowing ? ' on' : '');
    this.put('label', p.label, days === 7 ? 'LUVdrip this week' : days > 1 ? 'LUVdrip, these ' + days + ' days' : 'LUVdrip today');
    this.put('whole', p.whole, text.slice(0, cut));
    var digits = this.dp ? text.slice(cut + 1) : '';
    this.put('dot', p.dot, this.dp ? '.' : '');
    for (var gi = 0; gi < 6; gi++) this.put('g' + gi, p.g[gi], digits.slice(gi * 3, gi * 3 + 3));
    this.put('of', p.of, 'of ' + this.windowLuv.toLocaleString('en-US') + ' LUV');
    this.put('left', p.left, !this.state.armed ? '' : flowing ? clock(this.remaining()) + ' left' : 'Complete');
    p.fill.style.width = pct.toFixed(2) + '%';
    var whole = String(Math.floor(pct));
    if (this._last.now !== whole) { this._last.now = whole; p.bar.setAttribute('aria-valuenow', whole); }
    this.mount.dataset.dripFull = this.full() ? '1' : '';
    if (typeof this.onTick === 'function') { try { this.onTick(this); } catch (e) {} }
  };

  Drip.prototype.start = function () {
    var self = this;
    var loop = function () {
      self.render();
      // The ledger counts in milliseconds, so past six places the figure moves every millisecond: it is
      // read once per painted frame. At fewer places one reading per LUV (86.4 ms) shows every change.
      // Under reduced motion, a calm 1 s. A hidden tab stops painting and loses nothing: the figure is
      // a function of the clock, not a count of frames.
      if (!self._reduced && self.dp >= 6 && global.requestAnimationFrame) { self._timer = null; self._raf = global.requestAnimationFrame(loop); }
      else { self._raf = null; self._timer = setTimeout(loop, self._reduced ? 1000 : Math.max(80, MS_PER_LUV)); }
    };
    this.stop(); loop();
    return this;
  };
  Drip.prototype.stop = function () {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (this._raf && global.cancelAnimationFrame) { global.cancelAnimationFrame(this._raf); this._raf = null; }
  };

  /**
   * The measurement itself, as whole numbers of wei (decimal strings), for the page to show in depth.
   * Nothing here is rounded: perSecondWei and perMsWei are floors, and their remainders are given.
   */
  Drip.prototype.measure = function () {
    var st = this.state, day = BigInt(DAY_SEC);
    var cap = (st.capWei || BigInt(0)) * DAY_MS_N / BigInt(st.windowMs || DAY_MS);   // one day's LUV, whatever the window's length
    var since = st.armed && st.syncMs ? Math.max(0, now() - st.syncMs) : 0;
    return {
      armed: !!st.armed, full: !!st.full,
      capWei: cap.toString(), windowCapWei: (st.capWei || BigInt(0)).toString(), windowMs: st.windowMs,
      perSecondWei: (cap / day).toString(), perSecondRem: (cap % day).toString(),
      perMsWei: (cap / DAY_MS_N).toString(), perMsRem: (cap % DAY_MS_N).toString(),
      ledgerWei: st.windowWei === null || st.windowWei === undefined ? null : st.windowWei.toString(),
      ledgerAtMs: st.syncMs || 0, sinceMs: Math.floor(since),
      liveWei: this.liveWei().toString(),
      startMs: st.startMs, endMs: st.endMs, skewMs: Math.round(st.skewMs || 0),
    };
  };

  var DVLuvDrip = {
    Drip: Drip, RATE: RATE, MS_PER_LUV: MS_PER_LUV, DAILY: DEFAULT_DAILY, DAY_SEC: DAY_SEC,
    version: '3.0.0', fmtWei: fmtWei,
    perSecond: function (dailyLuv) { return (dailyLuv || DEFAULT_DAILY) / DAY_SEC; },
    earnedAt: earnedAt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DVLuvDrip;
  global.DVLuvDrip = DVLuvDrip;

  // self-boot: any [data-luvdrip] mount becomes a live meter. The page feeds it server state
  //   <div data-luvdrip data-daily="1000000"></div>
  // then: mount.__drip.sync(await (await fetch('/airdrop/drip')).json())
  if (global.document) {
    var boot = function () {
      var els = document.querySelectorAll('[data-luvdrip]');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.dataset.dripBooted) continue; el.dataset.dripBooted = '1';
        el.__drip = new Drip({
          mount: el, identity: el.dataset.identity,
          dailyLuv: el.dataset.daily ? Number(el.dataset.daily) : DEFAULT_DAILY,
        }).start();
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  }
})(typeof window !== 'undefined' ? window : this);
