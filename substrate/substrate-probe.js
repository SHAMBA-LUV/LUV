/*!
 * substrate-probe — a Playwright-shaped test runner that lives in the page. (c) 2026 BANKON — Apache-2.0
 *
 * The same checks the Playwright suites run from Node (deltavthrust-site/substrate.test.mjs) can run client-side, in
 * the visitor's own browser, against the substrates mounted on the page: no server, no network, nothing reported
 * anywhere — the result is printed to the console and returned to whoever called it. cypherpunk2048: verification over
 * trust, and the verifier runs on the verifier's machine.
 *
 * OFF BY DEFAULT. Loading this file does nothing at all unless it is switched on, on this device, by one of:
 *   localStorage['dv.probe'] = 'on'        (sticky, this browser only)
 *   ?probe=1 in the address                (this page view only)
 *   DVProbe.run()                          (from the console; runs once, whatever the switch)
 * The build keeps it out of every page for now (PROBE = False in the builds); it ships in /assets for when it is wanted.
 *
 * The API mirrors the slice of Playwright Test the substrate suites use:
 *   test(name, async ({ page }) => { … })
 *   page.locator(css)  → .count() .first() .nth(i) .isVisible() .getAttribute(n) .evaluate(fn) .boundingBox()
 *   expect(locator).toBeVisible() / .toHaveCount(n) / .toHaveAttribute(n, re)
 *   expect(value).toBe(x) / .toBeTruthy() / .toBeGreaterThan(n) / .toMatch(re)
 *   page.waitForTimeout(ms)
 * Suites register with DVProbe.suite(name, fn); the substrates' own suites are below.
 */
(function (global) {
  'use strict';
  var suites = [];

  function Locator(sel, list) { this.sel = sel; this._list = list; }
  Locator.prototype.all = function () { return this._list ? this._list : Array.prototype.slice.call(document.querySelectorAll(this.sel)); };
  Locator.prototype.count = function () { return Promise.resolve(this.all().length); };
  Locator.prototype.nth = function (i) { var a = this.all(); return new Locator(this.sel + ' >> nth=' + i, a[i] ? [a[i]] : []); };
  Locator.prototype.first = function () { return this.nth(0); };
  Locator.prototype.el = function () { return this.all()[0] || null; };
  Locator.prototype.isVisible = function () {
    var e = this.el(); if (!e) return Promise.resolve(false);
    var r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return Promise.resolve(r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none');
  };
  Locator.prototype.getAttribute = function (n) { var e = this.el(); return Promise.resolve(e ? e.getAttribute(n) : null); };
  Locator.prototype.evaluate = function (fn, arg) { return Promise.resolve(fn(this.el(), arg)); };
  Locator.prototype.boundingBox = function () { var e = this.el(); if (!e) return Promise.resolve(null); var r = e.getBoundingClientRect(); return Promise.resolve({ x: r.left, y: r.top, width: r.width, height: r.height }); };

  var page = {
    locator: function (sel) { return new Locator(sel); },
    waitForTimeout: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
    evaluate: function (fn, arg) { return Promise.resolve(fn(arg)); }
  };

  function fail(msg) { var e = new Error(msg); e.probe = true; throw e; }
  function expect(v) {
    if (v instanceof Locator) return {
      toBeVisible: function () { return v.isVisible().then(function (ok) { if (!ok) fail(v.sel + ' is not visible'); }); },
      toHaveCount: function (n) { return v.count().then(function (c) { if (c !== n) fail(v.sel + ': ' + c + ' ≠ ' + n); }); },
      toHaveAttribute: function (n, re) { return v.getAttribute(n).then(function (a) { if (a == null || (re && !(re instanceof RegExp ? re.test(a) : a === re))) fail(v.sel + ' [' + n + '] = ' + a); }); }
    };
    return {
      toBe: function (x) { if (v !== x) fail(JSON.stringify(v) + ' ≠ ' + JSON.stringify(x)); },
      toBeTruthy: function () { if (!v) fail(JSON.stringify(v) + ' is not truthy'); },
      toBeGreaterThan: function (n) { if (!(v > n)) fail(v + ' ≤ ' + n); },
      toMatch: function (re) { if (!re.test(String(v))) fail(JSON.stringify(v) + ' does not match ' + re); }
    };
  }

  function run(filter) {
    var out = [], t0 = performance.now();
    var chain = Promise.resolve();
    suites.forEach(function (s) {
      if (filter && s.name.indexOf(filter) < 0) return;
      s.fn(function test(name, body) {
        chain = chain.then(function () {
          var t = performance.now();
          return Promise.resolve().then(function () { return body({ page: page, expect: expect }); })
            .then(function () { out.push({ suite: s.name, test: name, ok: true, ms: Math.round(performance.now() - t) }); },
                  function (e) { out.push({ suite: s.name, test: name, ok: false, error: e && e.message, ms: Math.round(performance.now() - t) }); });
        });
      });
    });
    return chain.then(function () {
      var bad = out.filter(function (r) { return !r.ok; }).length;
      var report = { passed: out.length - bad, failed: bad, ms: Math.round(performance.now() - t0), results: out };
      if (global.console && console.table) { console.log('%csubstrate-probe: ' + report.passed + ' passed, ' + bad + ' failed', 'color:' + (bad ? '#FFB547' : '#2EE88A')); console.table(out); }
      global.__dvProbe = report;
      return report;
    });
  }

  // a canvas that has drawn something has at least one opaque, non-background pixel in a coarse 2⁴×2⁴ grid
  function drew(cv) {
    try {
      var g = cv.getContext('2d'), w = cv.width, h = cv.height, seen = {};
      for (var i = 0; i < 16; i++) for (var j = 0; j < 16; j++) { var d = g.getImageData(Math.floor((i + 0.5) * w / 16), Math.floor((j + 0.5) * h / 16), 1, 1).data; seen[d[0] + ',' + d[1] + ',' + d[2]] = 1; }
      return Object.keys(seen).length;
    } catch (e) { return 0; }
  }

  // ── the substrates' own suites ────────────────────────────────────────────────────────────────────────────────────
  suites.push({ name: 'thrust-rocket', fn: function (test) {
    test('mounts where [data-thrustrocket] is on the page', async function ({ page, expect }) {
      var n = await page.locator('[data-thrustrocket]').count(); if (!n) return;   // not on this page: nothing to check
      expect(await page.locator('[data-thrustrocket]').evaluate(function (e) { return !!e.__rocket; })).toBeTruthy();
      await expect(page.locator('[data-thrustrocket] canvas')).toBeVisible();
    });
    test('one stage per leg of the flight plan, in the same states as the strip', async function ({ page, expect }) {
      if (!(await page.locator('[data-thrustrocket]').count())) return;
      var strip = await page.locator('.dvx-stages .dvx-stage').count();
      var legs = await page.locator('[data-thrustrocket]').evaluate(function (e) { return e.__rocket.legs; });
      if (strip) expect(legs.length).toBe(strip);
      expect(legs.filter(function (l) { return l.tag === 'current'; }).length <= 1).toBeTruthy();
      await expect(page.locator('.dvt-rocket__legend a')).toHaveCount(legs.length);
    });
    test('every stage links to its leg', async function ({ page, expect }) {
      if (!(await page.locator('[data-thrustrocket]').count())) return;
      var hrefs = await page.locator('[data-thrustrocket]').evaluate(function (e) { return e.__rocket.hits.map(function (h) { return h[4]; }); });
      expect(hrefs.length).toBeGreaterThan(0);
      hrefs.forEach(function (h) { expect(h).toMatch(/narrative/); });
    });
    test('the canvas has drawn', async function ({ page, expect }) {
      if (!(await page.locator('[data-thrustrocket]').count())) return;
      expect(await page.locator('[data-thrustrocket] canvas').evaluate(drew)).toBeGreaterThan(2);
      await expect(page.locator('[data-thrustrocket] canvas')).toHaveAttribute('aria-label', /multistage launch rocket/);
    });
  } });

  suites.push({ name: 'thrustrate', fn: function (test) {
    test('starts only where motion is allowed', async function ({ page, expect }) {
      var reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var n = await page.locator('canvas.dvc-thrustrate').count();
      if (reduce) expect(n).toBe(0);
    });
  } });

  suites.push({ name: 'canopy', fn: function (test) {
    test('the canopy, where present, has its canvas', async function ({ page, expect }) {
      if (!(await page.locator('[data-canopy]').count())) return;
      expect(await page.locator('[data-canopy] canvas').count()).toBeGreaterThan(0);
    });
  } });

  // ── SHAMBA LUV's substrates (the same file ships in luv-site/substrate/; suites skip where their mount is absent) ──
  suites.push({ name: 'luv-cockpit', fn: function (test) {
    test('the token card fills from the chain', async function ({ page, expect }) {
      if (!(await page.locator('#token').count())) return;
      await page.waitForTimeout(500);
      expect(await page.locator('#token [data-luv-1t]').evaluate(function (e) { return e.textContent; })).toMatch(/^\$\d/);
      expect(await page.locator('#token [data-luv-pool-eth]').evaluate(function (e) { return e.textContent; })).toMatch(/ETH$/);
    });
    test('the contract copies in one tap', async function ({ page, expect }) {
      if (!(await page.locator('#token').count())) return;
      await expect(page.locator('#token .copybtn')).toHaveAttribute('data-copy', /^0x2711111111683B8708cb9a48cBf36a51315F8254$/);
    });
    test('every cockpit link lands on a component that exists', async function ({ page, expect }) {
      var miss = await page.locator('.deck a[href^="#"]').evaluate(function () {
        return Array.prototype.filter.call(document.querySelectorAll('.deck a[href^="#"]'), function (a) { return !document.getElementById(a.getAttribute('href').slice(1)); }).map(function (a) { return a.getAttribute('href'); });
      });
      expect((miss || []).join(' ')).toBe('');
    });
  } });
  suites.push({ name: 'luv-rainbow', fn: function (test) {
    test('the rainbow draws where it is mounted', async function ({ page, expect }) {
      if (!(await page.locator('[data-luvrainbow]').count())) return;
      expect(await page.locator('[data-luvrainbow] svg *').count()).toBeGreaterThan(8);
    });
  } });

  var API = { suite: function (name, fn) { suites.push({ name: name, fn: fn }); }, run: run, test: null, expect: expect, page: page };
  global.DVProbe = API;

  var on = false;
  try { on = global.localStorage && localStorage.getItem('dv.probe') === 'on'; } catch (e) { on = false; }
  if (/[?&]probe=1\b/.test(global.location.search)) on = true;
  if (!on) return;                                   // off: nothing runs, nothing is drawn, nothing is sent
  var go = function () { setTimeout(function () { run(); }, 1500); };   // let the substrates mount and draw first
  if (document.readyState === 'complete') go(); else global.addEventListener('load', go, { once: true });
})(window);
