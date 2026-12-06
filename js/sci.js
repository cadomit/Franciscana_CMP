dash.loader('scispace_live', {
  description: 'Reads the SciSpace snapshot, already reduced by tools/clean_scispace.py to what the journals publish with each article: year, title, venue, the first author’s surname followed by “et al.” and the DOI. No excerpt, abstract, citation count or theme is kept.',
  fn: ({ answer }) => {
    let res = answer;
    if (typeof res === 'string') { try { res = JSON.parse(res); } catch (e) { res = {}; } }
    const data = ((res && res.records) || []).slice().sort((a, b) => (b.year || 0) - (a.year || 0));
    return { data, columns: ['year', 'first_author', 'title', 'venue', 'doi'], meta: [{ label: 'Records returned by SciSpace', value: String((res && res.returned) || '') }, { label: 'Records naming the species (deduplicated by title)', value: String(data.length) }] };
  }
});

GD.select('f_sci_year', 'sci_year', 'All years', 'scispace_live', (rows) => [...new Set(rows.map((r) => r.year).filter(Boolean))].sort((a, b) => b - a).map(String));

const SCI_RECENT_FROM = 2025;
const sciFiltered = (rows) => { const p = dash.params(); return rows.filter((r) => (!p.sci_year || String(r.year) === String(p.sci_year))); };
const sciShowAll = () => { const p = dash.params(); return !!(p.sci_all || p.sci_year); };
const sciRows = (rows) => sciFiltered(rows).filter((r) => sciShowAll() || (r.year || 0) >= SCI_RECENT_FROM);
dash.draw('sci_body', (el) => {
  const g = GD.gate(el, 'scispace_live'); if (!g) return;
  GD.fill(el, sciRows(g[0]), [
    { cls: 'nw', f: (r) => r.year || 'n.d.' }, { cls: 'nw', f: (r) => r.first_author || '' }, { cls: 'wide', f: (r) => r.title }, { f: (r) => r.venue },
    { cls: 'nw', f: (r) => (r.doi ? GD.h('a', { href: 'https://doi.org/' + r.doi, target: '_blank', rel: 'noopener noreferrer', text: 'DOI' }) : '') }
  ]);
});
dash.draw('sci_count', (el) => { const g = GD.gate(el, 'scispace_live'); if (!g) return; el.textContent = 'Showing ' + sciRows(g[0]).length + ' of ' + g[0].length + ' records'; });
dash.draw('sci_more', (btn) => {
  const g = GD.ok('scispace_live');
  if (!g) { btn.style.display = 'none'; return; }
  const p = dash.params(); const older = sciFiltered(g).filter((r) => (r.year || 0) < SCI_RECENT_FROM).length;
  btn.style.display = p.sci_year || older === 0 ? 'none' : '';
  btn.textContent = p.sci_all ? 'Hide earlier records' : 'Show ' + older + ' earlier records (before ' + SCI_RECENT_FROM + ')';
  btn.setAttribute('aria-expanded', p.sci_all ? 'true' : 'false');
  btn.onclick = () => dash.setParams({ sci_all: p.sci_all ? null : true });
});
