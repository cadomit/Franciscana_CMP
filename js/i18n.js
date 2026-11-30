/* Language switch (English, Português, Español).
   The page is written in English. Translations live in js/i18n/pt.js and js/i18n/es.js as
   { "English text": "translation" }. Bibliographic titles, journal names and the official names
   of laws and protected areas are not in the dictionaries, so they stay in their original language.
   - Fixed text: each text block (paragraph, heading, table header, label...) is turned into a key in
     which formatting tags become <0>…</0> and live elements (charts, values, inputs) become {0};
     the translation is rebuilt around the same elements, so drawn content is kept.
   - Text drawn by the charts and tables is translated as it appears, by exact match; numbers are
     replaced by # in the key and put back in order, so "7 actions" matches "# actions".
   Nothing is sent anywhere: the choice is kept in the address (?lang=) and in the browser. */
(() => {
  const LANGS = { en: 'English', pt: 'Português', es: 'Español' };
  const DICTS = window.I18N_DICTS || {};
  const fromUrl = new URLSearchParams(location.search).get('lang');
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch (e) { /* storage blocked */ }
  const lang = LANGS[fromUrl] ? fromUrl : LANGS[saved] ? saved : 'en';
  const D = lang === 'en' ? null : (DICTS[lang] || {});
  document.documentElement.lang = lang;

  const NUM = /\d+(?:[.,]\d+)*/g;
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  // Translate a plain string: exact match first, then with numbers as #.
  const t = (s) => {
    if (!D || s == null) return s;
    const k = norm(String(s));
    if (!k) return s;
    if (Object.prototype.hasOwnProperty.call(D, k)) return D[k];
    const nums = k.match(NUM);
    if (nums) {
      const kn = k.replace(NUM, '#');
      if (Object.prototype.hasOwnProperty.call(D, kn)) { let i = 0; return D[kn].replace(/#/g, () => nums[i++] ?? '#'); }
    }
    // Composite labels: "(...)", "a · b", "a; b" and "Label: value" are translated part by part.
    let m = k.match(/^\((.*)\)$/);
    if (m) { const r = t(m[1]); return r !== m[1] ? '(' + r + ')' : s; }
    for (const sep of [' · ', '; ']) {
      if (k.includes(sep)) {
        const parts = k.split(sep), tr = parts.map(t);
        if (tr.some((x, i) => x !== parts[i])) return tr.join(sep);
      }
    }
    m = k.match(/^([^:]{2,40}): (.+)$/);
    if (m && Object.prototype.hasOwnProperty.call(D, m[1] + ':')) return D[m[1] + ':'] + ' ' + t(m[2]);
    return s;
  };
  window.I18N = { lang, t, langs: LANGS };

  const INLINE = new Set(['B', 'I', 'EM', 'STRONG', 'A', 'CODE', 'SPAN', 'SMALL', 'SUP', 'SUB', 'ABBR', 'BR']);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'SVG', 'svg', 'NOSCRIPT']);
  const isSlot = (el) => !INLINE.has(el.tagName) || el.hasAttribute('data-draw') || el.hasAttribute('data-param') || el.hasAttribute('data-i18n-skip');
  const esc = (s) => s.replace(/[{}<>]/g, (c) => ({ '{': '&#123;', '}': '&#125;', '<': '&lt;', '>': '&gt;' }[c]));
  const unesc = (s) => s.replace(/&#123;|&#125;|&lt;|&gt;|&amp;/g, (c) => ({ '&#123;': '{', '&#125;': '}', '&lt;': '<', '&gt;': '>', '&amp;': '&' }[c]));

  // Key of a block: text, <n>inline</n> and {n} slots.
  function keyOf(block) {
    const parts = []; let n = 0;
    const walk = (node, out) => {
      node.childNodes.forEach((c) => {
        if (c.nodeType === 3) out.push(esc(c.nodeValue));
        else if (c.nodeType === 1) {
          const i = n++;
          if (isSlot(c)) out.push('{' + i + '}');
          else { out.push('<' + i + '>'); walk(c, out); out.push('</' + i + '>'); }
        }
      });
    };
    walk(block, parts);
    return norm(parts.join(''));
  }
  // Rebuild a block from a translation, reusing its own elements.
  function rebuild(block, tr) {
    const els = []; let n = 0;
    const collect = (node) => node.childNodes.forEach((c) => { if (c.nodeType === 1) { const i = n++; els[i] = c; if (!isSlot(c)) collect(c); } });
    collect(block);
    const frag = document.createDocumentFragment();
    const stack = [frag];
    const re = /\{(\d+)\}|<(\d+)>|<\/(\d+)>|([^{<]+|[{<])/g; let m;
    while ((m = re.exec(tr))) {
      const top = stack[stack.length - 1];
      if (m[1] != null) { if (els[+m[1]]) top.appendChild(els[+m[1]]); }
      else if (m[2] != null) { const o = els[+m[2]]; const c = o ? o.cloneNode(false) : document.createElement('span'); top.appendChild(c); stack.push(c); }
      else if (m[3] != null) { if (stack.length > 1) stack.pop(); }
      else top.appendChild(document.createTextNode(unesc(m[4])));
    }
    // Keep the spacing around the block's content (for example " of 11" after a number).
    const raw = block.textContent;
    if (/^\s/.test(raw)) frag.insertBefore(document.createTextNode(' '), frag.firstChild);
    if (/\s$/.test(raw)) frag.appendChild(document.createTextNode(' '));
    block.textContent = '';
    block.appendChild(frag);
  }
  // Blocks: elements with their own text, outside the drawn areas.
  function blocks(root) {
    const out = new Set();
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let x;
    while ((x = w.nextNode())) {
      if (!/[A-Za-zÀ-ÿ]/.test(x.nodeValue)) continue;
      let el = x.parentElement;
      if (!el || el.closest('script,style,svg,[data-draw],[data-i18n-skip]')) continue;
      // The block is the nearest non-inline ancestor if it has text of its own; otherwise the
      // inline element directly under it (a navigation link, a badge).
      let path = el;
      while (INLINE.has(el.tagName) && !isSlot(el) && el.parentElement && el !== root) { path = el; el = el.parentElement; }
      const own = [...el.childNodes].some((c) => c.nodeType === 3 && /[A-Za-zÀ-ÿ]/.test(c.nodeValue));
      out.add(own || path === el ? el : path);
    }
    return [...out];
  }
  const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
  function attrs(root) {
    root.querySelectorAll(ATTRS.map((a) => '[' + a + ']').join(',')).forEach((el) => ATTRS.forEach((a) => {
      const v = el.getAttribute(a); if (v == null) return; const tv = t(v); if (tv !== v) el.setAttribute(a, tv);
    }));
  }

  // Developer aid: ?i18n=dump lists the keys of the fixed text and of the drawn text in the console.
  if (new URLSearchParams(location.search).get('i18n') === 'dump') {
    window.I18N.dump = () => {
      const fixed = blocks(document.body).map(keyOf);
      const dyn = new Set();
      document.querySelectorAll('[data-draw]').forEach((d) => {
        const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT); let x;
        while ((x = w.nextNode())) { const k = norm(x.nodeValue); if (/[A-Za-z]{2}/.test(k)) dyn.add(k); }
      });
      const at = new Set(); document.querySelectorAll(ATTRS.map((a) => '[' + a + ']').join(',')).forEach((el) => ATTRS.forEach((a) => { const v = el.getAttribute(a); if (v && /[A-Za-z]{2}/.test(v)) at.add(norm(v)); }));
      return { fixed: [...new Set(fixed)], drawn: [...dyn], attrs: [...at], title: document.title, description: (document.querySelector('meta[name=description]') || {}).content };
    };
  }

  // Language buttons in the header.
  const bar = document.createElement('div');
  bar.className = 'gd-lang'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Language / Idioma');
  bar.setAttribute('data-i18n-skip', '');
  Object.entries(LANGS).forEach(([code, name]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = code.toUpperCase(); b.title = name; b.lang = code;
    b.setAttribute('aria-pressed', String(code === lang));
    b.addEventListener('click', () => {
      if (code === lang) return;
      try { localStorage.setItem('lang', code); } catch (e) { /* storage blocked */ }
      const u = new URL(location.href);
      if (code === 'en') u.searchParams.delete('lang'); else u.searchParams.set('lang', code);
      location.href = u.toString();
    });
    bar.appendChild(b);
  });
  const head = document.querySelector('.gd-hero-text') || document.body;
  head.insertBefore(bar, head.firstChild);

  if (!D) return;

  // Fixed text.
  document.title = t(document.title);
  const md = document.querySelector('meta[name=description]'); if (md) md.content = t(md.content);
  blocks(document.body).forEach((b) => {
    const k = keyOf(b);
    if (Object.prototype.hasOwnProperty.call(D, k)) rebuild(b, D[k]);
  });
  attrs(document.body);

  // Drawn text: translate text nodes and attributes as the charts and tables are drawn.
  const doText = (node) => {
    const v = node.nodeValue; if (!v || !/[A-Za-z]/.test(v)) return;
    const tv = t(v);
    if (tv !== v && norm(tv) !== norm(v)) {
      const lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
      node.nodeValue = lead + tv + trail;
    }
  };
  const doNode = (n) => {
    if (n.nodeType === 3) { if (n.parentElement && n.parentElement.closest('[data-draw]')) doText(n); return; }
    if (n.nodeType !== 1 || !n.closest('[data-draw]')) {
      if (n.nodeType === 1) n.querySelectorAll('[data-draw]').forEach(doNode);
      return;
    }
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let x;
    while ((x = w.nextNode())) doText(x);
    if (n.getAttribute) ATTRS.forEach((a) => { const v = n.getAttribute(a); if (v) { const tv = t(v); if (tv !== v) n.setAttribute(a, tv); } });
    attrs(n);
  };
  const mo = new MutationObserver((list) => list.forEach((m) => {
    if (m.type === 'characterData') doNode(m.target);
    else m.addedNodes.forEach(doNode);
  }));
  mo.observe(document.body, { childList: true, characterData: true, subtree: true });
  document.querySelectorAll('[data-draw]').forEach(doNode);
})();
