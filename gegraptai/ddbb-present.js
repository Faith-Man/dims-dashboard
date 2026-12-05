// GEGRAPTAI™ DDBB — mobile presentation layer (design approved by H. Michael Daniels 2026-12-05:
// ChatGPT's five-screen Short Command Brief — one screen per division, all fourteen sections as
// expandable rows, bottom navigation Word · Intel · Oversight · Direction · Identity).
// DESIGN ONLY: this reshapes the briefing that writtenDDBB() already rendered. It never changes a word,
// a number, a score or a record, so a held run (and the published archive) reads exactly as written.
// Short / Medium / Long keep their existing content rules (data-modes); this layer sets how open each
// row starts in each mode: Short = compact rows, Medium = summaries open, Long = everything open.

const ICON = {
  book: '<path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z"/><path d="M12 6v13.5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  alert: '<path d="M12 3 2 21h20z"/><path d="M12 10v5M12 18h.01"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  clip: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 13l2 2 4-4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  cross: '<circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  columns: '<path d="M3 21h18M4 10h16M12 3 3 8h18z"/><path d="M6 10v9M10 10v9M14 10v9M18 10v9"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3.5-6 6.5-6s6 2 6.5 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c3 0 5 2 5.5 5"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  scroll: '<path d="M7 4h11a2 2 0 0 1 0 4H7"/><path d="M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M9 12h6M9 16h4"/>',
  infinity: '<path d="M7 9c-3 0-4 1.5-4 3s1 3 4 3c4 0 6-6 10-6 3 0 4 1.5 4 3s-1 3-4 3c-4 0-6-6-10-6z"/>',
  bars: '<path d="M5 20V11M10 20V5M15 20v-7M20 20V9"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.5 7.8 8 9 4.5-1.2 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>'
};
const svg = (k, cls = '') => `<svg class="dp-ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const SEC_ICON = { '01': 'book', '02': 'spark', intent: 'target', '03': 'layers', alerts: 'alert', '04': 'check', verification: 'clip', '05': 'globe', '06': 'cross', '07': 'cap', '08': 'columns', '09': 'users', '10': 'gear', '11': 'compass', '12': 'scroll', '13': 'infinity', '14': 'book' };
const DIVS = [['I', 'Word', 'book'], ['II', 'Intel', 'bars'], ['III', 'Oversight', 'shield'], ['IV', 'Direction', 'compass'], ['V', 'Identity', 'columns']];
const MODES = ['short', 'medium', 'long'];
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let uid = 0;

export function present(view, opts = {}) {
  const doc = view.querySelector('.wr-doc');
  if (!doc || doc.dataset.dp) return;
  doc.dataset.dp = '1';
  doc.classList.add('dp');
  const toggles = []; // { set(open), rule: {short, medium, long} }
  const modeOf = () => MODES.find(m => doc.classList.contains('mode-' + m)) || 'short';

  // One accessible expand/collapse control. `rule` gives the starting state for each mode.
  function toggle(btn, target, rule, onSet) {
    const id = 'dp' + (++uid);
    if (target && !target.id) target.id = id;
    btn.setAttribute('aria-controls', target ? target.id : id);
    const set = open => { btn.setAttribute('aria-expanded', String(open)); onSet(open); };
    btn.addEventListener('click', e => { e.preventDefault(); set(btn.getAttribute('aria-expanded') !== 'true'); });
    toggles.push({ set, rule });
    return set;
  }

  /* ---------- Header: brand, date, mode name, selector, Listen ---------- */
  const mast = doc.querySelector('.wr-mast');
  const about = [];
  if (mast) {
    const kicker = mast.querySelector('.ddbb-kicker'), title = mast.querySelector('.wr-title');
    const brand = el('div', 'dp-brand', `${svg('book', 'dp-bookmark')}<div class="dp-brandtext"><div class="dp-brandname">${txt(String(kicker ? kicker.textContent : 'GEGRAPTAI™').split('·')[0].trim())}</div></div>`);
    if (title) brand.querySelector('.dp-brandtext').appendChild(title);
    if (kicker) kicker.remove();
    mast.prepend(brand);
    const date = mast.querySelector('.wr-date');
    const mname = el('div', 'dp-modename');
    if (date) date.after(mname); else brand.after(mname);
    for (const s of ['.wr-runid', '.wr-mission', '.wr-prefs']) { const x = mast.querySelector(s); if (x) about.push(x); }
    var setModeName = m => { mname.textContent = (opts.modeNames && opts.modeNames[m]) || m; };
  }

  /* ---------- Commander's Intent: one card for every mode; its alerts become their own row ---------- */
  const longCmd = doc.querySelector('#sec-03 [data-modes="l"] > .wr-command');
  if (longCmd) longCmd.parentElement.remove(); // the same block, written twice for Long only
  const cmd = doc.querySelector('.wr-command');
  let alertsBox = null;
  if (cmd) {
    if (cmd.parentElement.matches('[data-modes]')) cmd.parentElement.setAttribute('data-modes', 's m l');
    alertsBox = cmd.querySelector('.wr-alerts');
    if (alertsBox) alertsBox.remove();
    const tag = cmd.querySelector('.wr-cmd-row');
    const label = tag ? tag.textContent.trim() : 'Commander’s Intent';
    if (tag) tag.remove();
    cmd.classList.add('dp-sec', 'dp-intent');
    const body = el('div', 'dp-body'); while (cmd.firstChild) body.appendChild(cmd.firstChild);
    const h = el('h3', 'dp-h', `<button type="button" class="dp-head">${svg(SEC_ICON.intent)}<span class="dp-ht">${txt(label)}</span>${svg('chev', 'dp-chev')}</button>`);
    cmd.append(h, body);
    const dl = body.querySelector('.wr-intentdl'), intent = body.querySelector('.wr-intent');
    if (dl) [...dl.children].slice(0, 4).forEach(x => keep(x));
    else if (intent) keep(intent);
    summaryClick(cmd, h.querySelector('button'));
    toggle(h.querySelector('button'), body, { short: false, medium: true, long: true }, o => cmd.classList.toggle('dp-closed', !o));
  }

  /* ---------- Every numbered section becomes an expandable row ---------- */
  const sections = [...doc.querySelectorAll('section.wr-part[id^="sec-"]')];
  const problem = !!doc.querySelector('#sec-10 [data-modes~="s"] .wr-exc');
  const openShort = new Set(['01', '04', '11', '12', '13', '14']);
  if (problem) openShort.add('10');
  for (const s of sections) {
    const key = s.id.slice(4), head = s.querySelector(':scope > .wr-parthead');
    if (!head) continue;
    const h3 = head.querySelector('h3'), title = h3 ? h3.innerHTML : '';
    s.classList.add('dp-sec', 'dp-k-' + key);
    const body = el('div', 'dp-body');
    for (const n of [...s.childNodes]) if (n !== head) body.appendChild(n);
    const m = String(h3 ? h3.textContent : '').match(/^(\d\d)\s*·\s*(.*)$/);
    const hEl = el('h3', 'dp-h', `<button type="button" class="dp-head">${svg(SEC_ICON[key] || 'info')}<span class="dp-ht">${m ? `<span class="dp-num">${m[1]} ·</span> ${txt(m[2])}` : title}</span>${svg('chev', 'dp-chev')}</button>`);
    head.replaceWith(hEl);
    s.appendChild(body);
    const btn = hEl.querySelector('button');
    summaryClick(s, btn);
    toggle(btn, body, { short: openShort.has(key), medium: key !== '09', long: true }, o => s.classList.toggle('dp-closed', !o));
  }

  // 02 RHEMA — collapsed, it shows its status line and title.
  const rh = doc.querySelector('#sec-02');
  if (rh) {
    keep(rh.querySelector('.rh-tag')); keep(rh.querySelector('.rh-title'));
    const owned = rh.querySelector('.dp-body > .wr-label'); if (!rh.querySelector('.rh-tag') && owned) keep(owned);
  }

  // 03 In Brief — the opening numbers as dashboard tiles (read from the paragraph itself; never recomputed).
  const ib = doc.querySelector('#sec-03 .dp-body');
  if (ib) {
    const first = [...ib.querySelectorAll('p')].find(p => /open project/.test(p.textContent));
    const mm = first && first.textContent.match(/(\d[\d,]*)\s+(open projects?)\s+and\s+(\d[\d,]*)\s+(open tasks?)/i);
    if (mm) { const t = tiles([[mm[1], mm[2], 'layers'], [mm[3], mm[4], 'clip']]); ib.prepend(t); keep(t); }
  }

  // Critical alerts — their own row after 03, compact rows that open one at a time.
  if (alertsBox) {
    const lab = alertsBox.querySelector(':scope > .wr-label'), items = [...alertsBox.querySelectorAll('.wr-alertlist > li')];
    const s = el('section', 'wr-part dp-sec dp-alerts'); s.id = 'sec-alerts';
    const hEl = el('h3', 'dp-h', `<button type="button" class="dp-head">${svg(SEC_ICON.alerts)}<span class="dp-ht">${txt(lab ? lab.textContent : 'Critical alerts')}</span>${svg('chev', 'dp-chev')}</button>`);
    if (lab) lab.remove();
    const body = el('div', 'dp-body'); body.appendChild(alertsBox);
    s.append(hEl, body);
    items.forEach((li, i) => {
      const p0 = li.querySelector('p'); if (!p0) return;
      const strong = p0.querySelector('strong'), num = p0.querySelector('.wr-num'), pill = p0.querySelector('.pill');
      const row = el('button', 'dp-row dp-arow', `<span class="dp-n"></span><span class="dp-rt"><strong>${txt(strong ? strong.textContent : p0.textContent)}</strong><small>${num ? txt(num.textContent) : ''}${pill ? ` · ${txt(pill.textContent)}` : ''}</small></span>${svg('chev', 'dp-chev')}`);
      row.type = 'button';
      const det = el('div', 'dp-detail'); [...li.children].filter(c => c !== p0).forEach(c => det.appendChild(c));
      p0.remove(); li.classList.add('dp-item'); if (i >= 3) li.classList.add('dp-extra'); li.append(row, det);
      toggle(row, det, { short: false, medium: false, long: true }, o => li.classList.toggle('dp-closed', !o));
    });
    if (items.length > 3) {
      const more = el('button', 'dp-more', `View all ${items.length} critical alerts ${svg('chev', 'dp-chev')}`); more.type = 'button';
      alertsBox.querySelector('.wr-alertlist').after(more);
      toggle(more, alertsBox, { short: false, medium: true, long: true }, o => { s.classList.toggle('dp-allalerts', o); more.hidden = o; });
    }
    const set = toggle(hEl.querySelector('button'), body, { short: true, medium: true, long: true }, o => s.classList.toggle('dp-closed', !o));
    void set;
    const after = doc.querySelector('#sec-03'); if (after) after.after(s); else doc.querySelector('#sec-04')?.before(s);
  }

  // 04 and Waiting on You — each item a numbered row; its explanation opens beneath it.
  for (const sel of ['#sec-04 .wr-item', '#sec-verification .wr-item']) {
    doc.querySelectorAll(sel).forEach(it => {
      const head = it.querySelector('.wr-itemhead'); if (!head) return;
      const strong = head.querySelector('strong'), num = head.querySelector('.wr-num');
      const rest = [...it.children].filter(c => c !== head), rac = (rest.map(c => c.textContent).join(' ').match(/rated RAC (\d)/) || [])[1];
      const row = el('button', 'dp-row', `<span class="dp-n"></span><span class="dp-rt"><strong>${txt(strong ? strong.textContent : head.textContent)}</strong><small>${num ? txt(num.textContent) : ''}${rac ? `${num ? ' · ' : ''}RAC ${rac}` : ''}</small></span>${svg('chev', 'dp-chev')}`);
      row.type = 'button';
      const det = el('div', 'dp-detail'); rest.forEach(c => det.appendChild(c));
      head.remove(); it.classList.add('dp-item'); it.append(row, det);
      toggle(row, det, { short: false, medium: false, long: true }, o => it.classList.toggle('dp-closed', !o));
    });
  }

  // 08 KUBERNĒSIS — the governance figures as tiles, read from the section's own sentence.
  const kb = doc.querySelector('#sec-08 .dp-body');
  if (kb) {
    const t = kb.textContent, T = [];
    const a = t.match(/(\d[\d,]*) items? awaiting verification/i); if (a) T.push([a[1], 'Awaiting Verification', 'clip']);
    const o = t.match(/(\d[\d,]*) overdue tasks?/i); if (o) T.push([o[1], o[1] === '1' ? 'Overdue Task' : 'Overdue Tasks', 'alert']);
    const r = t.match(/(\d[\d,]*) items? at RAC 1/i); if (r) T.push([r[1], 'At RAC 1', 'target']);
    if (T.length) { const tl = tiles(T); kb.prepend(tl); keep(tl); }
  }

  // 11 Divine Directives — standing directives fold away; today's directives are rows that open to full length.
  const dr = doc.querySelector('#sec-11 .dp-body');
  if (dr) {
    const labels = [...dr.querySelectorAll(':scope > .wr-label')];
    const std = labels.find(l => /standing/i.test(l.textContent)), today = labels.find(l => /today/i.test(l.textContent));
    if (std) {
      const box = el('div', 'dp-sub'), inner = el('div', 'dp-subbody');
      let n = std.nextElementSibling; const take = [];
      while (n && n !== today && !n.classList.contains('wr-label')) { take.push(n); n = n.nextElementSibling; }
      take.forEach(x => inner.appendChild(x));
      const b = el('button', 'dp-subhead', `<span>${txt(std.textContent)}</span>${svg('chev', 'dp-chev')}`); b.type = 'button';
      std.replaceWith(box); box.append(b, inner);
      toggle(b, inner, { short: false, medium: false, long: true }, op => box.classList.toggle('dp-closed', !op));
    }
    if (today) {
      let n = today.nextElementSibling;
      while (n && n.tagName === 'P' && !n.classList.contains('wr-source') && !n.classList.contains('wr-label')) {
        const p = n; n = n.nextElementSibling;
        const b = el('button', 'dp-line'); b.type = 'button';
        b.innerHTML = `<span class="dp-linetext">${p.innerHTML}</span>${svg('chev', 'dp-chev')}`;
        p.innerHTML = ''; p.appendChild(b); p.classList.add('dp-lined');
        toggle(b, p, { short: false, medium: false, long: true }, op => p.classList.toggle('dp-closed', !op));
      }
    }
  }

  // 12 Declaration & Confession — Short shows the first declaration; the rest open on request.
  const dc = doc.querySelector('#sec-12 .dp-body');
  if (dc) {
    const ps = [...dc.querySelectorAll('.wr-declare p')];
    if (ps.length > 1) {
      ps.slice(1).forEach(p => p.classList.add('dp-rest'));
      const firstBox = ps[0].closest('.wr-declare');
      [...dc.children].filter(c => c.compareDocumentPosition(firstBox) & Node.DOCUMENT_POSITION_PRECEDING).forEach(c => c.classList.add('dp-rest'));
      const more = el('button', 'dp-more', `Additional declarations ${svg('chev', 'dp-chev')}`); more.type = 'button';
      firstBox.after(more);
      toggle(more, dc, { short: false, medium: true, long: true }, o => { dc.classList.toggle('dp-showrest', o); more.hidden = o; });
    }
  }

  // 13 Everyday Everything™ and 14 Scripture Foundation — each Scripture a row that opens to the full KJV verse.
  for (const key of ['13', '14']) {
    const body = doc.querySelector(`#sec-${key} .dp-body`); if (!body) continue;
    body.querySelectorAll('.wr-golink').forEach(a => { const w = a.closest('[data-modes]'); (w && w !== body ? w : a.closest('p') || a).remove(); });
    const verses = [...body.querySelectorAll('blockquote.ddbb-verse, p.rc-missing')];
    if (!verses.length) continue;
    const list = el('div', 'dp-verses');
    verses.forEach(v => {
      const ref = v.tagName === 'BLOCKQUOTE' ? (v.querySelector('cite') || {}).textContent || 'Scripture' : v.textContent.replace(/^⚠\s*/, '');
      const item = el('div', 'dp-item dp-vitem');
      const row = el('button', 'dp-row dp-vrow', `<span class="dp-n"></span><span class="dp-rt"><strong>${txt(ref)}</strong></span>${svg('chev', 'dp-chev')}`); row.type = 'button';
      const det = el('div', 'dp-detail'); det.appendChild(v);
      item.append(row, det); list.appendChild(item);
      toggle(row, det, { short: false, medium: false, long: true }, o => item.classList.toggle('dp-closed', !o));
    });
    body.appendChild(list);
  }

  /* ---------- Five divisions, one per phone screen ---------- */
  const groups = [...doc.querySelectorAll(':scope > .wr-group')], divs = [];
  groups.forEach((g, i) => {
    const d = el('section', 'dp-div'); d.id = 'dp-div-' + (i + 1);
    const numeral = (g.querySelector('span') || {}).textContent || DIVS[i]?.[0] || '';
    const meta = DIVS.find(x => x[0] === numeral.trim()) || DIVS[i] || ['', 'Section', 'info'];
    d.dataset.nav = meta[1];
    g.before(d);
    let n = g;
    while (n && (n === g || !n.classList || !n.classList.contains('wr-group')) && !(n.tagName === 'FOOTER')) { const next = n.nextSibling; d.appendChild(n); n = next; }
    divs.push(d);
  });

  /* ---------- About this Briefing: the edition line, the opening questions, preferences, the footer ---------- */
  const foot = doc.querySelector(':scope > footer.wr-foot');
  const last = divs[divs.length - 1] || doc;
  if (foot || about.length) {
    const box = el('div', 'dp-about no-print'), inner = el('div', 'dp-aboutbody');
    about.forEach(x => inner.appendChild(x));
    if (foot) { foot.classList.remove('wr-foot'); foot.classList.add('dp-foot'); inner.appendChild(foot); }
    const b = el('button', 'dp-abouthead', `${svg('info')}<span>About this Briefing</span>${svg('chev', 'dp-chev')}`); b.type = 'button';
    box.append(b, inner); last.appendChild(box);
    toggle(b, inner, { short: false, medium: false, long: false }, o => box.classList.toggle('dp-closed', !o));
  }

  /* ---------- Sticky selector + return to top (appears once the header scrolls away) ---------- */
  const modeBtns = mast ? [...mast.querySelectorAll('[data-mode-pick]')] : [];
  const bar = el('div', 'dp-sticky no-print');
  const dateTxt = mast && mast.querySelector('.wr-date') ? mast.querySelector('.wr-date').textContent.replace(/^\w+,\s*/, '').replace(/,\s*\d{4}$/, '') : '';
  bar.innerHTML = `<span class="dp-st-title">DDBB${dateTxt ? ` · ${txt(dateTxt)}` : ''}</span><div class="dp-seg" role="group" aria-label="Briefing length"></div><button type="button" class="dp-top" aria-label="Return to top">${svg('up')}</button>`;
  modeBtns.forEach(b => { const c = b.cloneNode(true); c.classList.add('dp-segbtn'); bar.querySelector('.dp-seg').appendChild(c); });
  doc.prepend(bar);
  bar.querySelector('.dp-top').onclick = () => (mast || doc).scrollIntoView({ behavior: 'smooth', block: 'start' });

  /* ---------- Bottom section navigator (DI² keeps its own reserved slot beside it) ---------- */
  const nav = el('nav', 'dp-nav no-print'); nav.setAttribute('aria-label', 'Briefing divisions');
  nav.innerHTML = divs.map((d, i) => `<button type="button" data-div="${i}">${svg((DIVS.find(x => x[1] === d.dataset.nav) || DIVS[i] || ['', '', 'info'])[2])}<span>${txt(d.dataset.nav)}</span></button>`).join('');
  doc.appendChild(nav);
  nav.querySelectorAll('button').forEach(b => b.onclick = () => divs[+b.dataset.div].scrollIntoView({ behavior: 'smooth', block: 'start' }));

  let current = 0;
  const onScroll = () => {
    if (!doc.isConnected) { window.removeEventListener('scroll', onScroll); return; }
    const hidden = view.hidden;
    const mr = mast ? mast.getBoundingClientRect() : { bottom: 0 };
    bar.classList.toggle('dp-show', !hidden && mr.bottom < 0);
    let c = 0; divs.forEach((d, i) => { if (d.getBoundingClientRect().top < window.innerHeight * 0.35) c = i; });
    if (c !== current) current = c;
    nav.querySelectorAll('button').forEach((b, i) => b.toggleAttribute('aria-current', i === current));
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Mode changes: reset each row to that mode's starting state, stay in the same division ---------- */
  const applyDefaults = m => { toggles.forEach(t => t.set(!!t.rule[m])); if (setModeName) setModeName(m); };
  let lastMode = null;
  new MutationObserver(() => {
    const m = modeOf(); if (m === lastMode) return;
    const keepDiv = lastMode ? current : 0; lastMode = m;
    applyDefaults(m);
    if (keepDiv > 0 && divs[keepDiv]) requestAnimationFrame(() => divs[keepDiv].scrollIntoView({ block: 'start' }));
    onScroll();
  }).observe(doc, { attributes: true, attributeFilter: ['class'] });
  lastMode = modeOf(); applyDefaults(lastMode); onScroll();

  function keep(x) { // shown while its card is collapsed: the element whole, and the path down to it
    if (!x) return;
    x.classList.add('dp-keepall');
    for (let p = x.parentElement; p && !p.classList.contains('dp-body'); p = p.parentElement) p.classList.add('dp-keep');
    const s = x.closest('.dp-sec'); if (s) s.classList.add('dp-hassum');
  }
  function summaryClick(sec, btn) { // tapping a collapsed card's summary opens it
    sec.addEventListener('click', e => { if (sec.classList.contains('dp-closed') && !e.target.closest('button, a, select, .dp-h')) btn.click(); });
  }
  function tiles(list) {
    return el('div', 'dp-tiles', list.map(([n, l, ic]) => `<div class="dp-tile">${svg(ic)}<b>${txt(n)}</b><span>${txt(l)}</span></div>`).join(''));
  }
}
