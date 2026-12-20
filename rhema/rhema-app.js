// RHEMA™ Module 02 — six views (A1 v1.2 + v1.3 addendum, TASK-0378; RAQIA test branch only).
// Reads only. Nothing in this file writes to the database (A1 rulings E1–E3; checked by T-WC2).
// Stored RHEMA records are shown exactly as recorded. Deep links resolve only from the source they name.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { MSG, parseKjvRef, refsOverlap, refLabel, resolveRhemaLink, hasLinkParams } from '/assets/rhema-validate.js?v=20261220a';

const sb = createClient('https://sdquzhsylqpbhrmqjqgk.supabase.co', 'sb_publishable_volaz6N52Pc4rdh8a4dfEw_MjJ73How');
const FOUNDATION_ID = 'a1049c2c-cd39-442b-877a-e028da41b56d';
const RUN_KEY = 'gegraptai-ddbb-run-v5'; // the briefing page's held run on this device (test previews live only here)
const POS_KEY = 'rhema-hear-position-v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const longDate = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const nowET = () => new Date().toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) + ' ET';
const lines = t => String(t || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memory only */ } } };
let session = null, openWord = null; // openWord: the word currently shown in Today's Word (read by Hear the Word)

// ---------- tabs ----------
const TABS = ['today', 'ondemand', 'explore', 'hear', 'apply', 'library'];
function selectTab(name, focus) {
  for (const t of TABS) {
    const b = $('#t-' + t), p = $('#p-' + t), on = t === name;
    b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; p.hidden = !on;
    if (on && focus) b.focus();
  }
  if (name === 'hear') renderHear();
}
TABS.forEach((t, i) => {
  const b = $('#t-' + t);
  b.onclick = () => selectTab(t);
  b.onkeydown = e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); selectTab(TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length], true); }
  };
});

// ---------- word rendering ----------
// A stored record, exactly as recorded (A1 v1.2 B5): its text is split into lines only, never rewritten.
function recordedHTML(e) {
  const ls = lines(e.word), titled = !e.title && ls.length > 1 && ls[0].length <= 90;
  const title = e.title || (titled ? ls[0] : '');
  const body = (titled ? ls.slice(1) : ls).map(x => `<p>${esc(x)}</p>`).join('');
  const verse = e.ref || e.text ? `<div class="verse"><b>${esc(e.ref || '')}</b>${esc(e.text || '')}</div>` : '';
  const rec = `Recorded ${esc(longDate(e.date))}${e.owned ? ' · owned under the Dec 5, 2026 practice.' : '.'}`;
  return `<article class="word" data-word><div class="date">${esc(longDate(e.date))}</div>${title ? `<h2>${esc(title)}</h2>` : ''}<span class="rec">${rec}</span>${verse}${body}<div class="src">${esc(e.from)}</div></article>`;
}
// A verified RHEMA word in the A1 format (Scripture, Exposition, Application), read from an edition or preview's HTML.
function verifiedHTML(e) {
  return `<article class="word" data-word><div class="date">${esc(longDate(e.date))}</div>${e.title ? `<h2>${esc(e.title)}</h2>` : ''}<div class="lbl">Scripture</div><div class="verse"><b>${esc(e.ref)}</b>${esc(e.text)}</div><div class="lbl">Exposition</div>${lines(e.exposition).map(x => `<p>${esc(x)}</p>`).join('')}<div class="lbl">Application</div>${lines(e.application).map(x => `<p>${esc(x)}</p>`).join('')}<div class="src">${esc(e.from)}</div></article>`;
}
// Read the RHEMA section (#sec-02) of a stored edition or a held preview.
function fromRunHTML(html) {
  const doc = new DOMParser().parseFromString(html || '', 'text/html'), sec = doc.getElementById('sec-02');
  if (!sec) return null;
  const w = sec.querySelector('.rh-word');
  if (w) {
    const q = w.querySelector('blockquote'), cite = q && q.querySelector('cite');
    const ref = cite ? cite.textContent.trim() : '';
    const text = q ? q.textContent.replace(ref, '').trim().replace(/^“|”$/g, '') : '';
    const labels = [...w.querySelectorAll('.wr-label')];
    const between = (a, b) => { const out = []; let n = a && a.nextElementSibling; while (n && n !== b) { if (n.tagName === 'P' && !n.classList.contains('wr-source')) out.push(n.textContent.trim()); n = n.nextElementSibling; } return out.join('\n'); };
    const ex = labels.find(l => l.textContent.trim() === 'Exposition'), ap = labels.find(l => l.textContent.trim() === 'Application');
    return { kind: 'verified', title: (w.querySelector('.rh-title') || {}).textContent || '', ref, text, exposition: between(ex, ap), application: between(ap, null) };
  }
  if (!/Discerned and owned by H\. Michael Daniels/.test(sec.textContent || '')) return null; // Gate 1 rule, unchanged
  const title = (sec.querySelector('.rh-title') || {}).textContent || null;
  const paras = [...sec.querySelectorAll('p')].filter(p => !p.classList.contains('wr-label') && !p.classList.contains('rh-title') && !p.classList.contains('wr-source')).map(p => p.textContent.trim()).filter(Boolean);
  return { kind: 'recorded', title, word: paras.join('\n'), owned: true };
}
function showWord(target, e) {
  if (!e) return;
  target.innerHTML = (e.preview ? `<div class="banner" role="status">${esc(MSG.previewBanner)}</div>` : '') + (e.kind === 'verified' ? verifiedHTML(e) : recordedHTML(e));
  openWord = target.querySelector('[data-word]');
}
const libraryLink = '<p><a href="#" data-go-library>Open My Word Library</a></p>';
function missing(target, text) {
  target.innerHTML = `<div class="note" role="status">${esc(text)}</div>${libraryLink}`;
  openWord = null;
  target.querySelector('[data-go-library]').onclick = ev => { ev.preventDefault(); selectTab('library', true); };
}

// ---------- data ----------
async function readBriefing(id) { const { data, error } = await sb.from('ddbb_briefings').select('id,briefing_date,status,rhema_scripture_ref,rhema_scripture_text,rhema_revelation').eq('id', id).maybeSingle(); if (error) throw error; return data; }
async function readEdition(id) { const { data, error } = await sb.from('ddbb_runs').select('run_id,run_date,generated_at,html').eq('run_id', id).maybeSingle(); if (error) throw error; return data; }
const briefingEntry = x => ({ kind: 'recorded', src: 'briefing', id: x.id, date: x.briefing_date, ref: x.rhema_scripture_ref, text: x.rhema_scripture_text, word: x.rhema_revelation, owned: x.status === 'owned', from: `Briefing record (${x.status})` });
function editionEntry(run, from, preview) {
  const w = fromRunHTML(run.html); if (!w) return null;
  return { ...w, src: preview ? 'preview' : 'edition', id: run.run_id || run.id, date: run.run_date || run.date, from, preview: !!preview };
}

// ---------- Today's Word ----------
async function renderToday(archive) {
  const P = $('#p-today'), q = new URLSearchParams(location.search);
  if (hasLinkParams(q)) { // strict deep-link mode (A1 v1.3 A1.3-B): only the named record, never a substitute
    const params = { src: q.get('src'), id: q.get('id'), date: q.get('date') };
    const r = await resolveRhemaLink(params, { signedIn: !!session, briefing: readBriefing, edition: readEdition, preview: () => store.get(RUN_KEY) });
    const ld = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? longDate(params.date) : params.date;
    if (r.kind === 'briefing') return showWord(P, briefingEntry(r.record));
    if (r.kind === 'edition') { const e = editionEntry(r.record, `Briefing edition ${r.record.run_id}`); return e ? showWord(P, e) : missing(P, MSG.editionMissing(params.id, ld)); }
    if (r.kind === 'preview') { const e = editionEntry(r.record, `Test preview ${r.record.id} · this browser only`, true); return e ? showWord(P, e) : missing(P, MSG.previewMissing); }
    if (r.which === 'signedout') return signInNote(P, MSG.signedOut);
    if (r.which === 'preview') return missing(P, MSG.previewMissing);
    if (r.which === 'edition') return missing(P, MSG.editionMissing(params.id, ld));
    if (r.which === 'briefing') return missing(P, MSG.briefingMissing(ld));
    return missing(P, MSG.invalidLink);
  }
  if (!session) return signInNote(P, MSG.signedOut);
  if (!archive || !archive.length) { P.innerHTML = '<div class="note">No RHEMA word has been recorded yet.</div>'; openWord = null; return; }
  showWord(P, archive[0]);
}
function signInNote(P, text) {
  P.innerHTML = `<div class="note">${esc(text)} <button class="btn" data-signin>Sign in</button></div>`;
  openWord = null;
  P.querySelector('[data-signin]').onclick = signIn;
}
async function signIn() {
  await import('/dome-sign-in.js');
  const t = setInterval(async () => { const { data } = await sb.auth.getSession(); if (data && data.session) { clearInterval(t); start(); } }, 1500);
}

// ---------- My Word Library (Gate 1 archive logic, read-only) ----------
async function loadArchive() {
  const [b, r, f] = await Promise.all([
    sb.from('ddbb_briefings').select('id,briefing_date,status,rhema_scripture_ref,rhema_scripture_text,rhema_revelation').order('briefing_date', { ascending: false }).limit(500),
    sb.from('ddbb_runs').select('run_id,run_date,generated_at,html').order('generated_at', { ascending: false }).limit(120),
    sb.from('neshamah_records').select('id,title,created_at').eq('id', FOUNDATION_ID).limit(1)
  ]);
  if (b.error) throw b.error;
  const entries = new Map();
  for (const x of b.data || []) {
    if (!(x.rhema_scripture_ref || x.rhema_scripture_text || x.rhema_revelation) || entries.has(x.briefing_date)) continue;
    entries.set(x.briefing_date, briefingEntry(x));
  }
  const fromBriefings = entries.size;
  if (!r.error) for (const run of r.data || []) { // newest first: the first run seen for a date is that date's latest edition
    if (!run.run_date || entries.has(run.run_date)) continue;
    const e = editionEntry(run, `Briefing edition ${run.run_id}`); if (e) entries.set(run.run_date, e);
  }
  const list = [...entries.values()].sort((a, c) => c.date.localeCompare(a.date));
  return { list, fromBriefings, editionsFailed: !!r.error, foundation: (f.data || [])[0] };
}
function renderLibrary(A) {
  const P = $('#p-library');
  const head = `<div class="note">Saving words to your library is not available yet. It depends on approval S1.</div><p class="src"><b>${A.list.length}</b> days · <b>${A.fromBriefings}</b> from briefing records${A.editionsFailed ? ' (editions could not load)' : `, ${A.list.length - A.fromBriefings} from briefing editions`} · Data as of <b>${esc(nowET())}</b></p>`;
  if (!A.list.length) { P.innerHTML = head + '<div class="note">No RHEMA word has been recorded yet.</div>'; return; }
  P.innerHTML = head + A.list.map(e => `<article class="word"><div class="date">${esc(longDate(e.date))}</div><p><a href="/rhema/?src=${encodeURIComponent(e.src)}&amp;id=${encodeURIComponent(e.id)}&amp;date=${encodeURIComponent(e.date)}">Open in Today's Word →</a></p><div class="src">${esc(e.from)}</div></article>`).join('') +
    (A.foundation ? `<p class="foundation">Foundation record (June 2026): “${esc(A.foundation.title)}” — the historical NESHAMAH v1 record, kept as history.</p>` : '');
}

// ---------- On-Demand Word (deferred, ruling E1): notice only, no controls, no requests ----------
$('#ondemandNote').textContent = MSG.onDemandDeferred;

// ---------- Explore the Word ----------
function renderExplore() {
  const P = $('#p-explore');
  if (!session) { P.innerHTML = '<div class="note">Sign in to open the King James Version reader.</div>'; return; }
  P.innerHTML = '<form class="row" id="exForm"><label for="exRef" class="lbl" style="margin:0">Reference</label><input id="exRef" name="ref" placeholder="e.g. Psalms 127:1" autocomplete="off" required><button class="btn" type="submit">Open</button></form><div id="exOut"></div>';
  $('#exForm').onsubmit = async ev => {
    ev.preventDefault();
    const out = $('#exOut'), p = parseKjvRef($('#exRef').value);
    if (!p) { out.innerHTML = '<div class="note">That reference could not be found in the King James Version.</div>'; return; }
    const lo = Math.max(1, p.start - 3), hi = p.end + 3;
    const { data, error } = await sb.from('kjv_verses').select('verse,text').eq('book', p.book).eq('chapter', p.chapter).gte('verse', lo).lte('verse', hi).order('verse');
    const hits = (data || []).filter(v => v.verse >= p.start && v.verse <= p.end);
    if (error || hits.length !== p.end - p.start + 1) { out.innerHTML = '<div class="note">That reference could not be found in the King James Version.</div>'; return; }
    const verses = data.map(v => `<span class="${v.verse >= p.start && v.verse <= p.end ? 'hit' : 'ctx'}"><sup>${v.verse}</sup> ${esc(v.text)}</span>`).join(' ');
    const t = await sb.from('teachings').select('id,title,status,scriptures').not('status', 'in', '(draft,archived)').limit(500);
    const related = (t.data || []).filter(x => Array.isArray(x.scriptures) && x.scriptures.some(s => refsOverlap(parseKjvRef(String(s).replace(/\s*KJV\s*$/i, '')), p)));
    out.innerHTML = `<article class="word"><div class="lbl">${esc(refLabel(p))} (KJV) · with three verses of context either side</div><div class="verse">${verses}</div>` +
      (related.length ? `<div class="lbl">Related teachings</div>${related.map(x => `<p><a href="/yaratheke/?t=${encodeURIComponent(x.id)}">${esc(x.title)}</a></p>`).join('')}` : '<p class="src">No teachings in the library cite this passage yet.</p>') + '</article>';
  };
}

// ---------- Hear the Word (browser read-aloud; no outside service) ----------
const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
let sentences = [], idx = 0, playing = false, rate = 1, autoScroll = true;
function renderHear() {
  const P = $('#p-hear');
  if (!synth) { P.innerHTML = '<div class="note">This browser does not offer read-aloud, so Hear the Word is not available here.</div>'; return; }
  if (!openWord) { P.innerHTML = '<div class="note">Open a word in Today\'s Word first; Hear the Word reads the word that is open there.</div>'; return; }
  const text = [...openWord.querySelectorAll('h2,.verse,p')].map(n => n.textContent.trim()).filter(Boolean).join(' ');
  sentences = text.match(/[^.!?;:]+[.!?;:]*["”’)]?\s*/g) || [text];
  const saved = store.get(POS_KEY); idx = saved && saved.text === text.slice(0, 80) ? Math.min(saved.i, sentences.length - 1) : 0;
  P.innerHTML = `<div class="row"><button class="btn" data-h="play">▶ Play</button><button class="btn ghost" data-h="prev">⏮ Previous sentence</button><button class="btn ghost" data-h="next">Next sentence ⏭</button><label>Speed <select data-h="rate"><option value="0.8">0.8×</option><option value="1" selected>1×</option><option value="1.2">1.2×</option><option value="1.5">1.5×</option></select></label><label><input type="checkbox" data-h="scroll" checked> Auto-scroll</label></div><article class="word" id="hearText">${sentences.map((s, i) => `<span class="sent" data-i="${i}">${esc(s)}</span>`).join('')}</article>`;
  const mark = () => { P.querySelectorAll('.sent').forEach(n => n.classList.toggle('on', Number(n.dataset.i) === idx)); const on = P.querySelector('.sent.on'); if (on && autoScroll) on.scrollIntoView({ block: 'center', behavior: 'smooth' }); store.set(POS_KEY, { text: text.slice(0, 80), i: idx }); };
  const speak = () => {
    synth.cancel(); if (!playing || idx >= sentences.length) { playing = false; btn.textContent = '▶ Play'; return; }
    const u = new SpeechSynthesisUtterance(sentences[idx]); u.rate = rate;
    u.onend = () => { if (!playing) return; idx += 1; mark(); speak(); };
    mark(); synth.speak(u);
  };
  const btn = P.querySelector('[data-h=play]');
  btn.onclick = () => { playing = !playing; btn.textContent = playing ? '⏸ Pause' : '▶ Play'; if (playing) speak(); else synth.cancel(); };
  P.querySelector('[data-h=prev]').onclick = () => { idx = Math.max(0, idx - 1); mark(); if (playing) speak(); };
  P.querySelector('[data-h=next]').onclick = () => { idx = Math.min(sentences.length - 1, idx + 1); mark(); if (playing) speak(); };
  P.querySelector('[data-h=rate]').onchange = e => { rate = Number(e.target.value); if (playing) speak(); };
  P.querySelector('[data-h=scroll]').onchange = e => { autoScroll = e.target.checked; };
  P.querySelectorAll('.sent').forEach(n => n.onclick = () => { idx = Number(n.dataset.i); mark(); if (playing) speak(); });
  mark();
}

// ---------- Apply the Word (guidance only; no input boxes) ----------
async function renderApply() {
  const P = $('#p-apply');
  let james = '<div class="note">Sign in to open the King James Version reader.</div>';
  if (session) {
    const { data } = await sb.from('kjv_verses').select('text').eq('book', 'James').eq('chapter', 1).eq('verse', 22).limit(1);
    james = data && data[0] ? `<div class="verse"><b>James 1:22 (KJV)</b>${esc(data[0].text)}</div>` : '<div class="note">That reference could not be found in the King James Version.</div>';
  }
  P.innerHTML = `<div class="note">Writing and saving your reflections is not available yet (approval S1).</div>${james}<p class="src">This is a Dominion1st mnemonic, not a claim about Greek etymology.</p><table class="rhema"><thead><tr><th>Letter</th><th>Engagement</th><th>Application</th></tr></thead><tbody>` +
    [['R', 'Receive the Word', 'Start with the written Scripture (LOGOS).'], ['H', 'Hear the Word', 'Read or listen to Scripture-grounded devotional exhortation.'], ['E', 'Examine the Word', 'Check context, references, meaning and soundness.'], ['M', 'Meditate on the Word', 'Reflect on what the Word calls us to understand and embrace.'], ['A', 'Apply the Word', 'Express the Word through faith-informed action and conduct.']]
      .map(([l, e, a]) => `<tr><td><b>${l}</b></td><td><b>${e}</b></td><td>${a}</td></tr>`).join('') + '</tbody></table>';
}

// ---------- start ----------
async function start() {
  const { data } = await sb.auth.getSession(); session = data && data.session;
  renderExplore(); renderApply();
  if (!session) { $('#p-library').innerHTML = `<div class="note">${esc(MSG.signedOut)}</div>`; return renderToday(null); }
  try { const A = await loadArchive(); renderLibrary(A); await renderToday(A.list); }
  catch { const err = '<div class="note err">RHEMA records could not load — not showing old data. Reload the page to try again.</div>'; $('#p-library').innerHTML = err; if (hasLinkParams(new URLSearchParams(location.search))) await renderToday(null).catch(() => {}); else $('#p-today').innerHTML = err; }
}
start();
