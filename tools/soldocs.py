#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""name.sol -> docs/contracts/name.md: one page per contract file, taken from the source itself.

Lists what each file declares (contracts, functions, events, errors) with the comments written
directly above them. Nothing is added that the source does not say. A page that carries the line
"<!-- written by hand -->" is left alone. Run: python3 -I tools/soldocs.py
"""
import re, pathlib, hashlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'contracts', ROOT / 'docs' / 'contracts'
FOOT = '\n---\n<sub>made with [LUV ❤](https://luv.pythai.net/)</sub>\n'
DECL = re.compile(r'^\s*(abstract\s+contract|contract|interface|library|function|event|error|constructor|receive|fallback|modifier)\b(.*)')

def comment_above(lines, i):
    out, j = [], i - 1
    while j >= 0 and lines[j].strip().startswith(('///', '*', '/**', '*/', '//')):
        t = re.sub(r'^\s*(///?|/\*\*?|\*/|\*)\s?', '', lines[j]).strip()
        if t and not t.startswith('SPDX') and not set(t) <= set('─-=═ '): out.append(t)
        j -= 1
    return ' '.join(reversed(out))

def signature(lines, i):
    s = lines[i].strip()
    k = i
    while not re.search(r'[{;]', s) and k + 1 < len(lines): k += 1; s += ' ' + lines[k].strip()
    return re.sub(r'\s+', ' ', re.split(r'[{;]', s)[0]).strip()

def page(path):
    text = path.read_text(encoding='utf-8'); lines = text.split('\n'); rel = path.relative_to(ROOT)
    spdx = re.search(r'SPDX-License-Identifier:\s*(\S+)', text); pragma = re.search(r'pragma solidity ([^;]+);', text)
    md = [f'# {path.name}', '', f'Source: [`{rel}`](../../{rel}) · {len(lines)} lines · licence in the file: {spdx.group(1) if spdx else "none stated"} · solidity {pragma.group(1) if pragma else "?"}',
          f'· sha256 `{hashlib.sha256(text.encode()).hexdigest()[:16]}`', '',
          'This page is taken from the source by `tools/soldocs.py`: the declarations, and the comment written above each. It says nothing the file does not.', '']
    rows = []
    for i, l in enumerate(lines):
        m = DECL.match(l)
        if not m: continue
        kind = m.group(1).split()[-1]
        if kind in ('contract', 'interface', 'library'):
            if rows: md += ['| | Declaration | What the source says |', '|---|---|---|'] + rows + ['']; rows = []
            md += [f'## `{signature(lines, i)}`', '', comment_above(lines, i) or '', '']
        else:
            rows.append(f'| {kind} | `{signature(lines, i).replace("|", chr(92) + "|")}` | {comment_above(lines, i).replace("|", chr(92) + "|")} |')
    if rows: md += ['| | Declaration | What the source says |', '|---|---|---|'] + rows + ['']
    return '\n'.join(md) + FOOT

def main():
    index = ['# The contracts, file by file', '', 'Every `name.sol` under `contracts/` has a `name.md` here with the detail kept out of the code.', '',
             '| Source | Page | How the page is made |', '|---|---|---|']
    for p in sorted(SRC.rglob('*.sol')):
        out = OUT / p.relative_to(SRC).with_suffix('.md'); out.parent.mkdir(parents=True, exist_ok=True)
        hand = out.exists() and '<!-- written by hand -->' in out.read_text(encoding='utf-8')
        if not hand: out.write_text(page(p), encoding='utf-8')
        r = p.relative_to(SRC)
        index.append(f'| [`contracts/{r}`](../../contracts/{r}) | [`{r.with_suffix(".md")}`]({r.with_suffix(".md")}) | {"written by hand" if hand else "from the source, by tools/soldocs.py"} |')
    (OUT / 'README.md').write_text('\n'.join(index) + '\n' + FOOT, encoding='utf-8')
    print(len(index) - 6, 'pages')
if __name__ == '__main__': main()
