#!/usr/bin/env python3
"""Merge hand-written structure (arch.json, chapters-edit.json) with verified research into the site data.

Only claims whose quote was found in the source (verified/*/<id>.json, "ok": true) are kept.
Usage: python3 -I merge.py
"""
import json, os, re, urllib.request, html, xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
TITLES = os.path.join(HERE, 'titles.json')
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
titles = json.load(open(TITLES)) if os.path.exists(TITLES) else {}


def arxiv_id(u):
    m = re.search(r'arxiv\.org/(?:abs|pdf|html)/(\d{4}\.\d{4,5})', u)
    return m.group(1) if m else None


def get(url, timeout=30):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', 'ignore')


def resolve_titles(urls):
    ids = sorted({arxiv_id(u) for u in urls if arxiv_id(u)} - set(titles))
    for i in range(0, len(ids), 40):
        try:
            x = get('http://export.arxiv.org/api/query?max_results=100&id_list=' + ','.join(ids[i:i + 40]))
            ns = {'a': 'http://www.w3.org/2005/Atom'}
            for e in ET.fromstring(x).findall('a:entry', ns):
                aid = re.search(r'(\d{4}\.\d{4,5})', e.find('a:id', ns).text).group(1)
                t = ' '.join(e.find('a:title', ns).text.split())
                yr = e.find('a:published', ns).text[:4]
                titles[aid] = f'{t} ({yr})'
        except Exception as ex:
            print('arxiv api failed', ex)
    for u in urls:
        if arxiv_id(u) or u in titles:
            continue
        titles[u] = guess_title(u)
    json.dump(titles, open(TITLES, 'w'), indent=1, ensure_ascii=False)


def guess_title(u):
    m = re.match(r'https?://huggingface\.co/([^/]+/[^/]+)/(?:raw|resolve|blob)/[^/]+/config\.json', u)
    if m: return f'{m.group(1)} · config.json'
    m = re.match(r'https?://huggingface\.co/([^/]+/[^/]+)/?$', u)
    if m: return f'{m.group(1)} · model card'
    m = re.match(r'https?://(?:raw\.githubusercontent\.com|github\.com)/([^/]+/[^/]+)/', u)
    if m and not u.endswith('.pdf'): return f'{m.group(1)} · source code'
    try:
        page = get(u)
        t = re.search(r'(?is)<title[^>]*>(.*?)</title>', page)
        if t:
            return ' '.join(html.unescape(t.group(1)).split())[:140]
    except Exception:
        pass
    name = u.rstrip('/').split('/')[-1]
    return re.sub(r'[_-]+', ' ', re.sub(r'\.pdf$', '', name)).strip() or u


def title_of(u):
    a = arxiv_id(u)
    return titles.get(a or u, u)


def src_type(u, origin=None):
    if 'config.json' in u: return 'config'
    if arxiv_id(u): return 'paper'
    if u.lower().endswith('.pdf') or '/raw/' in u and u.lower().endswith('pdf'): return 'tech-report'
    return 'official-doc'


def build_model(mid, base, res):
    m = {'id': mid, **{k: base[k] for k in ('name', 'org', 'date', 'family', 'params', 'arch')}}
    m['flag'] = base.get('flag')
    sources, keyof = {}, {}

    def add_src(c, origin=None):
        u = c['url'].strip()
        k = (u, c.get('loc', ''), c.get('quote', ''))
        if k not in keyof:
            sid = f's{len(keyof) + 1}'
            keyof[k] = sid
            sources[sid] = {'title': title_of(u), 'url': u, 'loc': c.get('loc', ''), 'quote': c.get('quote', ''), 'type': src_type(u)}
        return keyof[k]

    def items(key, limit):
        out = []
        for c in (res.get(key) or []):
            if not c.get('ok'): continue
            it = {'text': c['text'].strip(), 'cite': add_src(c)}
            if c.get('origin'): it['origin'] = c['origin']
            out.append(it)
        return out[:limit]

    m['summary'] = base.get('summary') or res.get('summary', '')
    m['explanation'] = items('explanation', 6)
    m['strengths'] = items('strengths', 4)
    m['weaknesses'] = items('weaknesses', 3)
    if m['flag'] and m['flag'].get('kind'):
        want = {'introduced': 'introduced-here', 'mainstream': 'made-mainstream-here'}[m['flag']['kind']]
        ev = [n['evidence'] for n in res.get('novelty', []) if n.get('evidence', {}).get('ok') and n.get('status') == want]
        ev = ev or [n['evidence'] for n in res.get('novelty', []) if n.get('evidence', {}).get('ok')]
        cites = [add_src(ev[0])] if ev else []
        xs = m['flag'].pop('extraSource', None)
        if xs:
            sid = f's{len(keyof) + 1}'; keyof[('x', xs['url'])] = sid; sources[sid] = {**xs, 'quote': xs.get('quote', '')}; cites.append(sid)
        m['flag']['cite'] = cites
    m['sources'] = sources
    m['links'] = {k: v for k, v in (res.get('links') or {}).items() if v}
    if base.get('links'): m['links'].update(base['links'])
    return m


def build_chapters(urls):
    """Load the edited lessons, including their selected source passages."""
    chapters = json.load(open(os.path.join(HERE, 'chapters-meta.json')))
    for chapter in chapters:
        urls.update(s['url'] for s in chapter['sources'].values())
    return chapters


def main():
    arch = json.load(open(os.path.join(HERE, 'arch.json')))
    res = {}
    for mid in arch:
        p = os.path.join(HERE, 'verified', 'models', mid + '.json')
        res[mid] = json.load(open(p)) if os.path.exists(p) else {}
    urls = set()
    for r in res.values():
        def walk(o):
            if isinstance(o, dict):
                if 'url' in o and isinstance(o['url'], str): urls.add(o['url'].strip())
                for v in o.values(): walk(v)
            elif isinstance(o, list):
                for v in o: walk(v)
        walk(r)
    chapters = build_chapters(urls)
    for c in chapters:
        for s in c.get('sources', {}).values(): urls.add(s['url'])
    resolve_titles(sorted(urls))
    models = [build_model(mid, arch[mid], res[mid]) for mid in arch]
    for c in chapters:
        for s in c.get('sources', {}).values():
            s.setdefault('title', title_of(s['url'])); s.setdefault('type', src_type(s['url']))
    os.makedirs(os.path.join(SITE, 'data'), exist_ok=True)
    json.dump(models, open(os.path.join(SITE, 'data', 'models.json'), 'w'), indent=1, ensure_ascii=False)
    json.dump(chapters, open(os.path.join(SITE, 'data', 'chapters.json'), 'w'), indent=1, ensure_ascii=False)
    for m in models:
        print(f"{m['id']:22} expl {len(m['explanation'])} str {len(m['strengths'])} weak {len(m['weaknesses'])} src {len(m['sources'])} flag-cite {bool(m.get('flag') and m['flag'].get('cite'))}")


if __name__ == '__main__':
    main()
