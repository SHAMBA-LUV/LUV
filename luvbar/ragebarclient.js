/*!
 * ragebarclient — the ragebar on somebody else's site: it finds out where it is, and searches there first.
 * GATERAGE · https://github.com/GATERAGE/ragebarclient · Apache-2.0
 *
 *   <link rel="stylesheet" href="ragebar.css">
 *   <input class="ragebar-input" type="search" data-ragebar-client>
 *   <script src="ragebar.js"></script>
 *   <script src="ragebardock.js"></script>      optional, with ragebardock.css: undock, move, resize, dock
 *   <script src="ragebarclient.js"></script>
 *
 * WHERE AM I (home). In order: data-home on the input or options.home; the folder this script was served from; then
 * each folder above the page. The first on this origin that holds one of the files below is home. A site in a folder
 * (/marketspace/) is a site: its index is its own, not the domain's.
 *
 * WHAT IS HERE (the index), read once, on first focus, from this origin only:
 *   rage-index.json      every page cut at its headings (tools/build-index.mjs writes it) — the best one. The format
 *                        is the AgenticPlace Marketspace's: { entries: [{ u: address, t: title, h: heading, x: text }] }
 *   llms.txt             its links, with the words beside them
 *   sitemap.xml          every page, named after its address when nothing better names it
 *   this page            its own headings that have an id
 * With none of those, a WordPress site (its <link rel="https://api.w.org/">) is asked through its own REST search.
 *
 * WHICH DOMAIN. Those files name the production address. Served from localhost, a staging host or a mirror, links that
 * lead to the production site are moved onto the site the visitor is on. Links that leave it are marked, with the host.
 *
 * WHAT CAN BE DONE HERE (actions). A site adds its own: a function from the words typed to rows, e.g. "mint this name".
 *   RagebarClient.attach(input, { actions: [function (q, home) { return [{ title, url, note, first }]; }] });
 * Pages come first, then actions; `first: true` is for an answer that can only mean one thing (a 0x address).
 */
(function (global) {
  'use strict';
  var HERE = (global.document && document.currentScript && document.currentScript.src) || '';
  var MAX = 4e6;                                            // an index is read into memory: not more than this
  var cache = {};

  function dir(url) { var u = new URL('.', url); return u.origin + u.pathname; }
  var STOP = {}; 'a an and are as at be by can do does for from how i in is it its of on or that the this to what when where which who why with you your'.split(' ').forEach(function (w) { STOP[w] = 1; });
  function words(s) {                                       // "erc-8004" is found as itself, as "erc" and as "8004"
    var out = [];
    (String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*/gu) || []).forEach(function (w) {
      out.push(w); if (/[.-]/.test(w)) out.push.apply(out, w.split(/[.-]/));
    });
    return out;
  }
  function named(url, home) {                                // drawbridge/faq.html → "drawbridge faq"
    var p = (url.indexOf(home) === 0 ? '/' + url.slice(home.length) : new URL(url).pathname).replace(/[?#].*$/, '').replace(/index\.html?$|\.html?$/i, '').split('/').filter(Boolean).slice(-2);
    try { p = p.map(decodeURIComponent); } catch (e) { /* as written */ }
    return p.join(' ').replace(/[-_]+/g, ' ');
  }
  function get(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      // a site that answers every address with its 404 or front page has no index there
      if (!r.ok || /html/i.test(r.headers.get('content-type') || '')) return null;
      return r.text().then(function (t) { return t.length > MAX ? null : t; });
    }).catch(function () { return null; });
  }

  // ── reading each kind of index → { base, pages: [{url,title,text}] } ; base is the address the file says it is at
  function fromIndex(t) {
    try {
      var j = JSON.parse(t); if (!Array.isArray(j.entries)) return null;
      return { base: j.base, pages: j.entries.map(function (e) { return { url: String(e.u || ''), title: String(e.t || ''), head: String(e.h || ''), text: String(e.x || ''), cut: true }; }) };
    } catch (e) { return null; }
  }
  function fromLlms(t) {
    var pages = [], rx = /\[([^\]\n]+)\]\((https?:[^)\s]+|[^)\s:]+)\)/g;
    t.split('\n').forEach(function (line) {
      var m, one = (line.match(rx) || []).length < 2, plain = line.replace(rx, '$1').replace(/^[\s\-*\d.]+|[`*]/g, '').trim(); rx.lastIndex = 0;
      while ((m = rx.exec(line))) {
        // a link whose words are an address ("names.html?label=LABEL") is named by its line, if it has that to itself
        var title = /\.html?\b|[=/]/.test(m[1]) ? (one ? plain.split(/[:(]/)[0].trim() : '') : m[1];
        pages.push({ url: m[2], title: title.slice(0, 90), text: one ? plain : '' });
      }
    });
    var b = /^Base URL:\s*(https?:\S+)/im.exec(t);
    return { base: b && b[1], pages: pages };
  }
  function fromSitemap(t) {
    var d = new DOMParser().parseFromString(t, 'application/xml');
    var locs = Array.prototype.map.call(d.getElementsByTagName('loc'), function (n) { return n.textContent.trim(); });
    if (!locs.length || d.getElementsByTagName('sitemapindex').length) return null;
    // a sitemap may only list what is under its own folder, so the folder all of them share is the site
    var base = locs.reduce(function (a, l) { var x = dir(l); while (x.indexOf(a) !== 0) a = dir(a.replace(/\/$/, '')); return a; }, dir(locs[0]));
    return { base: base, pages: locs.map(function (l) { return { url: l, title: '', text: '' }; }) };
  }
  var FILES = [['rage-index.json', fromIndex], ['llms.txt', fromLlms], ['sitemap.xml', fromSitemap]];

  // ── the site: home, its pages with addresses on THIS host
  function site(opts) {
    var page = location.href, tries = [], at = dir(page);
    if (opts.home) tries = [new URL(opts.home, document.baseURI).href.replace(/\/?$/, '/')];
    else {
      if (HERE && page.indexOf(dir(HERE)) === 0) tries.push(dir(HERE));
      for (;;) { if (tries.indexOf(at) < 0) tries.push(at); if (new URL(at).pathname === '/') break; at = dir(at.replace(/\/$/, '')); }
    }
    tries = tries.filter(function (u) { return new URL(u).origin === location.origin; });
    var key = tries.join(' ');
    if (cache[key]) return cache[key];
    function next(i) {
      if (i >= tries.length) return Promise.resolve({ home: tries[0] || dir(page), pages: [], from: [], index: learn([]) });
      return Promise.all(FILES.map(function (f) { return get(tries[i] + f[0]); })).then(function (got) {
        var read = got.map(function (t, k) { return t ? FILES[k][1](t) : null; });
        if (!read.some(function (r) { return r && r.pages.length; })) return next(i + 1);
        return gather(tries[i], read);
      });
    }
    return (cache[key] = next(0));
  }
  function gather(home, read) {
    var by = {}, main = {}, pages = [], from = [], base = null;
    read.forEach(function (r) { if (r && r.base && !base) base = /^https?:/.test(r.base) ? r.base.replace(/[^/]*$/, '') : null; });
    read.forEach(function (r, k) {
      if (!r || !r.pages.length) return;
      from.push(FILES[k][0]);
      r.pages.forEach(function (p) {
        var url; try { url = local(new URL(p.url, home).href, base, home); } catch (e) { return; }
        if (!/^https?:/.test(url)) return;
        var id = url.replace(/[?#].*$/, '').replace(/index\.html?$/i, ''), was = by[id];
        // an index cut at headings has many entries to a page; the other files only fill in what it left out
        if (k === 1 && url.indexOf(home) === 0 && main[id]) { main[id].text += ' ' + p.text; main[id].title = main[id].title || p.title; return; }
        if (k === 1 && url.indexOf(home) === 0) {
          // llms.txt is where a site says which of its pages matter: each has an entry of its own, ahead of its passages
          pages.push(main[id] = { url: url.replace(/\?.*$/, ''), page: id, title: p.title, head: '', text: p.text, inside: true, main: true });
          if (!was) by[id] = main[id]; return;
        }
        if (was && !p.cut) { if (!was.cut) { was.text += ' ' + p.text + ' ' + p.title; was.title = was.title || p.title; } return; }
        pages.push(by[id] = { url: url.replace(/\?.*$/, ''), page: id, title: p.title, head: p.head || '', text: p.text, cut: !!p.cut, inside: url.indexOf(home) === 0 });
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('h1[id],h2[id],h3[id]'), function (h) {
      var t = h.textContent.trim(); if (!t || h.closest('[popover],[hidden],template')) return;
      var url = location.href.replace(/[?#].*$/, '');
      if (by[url.replace(/index\.html?$/i, '')] && by[url.replace(/index\.html?$/i, '')].cut) return;        // already in the index
      pages.push({ url: url + '#' + encodeURIComponent(h.id), page: url, title: t, head: '', text: '', inside: true, here: true });
    });
    var own = {}; pages.forEach(function (p) { if (p.cut && !own[p.page]) own[p.page] = p.title; });
    pages.forEach(function (p) { p.title = p.title || own[p.page] || named(p.url, home) || (p.url === home && document.title) || new URL(p.url).host; });
    return { home: home, base: base, pages: pages, from: from, index: learn(pages, home) };
  }
  /** A link to the production site, on the host the visitor is on. Anything else is left as it is. */
  function local(url, base, home) { return base && url.indexOf(base) === 0 ? home + url.slice(base.length) : url; }

  // ── ranking: BM25 (k1 1.2, b 0.75), a title, heading or address counting three times, the site's main pages
  // first. The last word may be half typed. Every word must be there; a question of three words or more may miss half of them, at a price.
  function learn(pages, home) {
    var ix = { docs: [], df: Object.create(null), avg: 0 };
    pages.forEach(function (p) {
      var tf = Object.create(null), n = 0;
      function add(t, k) { words(t).forEach(function (w) { tf[w] = (tf[w] || 0) + k; n += k; }); }
      add(p.title, 3); add(p.head, 3); add(named(p.url, p.url.replace(/[^/]*$/, '')), 3); add(p.text, 1);
      // the site's own word on what matters, then how deep a page lies: docs/a/b/c.html is rarely what one word means
      p.weight = (p.main ? 3 : 1) * (p.inside ? 1 : .5) / (1 + .3 * Math.max(0, new URL(p.page).pathname.split('/').length - new URL(home).pathname.split('/').length));
      for (var w in tf) ix.df[w] = (ix.df[w] || 0) + 1;
      ix.docs.push({ p: p, tf: tf, n: n }); ix.avg += n;
    });
    ix.avg = ix.avg / (pages.length || 1) || 1; return ix;
  }
  function rank(ix, q) {
    var all = words(q), qs = all.filter(function (w, i) { return !STOP[w] && all.indexOf(w) === i; }), N = ix.docs.length;
    if (!qs.length) qs = all; if (!qs.length) return [];
    var last = all[all.length - 1], terms = qs.map(function (w) {
      var t = [[w, 1]];
      if (w === last && w.length > 1) for (var v in ix.df) if (v !== w && v.indexOf(w) === 0) t.push([v, .6]);
      // a word inside another: "bridge" in "drawbridge"
      if (w.length > 3) for (var c in ix.df) if (c.indexOf(w) > 0 && !/[.-]/.test(c)) t.push([c, .5]);
      return t;
    });
    var out = ix.docs.map(function (d, i) {
      var s = 0, hit = 0;
      terms.forEach(function (ts) {
        var best = 0;
        ts.forEach(function (t) {
          var f = d.tf[t[0]]; if (!f) return;
          var n = ix.df[t[0]]; best = Math.max(best, t[1] * Math.log(1 + (N - n + .5) / (n + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * d.n / ix.avg)));
        });
        if (best) { s += best; hit++; }
      });
      return { p: d.p, s: s * d.p.weight * Math.pow(hit / qs.length, 2), hit: hit, i: i };
    }).filter(function (x) { return x.hit; });
    var full = out.filter(function (x) { return qs.length > 2 ? x.hit * 2 >= qs.length : x.hit === qs.length; });
    var seen = {};                                          // two passages of one page at most
    return full.sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return x.p; })
      .filter(function (p) { return (seen[p.page] = (seen[p.page] || 0) + 1) <= 2; });
  }
  function rowOf(p, home) {
    var u = new URL(p.url), out = !p.inside;
    // a passage is named by its heading, and the note says whose it is
    if (p.head && p.head !== p.title) return { title: p.head, url: p.url, external: u.origin !== location.origin, note: p.title.split(/[:|·—]/)[0].trim().slice(0, 60) + ' · ' + (out ? u.host : p.url.slice(home.length)) };
    return { title: p.title, url: p.url, external: u.origin !== location.origin,
      note: p.here ? 'on this page' : out ? u.host + (u.origin === location.origin ? u.pathname : '') : p.url.slice(home.length) || 'home' };
  }
  function wordpress(q, signal) {
    var l = document.querySelector('link[rel="https://api.w.org/"]'); if (!l || !l.href) return Promise.resolve([]);
    var u = new URL(l.href);
    if (u.searchParams.has('rest_route')) u.searchParams.set('rest_route', '/wp/v2/search'); else u.pathname = u.pathname.replace(/\/?$/, '/') + 'wp/v2/search';
    u.searchParams.set('per_page', '8'); u.searchParams.set('search', q);
    return fetch(u.href, { signal: signal || undefined }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      return j.map(function (x) { var o = new URL(x.url).origin !== location.origin; return { title: String(x.title || x.url), url: x.url, external: o, note: o ? new URL(x.url).host : '' }; });
    });
  }

  function attach(input, opts) {
    opts = opts || {};
    var o = { home: opts.home || input.getAttribute('data-home') || '' }, host = location.host, actions = opts.actions || [];
    function retrieve(q, signal) {
      return site(o).then(function (s) {
        var pages = rank(s.index, q).map(function (p) { return rowOf(p, s.home); });
        return Promise.all([s.from.length ? pages : wordpress(q, signal).then(function (w) { return pages.concat(w); })].concat(actions.map(function (f) {
          // an action that fails costs its own rows, never the search
          return Promise.resolve().then(function () { return f(q, s.home, signal); }).catch(function () { return []; });
        })));
      }).then(function (all) {
        var acts = all.slice(1).reduce(function (a, b) { return a.concat(b || []); }, []), n = Math.max(1, (opts.perPage || 8) - acts.length);
        return acts.filter(function (r) { return r.first; }).concat(all[0].slice(0, n), acts.filter(function (r) { return !r.first; }));
      });
    }
    var t = opts.texts || {};
    var bar = global.Ragebar.attach(input, { retrieve: retrieve, perPage: opts.perPage || 8, minChars: opts.minChars || 2, debounce: opts.debounce || 160, texts: {
      searching: t.searching || 'raging through ' + host + '...', empty: t.empty || 'nothing on ' + host + ' says that.',
      error: t.error || host + ' could not be searched.', more: t.more || 'keep going...' } });
    if (bar) input.addEventListener('focus', function () { site(o); }, { once: true });
    var dock = bar && global.RagebarDock && opts.dock !== false && input.getAttribute('data-dock') !== 'off'
      ? global.RagebarDock.attach(input, bar.el, { slash: opts.slash, key: new URL(o.home || HERE || location.href, document.baseURI).pathname.replace(/[^/]*$/, '') }) : null;
    return bar && { input: input, el: bar.el, search: bar.search, retrieve: retrieve, site: function () { return site(o); }, dock: dock };
  }

  /** An action that asks a ragesearch/1 service (GATERAGE/ragebar RAGESEARCH.md) for more, from beyond this site.
   *  RagebarClient.attach(input, { actions: [RagebarClient.beyond('https://deltaverse.pythai.net/ragesearch')] })
   *  What is typed goes to that host; without it, nothing typed leaves this site. */
  function beyond(service, n, corpus) {
    return function (q, home, signal) {
      if (words(q).join('').length < 3) return [];
      return fetch(service.replace(/\/$/, '') + '/search?legs=fast&k=' + (n || 3) + '&corpus=' + encodeURIComponent(corpus || 'articles') + '&q=' + encodeURIComponent(q), { signal: signal || undefined })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) { return (j.results || []).slice(0, n || 3).map(function (x) { return { title: String(x.title || x.url), url: x.url, external: true, note: new URL(x.url).host }; }); });
    };
  }

  global.RagebarClient = { attach: attach, beyond: beyond, version: '0.3.0' };
  if (global.document) Array.prototype.forEach.call(document.querySelectorAll('input[data-ragebar-client]'), function (i) { attach(i); });
})(typeof window !== 'undefined' ? window : this);
