#!/usr/bin/env python3
"""Check every quote in the research JSON against the text of its source URL.

Usage: python3 -I verify.py [models|chapters] [id ...]
Writes verified/<kind>/<id>.json (claims annotated with "ok": true/false) and report.md.
Sources are cached in cache/ (HTML stripped to text, PDFs converted with pdftotext).
"""
import hashlib, html, json, os, re, subprocess, sys, unicodedata, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, 'cache')
os.makedirs(CACHE, exist_ok=True)
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'


def norm(s):
    s = unicodedata.normalize('NFKC', s or '')
    s = s.replace('\u00ad', '').replace('ﬁ', 'fi').replace('ﬂ', 'fl')
    s = re.sub(r'(\w)-\s*\n\s*(\w)', r'\1\2', s)          # de-hyphenate line breaks
    s = s.translate(str.maketrans({'‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '−': '-', '×': 'x', '\u2009': ' ', '\u00a0': ' '}))
    s = re.sub(r'\\[a-z]+\{([^}]*)\}', r'\1', s)          # drop simple LaTeX macros
    s = re.sub(r'[\s$*_`]+', ' ', s)
    return s.lower().strip()


def candidates(url):
    u = url.strip()
    m = re.match(r'https?://arxiv\.org/(abs|pdf|html)/([\w.]+?)(v\d+)?(\.pdf)?/?$', u)
    if m:
        aid = m.group(2)
        return [f'https://arxiv.org/html/{aid}', f'https://arxiv.org/pdf/{aid}', f'https://arxiv.org/abs/{aid}']
    if 'github.com' in u and '/blob/' in u:
        return [u.replace('/blob/', '/raw/')]
    if 'huggingface.co' in u and '/blob/' in u:
        return [u.replace('/blob/', '/resolve/')]
    return [u]


def fetch_text(url):
    key = hashlib.sha1(url.encode()).hexdigest()[:16]
    path = os.path.join(CACHE, key + '.txt')
    if os.path.exists(path):
        return open(path, encoding='utf-8', errors='ignore').read()
    text = ''
    for cand in candidates(url):
        try:
            req = urllib.request.Request(cand, headers={'User-Agent': UA, 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=40) as r:
                data = r.read()
                ctype = r.headers.get('Content-Type', '')
        except Exception:
            continue
        if data[:4] == b'%PDF' or 'pdf' in ctype:
            pdf = os.path.join(CACHE, key + '.pdf')
            open(pdf, 'wb').write(data)
            try:
                text = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, timeout=120).stdout.decode('utf-8', 'ignore')
                text += '\n' + subprocess.run(['pdftotext', pdf, '-'], capture_output=True, timeout=120).stdout.decode('utf-8', 'ignore')
            except Exception:
                text = ''
        else:
            raw = data.decode('utf-8', 'ignore')
            if '<html' in raw[:2000].lower() or '<!doctype' in raw[:200].lower():
                raw = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', raw)
                raw = re.sub(r'(?s)<[^>]+>', ' ', raw)
                raw = html.unescape(raw)
            text = raw
        if len(text) > 500:
            break
    open(path, 'w', encoding='utf-8').write(text)
    return text


def check(quote, url):
    if not quote or not url:
        return False
    t = norm(fetch_text(url))
    q = norm(quote)
    if not t or not q:
        return False
    if q in t:
        return True
    # tolerate PDF column breaks: every 6-word window of the quote must appear
    words = q.split()
    if len(words) >= 8:
        wins = [' '.join(words[i:i + 6]) for i in range(0, len(words) - 5, 3)]
        return sum(w in t for w in wins) >= max(1, int(len(wins) * .8))
    return False


def walk(obj):
    """Yield every dict that carries a quote + url (claims, evidence, origin entries ...)."""
    if isinstance(obj, dict):
        if 'quote' in obj and 'url' in obj:
            yield obj
        for v in obj.values():
            yield from walk(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from walk(v)


def main():
    kind = sys.argv[1] if len(sys.argv) > 1 else 'models'
    ids = sys.argv[2:] or sorted(f[:-5] for f in os.listdir(os.path.join(HERE, kind)) if f.endswith('.json'))
    out_dir = os.path.join(HERE, 'verified', kind)
    os.makedirs(out_dir, exist_ok=True)
    lines = []
    for i in ids:
        d = json.load(open(os.path.join(HERE, kind, i + '.json')))
        ok = bad = 0
        fails = []
        for c in walk(d):
            c['ok'] = check(c.get('quote'), c.get('url'))
            if c['ok']:
                ok += 1
            else:
                bad += 1
                fails.append(f"  - ✗ {c.get('quote','')[:90]!r} ← {c.get('url','')[:80]}")
        json.dump(d, open(os.path.join(out_dir, i + '.json'), 'w'), indent=1, ensure_ascii=False)
        lines.append(f'### {i}: {ok} ok, {bad} not found')
        lines += fails
        print(f'{i}: {ok} ok / {bad} not found', flush=True)
    rep = os.path.join(HERE, f'report-{kind}.md')
    open(rep, 'w').write('\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
