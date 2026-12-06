"""Reduces a SciSpace search export to the journal metadata shown on the dashboard.

Reads the raw export (git-ignored: tools/cache/scispace_snapshot_full.json), keeps records whose title
or excerpt names Pontoporia, the franciscana or the toninha, deduplicates by title, and writes
data/scispace_snapshot.json with year, first author's surname followed by "et al.", title, venue and
DOI. The DOI is looked up in OpenAlex by exact title (year within three, for online-first dates) when SciSpace does not give one.
No excerpt, abstract, citation count or theme is stored.
Run from the repository root: python3 tools/clean_scispace.py
"""
import json, os, re, time, unicodedata, urllib.parse, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'tools', 'cache', 'scispace_snapshot_full.json')
OUT = os.path.join(ROOT, 'data', 'scispace_snapshot.json')
TYPES = re.compile(r'^(Journal Article|Book Chapter|Dataset|Preprint|Review|Conference Paper|Book|Thesis|Dissertation|Posted Content|Repository)$', re.I)
SP = re.compile(r'pontoporia|franciscana|toninha', re.I)

def norm(t):
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', t).strip()

def doi_for(title, year):
    q = urllib.parse.urlencode({'filter': 'title.search:' + re.sub(r'[,:|()"]', ' ', title)[:250], 'select': 'doi,title,publication_year', 'per-page': '10'})
    try:
        with urllib.request.urlopen('https://api.openalex.org/works?' + q, timeout=30) as f:
            res = json.load(f).get('results', [])
    except Exception as e:
        print('lookup failed:', title[:60], e); return ''
    for w in res:
        if norm(w.get('title') or '') == norm(title) and w.get('doi') and (not year or abs((w.get('publication_year') or year) - year) <= 3):
            return w['doi'].replace('https://doi.org/', '')
    return ''

raw = json.load(open(RAW, encoding='utf-8'))
seen, recs = set(), []
for r in raw['results']:
    title = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', r.get('title') or '')).strip()
    if not SP.search(title + ' ' + (r.get('text') or '')): continue
    k = norm(title)
    if k in seen: continue
    seen.add(k)
    head = [s.strip() for s in (r.get('text') or '').split('\n')[0].split(' · ')]
    venue = next((s for s in head[2:] if s and not re.search(r'citations?$', s, re.I) and not TYPES.match(s)), '')
    names = [s.strip() for s in (head[1] if len(head) > 1 else '').split(',') if s.strip()]
    first = re.sub(r'\s+et al\.?$', '', names[0] if names else '', flags=re.I).strip()
    fa = (first.split()[-1] + (' et al.' if len(names) > 1 or re.search('et al', names[0] if names else '', re.I) else '')) if first else ''
    year = int(head[0]) if head and head[0].isdigit() else None
    doi = (r.get('doi') or '').replace('https://doi.org/', '') or doi_for(title, year)
    time.sleep(0.15)
    recs.append(dict(year=year, first_author=fa, title=title, venue=venue, doi=doi))
recs.sort(key=lambda x: -(x['year'] or 0))
json.dump(dict(retrieved=raw['retrieved'], query=raw['query'], returned=len(raw['results']), records=recs),
          open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(recs), 'records,', sum(1 for r in recs if r['doi']), 'with DOI')
