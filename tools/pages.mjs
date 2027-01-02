#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Writes pages.html, the one place to review every page. A page on disk that is not listed here stops it, so none is forgotten.
//   node tools/pages.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), '..');
const G = {
  Main: [['/', 'Home', 'The landing, with the live liquidity card.'], ['/faq.html', 'FAQ', 'Every answer.'], ['/chart.html', 'Chart', 'The price, and how it is worked out.'], ['/roadmap.html', 'Roadmap', 'What is done and what is next, with proof.'], ['/LUVdaio.html', 'LUVdaio', 'What the OVERLORD decides, reported.'], ['/card.html', 'LUV card', 'One wallet\'s LUV, as a card to share.'], ['/404.html', 'Page not found', 'What a wrong address shows.']],
  Liquidity: [['/liqlock.html', 'The lock', 'Is the liquidity locked, and until when.'], ['/liqlock.html#desk', 'Liquidity admin', 'Extend, lock, add, open pairs. bankon.eth only.'], ['/provide.html', 'Provide liquidity', 'Anyone adds to the pool and locks any share.'], ['/farming.html', 'Staking and farming', 'How others do it, and what suits LUV. Research.']],
  LUVwallet: [['/dapp.html', 'LUVwallet', 'Sign in, earn, send, redeem.'], ['/consent.html', 'Consent', 'The step before a wallet is opened.']],
  OVERLORD: [['/lock.html', 'Lock instructions', 'The older written steps. bankon.eth only.'], ['/contractaudit.html', 'Contract audit', 'The audit room. bankon.eth only.'], ['/admin.html', 'Rewards admin', 'Shares, payouts and settings. Signed sign-in.'], ['/luvbus.html', 'LUVbus', 'Sends many payouts in one transaction.'], ['/authorize.html', 'Authorize the airdrop', 'A single transaction for bankon.eth.']],
  'Price and rainbow': [['/LUV.html', 'Price both ways', 'How much ETH buys LUV, and LUV in wei.'], ['/stock', 'Stock chart', 'The trading chart. Live site only.'], ['/rainbow.html', 'Rainbow', 'The bitcoin rainbow.'], ['/rainbow3d/', 'Rainbow 3D', 'The same, in three dimensions.'], ['/rainbowchart.html', 'Rainbow reference', 'The rainbow in its usual form.'], ['/rbfaq.html', 'Rainbow words', 'How to read it.']],
  'For machines': [['/llms.txt', 'llms.txt', 'What agents read.'], ['/luv.live.json', 'luv.live.json', 'The addresses and facts.'], ['/market.json', 'market.json', 'The price feed.'], ['/sitemap.xml', 'sitemap.xml', 'What search engines are given.']],
};
const files = readdirSync(dir).filter((f) => f.endsWith('.html') && f !== 'pages.html'), moved = [];
for (const f of files) { const m = /http-equiv="refresh"[^>]*url=([^"']+)/i.exec(readFileSync(join(dir, f), 'utf8')); if (m) moved.push([f, m[1].replace('https://luv.pythai.net', '').replace('https://', '')]); }
const all = Object.values(G).flat(), known = new Set([...all.map(([u]) => u.split('#')[0].slice(1) || 'index.html'), ...moved.map(([f]) => f)]), lost = files.filter((f) => !known.has(f));
if (lost.length) { console.error('not listed: ' + lost.join(', ')); process.exit(1); }
const rows = Object.entries(G).map(([g, r]) => `  <section><h2>${g}</h2><ul>\n${r.map(([u, t, d]) => `    <li><a href="${u}"><b>${t}</b><span>${d}</span><code>${u}</code></a></li>`).join('\n')}\n  </ul></section>`).join('\n');
writeFileSync(join(dir, 'pages.html'), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Every page — SHAMBA LUV</title>
<meta name="description" content="Every page on luv.pythai.net, in one place.">
<meta name="robots" content="noindex,follow">
<link rel="icon" href="gfx/heart.svg" type="image/svg+xml">
<link rel="stylesheet" href="pages.css?v=1">
</head>
<body>
<nav class="list" aria-label="Every page">
  <h1>Every page</h1>
  <p>${all.length} pages. <span>Choose one to see it here.</span></p>
${rows}
  <details><summary>${moved.length} old addresses that forward elsewhere</summary><ul class="moved">
${moved.map(([f, t]) => `    <li><code>/${f}</code> goes to <code>${t}</code></li>`).join('\n')}
  </ul></details>
</nav>
<main class="view" aria-label="Preview">
  <div class="bar"><button type="button" id="prev">Previous</button><button type="button" id="next">Next</button><b id="name"></b><button type="button" id="wide" aria-pressed="true">Desktop</button><button type="button" id="phone" aria-pressed="false">Phone</button><a id="open" target="_blank" rel="noopener" href="/">Open</a><a id="live" target="_blank" rel="noopener" href="https://luv.pythai.net/">Live</a></div>
  <div class="stage"><iframe id="frame" title="The chosen page"></iframe></div>
</main>
<script src="pages.js?v=1"></script>
</body>
</html>
`);
console.log(`pages.html: ${all.length} pages, ${moved.length} forwards`);
