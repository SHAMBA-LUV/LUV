#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// The one footer. Writes tools/footer.html into every page below, each with its own note if it has one.
//   node tools/footer.mjs          write       node tools/footer.mjs check    say which pages differ (exit 1)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), '..'), CSS = '<link rel="stylesheet" href="/luvfoot.css?v=1">';
const scan = '<a href="https://etherscan.io/" target="_blank" rel="noopener"><img src="/gfx/brand/etherscan_wordmark_light.svg" alt="Etherscan" height="14">Powered by Etherscan.io APIs</a>';
const PAGES = { index: '', faq: '', chart: '', roadmap: '', dapp: '', card: '', LUVdaio: '', 404: '', lock: '',
  liqlock: 'Read from the chain by your browser. No keys held, no dependencies, every transaction signed in your own wallet.',
  LUV: scan, luvbus: scan + ' · <a href="https://github.com/SHAMBA-LUV/LUV/blob/main/contracts/LUVbus.sol" target="_blank" rel="noopener">LUVbus.sol source</a>', rainbow: scan, rbfaq: scan,
  rainbowchart: 'The chart is arithmetic, not advice.',
  contractaudit: 'Disclosure: <a href="mailto:luv@pythai.net">luv@pythai.net</a>. OVERLORD access, not indexed, no findings served.' };
const foot = readFileSync(join(dir, 'tools/footer.html'), 'utf8').trim(), check = process.argv[2] === 'check'; let off = 0;
for (const [p, note] of Object.entries(PAGES)) {
  const f = join(dir, p + '.html'), was = readFileSync(f, 'utf8'), mine = foot.replace('<!--note-->', () => note); let s = was;
  const old = s.match(/<footer[\s\S]*?<\/footer>/g) || []; if (old.length > 1) throw new Error(p + ': more than one footer');
  s = old.length ? s.replace(old[0], () => mine) : s.replace('</body>', () => mine + '\n</body>');
  if (!s.includes('/luvfoot.css')) s = s.replace('</head>', () => CSS + '\n</head>'); else s = s.replace(/<link rel="stylesheet" href="\/luvfoot\.css[^>]*>/, () => CSS);
  if (s !== was) { off++; if (!check) writeFileSync(f, s); console.log((check ? 'differs  ' : 'written  ') + p); }
}
console.log(off ? '' : 'every page has the one footer'); process.exit(check && off ? 1 : 0);
