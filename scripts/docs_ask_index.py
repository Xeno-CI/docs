"""The docs-ask index and full text: the passages the docs assistant cites and the whole docs it answers from, made from
this Mintlify source.

Written by scripts/docs_ask_index.py and read by the box server (`DOCS_ASK_INDEX`), which re-reads it every ten minutes:
{"v": 1, "r": [{"u": page url, "t": page title, "tab": tab, "g": group, "b": passage text, "l": lede,
"a": heading anchor, "h": heading text, "c": [command names]}]}. One record is the page itself (its title, lede and the
text before the first heading); every h2 and h3 after it is one record with the text under it, the anchor Mintlify renders
for it, and the box commands and flags that text names.

The splitting mirrors box/web/docs_search.py, which made this file from the pages the old docs site rendered: the opening
of a section is what a search matches (BODY_CHARS), one record per h2/h3, and `c` holds the `box ...` commands and long
flags named in code. A Mintlify page has no lede paragraph, so the description is the page record's `l` and is also
folded into its `b`.

Python standard library only, and not a .js file: Mintlify injects every .js file of the repository into every page.

Rebuild: `python3 scripts/docs_ask_index.py` writes docs-ask-index.json and docs-ask-full.txt (see build_full) at the
repository root, byte for byte the same for the same source. .github/workflows/docs-ask-index.yml runs it on every push to main that touches a page, docs.json or this
script, and commits the result; production then picks it up from
https://raw.githubusercontent.com/Xeno-CI/docs/main/docs-ask-index.json within ten minutes.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://docs.xenoci.com'
OUT = ROOT / 'docs-ask-index.json'

# The opening of a section is what a search matches; cutting there keeps the file small (docs_search.py, BODY_CHARS).
BODY_CHARS = 1200
PLATFORM_TABS = ('iOS',)
# A box command with up to two words, or a long flag (docs_search.py, CMD).
CMD = re.compile(r'\bbox(?: (?!--)[a-z][a-z-]*){1,2}|--[a-z][a-z0-9-]+')
FENCE = re.compile(r'^\s*(`{3,}|~{3,})')
HEADING = re.compile(r'^(#{2,3}) +(.*?)\s*$')
TAG = re.compile(r'</?[A-Za-z][^>]*>')
ATTR_TEXT = re.compile(r'\b(?:title|caption|label|alt)="([^"]*)"')
LINK = re.compile(r'!?\[([^\]]*)\]\([^)]*\)')
CODE = re.compile(r'`([^`]*)`')
CUSTOM_ID = re.compile(r'\s*\{#([^}]+)\}\s*$')
SPAN_ID = re.compile(r'^\s*<span id="([^"]+)"\s*/>\s*$')
# What Mintlify drops from a heading anchor; a period becomes a hyphen instead (see mint_slug).
DROPPED = re.compile(r'[\[\](){}"“”:;,!?*`]')


def squash(text):
    return ' '.join(text.split())


def frontmatter(lines):
    """The flat string keys of the page's YAML frontmatter, and the line the body starts on."""
    if not lines or lines[0].strip() != '---':
        return {}, 0
    for end in range(1, len(lines)):
        if lines[end].strip() != '---':
            continue
        meta = {}
        for line in lines[1:end]:
            key, sep, value = line.partition(':')
            if not sep or line[:1].isspace():
                continue
            value = value.strip()
            if len(value) > 1 and value[0] == value[-1] and value[0] in '"\'':
                try:
                    value = json.loads(value) if value[0] == '"' else value[1:-1].replace("''", "'")
                except ValueError:
                    value = value[1:-1]
            meta[key.strip()] = value
        return meta, end + 1
    return {}, 0


def mint_slug(text, code=False):
    """The anchor Mintlify renders for a heading.

    Checked with `mint dev` against every heading of this repository: lower case, whitespace to hyphens, a period to a
    hyphen, and parentheses, brackets, quotes, colons, semicolons, commas, !, ? and * dropped. Slashes, ampersands, plus,
    =, |, #, %, @ and underscores are kept. A pair of hyphens (an em dash typed as --) is dropped.

    A heading that is one inline code span keeps the code's characters: its quotes go but the gaps they leave stay, so
    `a "..." b` renders as a---b and `box report [JOB] --reason "..."` as box-report-job-reason--. Without quotes the
    separators collapse as in any heading.
    """
    if code:
        quoted = '"' in text or "'" in text
        s = text.replace('"..."', '\x00').replace("'...'", '\x00').lower()
        s = s.replace('"', '').replace("'", '')
        s = DROPPED.sub('', s)
        s = s.replace('.', '-').replace('---', '-').replace('--', '')
        s = re.sub(r'\s+', '-', s)
        if not quoted:
            s = re.sub(r'-{2,}', '-', s).strip('-')
        s = s.lstrip('-').replace('\x00', '-')
        return s
    s = text.replace("'", '\u2019').lower()
    s = DROPPED.sub('', s)
    s = s.replace('.', '-')
    s = s.replace('---', '-')
    s = s.replace('--', '')
    s = re.sub(r'\s+', '-', s)
    s = re.sub(r'-{2,}', '-', s)
    return s.strip('-')


def visible(line):
    """A line of MDX as the words a reader sees: link labels, code contents, no tags, no emphasis.

    A component's title, caption, label or alt is drawn on the page, so it stays as text. Code spans are kept whole:
    `<job>` in `box screenshot [OUT]` is a placeholder the reader sees, not a tag to strip.
    """
    out = []
    last = 0
    for m in CODE.finditer(line):
        out.append(_prose(line[last:m.start()]))
        out.append(m.group(1))
        last = m.end()
    out.append(_prose(line[last:]))
    return ''.join(out)


def _prose(text):
    text = LINK.sub(r'\1', text)
    text = TAG.sub(lambda m: ' ' + ' '.join(ATTR_TEXT.findall(m.group(0))) + ' ', text)
    return text.replace('**', '').replace('__', '')


def page_url(page):
    """The address the page is served at: no .mdx, and an index page is the folder itself."""
    if page == 'index':
        return SITE + '/'
    if page.endswith('/index'):
        return SITE + '/' + page[:-len('/index')]
    return SITE + '/' + page


def sections(lines, start):
    """The page as its opening text and its h2/h3 sections.

    Each section is [level, heading, anchor, text, code, heading-is-code]. The anchor is the one Mintlify renders: the
    heading's own {#id} if it has one, else mint_slug of its words. The `<span id="...">` lines in this source are the old
    site's anchors: Mintlify keeps them as empty spans beside the heading and gives the heading its own slug, so they are
    not the anchor (checked with `mint dev`). Fenced code is text, and the source of the command names; it is never read
    as Markdown or JSX.
    """
    out = []
    current = [0, '', '', [], [], False]
    opening = current[3]
    fence = None
    comment = False
    for line in lines[start:]:
        if comment:
            if '*/}' not in line:
                continue
            line = line.split('*/}', 1)[1]
            comment = False
        while '{/*' in line:
            head, _, rest = line.partition('{/*')
            if '*/}' in rest:
                line = head + rest.split('*/}', 1)[1]
                continue
            line = head
            comment = True
            break
        if fence:
            if line.strip().startswith(fence):
                fence = None
            else:
                current[4].append(line)
                current[3].append(line)
            continue
        m = FENCE.match(line)
        if m:
            fence = m.group(1)[:3]
            continue
        if line.startswith('import '):
            continue
        m = HEADING.match(line)
        if m:
            out.append(current)
            raw = m.group(2)
            custom = CUSTOM_ID.search(raw)
            if custom:
                raw = raw[:custom.start()]
            current = [len(m.group(1)), visible(raw), custom.group(1) if custom else '', [], [], bool(CODE.fullmatch(raw.strip()))]
            continue
        if SPAN_ID.match(line):
            continue
        stripped = line.strip()
        if not stripped:
            current[3].append('')
            continue
        if stripped.startswith('|'):
            if re.fullmatch(r'\|?[\s:|-]+\|?', stripped) and '-' in stripped:
                continue
            line = stripped.replace('\\|', '\x00').replace('|', ' ').replace('\x00', '|')
        line = re.sub(r'^\s*(?:[-*+]|\d+\.|>) +', '', line)
        current[3].append(visible(line))
        current[4].extend(CODE.findall(line))
    out.append(current)
    out[0][3] = opening
    return out


def cmds_of(lines):
    """The box commands and long flags of a section, in order, once each."""
    found = []
    for m in CMD.findall('\n'.join(lines)):
        if m not in found:
            found.append(m)
    return found


def page_records(page, title, description, tab, group, secs):
    """One page as its records: the page (title, lede, opening text), then one per h2/h3, in source order."""
    url = page_url(page)
    # The assistant's search weighs the title most and reads neither tab nor group, so a platform page whose title is one
    # word (Build, Test, Run) carries its platform in the title: "iOS build" then finds iOS > Build first.
    if tab in PLATFORM_TABS and tab.lower() not in title.lower() and len(title.split()) <= 3 and group != 'Get started':
        title = f'{tab} {title}'
    base = {'u': url, 't': title, 'tab': tab, 'g': group}
    lede = squash(description)
    body = squash(f'{lede} {squash(" ".join(secs[0][3]))}')[:BODY_CHARS]
    out = [base | {'b': body, 'l': lede, 'c': cmds_of(secs[0][4])}]
    seen = {}
    sections = [s for s in secs[1:] if s[1]]
    for i, (level, heading, anchor, text, code, is_code) in enumerate(sections):
        if not anchor:
            anchor = mint_slug(heading, is_code)
            seen[anchor] = seen.get(anchor, 0) + 1
            if seen[anchor] > 1:
                anchor = f'{anchor}-{seen[anchor]}'
        body = squash(' '.join(text))
        if not body:
            # A heading that only opens a list of smaller headings (Account, Jobs) is still a passage: its own words and
            # the headings under it are what a question about that part of the page matches.
            below = []
            for deeper, sub, *_ in sections[i + 1:]:
                if deeper <= level:
                    break
                below.append(sub)
            body = squash(' '.join([heading] + below))
        out.append(base | {'b': body[:BODY_CHARS], 'a': anchor, 'h': heading, 'c': cmds_of(code)})
    return out


def navigation(docs):
    """Every page of the default language in docs.json navigation as (page, tab, group), in order, under the first tab
    and group that lists it. The ko pages translate these, so the assistant reads the English ones only."""
    nav = docs['navigation']
    languages = nav.get('languages') or []
    if languages:
        nav = next((lang for lang in languages if lang.get('default')), languages[0])
    tabs = nav.get('tabs') or []
    out, seen = [], set()
    for tab in tabs:
        name = '' if len(tabs) == 1 else tab.get('tab', '')
        for group in tab.get('groups') or []:
            for page in group.get('pages') or []:
                if isinstance(page, dict):
                    page = page.get('page') or ''
                if not page or page in seen:
                    continue
                seen.add(page)
                out.append((page, name, group.get('group', '')))
    return out


def build(root=ROOT):
    """The whole index: {"v": 1, "r": [...]}, no empty value in a record, the same bytes for the same source."""
    docs = json.loads((root / 'docs.json').read_text(encoding='utf-8'))
    records = []
    for page, tab, group in navigation(docs):
        lines = (root / f'{page}.mdx').read_text(encoding='utf-8').splitlines()
        meta, start = frontmatter(lines)
        title = squash(meta.get('title', '')) or page
        records += page_records(page, title, meta.get('description', ''), tab, group, sections(lines, start))
    rows = [{k: v for k, v in r.items() if v not in ('', [], None)} for r in records]
    return {'v': 1, 'r': rows}


# The whole docs as one text for the assistant's prompt (docs-ask-full.txt). Every page in navigation order: a "# title
# (url)" line, its description, then its words as the reader sees them, line by line, with fenced code kept as code and
# each h2/h3 as "## heading (url#anchor)", the same anchor its index record has, so an answer can name the exact section.
FULL_OUT = ROOT / 'docs-ask-full.txt'
WRAPPED = re.compile(r'\{"([^"{}]*)"\}')


def page_full(page, title, description, lines, start, records):
    # Paths, not whole addresses: the site is the same for every page and every token here is in every question.
    path = page_url(page)[len(SITE):] or '/'
    anchors = iter([r['a'] for r in records if r.get('a')])
    out = [f'# {title} ({path})', squash(description), '']
    fence = None
    block = []
    comment = False
    for line in lines[start:]:
        if comment:
            if '*/}' not in line:
                continue
            line = line.split('*/}', 1)[1]
            comment = False
        while '{/*' in line:
            head, _, rest = line.partition('{/*')
            if '*/}' in rest:
                line = head + rest.split('*/}', 1)[1]
                continue
            line = head
            comment = True
            break
        if fence:
            if line.strip().startswith(fence):
                pad = min((len(b) - len(b.lstrip()) for b in block if b.strip()), default=0)
                out += ['```'] + [b[pad:].rstrip() for b in block] + ['```']
                fence, block = None, []
            else:
                block.append(line)
            continue
        m = FENCE.match(line)
        if m:
            fence = m.group(1)[:3]
            continue
        if line.startswith('import ') or SPAN_ID.match(line):
            continue
        m = HEADING.match(line)
        if m:
            raw = CUSTOM_ID.sub('', m.group(2))
            out += ['', f'## {squash(visible(raw))} ({path}#{next(anchors, "")})']
            continue
        stripped = line.strip()
        if stripped.startswith('|') and re.fullmatch(r'\|?[\s:|-]+\|?', stripped) and '-' in stripped:
            continue
        text = squash(WRAPPED.sub(r'\1', visible(line)).replace('{}', ''))
        if text or (out and out[-1]):
            out.append(text)
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(out)).strip()


def build_full(root=ROOT, index=None):
    """docs-ask-full.txt: every page in navigation order, the same bytes for the same source."""
    index = index or build(root)
    docs = json.loads((root / 'docs.json').read_text(encoding='utf-8'))
    pages = []
    for page, _tab, _group in navigation(docs):
        lines = (root / f'{page}.mdx').read_text(encoding='utf-8').splitlines()
        meta, start = frontmatter(lines)
        url = page_url(page)
        records = [r for r in index['r'] if r['u'] == url]
        title = records[0]['t'] if records else squash(meta.get('title', '')) or page
        pages.append(page_full(page, title, meta.get('description', ''), lines, start, records))
    return '\n\n'.join(pages) + '\n'


def write(data, path=OUT):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    return path


def main():
    data = build()
    path = write(data)
    pages = len({r['u'] for r in data['r']})
    print(f'{path.name}: {pages} pages, {len(data["r"])} passages, {path.stat().st_size} bytes')
    FULL_OUT.write_text(build_full(index=data), encoding='utf-8')
    print(f'{FULL_OUT.name}: {FULL_OUT.stat().st_size} bytes')
    return 0


if __name__ == '__main__':
    sys.exit(main())
