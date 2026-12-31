#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""docs/MAP.md: every public repository of the SHAMBA-LUV organisation, folder by folder and file by file.

Facts and file lists are read from GitHub with the `gh` CLI at the moment it runs; the one-line roles
below are written by hand. Private repositories are counted, not listed. Run: python3 -I tools/orgmap.py
"""
import json, subprocess, pathlib, datetime, collections
ORG = 'SHAMBA-LUV'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'docs' / 'MAP.md'
gh = lambda *a: json.loads(subprocess.run(['gh', 'api', *a], capture_output=True, text=True, check=True).stdout)

ORDER = ['LUV', 'SHAMBALUV', 'liq-locker', 'luv-locker', 'vesting', 'luv-site-archive', 'MultiSend', 'luvdrop', 'luvdat', 'dataluv', '.github']
ROLE = {
 'LUV': 'The live platform. What luv.pythai.net serves is the root of this repository; the Ethereum contracts, the self-hosted sign-in and rewards backend, and the protocol papers sit beside it.',
 'SHAMBALUV': 'The canonical documents and the contract lineage: the LUV paper, the whitepaper, emotonomics, reflections, the lock, security, firstLUV, and the deployment records.',
 'liq-locker': 'The ownerless liquidity timelock that holds 100% of the LUV/WETH position: extend-only, TIME and BLOCK gates, with its dapp, tests and deployment report.',
 'luv-locker': 'The reflection vault, rewritten: principal on an extend-only timer, reflections harvestable by the depositor, no owner. The LUVfund\'s contract. Not deployed.',
 'vesting': 'Two ways to vest or lock a reflection token, side by side with tests: a fork of the OpenZeppelin method and the in-house standard. `lib/` is vendored third-party code.',
 'luv-site-archive': 'The complete first luv.pythai.net, frozen on 2026-09-05, with its own MAP.md.',
 'MultiSend': 'The first multisend test, from the Polygon test era. The origin of LUVbus.',
 'luvdrop': 'The first claim page: a UI for the drop contract.',
 'luvdat': 'A first airdrop application (React, a PostgreSQL backend, social sign-in). The flow it pioneered is now self-hosted in LUV.',
 'dataluv': 'The sibling of luvdat: the same first airdrop application at another stage.',
 '.github': 'The organisation profile shown on github.com/SHAMBA-LUV.',
}
FOLDER = {  # LUV: what each folder is
 'LUV': {'(root)': 'the site as served: pages, their scripts and styles, market data files, llms.txt', 'auth/': 'the backend (Node, Express, PostgreSQL): sign-in, wallets, the LUVdrip ledger, awards, the rewards admin API', 'contracts/': 'the Solidity sources: the token, the airdrop, the distributor, LUVbus, the smart account', 'test/': 'Foundry tests with no outside library', 'docs/': 'the protocol papers and operating documents', 'substrate/': 'the page organs: the drip meter, the pulse, the market reader, vendored ethers and QR', 'gfx/': 'images, the brand kit, the heartbeat frames', 'deploy/': 'deployment records and launch pages', '_deploy/': 'the redirects and the content security policy for the web server', 'rainbow3d/': 'the 3D Bitcoin rainbow, with its vendored renderer', 'worlddebt/': 'the world debt page and its data', 'luv-stock/': 'stock artwork'},
}

def size(n): return f'{n:,} B' if n < 10240 else f'{n / 1024:,.0f} kB' if n < 10485760 else f'{n / 1048576:,.1f} MB'

def main():
    repos = gh(f'orgs/{ORG}/repos?per_page=100&type=all')
    pub = {r['name']: r for r in repos if not r['private']}; private = sum(1 for r in repos if r['private'])
    forks = [r for r in pub.values() if r['fork']]; own = [pub[n] for n in ORDER if n in pub] + [r for r in pub.values() if not r['fork'] and r['name'] not in ORDER]
    day = datetime.date.today().isoformat()
    md = ['# The map of SHAMBA LUV', '', f'Every public repository of [github.com/{ORG}](https://github.com/{ORG}), folder by folder and file by file. Read from GitHub on {day} by [`tools/orgmap.py`](../tools/orgmap.py); the sentences are written by hand, the tables are not.', '',
          f'{len(own)} repositories of our own, {len(forks)} forks kept for reference, {private} private (working repositories and earlier iterations, not listed here).', '',
          '**Home:** https://luv.pythai.net · [the FAQ](https://luv.pythai.net/faq.html) · [the contracts, file by file](contracts/README.md)', '',
          '## At a glance', '', '| Repository | Files | Size | Licence on GitHub | Last push | What it holds |', '|---|---:|---:|---|---|---|']
    trees = {}
    for r in own:
        t = gh(f"repos/{ORG}/{r['name']}/git/trees/{r['default_branch']}?recursive=1")
        trees[r['name']] = [(x['path'], x.get('size', 0)) for x in t['tree'] if x['type'] == 'blob']
        f = trees[r['name']]
        md.append(f"| [{r['name']}](#{r['name'].lower().strip('.').replace('.', '')}) | {len(f)} | {size(sum(s for _, s in f))} | {(r.get('license') or {}).get('spdx_id') or 'none stated'} | {r['pushed_at'][:10]} | {ROLE.get(r['name'], r.get('description') or '')} |")
    md += ['', 'A licence of "none stated" means GitHub found no licence file it recognises; "NOASSERTION" means there is one it could not classify. Neither is a grant: read the file in the repository.', '']
    for r in own:
        n = r['name']; f = trees[n]; url = f"https://github.com/{ORG}/{n}"
        md += [f'## {n}', '', ROLE.get(n, r.get('description') or ''), '', f"[{url}]({url}) · branch `{r['default_branch']}` · {len(f)} files · {size(sum(s for _, s in f))} · main language {r.get('language') or 'none'}", '']
        groups = collections.OrderedDict()
        for p, s in sorted(f):
            parts = p.split('/'); key = '(root)' if len(parts) == 1 else parts[0] + '/'
            groups.setdefault(key, []).append((p, s))
        md += ['| Folder | Files | Size | What it is |', '|---|---:|---:|---|']
        for k, v in groups.items(): md.append(f"| `{k}` | {len(v)} | {size(sum(s for _, s in v))} | {FOLDER.get(n, {}).get(k, '')} |")
        md.append('')
        for k, v in groups.items():
            if len(v) > 400: md += [f'<details><summary><code>{k}</code>: {len(v)} files, vendored, not listed</summary></details>', '']; continue
            md += [f'<details><summary><code>{k}</code>: {len(v)} files</summary>', '', '| File | Size |', '|---|---:|']
            md += [f"| [`{p}`]({url}/blob/{r['default_branch']}/{p.replace(' ', '%20')}) | {size(s)} |" for p, s in v]
            md += ['', '</details>', '']
    md += ['## Forks kept for reference', '', 'Unchanged copies of other projects, kept so a known version stays at hand. They are not our work.', '', '| Fork | Of | Branch |', '|---|---|---|']
    for r in forks:
        full = gh(f"repos/{ORG}/{r['name']}"); par = full.get('parent', {}).get('full_name', '?')
        md.append(f"| [{r['name']}](https://github.com/{ORG}/{r['name']}) | [{par}](https://github.com/{par}) | `{r['default_branch']}` |")
    md += ['', '## Beside the organisation', '', '| Where | What |', '|---|---|',
           '| [cypherpunk4096/standard](https://github.com/cypherpunk4096/standard) | the standard LUV builds to |',
           '| [cypherpunk4096/scientific](https://github.com/cypherpunk4096/scientific) | SCIEN·TIFIC, the reference token that proved the multichain rail |',
           '| [cypherpunk4096/emotonomics](https://github.com/cypherpunk4096/emotonomics) | emotonomics, the field paper |',
           '| [cypherpunk4096/LUVwallet](https://github.com/cypherpunk4096/LUVwallet) | the LUVwallet project: custody handoff and the smart account |',
           '| [cypherpunk4096/quantumsig](https://github.com/cypherpunk4096/quantumsig) | qsig: signatures that can change scheme |',
           '', '---', '<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>', '']
    OUT.write_text('\n'.join(md), encoding='utf-8'); print(len(own), 'own,', len(forks), 'forks,', private, 'private;', sum(len(v) for v in trees.values()), 'files mapped;', OUT.stat().st_size, 'bytes')
if __name__ == '__main__': main()
