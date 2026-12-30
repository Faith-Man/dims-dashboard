// GEGRAPTAI™ DDBB — mobile presentation layer.
// Founder ruling 2026-12-05 (7:01 PM): Short, Medium and Long are three WRITTEN versions of the same briefing.
// The mode changes how much is written out — nothing is hidden behind a tap, there are no dropdowns, and a reader
// reads straight through; printing prints the version shown. The full daily LOGOS verse and the RHEMA word are
// written out in every version. DESIGN ONLY: this reshapes what writtenDDBB() rendered and selects which of its
// own sentences each version carries. It never changes a word, a number, a score or a record.
// Dec 5 review: no bottom bar; one sticky top bar carries Short / Medium / Long, Listen, DI² and return-to-top.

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
    for (const s of ['.wr-runid', '.wr-mission']) { const x = mast.querySelector(s); if (x) about.push(x); }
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
    const after = doc.querySelector('#sec-12') || doc.querySelector('#sec-03'); if (after) after.after(s); else doc.querySelector('#sec-04')?.before(s); // after the Declaration
  }

  /* ---------- 04 and Waiting on You: each item written at three depths ---------- */
  doc.querySelectorAll('#sec-04 .wr-item, #sec-verification .wr-item').forEach(it => {
    const head = it.querySelector('.wr-itemhead'), body = [...it.querySelectorAll(':scope > p')].filter(p => p !== head && !p.classList.contains('wr-needed'));
    for (const p of body) {
      const parts = sentences(p.innerHTML);
      if (parts.length < 2) continue;
      const nextIdx = parts.findIndex(x => /recorded next step|What to check/i.test(x));
      const rateIdx = parts.findIndex(x => /rated RAC/i.test(x));
      const hasNeed = !!it.querySelector('.wr-needed'); // Short carries the "Needed from you" line; the explanation is for Medium/Long
      const keepShort = hasNeed ? -1 : nextIdx >= 0 ? nextIdx : rateIdx >= 0 ? rateIdx : 0;
      p.innerHTML = parts.map((x, i) => {
        const why = /^(Because it carries|It carries serious risk|Its risk is moderate)/.test(x.replace(/<[^>]+>/g, '').trim());
        return `<span data-modes="${i === keepShort ? 's m l' : why ? 'l' : 'm l'}">${x}</span>`;
      }).join(' ');
      // the RAC is shown by the colored badge on every row (Dec 7), so no extra RAC tag is added here
    }
  });

  /* ---------- Short condenses by keeping each paragraph's first sentence (World Intelligence, What This Means) ---------- */
  const rhIntro = doc.querySelector('#sec-02 .rh-draft'); // the explanatory paragraph before the draft; the draft's own tag says it is a draft
  if (rhIntro && rhIntro.previousElementSibling && rhIntro.previousElementSibling.tagName === 'P') only('m l', rhIntro.previousElementSibling);
  doc.querySelectorAll('#sec-05 .wr-intel > p, #sec-06 > p:not(.wr-label):not(.wr-source)').forEach(p => {
    const parts = sentences(p.innerHTML); if (parts.length < 2) return;
    p.innerHTML = parts.map((x, i) => `<span data-modes="${i === 0 ? 's m l' : 'm l'}">${x}</span>`).join(' ');
  });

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

  /* ---------- One sticky top bar: Short / Medium / Long, Listen, DI², return to top ---------- */
  const bar = el('div', 'dp-bar no-print');
  bar.innerHTML = `<div class="dp-seg" role="group" aria-label="Briefing length"></div><span class="dp-tools"></span><button type="button" class="dp-top" aria-label="Return to top">${svg('up')}</button>`;
  const modes = mast && mast.querySelector('.wr-modes');
  if (modes) { modes.querySelectorAll('[data-mode-pick]').forEach(b => { b.classList.add('dp-segbtn'); bar.querySelector('.dp-seg').appendChild(b); }); const ls = modes.querySelector('[data-act=listen]'); if (ls) bar.querySelector('.dp-tools').appendChild(ls); modes.remove(); }
  const note = mast && mast.querySelector('#ddbbListenNote');
  (mast || doc).after(bar); if (note) bar.after(note);
  // Design review (Founder, Dec 7): the open choices, so both designs are built and he switches between them here.
  // 3N1 msg 44: a collapsed dropdown, closed by default; the summary shows the current choices.
  const rv = el('details', 'dp-review no-print');
  rv.innerHTML = '<summary class="dp-review-h">Design review <span class="dp-review-now"></span></summary><span class="dp-review-g" role="group" aria-label="Key Insights design">03 Key Insights: <button type="button" data-dv="ins" data-v="box">Box</button><button type="button" data-dv="ins" data-v="plain">No box</button></span><span class="dp-review-g" role="group" aria-label="Section 03 trends">03 Trends: <button type="button" data-dv="trend" data-v="on">On</button><button type="button" data-dv="trend" data-v="off">Off</button></span><span class="dp-review-g" role="group" aria-label="Section 03 status words">03 Status words: <button type="button" data-dv="status" data-v="on">On</button><button type="button" data-dv="status" data-v="off">Off</button></span>';
  const DV = 'gegraptai-design-review';
  let dv = { pipe: 'line', ins: 'box', trend: 'on', status: 'on' }; try { dv = { ...dv, ...JSON.parse(localStorage.getItem(DV) || '{}') }; } catch { /* defaults */ }
  const setDV = () => {
    doc.classList.toggle('dv-plain', dv.ins === 'plain'); doc.classList.toggle('dv-notrend', dv.trend === 'off'); doc.classList.toggle('dv-nostatus', dv.status === 'off');
    rv.querySelectorAll('[data-dv]').forEach(b => b.setAttribute('aria-pressed', String(dv[b.dataset.dv] === b.dataset.v)));
    const now = rv.querySelector('.dp-review-now'); if (now) now.textContent = `· Key Insights: ${dv.ins === 'plain' ? 'No box' : 'Box'} · Trends: ${dv.trend === 'off' ? 'Off' : 'On'} · Status words: ${dv.status === 'off' ? 'Off' : 'On'}`;
    try { localStorage.setItem(DV, JSON.stringify(dv)); } catch { /* this visit only */ }
  };
  rv.querySelectorAll('[data-dv]').forEach(b => b.onclick = () => { dv[b.dataset.dv] = b.dataset.v; setDV(); });
  bar.after(rv); setDV();
  bar.querySelector('.dp-top').onclick = () => (mast || doc).scrollIntoView({ behavior: 'smooth', block: 'start' });
  // DI² sits in the bar next to Listen while the briefing is open, and goes back to its usual place when it is not.
  const slot = bar.querySelector('.dp-tools');
  let orb = null;
  const dock = () => { const o = document.querySelector('.di-launch'); if (o && o.parentElement !== slot && doc.isConnected && !view.hidden) { orb = o; o.classList.add('dp-docked'); slot.appendChild(o); } };
  const undock = () => { if (orb && orb.parentElement === slot || orb && !orb.isConnected) { orb.classList.remove('dp-docked'); document.body.appendChild(orb); } };
  dock();
  const watch = new MutationObserver(() => { if (!doc.isConnected) { undock(); watch.disconnect(); return; } if (view.hidden) undock(); else dock(); });
  watch.observe(document.body, { childList: true }); // the orb is added by the DI² companion when it loads
  watch.observe(view, { childList: true, attributes: true, attributeFilter: ['hidden'] }); // the briefing is replaced or hidden

  let current = 0;
  const onScroll = () => {
    if (!doc.isConnected) { window.removeEventListener('scroll', onScroll); return; }
    let c = 0; divs.forEach((d, i) => { if (d.getBoundingClientRect().top < window.innerHeight * 0.35) c = i; });
    current = c;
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
      if (/^(\d+|[A-Z])\.$/.test(cur.replace(/<[^>]+>/g, '').trim())) continue; // a list number ("1.") is not a sentence
      out.push(cur.trim()); cur = ''; i++;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
