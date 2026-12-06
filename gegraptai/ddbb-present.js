// GEGRAPTAI™ DDBB — mobile presentation layer.
// Founder ruling 2026-12-05 (7:01 PM): Short, Medium and Long are three WRITTEN versions of the same briefing.
// The mode changes how much is written out — nothing is hidden behind a tap, there are no dropdowns, and a reader
// reads straight through; printing prints the version shown. The full daily LOGOS verse and the RHEMA word are
// written out in every version. DESIGN ONLY: this reshapes what writtenDDBB() rendered and selects which of its
// own sentences each version carries. It never changes a word, a number, a score or a record.
// Kept from the approved five-screen design: the five divisions, royal blue and gold, the sticky
// Short / Medium / Long selector with return-to-top, the bottom division navigator, the DI² slot.

const ICON = {
  book: '<path d="M2 5.5C4.5 4 8 4 12 6c4-2 7.5-2 10-.5V19c-2.5-1.5-6-1.5-10 .5-4-2-7.5-2-10-.5z"/><path d="M12 6v13.5"/>',
  bars: '<path d="M5 20V11M10 20V5M15 20v-7M20 20V9"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.5 7.8 8 9 4.5-1.2 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  columns: '<path d="M3 21h18M4 10h16M12 3 3 8h18z"/><path d="M6 10v9M10 10v9M14 10v9M18 10v9"/>',
  up: '<path d="m6 15 6-6 6 6"/>'
};
const svg = (k, cls = '') => `<svg class="dp-ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const DIVS = [['I', 'Word', 'book'], ['II', 'Intel', 'bars'], ['III', 'Oversight', 'shield'], ['IV', 'Direction', 'compass'], ['V', 'Identity', 'columns']];
const MODES = ['short', 'medium', 'long'];
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const only = (m, node) => { node.setAttribute('data-modes', m); return node; }; // which written versions carry this

export function present(view, opts = {}) {
  const doc = view.querySelector('.wr-doc');
  if (!doc || doc.dataset.dp) return;
  doc.dataset.dp = '2';
  doc.classList.add('dp');
  const modeOf = () => MODES.find(m => doc.classList.contains('mode-' + m)) || 'short';

  /* ---------- Header: brand, date, version name, selector, Listen ---------- */
  const mast = doc.querySelector('.wr-mast'), about = [];
  let mname = null;
  if (mast) {
    const kicker = mast.querySelector('.ddbb-kicker'), title = mast.querySelector('.wr-title');
    const brand = el('div', 'dp-brand', `${svg('book', 'dp-bookmark')}<div class="dp-brandtext"><div class="dp-brandname">${txt(String(kicker ? kicker.textContent : 'GEGRAPTAI™').split('·')[0].trim())}</div></div>`);
    if (title) brand.querySelector('.dp-brandtext').appendChild(title);
    if (kicker) kicker.remove();
    mast.prepend(brand);
    mname = el('div', 'dp-modename');
    const date = mast.querySelector('.wr-date'); (date || brand).after(mname);
    for (const s of ['.wr-runid', '.wr-mission', '.wr-prefs']) { const x = mast.querySelector(s); if (x) about.push(x); }
  }

  /* ---------- Commander's Intent: written once, in every version ---------- */
  const longCmd = doc.querySelector('#sec-03 [data-modes="l"] > .wr-command');
  if (longCmd) longCmd.parentElement.remove(); // the same block, written a second time for Long only
  const cmd = doc.querySelector('.wr-command');
  let alertsBox = null;
  if (cmd) {
    if (cmd.parentElement.matches('[data-modes]')) cmd.parentElement.setAttribute('data-modes', 's m l');
    alertsBox = cmd.querySelector('.wr-alerts'); if (alertsBox) alertsBox.remove();
    const grid = cmd.querySelector('.wr-cmd-grid'); if (grid) only('l', grid); // totals/status repeat sections 02–05; the complete version keeps them
  }

  /* ---------- Critical alerts: their own written section after 03 ---------- */
  if (alertsBox) {
    const s = el('section', 'wr-part k-alert dp-alerts'); s.id = 'sec-alerts';
    const lab = alertsBox.querySelector(':scope > .wr-label');
    s.innerHTML = `<div class="wr-parthead"><h3>${txt(lab ? lab.textContent : 'Critical alerts')}</h3></div>`;
    if (lab) lab.remove();
    s.appendChild(alertsBox);
    alertsBox.querySelectorAll('.wr-alertlist > li').forEach(li => {
      const ps = [...li.querySelectorAll(':scope > p')];
      ps.forEach((p, i) => { if (i === 1) only('m l', p); else if (i > 1) only('l', p); }); // Short: the alert itself; Medium: + why and action; Long: + source
    });
    const note = alertsBox.querySelector(':scope > .wr-source'); if (note) only('m l', note);
    const after = doc.querySelector('#sec-03'); if (after) after.after(s); else doc.querySelector('#sec-04')?.before(s);
  }

  /* ---------- 04 and Waiting on You: each item written at three depths ---------- */
  doc.querySelectorAll('#sec-04 .wr-item, #sec-verification .wr-item').forEach(it => {
    const head = it.querySelector('.wr-itemhead'), body = [...it.querySelectorAll(':scope > p')].filter(p => p !== head);
    for (const p of body) {
      const parts = sentences(p.innerHTML);
      if (parts.length < 2) continue;
      const nextIdx = parts.findIndex(x => /recorded next step|What to check/i.test(x));
      const rateIdx = parts.findIndex(x => /rated RAC/i.test(x));
      const keepShort = nextIdx >= 0 ? nextIdx : rateIdx >= 0 ? rateIdx : 0;
      p.innerHTML = parts.map((x, i) => {
        const why = /^(Because it carries|It carries serious risk|Its risk is moderate)/.test(x.replace(/<[^>]+>/g, '').trim());
        return `<span data-modes="${i === keepShort ? 's m l' : why ? 'l' : 'm l'}">${x}</span>`;
      }).join(' ');
      if (head && rateIdx >= 0 && rateIdx !== keepShort) { // Short keeps the rating as a short tag beside the title
        const rac = (parts[rateIdx].match(/RAC (\d)/) || [])[1];
        if (rac) head.insertAdjacentHTML('beforeend', ` <span class="wr-num" data-modes="s">· RAC ${rac}</span>`);
      }
    }
  });

  /* ---------- Short condenses: it carries the day's word in full and leaves the standing material to Medium/Long ---------- */
  doc.querySelectorAll('#sec-01 .wr-anchor, #sec-02 .wr-anchor').forEach(a => only('m l', a)); // the sections' fixed defining verses (John 1:1, Matthew 4:4)
  const rhIntro = doc.querySelector('#sec-02 .rh-draft'); // the explanatory paragraph before the draft; the draft's own tag already says it is a draft
  if (rhIntro && rhIntro.previousElementSibling && rhIntro.previousElementSibling.tagName === 'P') only('m l', rhIntro.previousElementSibling);
  const std = [...doc.querySelectorAll('#sec-11 .wr-label')].find(l => /standing/i.test(l.textContent));
  if (std) { only('m l', std); for (let n = std.nextElementSibling; n && n.tagName === 'P' && !n.classList.contains('wr-label'); n = n.nextElementSibling) only('m l', n); }

  // 09: Medium carries the written summary (totals + exceptions); the area-by-area table is for the complete version.
  doc.querySelectorAll('#sec-09 > [data-modes="s"]').forEach(d => only('s m', d));
  doc.querySelectorAll('#sec-09 > [data-modes="m l"]').forEach(d => only('l', d));

  /* ---------- 13 and 14: Short and Medium name the Scriptures; Long writes each one out ---------- */
  for (const key of ['13', '14']) {
    const s = doc.querySelector(`#sec-${key}`); if (!s) continue;
    s.querySelectorAll('.wr-golink').forEach(a => { const w = a.closest('[data-modes]'); (w && w !== s ? w : a.closest('p') || a).remove(); });
    const longDiv = s.querySelector('[data-modes="l"]');
    const refs = [...s.querySelectorAll('blockquote.ddbb-verse cite')].map(c => c.textContent.trim());
    if (longDiv) { const intro = longDiv.querySelector(':scope > p:not(.rc-missing)'); if (intro) { const d = only('m l', el('div')); d.appendChild(intro); longDiv.before(d); } }
    if (refs.length) { const r = only('s m', el('p', 'dp-refs', refs.map(r => `<span>${txt(r)}</span>`).join(' · '))); if (longDiv) longDiv.before(r); else s.appendChild(r); }
  }

  /* ---------- Five divisions ---------- */
  const groups = [...doc.querySelectorAll(':scope > .wr-group')], divs = [];
  groups.forEach((g, i) => {
    const d = el('section', 'dp-div'); d.id = 'dp-div-' + (i + 1);
    const numeral = ((g.querySelector('span') || {}).textContent || '').trim();
    d.dataset.nav = (DIVS.find(x => x[0] === numeral) || DIVS[i] || ['', 'Section'])[1];
    g.before(d);
    let n = g;
    while (n && (n === g || !n.classList || !n.classList.contains('wr-group')) && n.tagName !== 'FOOTER') { const next = n.nextSibling; d.appendChild(n); n = next; }
    divs.push(d);
  });

  /* ---------- About this Briefing: written at the end (no dropdown) ---------- */
  const foot = doc.querySelector(':scope > footer.wr-foot');
  const last = divs[divs.length - 1] || doc;
  if (foot || about.length) {
    const box = el('section', 'dp-about', '<h3>About this Briefing</h3>');
    about.forEach(x => box.appendChild(x.classList.contains('wr-prefs') ? only('m l', x) : x));
    if (foot) { foot.classList.remove('wr-foot'); foot.classList.add('dp-foot'); box.appendChild(only('m l', foot)); }
    last.appendChild(box);
  }

  /* ---------- Sticky selector + return to top ---------- */
  const bar = el('div', 'dp-sticky no-print');
  const dateTxt = mast && mast.querySelector('.wr-date') ? mast.querySelector('.wr-date').textContent.replace(/^\w+,\s*/, '').replace(/,\s*\d{4}$/, '') : '';
  bar.innerHTML = `<span class="dp-st-title">DDBB${dateTxt ? ` · ${txt(dateTxt)}` : ''}</span><div class="dp-seg" role="group" aria-label="Briefing length"></div><button type="button" class="dp-top" aria-label="Return to top">${svg('up')}</button>`;
  (mast ? [...mast.querySelectorAll('[data-mode-pick]')] : []).forEach(b => { const c = b.cloneNode(true); c.classList.add('dp-segbtn'); bar.querySelector('.dp-seg').appendChild(c); });
  doc.prepend(bar);
  bar.querySelector('.dp-top').onclick = () => (mast || doc).scrollIntoView({ behavior: 'smooth', block: 'start' });

  /* ---------- Bottom division navigator (DI² keeps its own slot beside it) ---------- */
  const nav = el('nav', 'dp-nav no-print'); nav.setAttribute('aria-label', 'Briefing divisions');
  nav.innerHTML = divs.map((d, i) => `<button type="button" data-div="${i}">${svg((DIVS.find(x => x[1] === d.dataset.nav) || DIVS[i] || ['', '', 'book'])[2])}<span>${txt(d.dataset.nav)}</span></button>`).join('');
  doc.appendChild(nav);
  nav.querySelectorAll('button').forEach(b => b.onclick = () => divs[+b.dataset.div].scrollIntoView({ behavior: 'smooth', block: 'start' }));

  let current = 0;
  const onScroll = () => {
    if (!doc.isConnected) { window.removeEventListener('scroll', onScroll); return; }
    const mr = mast ? mast.getBoundingClientRect() : { bottom: 0 };
    bar.classList.toggle('dp-show', !view.hidden && mr.bottom < 0);
    let c = 0; divs.forEach((d, i) => { if (d.getBoundingClientRect().top < window.innerHeight * 0.35) c = i; });
    current = c;
    nav.querySelectorAll('button').forEach((b, i) => b.toggleAttribute('aria-current', i === current));
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Switching versions: name it, and stay in the same division ---------- */
  const NAMES = { short: 'Short — Command Brief', medium: 'Medium — Fuller Briefing', long: 'Long — Complete Briefing' };
  let lastMode = modeOf();
  const label = m => { if (mname) mname.textContent = NAMES[m] || m; };
  new MutationObserver(() => {
    const m = modeOf(); if (m === lastMode) return;
    const keep = current; lastMode = m; label(m);
    if (keep > 0 && divs[keep]) requestAnimationFrame(() => divs[keep].scrollIntoView({ block: 'start' }));
    onScroll();
  }).observe(doc, { attributes: true, attributeFilter: ['class'] });
  label(lastMode); onScroll();
}

// Split a paragraph's HTML into sentences without breaking quotations or tags.
function sentences(html) {
  const out = []; let cur = '', depth = 0, inTag = false;
  for (let i = 0; i < html.length; i++) {
    const ch = html[i]; cur += ch;
    if (ch === '<') inTag = true; else if (ch === '>') inTag = false;
    else if (!inTag && ch === '“') depth++; else if (!inTag && ch === '”') depth = Math.max(0, depth - 1);
    if (!inTag && depth === 0 && /[.!?”]/.test(ch) && html[i + 1] === ' ' && /[A-Z“<]/.test(html[i + 2] || '')) {
      if (ch === '”' && !/[.!?]”$/.test(cur)) continue;
      out.push(cur.trim()); cur = ''; i++;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
