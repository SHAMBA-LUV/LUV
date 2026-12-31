#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// LUVsearch index: writes rage-index.json for the pages of this site. node tools/luvsearch-index.mjs
// From GATERAGE/ragebarclient tools/build-index.mjs, changed 2026-12-31: only the pages named in sitemap.xml are read,
// and a page is cut at each <details> with an id as well as at h1 to h3, so every FAQ answer is found under its own link.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), '..'), base = 'https://luv.pythai.net/';
const ent = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', mdash: '—', ndash: '–', rarr: '→', hellip: '…', middot: '·', rsquo: '’', lsquo: '‘' };
const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#'
  ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ent[e] ?? ' ').replace(/\s+/g, ' ').trim();
const files = [...readFileSync(join(dir, 'sitemap.xml'), 'utf8').matchAll(/<loc>\s*https:\/\/luv\.pythai\.net\/([^<\s]*)\s*<\/loc>/g)]
  .map(m => m[1] || 'index.html').map(p => p.endsWith('/') ? p + 'index.html' : p).filter(p => /\.html$/.test(p) && existsSync(join(dir, p)));
const CUT = /(?=<h[1-3]\b)|(?=<details\b[^>]*\bid=)/i;
const pages = files.flatMap(f => {
  const raw = readFileSync(join(dir, f), 'utf8');
  if (/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(raw)) return [];
  const body = raw.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|template|nav|footer|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw), u = f.replace(/(^|\/)index\.html$/, '$1') || './', title = t ? text(t[1]) : '';
  return body.replace(/^[\s\S]*?<body[^>]*>/i, '').split(CUT).map(part => {
    const h = /^<h[1-3]\b([^>]*)>([\s\S]*?)<\/h[1-3]>/i.exec(part) || /^<details\b([^>]*)>\s*<summary[^>]*>([\s\S]*?)<\/summary>/i.exec(part);
    const id = h && /\bid=["']([^"']+)["']/i.exec(h[1]);
    return { u: id ? `${u}#${encodeURIComponent(id[1])}` : u, t: title, h: h ? text(h[2]) : '', x: text(h ? part.slice(h[0].length) : part).split(' ').slice(0, 260).join(' ') };
  }).filter(e => e.h || e.x);
});
writeFileSync(join(dir, 'rage-index.json'), JSON.stringify({ what: 'luv-site tools/luvsearch-index.mjs', base, entries: pages }) + '\n');
console.log(`${files.length} pages, ${pages.length} passages, ${JSON.stringify(pages).length} bytes`);
