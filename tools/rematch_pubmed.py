"""Re-matches the PubMed snapshot to the CMP action topics and rewrites data/pubmed_records.json
and the PubMed counts in data/evidence_counts.json, without rebuilding the other data files.

Used on 30 November 2026 after a literature review: ten older PubMed records (1971-1978) had been
saved without title, journal or abstract; their metadata were retrieved from PubMed and added to
tools/pubmed_metadata_snapshot.json (FILL below), so they can be matched to topics and shown with
a title. Authorship is stored only as the first author's surname followed by "et al.".
Run from the repository root: python3 tools/rematch_pubmed.py, then python3 tools/build_openalex.py
(which recomputes the integrated counts).
"""
import json, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DATA = os.path.join(ROOT, 'data')
SNAP = os.path.join(ROOT, 'tools', 'pubmed_metadata_snapshot.json')

OKA = 'Okajimas folia anatomica Japonica'
FILL = {
 '677058': dict(title='Myology of the shoulder of Pontoporia blainvillei, including a review of the literature on shoulder morphology in the cetacea.', journal='The American journal of anatomy', doi='10.1002/aja.1001520310', mesh=['Animals', 'Dolphins', 'Muscles', 'Shoulder'], first_author='Strickler',
                abstract='The purpose of this paper is to describe in detail the shoulder myology of the La Plata River Dolphin, Pontoporia blainvillei, and to review the literature on cetacean shoulder myology.'),
 '859712': dict(title='Lungs of Franciscana (Pontoporia blainvillei), with special references to their external aspects, weights and bronchial ramifications.', journal=OKA, doi='10.2535/ofaj1936.53.6_337', mesh=['Animals', 'Bronchi', 'Dolphins', 'Female', 'Lung', 'Male', 'Organ Size'], first_author='Yamasaki et al.'),
 '995350': dict(title='The tongue of Franciscana (La Plata dolphin), Pontoporia blainvillei.', journal=OKA, doi='10.2535/ofaj1936.53.2-3_77', mesh=['Animals', 'Dolphins', 'Female', 'Tongue'], first_author='Yamasaki et al.'),
 '995349': dict(title='Extrahepatic bile-passage of Franciscana (La Plata dolphin), Pontoporia blainvillei.', journal=OKA, doi='10.2535/ofaj1936.53.2-3_115', mesh=['Animals', 'Dolphins', 'Duodenum', 'Hepatic Duct, Common', 'Pancreatic Ducts'], first_author='Takahashi et al.'),
 '1272551': dict(title='The liver of Franciscana (La Plata dolphin), Pontoporia blainvillei.', journal=OKA, doi='10.2535/ofaj1936.52.6_313', mesh=['Animals', 'Dolphins', 'Liver', 'Liver Circulation'], first_author='Yamasaki et al.'),
 '1205235': dict(title='Comparison of ontogenetic brain growth in marine and coastal dolphins.', journal='Growth', doi='', mesh=['Animals', 'Biometry', 'Body Weight', 'Brain', 'Dolphins', 'Organ Size', 'Regression Analysis'], first_author='Pirlot et al.',
                 abstract='In young postnatal individuals, brain growth proceeds at a much faster rate in the high seas dolphin Stenella than in the coastal waters form Pontoporia, and the encephalization is much higher in the former than in the latter.'),
 '1161261': dict(title='Some notes on the pancreas of Franciscana (La Plata dolphin), Pontoporia blainvillei.', journal=OKA, doi='10.2535/ofaj1936.52.1_27', mesh=['Animals', 'Dolphins', 'Female', 'Male', 'Pancreas'], first_author='Takahashi et al.'),
 '1161260': dict(title='Digestive tract of La Plata dolphin, Pontoporia blainvillei. II. Small and large intestines.', journal=OKA, doi='10.2535/ofaj1936.52.1_1', mesh=['Animals', 'Dolphins', 'Female', 'Intestine, Large', 'Intestine, Small', 'Male'], first_author='Yamasaki et al.'),
 '4479089': dict(title='Digestive tract of La Plata dolphin, Pontoporia blainvillei. I. Oesophagus and stomach.', journal=OKA, doi='10.2535/ofaj1936.51.1_29', mesh=['Animals', 'Dolphins', 'Esophagus', 'Stomach'], first_author='Yamasaki et al.'),
 '5581374': dict(title='The gonads of the South American dolphins, Inia geoffrensis, Pontoporia blainvillei, and Sotalia fluviatilis.', journal='Journal of mammalogy', doi='', mesh=['Animals', 'Dolphins', 'Female', 'Gonads', 'Male', 'Ovary', 'Pregnancy', 'Reproduction', 'Species Specificity', 'Testis'], first_author='Harrison et al.'),
}

snap = json.load(open(SNAP, encoding='utf-8'))
for r in snap:
    f = FILL.get(str(r['pmid']))
    if f and not r.get('title'):
        r.update({k: v for k, v in f.items() if k != 'first_author'})
        r.setdefault('abstract', '')
json.dump(snap, open(SNAP, 'w', encoding='utf-8'), ensure_ascii=False)

# Topic rules: the same block as tools/build_data.py
src = open(os.path.join(ROOT, 'tools', 'build_data.py'), encoding='utf-8').read()
ns = {}
exec(src[src.index('POP = '):src.index('pm_counts, matched')], ns)
TOPICS = ns['TOPICS']

ev = json.load(open(os.path.join(DATA, 'evidence_counts.json'), encoding='utf-8'))
matched = {}
for row in ev['rows']:
    lab, rt, ra = TOPICS[row['id']]
    if not rt: continue
    T, A_ = re.compile(rt, re.I), re.compile(ra, re.I) if ra else None
    hits = [r for r in snap if T.search(' '.join([r.get('title') or '', ' '.join(r.get('mesh') or []), ' '.join(r.get('kw') or [])])) or (A_ and A_.search(r.get('abstract') or ''))]
    for r in hits: matched.setdefault(str(r['pmid']), []).append(row['id'])
    row['count_pubmed'] = len(hits)
    row['pmids'] = ';'.join(str(r['pmid']) for r in hits)
json.dump(ev, open(os.path.join(DATA, 'evidence_counts.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

old = {str(r['pmid']): r for r in json.load(open(os.path.join(DATA, 'pubmed_records.json'), encoding='utf-8'))}
recs = []
for r in sorted(snap, key=lambda x: -(x['year'] or 0)):
    p = str(r['pmid'])
    fa = old.get(p, {}).get('first_author') or (FILL.get(p) or {}).get('first_author', '')
    recs.append(dict(pmid=p, year=r['year'], title=r.get('title') or '', journal=r.get('journal') or '', doi=r.get('doi') or '',
                     actions=', '.join(matched.get(p, [])), first_author=fa))
json.dump(recs, open(os.path.join(DATA, 'pubmed_records.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print({r['id']: r['count_pubmed'] for r in ev['rows'] if r.get('measured')})
