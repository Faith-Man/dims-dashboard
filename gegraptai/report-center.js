// GEGRAPTAI™ Report Center (owner correction 2026-12-04, ZK-2026-1203-01).
// The module IS the report center: a Reports menu (DDBB first), a viewer that runs any report,
// and an Access-style Report Designer (pick a source, fields, filters, sort, layout → run → save).
// Reads only. Saved designs live in this browser (localStorage) until database storage is approved.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { present } from './ddbb-present.js?v=20261205b'; // mobile presentation (design only)

const sb = createClient('https://sdquzhsylqpbhrmqjqgk.supabase.co', 'sb_publishable_volaz6N52Pc4rdh8a4dfEw_MjJ73How');
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dec = s => { const t = document.createElement('textarea'); t.innerHTML = String(s ?? ''); return t.value; };
const day = d => d ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00' : d) : null;
const longDate = d => { const x = day(d); return x ? x.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '—'; };
const shortDate = d => { const x = day(d); return x ? x.toLocaleDateString() : ''; };
const todayISO = () => { const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const nowStamp = () => new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const OPEN = ['completed', 'complete', 'closed', 'cancelled', 'verified_closed'];

/* ---------------- Data sources the designer can report on ---------------- */
const SOURCES = {
  projects: { label: 'TETELESTAI™ Projects', table: 'projects', auth: true, order: 'system_rac',
    fields: { project_number: 'Number', title: 'Project', status: 'Status', priority: 'Priority', system_rac: 'RAC', risk_severity: 'Severity', risk_probability: 'Probability', dea_rank_in_rac: 'Rank in RAC', readiness: 'Readiness', action_owner: 'Owner', next_action: 'Next action', percent_complete: '% complete', target_date: 'Target date', next_follow_up_date: 'Follow-up', stream: 'Stream' } },
  tasks: { label: 'TETELESTAI™ Tasks', table: 'tasks', auth: true, order: 'system_rac',
    fields: { task_number: 'Number', title: 'Task', status: 'Status', priority: 'Priority', system_rac: 'RAC', readiness: 'Readiness', action_owner: 'Owner', next_action: 'Next action', percent_complete: '% complete', target_date: 'Target date', completed_date: 'Completed', verification_status: 'Verification', origin: 'Origin' } },
  teachings: { label: 'YARATHĒKĒ™ Teachings', table: 'teachings', auth: false, order: 'published_date',
    fields: { title: 'Title', series: 'Series', content_type: 'Type', category: 'Category', status: 'Status', scripture: 'Scripture', summary: 'Summary', published_date: 'Published', teaching_date: 'Teaching date' } },
  peace: { label: 'GRĒGOREŌ™ Peace & Safety Briefs', table: 'peace_safety_briefs', auth: false, order: 'brief_date',
    fields: { brief_date: 'Date', global_overview: 'Overview', generation_status: 'Generation', source_count: 'Sources', scripture_anchor: 'Scripture anchor' } },
  ddbb: { label: 'GEGRAPTAI™ Daily Briefings (DDBB)', table: 'ddbb_briefings', auth: true, order: 'briefing_date',
    fields: { briefing_date: 'Date', status: 'Status', logos: 'LOGOS (reference + full KJV verse + revelation)', rhema: 'RHEMA (title + full word)', world_intel: 'World intel', bridge_intel: 'Bridge intel', personal_intel: 'Personal intel', directives: 'Directives', confession: 'Declaration & confession' } }
};
// Complete-content fields: one choice in the designer, several stored columns underneath.
const VIRTUAL = {
  logos: ['logos_scripture_ref', 'logos_scripture_text', 'logos_revelation'],
  rhema: ['rhema_scripture_ref', 'rhema_scripture_text', 'rhema_revelation']
};
const LEGACY_FIELD = { logos_scripture_ref: 'logos', rhema_scripture_ref: 'rhema' };
const MODES = { narrative: 'Narrative', tabular: 'Tabular', combined: 'Combined' };
// Older saved designs used table/cards/list layouts; the ruling sets three modes with Narrative as default.
const modeOf = d => MODES[d.mode] ? d.mode : (d.layout === 'table' && d.source !== 'ddbb' ? 'tabular' : 'narrative'); // briefing/Scripture reports default to Narrative
function normalize(d) {
  const x = JSON.parse(JSON.stringify(d));
  x.fields = [...new Set((x.fields || []).map(f => LEGACY_FIELD[f] || f))];
  x.filters = (x.filters || []).map(f => ({ ...f, f: VIRTUAL[f.f] ? VIRTUAL[f.f][0] : f.f }));
  if (VIRTUAL[x.sort]) x.sort = VIRTUAL[x.sort][0];
  x.mode = modeOf(x);
  return x;
}
const OPS = { eq: 'equals', neq: 'does not equal', like: 'contains', gte: 'is at least', lte: 'is at most', empty: 'is empty', notempty: 'is not empty' };

/* ---------------- Built-in reports (the Reports menu) ---------------- */
const BUILTIN = [
  { id: 'ddbb', name: 'Divine Daily Bread Briefing (DDBB)', icon: '🍞', special: 'ddbb', blurb: 'The daily Kingdom briefing, written fresh from the modules each time it runs — LOGOS Scripture, RHEMA, what requires your attention, the world watch. It also runs at 6:00 AM; past briefings are kept in the archive.' },
  { id: 'priority', name: 'TETELESTAI™ Priority Report', icon: '⚔️', blurb: 'Open projects ranked by RAC and DEA rank — what matters most right now.', design: { source: 'projects', fields: ['project_number', 'title', 'system_rac', 'dea_rank_in_rac', 'readiness', 'action_owner', 'next_action', 'percent_complete'], filters: [{ f: 'status', op: 'neq', v: 'closed' }, { f: 'status', op: 'neq', v: 'complete' }], sort: 'system_rac', dir: 'asc', limit: 20, mode: 'narrative' } },
  { id: 'opentasks', name: 'Open Tasks by RAC', icon: '✅', blurb: 'Every open task, highest risk first.', design: { source: 'tasks', fields: ['task_number', 'title', 'system_rac', 'readiness', 'action_owner', 'next_action', 'target_date'], filters: [], openOnly: true, sort: 'system_rac', dir: 'asc', limit: 50, mode: 'combined' } },
  { id: 'verify', name: 'Awaiting Verification', icon: '🔎', blurb: 'Work reported complete that still needs your verification.', design: { source: 'tasks', fields: ['task_number', 'title', 'completed_date', 'action_owner', 'next_action'], filters: [{ f: 'verification_status', op: 'neq', v: 'verified_closed' }, { f: 'status', op: 'eq', v: 'reported_complete' }], sort: 'completed_date', dir: 'desc', limit: 50, mode: 'narrative' } },
  { id: 'peace', name: 'Peace & Safety Daily Summary', icon: '🛡️', special: 'peace', blurb: 'The latest GRĒGOREŌ™ watch brief: overview, ranked watchpoints, and the Scripture anchor.' },
  { id: 'catalog', name: 'Teaching Library Catalog', icon: '📚', blurb: 'Published teachings in YARATHĒKĒ™, newest first.', design: { source: 'teachings', fields: ['title', 'series', 'content_type', 'scripture', 'published_date'], filters: [{ f: 'status', op: 'eq', v: 'published' }], sort: 'published_date', dir: 'desc', limit: 100, mode: 'tabular' } }
];
const STORE = 'gegraptai.customReports.v1';
const loadCustom = () => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } };
const saveCustom = list => { try { localStorage.setItem(STORE, JSON.stringify(list)); return true; } catch { return false; } };

let session = null;
async function getSession() { try { const { data } = await sb.auth.getSession(); session = data && data.session; } catch { session = null; } return session; }

/* ---------------- Query engine ---------------- */
async function runDesign(d0) {
  const d = normalize(d0);
  const src = SOURCES[d.source];
  if (!src) throw new Error('Unknown data source');
  if (src.auth && !session) return { needsSignIn: true, rows: [] };
  const cols = [...new Set([...(d.fields || []).flatMap(f => VIRTUAL[f] || [f]), ...(d.openOnly ? ['status'] : []), ...(d.source === 'ddbb' ? ['briefing_date'] : [])])];
  let q = sb.from(src.table).select(cols.join(','));
  for (const f of d.filters || []) {
    if (!f.f || !f.op) continue;
    if (!['empty', 'notempty'].includes(f.op) && String(f.v ?? '').trim() === '') continue; // blank value = filter not in use
    if (f.op === 'empty') q = q.is(f.f, null);
    else if (f.op === 'notempty') q = q.not(f.f, 'is', null);
    else if (f.op === 'like') q = q.ilike(f.f, `%${f.v}%`);
    else q = q[f.op](f.f, f.v);
  }
  if (d.sort) q = q.order(d.sort, { ascending: d.dir !== 'desc', nullsFirst: false });
  q = q.limit(Math.min(Number(d.limit) || 50, 500));
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  let rows = data || [];
  if (d.openOnly) rows = rows.filter(r => !OPEN.includes(String(r.status || '').toLowerCase()));
  if (d.fields.includes('logos') || d.fields.includes('rhema')) await Promise.all(rows.map(resolveScripture));
  return { rows, d };
}

function cell(v) {
  if (v == null || v === '') return '<span class="rc-dim">—</span>';
  if (typeof v === 'object') return esc(Array.isArray(v) ? v.join(', ') : JSON.stringify(v));
  if (/^\d{4}-\d{2}-\d{2}/.test(String(v))) return esc(shortDate(String(v).slice(0, 10)));
  return esc(dec(v));
}
function scriptureCell(r, k) {
  const [refK, textK, revK] = VIRTUAL[k], ref = r[refK], text = r[textK], rev = r[revK];
  if (!ref && !text && !rev) return '<span class="rc-dim">—</span>';
  const missing = ref && !text ? '<div class="rc-missing">⚠ verse text missing</div>' : '';
  return `${ref ? `<strong>${esc(ref)}</strong>` : ''}${text ? `<div class="rc-verse">“${esc(String(text).replace(/^["“]|["”]$/g, ''))}”</div>` : ''}${missing}${rev ? `<div class="rc-rev">${esc(dec(rev)).replace(/\n+/g, '<br>')}</div>` : ''}`;
}
function fieldCell(r, k) { return VIRTUAL[k] ? scriptureCell(r, k) : cell(r[k]); }
function tableHTML(d, rows) {
  const src = SOURCES[d.source], f = d.fields;
  return `<div class="rc-tablewrap"><table class="rc-table"><thead><tr>${f.map(k => `<th>${esc(src.fields[k] || k)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${f.map(k => `<td data-label="${esc(src.fields[k] || k)}">${fieldCell(r, k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// Narrative: each record written out in sentences (what it is, why it matters, what to do).
function describeRecord(d, r) {
  const src = SOURCES[d.source], f = d.fields, head = f[0], s = [];
  const has = k => f.includes(k) && r[k] != null && r[k] !== '';
  const num = r.project_number || r.task_number;
  if (has('status')) s.push(`Its status is ${esc(String(r.status).replace(/_/g, ' '))}.`);
  if (has('system_rac')) s.push(`It is rated RAC ${r.system_rac} — ${RAC_NAME[r.system_rac] || ''} risk${has('dea_rank_in_rac') ? `, ranked ${ord(r.dea_rank_in_rac)} at that level` : ''}.`);
  if (has('readiness') && READY[r.readiness]) s.push(READY[r.readiness]);
  if (has('target_date')) s.push(r.target_date < todayISO() && !OPEN.includes(String(r.status || '').toLowerCase()) ? `Its target date passed ${plural(daysPast(r.target_date), 'day')} ago (${esc(shortDate(r.target_date))}), so it needs a decision: finish it, re-date it, or close it.` : `It is due ${esc(longDate(r.target_date))}.`);
  if (has('completed_date')) s.push(`It was reported complete on ${esc(longDate(r.completed_date))}.`);
  if (has('percent_complete')) s.push(`It is ${r.percent_complete}% complete.`);
  if (has('action_owner')) s.push(`It is assigned to ${esc(String(r.action_owner).replace(/_/g, ' '))}.`);
  if (has('next_action')) s.push(`The recorded next step is: “${esc(String(dec(r.next_action)).replace(/\s+/g, ' ').trim().replace(/[.]$/, ''))}.”`);
  const done = new Set([head, 'project_number', 'task_number', 'title', 'status', 'system_rac', 'dea_rank_in_rac', 'readiness', 'target_date', 'completed_date', 'percent_complete', 'action_owner', 'next_action']);
  for (const k of f) if (!done.has(k) && !VIRTUAL[k] && r[k] != null && r[k] !== '') s.push(`<strong>${esc(src.fields[k] || k)}:</strong> ${cell(r[k])}.`);
  if (has('system_rac') && !has('completed_date')) s.push(WHY(Number(r.system_rac)));
  const title = r.title && head !== 'title' ? `${cell(r[head])} — ${esc(dec(r.title))}` : cell(r[head]);
  return `<div class="wr-item"><p class="wr-itemhead">${title}${num && head !== 'project_number' && head !== 'task_number' ? ` <span class="wr-num">${esc(num)}</span>` : ''}</p>${s.length ? `<p>${s.join(' ')}</p>` : ''}</div>`;
}
function briefingRecord(r) { // a stored briefing written out in full (used by Narrative reports on the DDBB source)
  const dirs = r.directives ? `<p class="wr-label">Divine Directives</p>${prose(r.directives)}` : '';
  return `<section class="wr-part k-plain"><div class="wr-parthead"><h3>${esc(longDate(r.briefing_date))}</h3></div>
    ${r.logos_scripture_ref || r.logos_scripture_text ? `<div class="wr-sub k-scripture">${wordBlock('LOGOS — What has God said?', r.logos_scripture_ref, r.logos_scripture_text, r.logos_revelation)}${r.logos_scripture_ref && !r.logos_scripture_text ? '<p class="rc-missing">⚠ verse text missing</p>' : ''}</div>` : ''}
    ${r.rhema_scripture_ref || r.rhema_revelation || r.rhema_scripture_text ? `<div class="wr-sub k-rhema">${wordBlock('RHEMA — Today’s emphasis', r.rhema_scripture_ref, r.rhema_scripture_text, r.rhema_revelation)}</div>` : ''}
    ${r.world_intel ? `<p class="wr-label">World intelligence</p>${prose(r.world_intel)}` : ''}${r.bridge_intel ? `<p class="wr-label">What this means for Dominion1st</p>${prose(r.bridge_intel)}` : ''}${r.personal_intel ? `<p class="wr-label">Personal intelligence</p>${prose(r.personal_intel)}` : ''}
    ${dirs}${r.confession ? `<p class="wr-label">Declaration &amp; confession</p><div class="wr-declare">${prose(r.confession)}</div>` : ''}</section>`;
}
function statsHTML(d, rows) {
  const key = rows.some(r => r.system_rac != null) ? 'system_rac' : rows.some(r => r.status) ? 'status' : null;
  if (!key) return '';
  const counts = {}; rows.forEach(r => { const v = r[key] == null ? 'unrated' : String(r[key]).replace(/_/g, ' '); counts[v] = (counts[v] || 0) + 1; });
  const entries = Object.entries(counts).sort((a, b) => key === 'system_rac' ? a[0] - b[0] : b[1] - a[1]), max = Math.max(...entries.map(e => e[1]));
  const label = v => key === 'system_rac' && RAC_NAME[v] ? `RAC ${v} · ${RAC_NAME[v]}` : v;
  return `<div class="rc-stats"><p class="wr-label">${key === 'system_rac' ? 'By risk level (RAC)' : 'By status'}</p>${entries.map(([v, n]) => `<div class="rc-bar"><span>${esc(label(v))}</span><i style="width:${Math.max(6, Math.round(n / max * 100))}%" class="rac-${esc(v)}"></i><b>${n}</b></div>`).join('')}</div>`;
}
function introHTML(d, rows) {
  const src = SOURCES[d.source], sortLabel = d.sort ? (src.fields[d.sort] || Object.keys(VIRTUAL).find(k => VIRTUAL[k][0] === d.sort) || d.sort) : null;
  const hi = rows.filter(r => { const n = Number(r.system_rac); return n >= 1 && n <= 2; }).length;
  return `<p>This report covers ${plural(rows.length, 'record')} from ${esc(src.label)}${sortLabel ? `, ordered by ${esc(String(sortLabel).toLowerCase())}` : ''}.${hi ? ` ${plural(hi, 'of them is', 'of them are')} rated at the two highest risk levels (RAC 1 or 2) and should be read first.` : ''}</p>`;
}
function renderReport(d, rows) {
  if (!rows.length) return '<div class="rc-note">No records match this report.</div>';
  const mode = modeOf(d);
  if (mode === 'tabular') return tableHTML(d, rows);
  const narrative = d.source === 'ddbb' ? rows.map(briefingRecord).join('') : `<section class="wr-part k-intel">${introHTML(d, rows)}${rows.map(r => describeRecord(d, r)).join('')}</section>`;
  if (mode === 'combined') return `<article class="wr-doc rc-doc"><section class="wr-part k-intel">${introHTML(d, rows)}${statsHTML(d, rows)}</section></article>${tableHTML(d, rows)}`;
  return `<article class="wr-doc rc-doc">${narrative}</article>`;
}
function renderRows(d, rows) {
  const src = SOURCES[d.source], f = d.fields;
  if (!rows.length) return '<div class="rc-note">No records match this report.</div>';
  if (d.layout === 'cards') return '<div class="rc-cards">' + rows.map(r => `<article class="rc-card"><h4>${cell(r[f[0]])}</h4>${f.slice(1).map(k => `<div><span class="rc-k">${esc(src.fields[k] || k)}</span> ${cell(r[k])}</div>`).join('')}</article>`).join('') + '</div>';
  if (d.layout === 'list') return '<ol class="rc-list">' + rows.map(r => `<li><strong>${cell(r[f[0]])}</strong>${f.slice(1).map(k => ` <span class="rc-dim">· ${esc(src.fields[k] || k)}:</span> ${cell(r[k])}`).join('')}</li>`).join('') + '</ol>';
  return `<div class="rc-tablewrap"><table class="rc-table"><thead><tr>${f.map(k => `<th>${esc(src.fields[k] || k)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${f.map(k => `<td data-label="${esc(src.fields[k] || k)}">${cell(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function toCSV(d, rows) {
  const src = SOURCES[d.source], q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const val = (r, k) => VIRTUAL[k] ? VIRTUAL[k].map(c => r[c]).filter(Boolean).join(' — ') : (typeof r[k] === 'object' && r[k] ? JSON.stringify(r[k]) : r[k]);
  return [d.fields.map(k => q(src.fields[k] || k)).join(','), ...rows.map(r => d.fields.map(k => q(val(r, k))).join(','))].join('\n');
}
/* ---------------- Content resolution (a reference is not the content) ---------------- */
async function logosService(body) {
  try {
    const res = await fetch('/api/gegraptai/logos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) return null; const j = await res.json(); return j && j.text ? j : null;
  } catch { return null; }
}
async function resolveScripture(r) {
  for (const k of ['logos', 'rhema']) {
    const [refK, textK] = VIRTUAL[k];
    if (r[refK] && !r[textK]) { const v = await logosService({ ref: r[refK], revelation: false }); if (v) { r[textK] = v.text; r['_' + k + '_retrieved'] = true; } }
  }
  return r;
}

function val(v) {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
  if (Array.isArray(v)) return '<ul class="ddbb-list">' + v.map(x => `<li>${typeof x === 'object' ? pairs(x) : esc(x)}</li>`).join('') + '</ul>';
  if (typeof v === 'object') return '<div class="ddbb-pairs">' + pairs(v, true) + '</div>';
  return `<div class="ddbb-text">${esc(v)}</div>`;
}
function pairs(o, block) {
  if (o.title || o.name) { const t = o.title || o.name, rest = [o.number, o.status, o.priority, o.stream, o.rac ? 'RAC ' + o.rac : ''].filter(Boolean).join(' · '); return `<strong>${esc(dec(t))}</strong>${rest ? ` <span class="muted">— ${esc(rest)}</span>` : ''}`; }
  return Object.entries(o).map(([k, x]) => block ? `<div><span class="k">${esc(k.replace(/_/g, ' '))}</span> ${esc(typeof x === 'object' ? JSON.stringify(x) : x)}</div>` : `${esc(k)}: ${esc(x)}`).join(block ? '' : ' · ');
}
function sec(letter, title, kind, body, extra = '') {
  if (!body) return '';
  const tag = { scripture: 'Scripture', rhema: 'Rhema / Prophetic', intel: 'Intelligence', directive: 'Directive' }[kind] || '';
  return `<section class="ddbb-sec k-${kind || 'plain'}"><header><span class="ddbb-letter">${letter}</span><h3>${title}</h3>${tag ? `<span class="tag t-${kind}">${tag}</span>` : ''}</header><div class="ddbb-body">${body}</div>${extra}</section>`;
}
function word(ref, text, rev) {
  if (!ref && !text && !rev) return '';
  return `${(ref || text) ? `<blockquote class="ddbb-verse">${text ? `“${esc(text.replace(/^["“]|["”]$/g, ''))}”` : ''}${ref ? `<cite>${esc(ref)}</cite>` : ''}</blockquote>` : ''}${rev ? `<div class="ddbb-rev"><span class="k">Revelation</span>${esc(rev)}</div>` : ''}`;
}
async function latestPeace(dateISO) {
  const { data } = await sb.from('peace_safety_briefs').select('*').lte('brief_date', dateISO).order('brief_date', { ascending: false }).limit(1);
  return data && data[0];
}
function peaceHTML(w, n = 3) {
  if (!w) return '';
  const pts = (w.watchpoints || []).slice(0, n);
  return `<div class="muted small">Peace &amp; Safety brief · ${esc(longDate(w.brief_date))}</div>${w.global_overview ? `<div class="ddbb-text">${esc(dec(w.global_overview))}</div>` : ''}${pts.length ? '<ol class="ddbb-list">' + pts.map(p => `<li><strong>${esc(dec(p.title))}</strong>${p.priority ? ` <span class="pill">${esc(p.priority)}</span>` : ''}${n > 3 && p.description ? `<div class="small muted">${esc(dec(p.description))}</div>` : ''}</li>`).join('') + '</ol>' : ''}${w.scripture_anchor ? `<div class="ddbb-anchor">${esc(dec(w.scripture_anchor))}</div>` : ''}`;
}
/* ---------------- Views ---------------- */
const view = $('#rcView'), menu = $('#rcMenu'), designer = $('#rcDesigner');
function show(which) {
  for (const [el, k] of [[menu, 'menu'], [view, 'view'], [designer, 'designer']]) el.hidden = which !== k;
  document.querySelectorAll('.rc-tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === which || (which === 'view' && t.dataset.tab === 'menu'))));
  window.scrollTo({ top: $('.rc-wrap').offsetTop - 8, behavior: 'smooth' });
}
function viewerShell(title, sub, body, tools = '') {
  view.innerHTML = `<div class="rc-viewbar no-print"><button type="button" class="rc-btn ghost" data-act="back">← Reports</button><span class="rc-spacer"></span>${tools}<button type="button" class="rc-btn ghost" data-act="print">🖨 Print / PDF</button></div>
  <div class="rc-printhead"><div class="rc-kicker">GEGRAPTAI™ · REPORT</div><h2>${esc(title)}</h2><div class="rc-sub">${sub}</div></div>${body}`;
  view.querySelector('[data-act=back]').onclick = () => show('menu');
  view.querySelector('[data-act=print]').onclick = () => window.print();
}
/* ---------------- DDBB (report #1) — written report ----------------
   Owner direction 2026-12-04: the briefing reads like a written report with explanations —
   prose paragraphs that say what each item is, why it matters and what it means for him —
   not a bullet menu. Colors stay (gold Scripture, purple Rhema, blue Intelligence, green Directive). */
const RAC_NAME = { 1: 'Extremely High', 2: 'High', 3: 'Serious', 4: 'Medium', 5: 'Low' };
const READY = { ready: 'Nothing is blocking it, so it can move today.', scheduled: 'It is scheduled and waiting for its start date.', waiting: 'It is waiting on something else before it can move.', waiting_for_user: 'It is waiting on your decision or review.', blocked: 'It is blocked and needs the obstacle removed before work can continue.' };
const WHY = r => r <= 2 ? 'Because it carries the highest level of risk, it belongs at the top of today’s attention.' : r === 3 ? 'It carries serious risk, so it should not be left waiting long.' : 'Its risk is moderate; it can move once the higher items are settled.';
const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const andList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const sentence = s => { s = String(s || '').trim(); return s && !/[.!?”"]$/.test(s) ? s + '.' : s; };
const daysPast = d => Math.floor((day(todayISO()) - day(d)) / 864e5);
const plural = (n, w, p) => `${n} ${n === 1 ? w : (p || w + 's')}`;
function prose(v) { // any stored briefing value → readable paragraphs
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
  if (Array.isArray(v)) return v.map(x => `<p>${typeof x === 'object' ? itemSentence(x) : esc(sentence(dec(x)))}</p>`).join('');
  if (typeof v === 'object') return '<p>' + Object.entries(v).map(([k, x]) => `<strong>${esc(k.replace(/_/g, ' '))}:</strong> ${esc(typeof x === 'object' ? JSON.stringify(x) : x)}`).join('. ') + '.</p>';
  return String(dec(v)).split(/\n{2,}|\n(?=\S)/).map(p => p.trim()).filter(Boolean).map(p => /^revelation\s*:/i.test(p) ? revLine(p.replace(/^revelation\s*:\s*/i, '')) : `<p>${esc(sentence(p))}</p>`).join('');
}
function itemSentence(o) {
  const t = o.title || o.name || '', bits = [o.status && `status ${o.status}`, o.priority && `${String(o.priority).toLowerCase()} priority`, o.rac && `RAC ${o.rac}`, o.stream && `in the ${o.stream} stream`].filter(Boolean);
  return `<strong>${esc(dec(t))}</strong>${bits.length ? ' — ' + esc(andList(bits)) : ''}.`;
}
function part(kind, title, body, extra = '', label = '') {
  if (!body) return '';
  const tag = label || { scripture: 'Scripture', rhema: 'Rhema / Prophetic', intel: 'Intelligence', directive: 'Directive' }[kind] || '';
  return `<section class="wr-part k-${kind || 'plain'}"><div class="wr-parthead">${tag ? `<span class="tag t-${kind}">${tag}</span>` : ''}<h3>${title}</h3></div>${body}${extra}</section>`;
}
function wordBlock(label, ref, text, rev) {
  if (!ref && !text && !rev) return '';
  const paras = String(dec(rev || '')).split(/\n\s*\n|\n/).map(x => x.trim()).filter(Boolean);
  const titled = paras.length > 1 && paras[0].length <= 90 && !/[,;]$/.test(paras[0]);
  const revHTML = paras.map((x, i) => i === 0 && titled ? `<p class="rh-title">${esc(x)}</p>` : `<p>${esc(sentence(x))}</p>`).join('');
  return `<p class="wr-label">${label}</p>${(ref || text) ? `<blockquote class="ddbb-verse">${text ? `“${esc(String(text).replace(/^["“]|["”]$/g, ''))}”` : ''}${ref ? `<cite>${esc(ref)}</cite>` : ''}</blockquote>` : ''}${revHTML}`;
}
function explainItem(x, kind) {
  const rac = Number(x.system_rac) || null, head = `<strong>${esc(dec(x.title))}</strong>${x.number ? ` <span class="wr-num">${esc(x.number)}</span>` : ''}`;
  const s = [];
  if (rac) s.push(`It is rated RAC ${rac} — ${RAC_NAME[rac] || ''} risk${x.dea_rank_in_rac ? `, ranked ${ord(x.dea_rank_in_rac)} at that level` : ''}.`);
  if (READY[x.readiness]) s.push(READY[x.readiness]);
  if (x.target_date && x.target_date < todayISO()) s.push(`Its target date passed ${plural(daysPast(x.target_date), 'day')} ago (${shortDate(x.target_date)}), so it needs a decision: finish it, give it a new date, or close it.`);
  else if (x.target_date) s.push(`It is due ${longDate(x.target_date)}.`);
  if (x.percent_complete) s.push(`It is ${x.percent_complete}% complete.`);
  if (x.next_action) s.push(`The recorded next step is: “${esc(String(dec(x.next_action)).replace(/\s+/g, ' ').trim().replace(/[.]$/, ''))}.”`);
  if (kind !== 'verify' && rac) s.push(WHY(rac));
  return `<div class="wr-item"><p class="wr-itemhead">${head}</p><p>${s.join(' ')}</p></div>`;
}
/* ---- Fix-all-five (H approved 2026-12-05): fixed scripture sections, oversight, live composition ---- */
// H's definitions (Dec 5, 2:24 AM): the defining scriptures of the LOGOS and RHEMA sections.
const ANCHOR = { logos: { ref: 'John 1:1', name: 'The Logos', def: 'Dynamic Daily Written Word' }, rhema: { ref: 'Matthew 4:4', name: 'The Rhema', def: 'Dynamic Spoken Word' } };
const FOUNDATION = ['Matthew 4:4', 'Genesis 1:26-28']; // H's chosen Foundation verses (decided Dec 4)
const EVERYDAY = ['Colossians 1:17', 'Ephesians 1:3', '2 Peter 1:3', 'Genesis 1:26-28', 'Micah 4:8'];
const KUB = ['1 Corinthians 12:4-6', '1 Corinthians 12:27-28'];
const KJV = {};
// Standing content v1 (Amendment 2, ChatGPT ruling 2026-12-05): preserved unless H revises them.
// Maintained here under version control; published editions keep what was rendered at publication.
const STANDING_DIRECTIVES = ['Guard your morning focus with prayer and Scripture.', 'Prioritize excellence over excess in all tasks.', 'Strengthen bridges of communication and trust daily.', 'Advance kingdom assignments with bold faith.'];
const STANDING_CONFESSION = ['I declare today that I walk in divine order.', 'I confess my strength comes from the Lord alone.', 'I proclaim clarity over confusion in my path.', 'I hold fast to the promises of the Word.', 'I stand as a witness of His kingdom authority.'];
async function ensureKJV() {
  const want = [ANCHOR.logos.ref, ANCHOR.rhema.ref, ...FOUNDATION, ...EVERYDAY, ...KUB].filter((r, i, a) => a.indexOf(r) === i && !KJV[r]);
  if (!want.length) return;
  try {
    const res = await fetch('/api/gegraptai/kjv', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refs: want }) });
    const j = res.ok ? await res.json() : null;
    for (const v of (j && j.verses) || []) if (v.text) KJV[v.ref] = v;
  } catch { /* each missing verse is reported plainly where it belongs */ }
}
function kjvVerse(ref) { // the verse in full, word-for-word from the KJV — or a plain notice, never a guess
  const v = KJV[ref];
  return v ? `<blockquote class="ddbb-verse">“${esc(v.text)}”<cite>${esc(v.display || ref + ' (KJV)')}</cite></blockquote>` : `<p class="rc-missing">⚠ verse text missing — ${esc(ref)} could not be retrieved from the King James Version just now.</p>`;
}
function anchorBlock(a) { return `<div class="wr-anchor"><p class="wr-label">${esc(a.name)} — ${esc(a.def)}</p>${kjvVerse(a.ref)}</div>`; }
function revLine(t, by = '') { t = String(dec(t || '')).trim(); return t ? `<div class="ddbb-rev"><span class="k">Revelation${by ? ` · ${esc(by)}` : ''}</span>${esc(sentence(t))}</div>` : ''; }
// KuberNēsis — Oversight Console: the eight Dominion1st oversight areas, read live from TETELESTAI™ projects.
const AREAS = [
  ['Core', /e-?mail|\bmail\b|\bdmi\b|inbox/i],
  ['Finance (DTS)', /financ|\bdts\b|blockchain|crypto|oikonom|steward|budget|donat/i],
  ['Media', /media|broadcast|radio|video|podcast|\borel\b|social/i],
  ['Branding/Design', /brand|design|artwork|logo|graphic|website|visual|homepage/i],
  ['Prophetic Systems', /prophet|rhema|neshamah|intelligence|\bdi\b|di²|gegraptai|ddbb|gr[eē]gore/i],
  ['Teaching Archives', /teach|disciple|yarath|mimnesk|content|library|manuscript|book|lesson/i],
  ['Admin/Legal', /legal|records|admin|estate|policy|compliance|personal/i],
  ['Legacy', /vault|legacy|archive|recover|history/i],
  ['Core', /./]
];
const PRI = r => !r ? '—' : r <= 2 ? `High (RAC ${r})` : r === 3 ? `Medium (RAC ${r})` : `Low (RAC ${r})`;
function oversight(ctx) {
  const names = ['Core', 'Teaching Archives', 'Admin/Legal', 'Branding/Design', 'Prophetic Systems', 'Finance (DTS)', 'Media', 'Legacy'];
  const rows = names.map(name => ({ name, items: [] }));
  if (ctx.signedIn) for (const p of ctx.projects) { const area = AREAS.find(([, re]) => re.test(`${p.stream || ''} ${p.title || ''}`))[0]; rows[names.indexOf(area)].items.push(p); }
  const body = rows.map(r => {
    const top = r.items[0], rac = r.items.reduce((m, x) => Math.min(m, Number(x.system_rac) || 9), 9), hi = r.items.filter(isHigh).length;
    const known = ctx.signedIn && r.items.length;
    const status = !ctx.signedIn ? 'Unverified — sign in to read' : !r.items.length ? 'Unverified — no open project on record' : `${plural(r.items.length, 'open project')}${hi ? ` · ${hi} at RAC 1–2` : ''}`;
    return `<tr${known ? '' : ' class="wr-unv"'}><td data-label="Area"><strong>${esc(r.name)}</strong></td><td data-label="Status">${esc(status)}</td><td data-label="Priority">${esc(known && rac < 9 ? PRI(rac) : 'Unverified')}</td><td data-label="Leading item">${top ? esc(dec(top.title)) : '—'}</td></tr>`;
  }).join('');
  return `<div class="rc-tablewrap"><table class="rc-table wr-oversight"><thead><tr><th>Area</th><th>Status</th><th>Priority</th><th>Leading item</th></tr></thead><tbody>${body}</tbody></table></div><p class="wr-source">Read live from TETELESTAI™ open projects; each project is placed in an area by its stream and title (anything not matched sits under Core). Priority is the highest risk level (RAC) in the area. Where a status or priority cannot be established it is marked Unverified, never assumed.</p>`;
}
function oversightExceptions(ctx) {
  if (!ctx.signedIn) return '<p>Oversight exceptions unverified — sign in to read TETELESTAI™.</p>';
  const ex = ctx.projects.filter(isHigh).map(p => [AREAS.find(([, re]) => re.test(`${p.stream || ''} ${p.title || ''}`))[0], p]);
  return ex.length ? `<p>Exceptions (RAC 1–2): ${ex.slice(0, 6).map(([a, p]) => `<strong>${esc(a)}</strong> — ${esc(dec(p.title))}`).join('; ')}${ex.length > 6 ? `; and ${ex.length - 6} more` : ''}.</p>` : '<p>No oversight area carries a RAC 1–2 exception.</p>';
}
function oversightRecorded(ds) { // published briefings: the status as recorded that day
  if (!ds || typeof ds !== 'object') return '';
  const list = Array.isArray(ds['DIMS System Status']) ? ds['DIMS System Status'] : null;
  const rows = list ? list.map(x => [x.title, x.status, x.priority || '', x.stream || '']) : Object.entries(ds).filter(([k]) => k !== 'source').map(([k, v]) => [k.replace(/_/g, ' '), typeof v === 'object' ? JSON.stringify(v) : String(v), '', '']);
  if (!rows.length) return '';
  return `<div class="rc-tablewrap"><table class="rc-table wr-oversight"><thead><tr><th>Area</th><th>Status</th><th>Priority</th><th>Stream</th></tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-label="${['Area', 'Status', 'Priority', 'Stream'][i]}">${i ? esc(dec(c)) || '—' : `<strong>${esc(dec(c))}</strong>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="wr-source">As recorded in the published briefing${ds.source ? ` (${esc(ds.source)})` : ''}.</p>`;
}
// Risk totals are computed ONCE per run and printed from this one object in every mode (they must reconcile).
const RAC = x => { const n = Number(x && x.system_rac); return n >= 1 && n <= 5 ? n : null; }; // unscored → null, never 0
const isHigh = x => { const n = RAC(x); return n !== null && n <= 2; };
const V = (m, h) => h ? `<div data-modes="${m}">${h}</div>` : ''; // a block shown only in the listed modes (s/m/l)
function riskTotals(ctx) {
  if (!ctx.signedIn) return null;
  if (ctx._risk) return ctx._risk;
  const all = [...new Map([...ctx.projects, ...ctx.tasks].map(x => [`${x._kind}:${x.number || x.id || x.title}`, x])).values()], by = {}; // one count per authoritative identifier
  for (const n of [1, 2, 3, 4, 5]) by[n] = all.filter(x => RAC(x) === n).length;
  return (ctx._risk = { projects: all.filter(x => x._kind === 'project').length, tasks: all.filter(x => x._kind === 'task').length, total: all.length, by, unscored: all.filter(x => !Number(x.system_rac)).length, high: ctx.high.length, overdue: ctx.overdue.length, awaiting: ctx.awaiting.length });
}
function riskLine(T) { return T ? `${plural(T.projects, 'open project')} and ${plural(T.tasks, 'open task')} (${T.total} in all). By risk level: ${[1, 2, 3, 4, 5].map(n => `RAC ${n} — ${T.by[n]}`).join(', ')}${T.unscored ? `; ${T.unscored} not yet scored` : ''}.` : 'Risk totals unverified — sign in to read TETELESTAI™.'; }
function governanceAssessment(ctx) { // written executive assessment, from live records only
  if (!ctx.signedIn) return '<p>The executive assessment reads TETELESTAI™, which requires signing in. Until then the state of governance is unverified.</p>';
  const p = [`Governance stands on ${riskLine(riskTotals(ctx))}`];
  const hi = riskTotals(ctx).by[1] + riskTotals(ctx).by[2];
  p.push(hi ? `${plural(hi, 'item carries', 'items carry')} the two highest risk levels and ${hi === 1 ? 'governs' : 'govern'} the order of the day.` : 'Nothing is rated at the two highest risk levels, so governance can favor steady progress.');
  if (ctx.overdue.length || ctx.awaiting.length) p.push(`Oversight gaps: ${[ctx.overdue.length && plural(ctx.overdue.length, 'overdue task'), ctx.awaiting.length && plural(ctx.awaiting.length, 'item') + ' awaiting verification'].filter(Boolean).join(' and ')}. Closing these keeps the record honest.`);
  else p.push('No task is overdue and nothing is awaiting verification.');
  return p.map(x => `<p>${esc(x)}</p>`).join('');
}
async function statusRows(ctx, b, run) { // DOME System Status: live checks first; anything not re-checked today is marked unverified
  if (ctx._status) return ctx._status;
  const rows = [];
  rows.push(['KJV Scripture service', run.kjv ? 'Verified this run' : 'Unavailable this run', run.kjv ? 'ok' : 'bad']);
  rows.push(['DI² composition', run.di === true ? (b && b._composeReason ? `Partly available this run — ${b._composeReason}` : 'Available this run') + (b && b._composeInfo ? ` · ${b._composeInfo}` : '') : run.di === false ? `Unavailable this run — record-based fallbacks used${b && b._composeReason ? `. Reason: ${b._composeReason}` : ''}${b && b._composeInfo ? ` · ${b._composeInfo}` : ''}` : 'Not needed this run', run.di === false || (b && b._composeReason) ? 'bad' : 'ok']);
  rows.push(['TETELESTAI™ records', ctx.signedIn ? `Read live — ${plural(riskTotals(ctx).projects, 'open project')}, ${plural(riskTotals(ctx).tasks, 'open task')}` : 'Unverified — sign in to read', ctx.signedIn ? 'ok' : 'unv']);
  rows.push(['GRĒGOREŌ™ world watch', ctx.peace ? `Latest brief ${longDate(ctx.peace.brief_date)}` : 'Unverified — no brief found', ctx.peace ? 'ok' : 'unv']);
  if (ctx.signedIn) {
    try {
      if (!ctx.heartbeat) { const { data } = await sb.from('teaching_sync_heartbeat').select('label,expected_interval,last_run_at,last_status').order('component'); ctx.heartbeat = data || []; ctx.checkedAt = Date.now(); }
      for (const h of ctx.heartbeat) {
        const iv = String(h.expected_interval || '').match(/(\d+):(\d+):(\d+)/), ms = iv ? ((+iv[1] * 60 + +iv[2]) * 60 + +iv[3]) * 1000 : 0, age = h.last_run_at ? (ctx.checkedAt || Date.now()) - new Date(h.last_run_at).getTime() : Infinity;
        const fresh = ms && age <= ms * 2, okRun = String(h.last_status).toLowerCase() === 'ok';
        rows.push([h.label, h.last_run_at ? `${okRun && fresh ? 'OK' : !fresh ? 'Stale — unverified' : 'Problem: ' + h.last_status} · last run ${new Date(h.last_run_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'Unverified — never reported', okRun && fresh ? 'ok' : 'bad']);
      }
    } catch { rows.push(['Teaching sync heartbeat', 'Unverified — could not be read', 'unv']); }
  }
  const last = (b && b.dominion_status && !b._live) ? { r: b } : { r: published.find(r => r.dominion_status && typeof r.dominion_status === 'object' && !Array.isArray(r.dominion_status['DIMS System Status'])) };
  if (last.r && last.r.dominion_status) for (const [k, v] of Object.entries(last.r.dominion_status)) {
    if (k === 'source' || typeof v === 'object') continue;
    rows.push([k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Ddbb|Dims|Dome|Pr|Di|V\d)\b/g, w => w.toUpperCase()), `${dec(String(v))} — as recorded ${shortDate(last.r.briefing_date)}; not re-checked today (unverified)`, 'unv']);
  }
  return (ctx._status = rows);
}
function statusTable(rows) {
  return `<div class="rc-tablewrap"><table class="rc-table wr-oversight"><thead><tr><th>System</th><th>Status</th></tr></thead><tbody>${rows.map(([n, st, k]) => `<tr class="${k === 'unv' ? 'wr-unv' : k === 'bad' ? 'wr-bad' : ''}"><td data-label="System"><strong>${esc(n)}</strong></td><td data-label="Status">${esc(st)}</td></tr>`).join('')}</tbody></table></div><p class="wr-source">Checked when this briefing was generated. Systems not re-checked today show their last recorded status, marked unverified.</p>`;
}
// Critical alerts (three-mode design, 2026-12-05): computed once per run from the records and checks; shown in EVERY mode.
// Critical-alert policy — PROVISIONAL (Amendment 3 ruling, pending the Founder's confirmation and the governing risk policy).
const ALERT_POLICY = { rac1: true, rac2Overdue: true, overdueRac: 2, diDown: true, kjvDown: true, watchStaleDays: 2, ddbbDelivery: true };
const NOT_MONITORED = ['security incidents', 'financial and legal obligations', 'RAC 2 items needing immediate intervention (no field records it yet)', 'verification that blocks a consequential decision'];
function criticalAlerts(ctx, b, rows) {
  const a = new Map(), t = todayISO(), at = ctx.stamp || nowStamp();
  const add = x => { if (!a.has(x.id)) a.set(x.id, { verified: at, owner: '', ...x }); }; // deduplicated by authoritative identifier
  const nx = x => x.next_action ? String(dec(x.next_action)).replace(/\s+/g, ' ').trim() : '';
  if (ctx.signedIn) {
    const all = [...ctx.projects, ...ctx.tasks];
    if (ALERT_POLICY.rac1) for (const x of all.filter(x => RAC(x) === 1)) add({ id: x.number, severity: 'Critical · RAC 1', title: dec(x.title), why: 'Rated RAC 1 — Extremely High risk.', consequence: 'Extremely high risk to the mission while it stays open.', action: nx(x) || 'Assign it and act on it today.', owner: x.action_owner || '', link: '/tetelestai/' });
    if (ALERT_POLICY.rac2Overdue) for (const x of all.filter(x => RAC(x) !== null && RAC(x) <= ALERT_POLICY.overdueRac && x.target_date && x.target_date < t)) add({ id: x.number, severity: `Critical · RAC ${x.system_rac} overdue`, title: dec(x.title), why: `High-risk work past its target date (${shortDate(x.target_date)}).`, consequence: 'The delay threatens the commitment this work supports.', action: nx(x) || 'Finish it, give it a new date, or close it.', owner: x.action_owner || '', link: '/tetelestai/' });
  }
  if (b && !b.logos_scripture_text) add({ id: 'DDBB-LOGOS', severity: 'Critical', title: 'Today’s LOGOS not retrieved', why: 'The King James Version text could not be retrieved for this run.', consequence: 'The briefing’s Scripture foundation for the day is missing.', action: 'Start a new run; if it persists, check the KJV service.', owner: 'Claude (Technical Lead)', link: '#sec-01' });
  const st = Object.fromEntries((rows || []).map(r => [r[0], r]));
  if (ALERT_POLICY.kjvDown && st['KJV Scripture service'] && st['KJV Scripture service'][2] === 'bad') add({ id: 'SYS-KJV', severity: 'Critical', title: 'KJV Scripture service unavailable', why: 'Verse text could not be retrieved.', consequence: 'Scripture in the briefing may be missing.', action: 'Check the KJV lookup on the test site worker.', owner: 'Claude (Technical Lead)', link: '#sec-10' });
  if (ALERT_POLICY.diDown && st['DI² composition'] && st['DI² composition'][2] === 'bad') add({ id: 'SYS-DI2', severity: 'Critical', title: /^Partly/.test(st['DI² composition'][1]) ? 'DI² composition partly unavailable' : 'DI² composition unavailable', why: `${st['DI² composition'][1]}.`, consequence: 'Ministry intelligence and reporting are materially impaired for this run.', action: 'Check the dome-dashboard worker logs for Workers AI errors.', owner: 'Claude (Technical Lead)', link: '#sec-10' });
  const w = ctx.peace, age = w && w.brief_date ? Math.floor((day(t) - day(w.brief_date)) / 864e5) : Infinity;
  if (age > ALERT_POLICY.watchStaleDays) add({ id: 'SYS-GREGOREO', severity: 'Critical', title: 'GRĒGOREŌ™ watch not current', why: w ? `The latest Peace & Safety brief is ${plural(age, 'day')} old.` : 'No Peace & Safety brief was found.', consequence: 'Protective monitoring is unavailable or out of date.', action: 'Check SHAMAR’s collection job.', owner: '', link: '/gregoreo/' });
  for (const x of (w && w.watchpoints) || []) if (/critical/i.test(String(x.priority || ''))) add({ id: `WATCH-${dec(x.title).slice(0, 24)}`, severity: 'Critical · world watch', title: dec(x.title), why: 'GRĒGOREŌ™ rates it critical.', consequence: 'A material development for the people of God.', action: 'Read the full analysis in GRĒGOREŌ™ and pray.', owner: '', link: '/gregoreo/' });
  const rec = published.find(r => r.dominion_status && typeof r.dominion_status === 'object' && r.dominion_status.ddbb_delivery);
  if (ALERT_POLICY.ddbbDelivery && rec && /block|fail/i.test(String(rec.dominion_status.ddbb_delivery))) add({ id: 'DDBB-DELIVERY', severity: 'Critical · scheduled DDBB', title: 'Scheduled 6:00 AM DDBB delivery not running', why: `Recorded as “${dec(String(rec.dominion_status.ddbb_delivery))}”.`, consequence: 'The briefing does not arrive on its own each morning.', action: 'The Founder decides which ChatGPT scheduled-task slot to free.', owner: 'H. Michael Daniels', link: '#sec-10', verified: `as recorded ${shortDate(rec.briefing_date)} (not re-checked today)` });
  return [...a.values()];
}
function alertsHTML(alerts) {
  return `<div class="wr-alerts${alerts.length ? ' has' : ''}"><p class="wr-label">Critical alerts · ${alerts.length}</p>${alerts.length ? `<ol class="wr-alertlist">${alerts.map(x => `<li><p><strong>${esc(x.title)}</strong> <span class="wr-num">${esc(x.id)}</span> <span class="pill">${esc(x.severity)}</span></p><p>${esc(x.why)} <em>Consequence:</em> ${esc(x.consequence)} <em>Recommended action:</em> ${esc(sentence(x.action))}${x.owner ? ` <em>Responsible:</em> ${esc(x.owner)}.` : ''}</p><p class="wr-alertmeta"><a href="${x.link}"${x.link.startsWith('#') ? ' data-golong="1"' : ''}>Source record →</a> · verified ${esc(x.verified)}</p></li>`).join('')}</ol>` : '<p>No critical alerts in this run.</p>'}<p class="wr-source">Not monitored in this run (unavailable information is not counted as zero risk): ${esc(andList(NOT_MONITORED))}. Thresholds are provisional until the Founder confirms them.</p></div>`;
}
// Commander's Intent sourcing (Amendment 3): (1) the Founder's stated intent for the day, (2) his standing intent,
// (3) Founder-approved strategic objectives, (4) a proposed interpretation, clearly marked. Nothing is attributed to H
// that he has not approved. (1)–(3) have no recorded source yet, so these stay empty until he provides them.
const FOUNDER_INTENT = { today: null, standing: null }; // provisional, configurable
function commandBlock(ctx, b, rows, alerts) {
  const T = riskTotals(ctx), top = ctx.signedIn ? ctx.projects.slice(0, 3) : [], D = b && b._rhemaDraft;
  const owned = b && (b.rhema_revelation || b.rhema_scripture_text);
  const rhemaStatus = owned ? `Owned — discerned by H. Michael Daniels${String(b.rhema_revelation || '').split('\n')[0].length <= 90 ? `: “${esc(String(b.rhema_revelation || '').split('\n')[0])}”` : ''}` : D ? `Draft awaiting your discernment (drafted by DI², not yet a word from the Lord)${D.title ? `: “${esc(D.title)}”` : ''}` : 'None discerned or drafted today';
  const lead = ctx.peace && (ctx.peace.watchpoints || [])[0];
  const fi = FOUNDER_INTENT.today || FOUNDER_INTENT.standing;
  const t0 = top[0], nx = t0 && t0.next_action ? String(dec(t0.next_action)).replace(/\s+/g, ' ').trim().replace(/[.]$/, '') : '';
  const intent = fi ? `<p class="wr-intent">${esc(fi)}</p><p class="wr-source">The Founder’s ${FOUNDER_INTENT.today ? 'stated intent for today' : 'standing intent'}.</p>`
    : ctx.signedIn ? `<dl class="wr-intentdl"><dt>Purpose</dt><dd>${b && b.logos_scripture_ref ? `Walk in today’s word (${esc(b.logos_scripture_ref)}) while ` : ''}advancing the work that carries the most risk.</dd><dt>Key objective</dt><dd>${t0 ? `<strong>${esc(dec(t0.title))}</strong> (${esc(t0.number)} · RAC ${esc(t0.system_rac || '?')})${nx ? ` — ${esc(nx)}` : ''}.` : 'No open project is ranked.'}</dd><dt>Desired end state</dt><dd>By day’s close: the key objective moved forward${T.awaiting ? `, the ${plural(T.awaiting, 'item')} awaiting verification decided` : ''}${T.overdue ? `, the ${plural(T.overdue, 'overdue task')} resolved` : ''}, and every critical alert answered.</dd></dl><p class="wr-proposed">Proposed interpretation — a recommendation, not a Founder declaration. No Founder-stated or standing intent is recorded for today; this is derived from the current TETELESTAI™ ranking.</p>`
    : '<p class="wr-intent">Sign in to read TETELESTAI™; until then the day’s intent cannot be set from the records.</p>';
  return `<section class="wr-command" data-cmd="1">
    <div class="wr-cmd-row"><span class="tag t-cmd">Commander’s Intent</span></div>${intent}
    <div class="wr-cmd-grid">
      <div><p class="wr-label">Risk totals</p><p class="wr-risk">${esc(riskLine(T))}</p></div>
      <div><p class="wr-label">RHEMA status</p><p>${rhemaStatus}</p></div>
      ${top.length ? `<div><p class="wr-label">Top priorities</p><ol class="wr-top">${top.map(x => `<li><a href="/tetelestai/">${esc(dec(x.title))}</a> <span class="wr-num">${esc(x.number)} · RAC ${esc(x.system_rac || '?')}</span></li>`).join('')}</ol></div>` : ''}
      ${lead ? `<div><p class="wr-label">Intelligence</p><p>Leading world concern: <a href="/gregoreo/">${esc(dec(lead.title))}</a>${lead.priority ? ` (${esc(lead.priority)} priority)` : ''} — GRĒGOREŌ™ brief of ${esc(shortDate(ctx.peace.brief_date))}.</p></div>` : ''}
    </div>
    ${alertsHTML(alerts)}
  </section>`;
}
// Fallbacks when DI² cannot compose: built only from live records, never invented.
function directivesFallback(ctx) {
  const d = [];
  if (ctx.signedIn) {
    for (const x of ctx.projects.slice(0, 2)) d.push(`Move ${dec(x.title)} forward${x.next_action ? `: ${String(dec(x.next_action)).replace(/\s+/g, ' ').trim().replace(/[.]$/, '')}` : ''}.`);
    if (ctx.awaiting.length) d.push(`Verify the ${plural(ctx.awaiting.length, 'item')} reported complete, so finished work is closed for good.`);
    if (ctx.overdue.length) d.push(`Decide on the ${plural(ctx.overdue.length, 'overdue task')}: finish, re-date, or close.`);
  }
  return d.slice(0, 4);
}
function recommendFallback(ctx) {
  const b = [], p = [], w = ctx.peace && (ctx.peace.watchpoints || [])[0], top = ctx.projects && ctx.projects[0];
  if (w) b.push(`The leading world concern is “${dec(w.title)}.” For Dominion1st, that is a reason to keep the systems that carry the teaching and records sound, secure and recoverable.`);
  if (top) b.push(`Inside DIMS, the highest-ranked work is ${dec(top.title)}${top.system_rac ? ` (RAC ${top.system_rac})` : ''}; moving it forward does the most to reduce risk today.`);
  if (ctx.signedIn && ctx.awaiting.length) p.push(`${plural(ctx.awaiting.length, 'item is', 'items are')} waiting on your verification. Your review is the one step no one else can take for you.`);
  if (ctx.signedIn && ctx.overdue.length) p.push(`${plural(ctx.overdue.length, 'task has', 'tasks have')} passed ${ctx.overdue.length === 1 ? 'its' : 'their'} target date and ${ctx.overdue.length === 1 ? 'needs' : 'need'} your decision.`);
  if (ctx.teachings && ctx.teachings[0]) p.push(`Your most recent teaching is ${dec(ctx.teachings[0].title)}; continuing from it keeps the series moving.`);
  return { bridge: b, personal: p };
}
async function composeLive(b, ctx) {
  const lines = [];
  if (ctx.signedIn) {
    lines.push('Top priorities: ' + ctx.projects.slice(0, 4).map(x => `${dec(x.title)} (RAC ${x.system_rac || '?'})${x.next_action ? ' — next: ' + String(dec(x.next_action)).slice(0, 140) : ''}`).join('; '));
    lines.push(`Awaiting verification: ${ctx.awaiting.length}${ctx.awaiting.length ? ' — ' + ctx.awaiting.slice(0, 3).map(x => dec(x.title)).join('; ') : ''}`);
    lines.push(`Overdue tasks: ${ctx.overdue.length}. Open projects: ${ctx.projects.length}. Open tasks: ${ctx.tasks.length}.`);
  }
  if (ctx.teachings && ctx.teachings[0]) lines.push(`Latest teaching: ${dec(ctx.teachings[0].title)}`);
  if (b._rhemaDraft && b._rhemaDraft.title) lines.push(`RHEMA draft title: ${b._rhemaDraft.title}`);
  const w = ctx.peace, world = [b.world_intel, w && dec(w.global_overview), w && (w.watchpoints || []).slice(0, 3).map(x => dec(x.title)).join('; ')].filter(Boolean).join('\n');
  const t0 = performance.now();
  try {
    const res = await fetch('/api/gegraptai/compose', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ logos_ref: b.logos_scripture_ref, logos_text: b.logos_scripture_text, context: lines.join('\n'), world }) });
    const j = await res.json().catch(() => null);
    b._composeInfo = `${j && j.model ? `answered by ${String(j.model).split(' + ').map(m => m.split('/').pop()).filter((m, i, a) => a.indexOf(m) === i).join(' + ')} · ` : ''}${(Math.round((performance.now() - t0) / 100) / 10).toLocaleString('en-US')} s`;
    if (res.ok && j && (j.directives || j.confession || j.bridge)) { if (j.partial) b._composeReason = j.partial; return j; }
    b._composeReason = (j && (j.reason || j.error)) || `HTTP ${res.status}`;
    return null;
  } catch (e) { b._composeReason = 'the request did not complete (' + (e.message || e) + ')'; return null; }
}
async function liveContext(dateISO) {
  const t = todayISO(), ctx = { signedIn: !!session, stamp: nowStamp(), hour: new Date().getHours() };
  const [teach, peace] = await Promise.all([
    sb.from('teachings').select('title,series,published_date').eq('status', 'published').order('published_date', { ascending: false, nullsFirst: false }).order('title', { ascending: true }).limit(2),
    latestPeace(dateISO || t)
  ]);
  ctx.teachings = (teach && teach.data) || []; ctx.peace = peace;
  if (session) {
    const [{ data: projects }, { data: tasks }] = await Promise.all([
      sb.from('projects').select('project_number,title,stream,status,action_owner,system_rac,dea_rank_in_rac,readiness,next_action,percent_complete,target_date').order('system_rac', { ascending: true, nullsFirst: false }).order('dea_rank_in_rac', { ascending: true, nullsFirst: false }).order('project_number', { ascending: true }).limit(120),
      sb.from('tasks').select('task_number,title,status,action_owner,system_rac,dea_rank_in_rac,readiness,verification_status,target_date,completed_date,next_action,percent_complete').order('system_rac', { ascending: true, nullsFirst: false }).order('dea_rank_in_rac', { ascending: true, nullsFirst: false }).order('task_number', { ascending: true }).limit(500)
    ]);
    const open = s => !OPEN.includes(String(s).toLowerCase()) && s !== 'reported_complete';
    ctx.projects = (projects || []).filter(p => open(p.status)).map(p => ({ ...p, number: p.project_number, _kind: 'project' }));
    ctx.tasks = (tasks || []).filter(x => open(x.status)).map(x => ({ ...x, number: x.task_number, _kind: 'task' }));
    ctx.awaiting = (tasks || []).filter(x => x.status === 'reported_complete' && x.verification_status !== 'verified_closed').map(x => ({ ...x, number: x.task_number }));
    ctx.overdue = ctx.tasks.filter(x => x.target_date && x.target_date < t);
    ctx.high = [...ctx.projects, ...ctx.tasks].filter(isHigh);
  }
  return ctx;
}
function inBrief(ctx, b) {
  const p = [], hour = ctx.hour ?? new Date().getHours(), greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  if (ctx.signedIn) {
    const T = riskTotals(ctx), hi = T.by[1] + T.by[2]; // narrative numbers come from the same snapshot as Risk Totals
    p.push(`${greet}. As of ${esc(ctx.stamp || nowStamp())}, DIMS is carrying ${plural(T.projects, 'open project')} and ${plural(T.tasks, 'open task')}${T.unscored ? `; ${T.unscored} of them ${T.unscored === 1 ? 'is' : 'are'} not yet scored` : ''}.`);
    const top = ctx.projects[0];
    p.push(hi ? `${plural(hi, 'item is', 'items are')} rated at the two highest risk levels (RAC 1 or 2). The most pressing is <strong>${esc(dec(top ? top.title : ctx.high[0].title))}</strong>, which is explained below.` : 'Nothing is rated at the two highest risk levels today, so the day can be given to steady progress rather than urgent correction.');
    if (ctx.overdue.length) p.push(`${plural(ctx.overdue.length, 'task has', 'tasks have')} passed ${ctx.overdue.length === 1 ? 'its' : 'their'} target date and ${ctx.overdue.length === 1 ? 'needs' : 'need'} a decision — finish, re-date, or close.`);
    if (ctx.awaiting.length) p.push(`${plural(ctx.awaiting.length, 'item has', 'items have')} been reported complete and ${ctx.awaiting.length === 1 ? 'is' : 'are'} waiting for your verification. These are the quickest wins of the day: a review closes them for good.`);
  } else p.push(`${greet}. You are signed out, so this briefing cannot read your TETELESTAI™ projects and tasks. Sign in to see what requires your attention; the world watch and teaching sections below are still current.`);
  const w = ctx.peace;
  if (w && (w.watchpoints || []).length) p.push(`On the world watch, GRĒGOREŌ™ is tracking ${plural(w.watchpoints.length, 'ranked concern')}; the leading one is “${esc(dec(w.watchpoints[0].title))}.”`);
  if (b && b.logos_scripture_ref) p.push(`Today’s LOGOS is <strong>${esc(b.logos_scripture_ref)}</strong>, written out in full above${b.rhema_revelation || b.rhema_scripture_text ? ' with the RHEMA word' : ''}.`);
  return p.map((x, i) => `<p data-modes="${i < 2 ? 's m l' : i === p.length - 1 && /LOGOS is/.test(x) ? 'l' : 'm l'}">${x}</p>`).join('');
}
function attention(ctx) {
  if (!ctx.signedIn) return '';
  const items = [...ctx.projects.slice(0, 3), ...ctx.tasks.filter(x => x.readiness === 'ready').slice(0, 2)];
  if (!items.length) return '<p>No open work is currently ranked for attention.</p>';
  const rest = ctx.projects.slice(3, 8).map(x => `<strong>${esc(dec(x.title))}</strong>`);
  const lvl = x => { const r = Number(x.system_rac) || 9; return r <= 2 ? 's m l' : r === 3 ? 'm l' : 'l'; };
  const imm = items.filter(x => (Number(x.system_rac) || 9) <= 2).length;
  return `${V('m l', '<p>These are the items TETELESTAI™ ranks highest by risk and readiness. Each one is described with what it is, why it matters, and the next step on record.</p>')}${V('s', `<p>${imm ? `Immediate — ${plural(imm, 'item')} at RAC 1–2:` : 'No item at RAC 1–2 requires immediate action.'}</p>`)}${items.map(x => V(lvl(x), explainItem(x))).join('')}${rest.length ? V('l', `<p class="wr-also">Also open, in order of priority: ${andList(rest)}.</p>`) : ''}`;
}
function waiting(ctx) {
  if (!ctx.signedIn || !ctx.awaiting.length) return '';
  const a = ctx.awaiting, shown = a.slice(0, 3);
  return `<p>${plural(a.length, 'item was', 'items were')} reported complete and ${a.length === 1 ? 'is' : 'are'} waiting for you to confirm the work was actually done. Verifying closes ${a.length === 1 ? 'it' : 'them'} permanently and clears ${a.length === 1 ? 'it' : 'them'} from every list.</p><div data-modes="m l">${shown.map(x => `<div class="wr-item"><p class="wr-itemhead"><strong>${esc(dec(x.title))}</strong> <span class="wr-num">${esc(x.number)}</span></p><p>${x.completed_date ? `Reported complete on ${esc(longDate(x.completed_date))}. ` : ''}${x.next_action ? `What to check: “${esc(String(dec(x.next_action)).replace(/\s+/g, ' ').trim().replace(/[.]$/, ''))}.”` : 'Open it in TETELESTAI™ to review the evidence.'}</p></div>`).join('')}${a.length > 3 ? `<p class="wr-also">${plural(a.length - 3, 'more item is', 'more items are')} waiting in the Awaiting Verification report.</p>` : ''}</div>`;
}
function worldWatch(w, diRev) {
  if (!w) return '';
  const pts = (w.watchpoints || []).slice(0, 2);
  // The overview is GRĒGOREŌ™'s stored brief (written by SHAMAR at collection time). Its note that AI synthesis was
  // unavailable is about THAT brief, so it is attributed — and not left to read as a statement about this briefing.
  let ov = String(dec(w.global_overview || '')).trim(), noAI = /automated ai synthesis was unavailable/i.test(ov);
  if (noAI) ov = ov.replace(/\s*Automated AI synthesis was unavailable,?\s*so this source-grounded watch brief lists observed headlines without adding unverified conclusions\.?/i, '').trim();
  const att = `From GRĒGOREŌ™’s Peace &amp; Safety brief${w.brief_date ? ` of ${esc(longDate(w.brief_date))}` : ''}: `;
  const note = noAI ? ` That brief lists the headlines as collected; SHAMAR’s AI summary step did not run when it was gathered.${diRev ? ' The Revelation at the end of this section was written by DI² for this briefing.' : ''}` : '';
  const material = x => /critical|high/i.test(String(x.priority || ''));
  const nMat = (w.watchpoints || []).filter(material).length;
  return `${V('m l', `<p>${att}${esc(sentence(ov))}${note}</p>`)}${V('s', `<p>${nMat ? `Material developments — ${plural(nMat, 'concern')} rated high or critical (GRĒGOREŌ™ brief of ${esc(shortDate(w.brief_date))}):` : 'No world concern is rated high or critical in the latest brief.'}</p>`)}${pts.map(x => V(material(x) ? 's m l' : 'm l', `<div class="wr-item"><p class="wr-itemhead"><strong>${esc(dec(x.title))}</strong>${x.priority ? ` <span class="pill">${esc(x.priority)} priority</span>` : ''}</p>${x.description ? V('l', `<p>${esc(sentence(dec(x.description).replace(/\s+/g, ' ').trim()))}</p>`) : ''}</div>`)).join('')}${(w.watchpoints || []).length > 2 ? V('m l', `<p class="wr-also">${plural(w.watchpoints.length - 2, 'further concern is', 'further concerns are')} tracked in GRĒGOREŌ™.</p>`) : ''}${w.scripture_anchor ? V('l', `<p class="ddbb-anchor">${esc(dec(w.scripture_anchor))}</p>`) : ''}`;
}
async function writtenDDBB(b, mode, ctx0) {
  const ctx = ctx0 || await liveContext(mode === 'now' || !b ? todayISO() : b.briefing_date), S = (b && b.sections) || {};
  const L = (b && b._logos) || {};
  const logosNote = L.selected_by ? `<p class="wr-source">Verse ${L.selected_by === 'founder' ? 'from today’s established briefing record' : `selected by ${esc(L.selected_by)}`} · text retrieved word-for-word from the ${esc(L.source || 'King James Version')}${L.revelation_by ? ` · revelation: ${esc(L.revelation_by)}` : ''}.</p>` : '';
  // Founder ruling 2026-12-05: AI may draft; H discerns and owns. "Thus says the Lord" is H's word on the message.
  const owned = b && (b.rhema_scripture_ref || b.rhema_scripture_text || b.rhema_revelation);
  const D = b && b._rhemaDraft;
  const rhemaBody = owned
    ? `${mode === 'now' ? '<p class="wr-label">Thus says the Lord</p>' : ''}${wordBlock(mode === 'now' ? 'Discerned and owned by H. Michael Daniels' : 'The word for this day', b.rhema_scripture_ref, b.rhema_scripture_text, b.rhema_revelation)}`
    : mode !== 'now' ? '' : D
      ? `<p>No RHEMA word has been discerned and owned for today. DI² has drafted the word below from today’s LOGOS for you to pray over and discern. It is a draft: it is not presented as a word from the Lord until you own it.</p><div class="rh-draft"><span class="rh-tag">Draft for discernment · drafted by DI² from ${esc(D.grounded_in)}</span>${D.title ? `<p class="rh-title">${esc(D.title)}</p>` : ''}${String(D.word).split(/\n+/).map(x => `<p>${esc(x)}</p>`).join('')}</div><div class="rh-actions"><button type="button" class="rc-btn gold" data-act="own">✓ Own this word</button><button type="button" class="rc-btn ghost" data-act="redraft">↻ Draft another</button><span class="rh-status" role="status"></span></div><p class="wr-source">Owning it saves it as today’s RHEMA; it then appears here as “Thus says the Lord.”</p>`
      : '<p>No RHEMA word has been discerned and owned for today, and no draft could be prepared just now. None is shown rather than one being made up.</p>';
  const teach = ctx.teachings.length ? `<p>The most recent teaching in the library is <strong>${esc(dec(ctx.teachings[0].title))}</strong>${ctx.teachings[0].series ? `, part of the ${esc(ctx.teachings[0].series)} series` : ''}${ctx.teachings[0].published_date ? `, published ${esc(longDate(ctx.teachings[0].published_date))}` : ''}. Continuing from where that teaching left off keeps the series moving.</p>` : '';
  const live = mode === 'now' || !b;
  const C = (b && b._composed) || null, FB = live ? recommendFallback(ctx) : { bridge: [], personal: [] };
  const byDI = C ? `<p class="wr-source">Composed by DI² at run time from today’s LOGOS${C.grounded_in ? ` (${esc(C.grounded_in)})` : ''} and the live module records.</p>` : '';
  // Recommendation = bridge (what this means for Dominion1st) + personal (what it means for you), each with its Revelation.
  const noRev = t => !/revelation\s*:/i.test(String(t || ''));
  const revOr = (t) => revLine(t, 'DI²') || (C ? '<p class="rc-missing">⚠ Revelation not returned by DI² for this part in this run — none is shown rather than one being made up.</p>' : '<p class="rc-missing">⚠ Revelation not written in this run: DI² was unavailable — none is shown rather than one being made up.</p>');
  const bridgeHTML = b && b.bridge_intel ? prose(b.bridge_intel) + (live && noRev(b.bridge_intel) ? revOr(C && C.bridge_revelation) : '') : live ? (C && C.bridge.length ? C.bridge.map(x => `<p>${esc(sentence(x))}</p>`).join('') + revOr(C.bridge_revelation) : FB.bridge.map(x => `<p>${esc(x)}</p>`).join('') + revOr(C && C.bridge_revelation)) : '';
  const personalHTML = b && b.personal_intel ? prose(b.personal_intel) + (live && noRev(b.personal_intel) ? revOr(C && C.personal_revelation) : '') : live ? (C && C.personal.length ? C.personal.map(x => `<p>${esc(sentence(x))}</p>`).join('') + revOr(C.personal_revelation) : FB.personal.map(x => `<p>${esc(x)}</p>`).join('') + revOr(C && C.personal_revelation)) : '';
  const recSource = live && !(b && (b.bridge_intel || b.personal_intel)) ? (C ? byDI : (bridgeHTML || personalHTML ? '<p class="wr-source">Composed from the live TETELESTAI™ and GRĒGOREŌ™ records (DI² was not available to write it out).</p>' : '')) : '';
  const recHTML = (bridgeHTML ? `<p class="wr-label">For Dominion1st</p>${bridgeHTML}` : '') + (personalHTML ? `<p class="wr-label">For you personally</p>${personalHTML}` : '') + (bridgeHTML || personalHTML ? recSource : '');
  // World Watch Revelation (original pattern): from the stored text when it carries one, otherwise synthesized live.
  const worldRev = live && noRev(b && b.world_intel) ? revOr(C && C.world_revelation) : '';
  // Divine Directives and Confession: the day's record first; otherwise composed live; never left out of a fresh run.
  const numbered = (arr, from = 1, shortN = Infinity) => arr.map((d, i) => `<p${i >= shortN ? ' data-modes="m l"' : ''}><strong>${i + from}.</strong> ${esc(sentence(dec(String(d).replace(/^\d+[.)]\s*/, ''))))}</p>`).join('');
  let dirHTML = '';
  if (b && b.directives) dirHTML = Array.isArray(b.directives) ? numbered(b.directives) : prose(b.directives);
  else if (live) {
    const today = C && C.directives.length ? C.directives : directivesFallback(ctx);
    dirHTML = `<p class="wr-label">Standing directives</p>${numbered(STANDING_DIRECTIVES)}${today.length ? `<p class="wr-label">For today</p>${numbered(today, STANDING_DIRECTIVES.length + 1, 2)}${C && C.directives.length ? byDI : '<p class="wr-source">Today’s directives composed from the TETELESTAI™ records (DI² was not available to write them out).</p>'}` : ''}`;
  }
  let conHTML = '';
  if (b && b.confession) conHTML = `<div class="wr-declare">${prose(b.confession)}</div>`;
  else if (live) conHTML = `<p class="wr-label">Standing confession</p><div class="wr-declare">${STANDING_CONFESSION.map(x => `<p>${esc(x)}</p>`).join('')}</div>${C && C.confession.length ? `<p class="wr-label">For today</p><div class="wr-declare">${C.confession.map(x => `<p>${esc(sentence(x))}</p>`).join('')}</div>${byDI}` : ''}`;
  const linkTo = (id, label) => V('s m', `<p><a class="wr-golink" href="#sec-${id}" data-golong="1">${label} →</a></p>`);
  const foundation = `<p>The permanent foundation of the briefing. Matthew 4:4: man lives by every word that proceeds out of the mouth of God. Genesis 1:26–28 is the governing LOGOS of the Dominion1st assignment — made in God’s image to have dominion — distinct from the daily LOGOS above.</p>${FOUNDATION.map(kjvVerse).join('')}`;
  const everyday = `<p>Christ holds all things together, and in Him we have been given all things that pertain to life and godliness. Everyday Everything™ is dominion over all of it.</p>${EVERYDAY.map(kjvVerse).join('')}`;
  const T0 = live ? riskTotals(ctx) : null;
  const govShort = !live ? '' : !T0 ? '<p>Governance unverified — sign in to read TETELESTAI™.</p>' : `<p>${[T0.by[1] && `${plural(T0.by[1], 'item')} at RAC 1`, T0.overdue && `${plural(T0.overdue, 'overdue task')}`, T0.awaiting && `${plural(T0.awaiting, 'item')} awaiting verification`].filter(Boolean).length ? `Critical governance issues: ${esc(andList([T0.by[1] && `${plural(T0.by[1], 'item')} at RAC 1`, T0.overdue && `${plural(T0.overdue, 'overdue task')}`, T0.awaiting && `${plural(T0.awaiting, 'item')} awaiting verification`].filter(Boolean)))}.` : 'No critical governance issue in this run.'}</p>`;
  const kub = V('l', `<p>KUBERNĒSIS is the governing gift — oversight that keeps every member of the body working in its place.</p>${KUB.map(kjvVerse).join('')}`) + V('s', govShort) + V('m l', `<p class="wr-label">Executive assessment</p>${live ? governanceAssessment(ctx) : '<p>As recorded in the published briefing below.</p>'}`);
  const ds = b && b.dominion_status, dsList = ds && Array.isArray(ds['DIMS System Status']);
  const run = { kjv: Object.keys(KJV).length > 0, di: C ? true : (b && b._composeTried ? false : undefined) };
  const grp = (n, t, m) => `<div class="wr-group" data-modes="${m}"><span>${n}</span>${t}</div>`;
  // Three-mode design: every section is written once; data-modes says which presentations show it (s=Short, m=Medium, l=Long).
  const M = (html, m, id) => html ? html.replace(/^<section /, `<section data-modes="${m}" id="sec-${id}" `) : '';
  const rows = live ? await statusRows(ctx, b, run) : [];
  const alerts = live ? criticalAlerts(ctx, b, rows) : [];
  // Commander's Intent + Critical Alerts: written ONCE; shown after LOGOS and RHEMA in Short and Medium, and at the
  // beginning of Section 03 — In Brief in Long (not a 15th section). Same text in every mode.
  const cmd = live ? commandBlock(ctx, b, rows, alerts) : '';
  // Section 06 Short: the essential implications — the first paragraph of each part.
  const firstP = h => (String(h || '').match(/<p>[\s\S]*?<\/p>/) || [''])[0];
  const recShort = (bridgeHTML ? `<p class="wr-label">For Dominion1st</p>${firstP(bridgeHTML)}` : '') + (personalHTML ? `<p class="wr-label">For you personally</p>${firstP(personalHTML)}` : '');
  const bad = rows.filter(r => r[2] === 'bad'), unv = rows.filter(r => r[2] === 'unv');
  const statusShort = live ? (bad.length ? `<ul class="wr-exc">${bad.map(r => `<li><strong>${esc(r[0])}</strong> — ${esc(r[1])}</li>`).join('')}</ul>` : '<p>No critical system exception in this run.</p>') : '';
  const statusMed = live ? `<p>${plural(rows.length - bad.length - unv.length, 'check')} healthy, ${plural(bad.length, 'problem')}, ${unv.length} unverified.</p>` : '';
  return [
    grp('I', 'Spiritual Orientation', 's m l'),
    M(part('scripture', '01 · The Word for Today — LOGOS', anchorBlock(ANCHOR.logos) + (mode === 'now' && b && !b.logos_scripture_ref ? '<p class="rc-missing">⚠ Today’s LOGOS could not be retrieved from the King James Version just now. Tap ▶ Generate now to try again; the report will not show a reference or a verse it could not verify.</p>' : '') + wordBlock('What has God said today?', b && b.logos_scripture_ref, b && b.logos_scripture_text, b && b.logos_revelation) + (b && b.logos_scripture_ref && !b.logos_scripture_text ? '<p class="rc-missing">⚠ verse text missing</p>' : '') + logosNote), 's m l', '01'),
    M(part('rhema', '02 · Today’s Emphasis — RHEMA', anchorBlock(ANCHOR.rhema) + rhemaBody, '<a class="ddbb-more" href="/neshamah/">Read past RHEMA words and teaching →</a>'), 's m l', '02'),
    V('s m', cmd),
    grp('II', 'Executive &amp; Ministry Intelligence', 's m l'),
    M(part('intel', '03 · In Brief', V('l', cmd) + ((S.executive_brief && !live) ? prose(S.executive_brief) : inBrief(ctx, b)), '', 'Status'), 's m l', '03'),
    M(part('intel', '04 · What Requires Your Attention', live ? attention(ctx) : prose(S.priorities) + prose(b.top_tasks), '<a class="ddbb-more" href="/tetelestai/">Open TETELESTAI™ →</a>', 'Priorities'), 's m l', '04'),
    M(part('intel', 'Waiting on You', live ? waiting(ctx) : prose(S.watchlist), '', 'Verification'), 's m l', 'verification'),
    M(part('intel', '05 · The World Watch', V('m l', prose(b && b.world_intel)) + worldWatch(ctx.peace, /ddbb-rev/.test(worldRev)) + V('m l', worldRev), '<a class="ddbb-more" href="/gregoreo/">Full analysis in GRĒGOREŌ™ →</a>'), 's m l', '05'),
    M(part('intel', '06 · What This Means for Dominion1st', recHTML ? V('m l', recHTML) + V('s', recShort) : '', '', 'Recommendation'), 's m l', '06'),
    M(part('intel', '07 · Teaching Continuity', V('s', live ? '<p>No critical teaching item in this run.</p>' : '') + V('m l', prose(S.teaching_continuity) || teach), '<a class="ddbb-more" href="/yaratheke/">YARATHĒKĒ™ library →</a>', 'Teaching'), 's m l', '07'),
    grp('III', 'Governance &amp; Oversight', 's m l'),
    M(part('gov', '08 · KUBERNĒSIS™ — Oversight Console', kub, '', 'Governance'), 's m l', '08'),
    M(part('gov', '09 · Dominion1st Oversight', live ? V('s', `<p>${esc(riskLine(riskTotals(ctx)))}</p>${oversightExceptions(ctx)}`) + V('m l', oversight(ctx)) : dsList ? oversightRecorded(ds) : '', '<a class="ddbb-more" href="/tetelestai/">Open TETELESTAI™ →</a>', 'Oversight'), 's m l', '09'),
    M(part('gov', '10 · DOME System Status', live ? V('s', statusShort) + V('m', statusMed + statusShort) + V('l', statusTable(rows)) : (!dsList ? oversightRecorded(ds) : ''), '', 'Status'), 's m l', '10'),
    grp('IV', 'Direction &amp; Declaration', 's m l'),
    M(part('directive', '11 · Divine Directives', dirHTML), 's m l', '11'),
    M(part('plain', '12 · Declaration &amp; Confession', conHTML, '', 'Declaration'), 's m l', '12'),
    grp('V', 'Institutional Identity &amp; Foundation', 's m l'),
    M(part('scripture', '13 · Everyday Everything™', linkTo('13', 'Everyday Everything™ — five scriptures, written out in full in the Long briefing') + V('l', everyday), '', 'Identity'), 's m l', '13'),
    M(part('scripture', '14 · Scripture Foundation', linkTo('14', 'Scripture Foundation — Matthew 4:4 and Genesis 1:26–28, written out in full in the Long briefing') + V('l', foundation), '', 'Scripture'), 's m l', '14'),
    '<div class="wr-close" data-modes="s m l">YOU HAVE DOMINION!</div>'
  ].join('');
}
let published = [];
async function loadPublished() {
  if (!session) { published = []; return; }
  const { data, error } = await sb.from('ddbb_briefings').select('*').order('briefing_date', { ascending: false }).limit(200);
  published = (!error && data) ? data.filter(r => !r.status || !/draft/i.test(r.status)) : [];
}
// A generated run is a document: once written it reads the same on every re-read (live finding 2026-12-05 02:44).
// It is held in this browser until someone deliberately starts a new run. Publishing (a database write) is what
// makes one copy everyone reads — that needs the Founder's approval and is not done here.
const RUN_KEY = 'gegraptai-ddbb-run-v3'; // v2: three-mode briefing (runs saved before it lack the mode markup)
// Three presentation modes of ONE briefing. Switching modes only changes what is shown — it never regenerates.
const MODE_KEY = 'gegraptai-ddbb-mode', MODE_NAMES = { short: 'Short Command Brief', medium: 'Medium', long: 'Long — full briefing' };
function prefMode() { const u = new URLSearchParams(location.search).get('mode'); if (MODE_NAMES[u]) return u; try { const m = localStorage.getItem(MODE_KEY); if (MODE_NAMES[m]) return m; } catch { /* default */ } return 'short'; }
function setPrefMode(m) { try { localStorage.setItem(MODE_KEY, m); } catch { /* this session only */ } }
function modeBar() {
  return `<div class="wr-modes no-print" role="group" aria-label="Briefing length">${Object.entries({ short: 'Short', medium: 'Medium', long: 'Long' }).map(([k, l]) => `<button type="button" class="wr-mode" data-mode-pick="${k}" aria-pressed="false">${l}</button>`).join('')}<button type="button" class="wr-mode wr-listen" data-act="listen" aria-pressed="false">🔊 Listen</button></div>
  <div class="wr-prefs no-print"><label>Open briefings in <select data-act="prefmode">${Object.entries(MODE_NAMES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><span>6:00 AM delivery: Short Command Brief · <strong>not active</strong> (awaiting the Founder’s decision)</span></div>`;
}
function applyMode(m, save) {
  const doc = view.querySelector('.wr-doc'); if (!doc) return;
  for (const k of Object.keys(MODE_NAMES)) doc.classList.toggle('mode-' + k, k === m);
  doc.dataset.mode = m;
  view.querySelectorAll('[data-mode-pick]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.modePick === m)));
  if (save) setPrefMode(m);
}
function listen(btn) { // written AND audio: reads aloud exactly what the current mode shows
  const synth = window.speechSynthesis;
  if (!synth) { btn.textContent = '🔇 Audio not supported here'; return; }
  if (synth.speaking) { synth.cancel(); btn.setAttribute('aria-pressed', 'false'); btn.textContent = '🔊 Listen'; return; }
  const doc = view.querySelector('.wr-doc'), clone = doc.cloneNode(true);
  clone.querySelectorAll('.no-print, .wr-key, .rh-actions, .ddbb-more, .wr-golink').forEach(x => x.remove());
  clone.querySelectorAll('.rh-draft').forEach(x => { const p = document.createElement('p'); p.textContent = 'A RHEMA draft awaits your discernment. It is not read aloud as a word from the Lord until you own it.'; x.replaceWith(p); });
  const live = document.createElement('div'); live.style.cssText = 'position:absolute;left:-9999px;width:600px'; live.className = doc.className; live.appendChild(clone); document.body.appendChild(live);
  const text = clone.innerText.replace(/\s+\n/g, '\n').trim(); live.remove();
  const parts = text.split(/\n+/).filter(Boolean); btn.setAttribute('aria-pressed', 'true'); btn.textContent = '⏹ Stop';
  parts.forEach((t, i) => { const u = new SpeechSynthesisUtterance(t); u.rate = 1; if (i === parts.length - 1) u.onend = () => { btn.setAttribute('aria-pressed', 'false'); btn.textContent = '🔊 Listen'; }; synth.speak(u); });
}
let heldMem = null;
function loadRun() { let r = heldMem; try { r = JSON.parse(localStorage.getItem(RUN_KEY) || 'null') || heldMem; } catch { /* storage off: memory only */ } return r && r.date === todayISO() ? r : null; }
function saveRun(r) { heldMem = r; try { localStorage.setItem(RUN_KEY, JSON.stringify(r)); } catch { /* memory only */ } }
function runId(d) { const p = n => String(n).padStart(2, '0'); return `DDBB-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; }
function wireDDBB(b, held) {
  view.querySelector('.rc-printhead').hidden = true;
  present(view, { modeNames: MODE_NAMES }); // five-division layout; reshapes what was written, never rewrites it
  const urlMode = new URLSearchParams(location.search).get('mode');
  applyMode(MODE_NAMES[urlMode] ? urlMode : (held && MODE_NAMES[held.lastMode]) ? held.lastMode : prefMode());
  view.querySelectorAll('[data-mode-pick]').forEach(x => x.onclick = () => { applyMode(x.dataset.modePick, false); if (held) { held.lastMode = x.dataset.modePick; saveRun(held); } });
  const pm = view.querySelector('[data-act=prefmode]'); if (pm) { pm.value = prefMode(); pm.onchange = () => { setPrefMode(pm.value); applyMode(pm.value); }; }
  const ls = view.querySelector('[data-act=listen]'); if (ls) ls.onclick = () => listen(ls);
  // An alert or link pointing at a section this mode hides opens the Long briefing there.
  view.querySelectorAll('.wr-doc a[href^="#sec-"]').forEach(a => a.onclick = e => { const t = view.querySelector(a.getAttribute('href')); if (t && (a.dataset.golong || !t.offsetParent)) applyMode('long'); if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth' }); } });
  view.querySelector('[data-act=back]').onclick = () => { try { speechSynthesis.cancel(); } catch { /* none */ } renderMenu(); show('menu'); };
  view.querySelector('[data-act=now]').onclick = () => openDDBB('now', null, { fresh: true });
  const rd = view.querySelector('[data-act=redraft]'); if (rd) rd.onclick = () => openDDBB('now', null, { fresh: true });
  const own = view.querySelector('[data-act=own]'); if (own && b && b._rhemaDraft) own.onclick = () => ownRhema(b, own, held);
  const pk = view.querySelector('[data-act=pick]'); if (pk) pk.onchange = () => openDDBB('published', pk.value);
}
async function openDDBB(mode, dateISO, opts = {}) {
  const held = mode === 'now' && !opts.fresh ? loadRun() : null;
  if (held) { // re-read: the same run, word for word
    show('view');
    const picker = published.length ? `<select class="rc-select" data-act="pick" aria-label="Choose a published briefing"><option value="" selected disabled>Published archive…</option>${published.map(r => `<option value="${esc(r.briefing_date)}">${esc(longDate(r.briefing_date))}</option>`).join('')}</select>` : '';
    viewerShell('Divine Daily Bread Briefing', held.sub, held.html, `${picker}<button type="button" class="rc-btn gold" data-act="now">↻ New run</button>`);
    wireDDBB(held.b, held); return;
  }
  show('view'); view.innerHTML = '<div class="rc-note">Writing the Divine Daily Bread Briefing…</div>';
  let b = null, sub, ctx = null;
  await ensureKJV();
  if (mode !== 'now') { b = dateISO ? published.find(r => r.briefing_date === dateISO) : published[0]; if (!b) mode = 'now'; }
  if (mode === 'now') {
    // Report Generator: gathers from the modules at run time. A published briefing is NOT required.
    // Founder-established content for today (if any) takes precedence; LOGOS is otherwise selected and the KJV text retrieved.
    const t = todayISO(), founder = published.find(r => r.briefing_date === t);
    b = { ...(founder || {}), _live: true, briefing_date: t, sections: { ...((founder && founder.sections) || {}) } };
    ctx = await liveContext(t);
    if (b.logos_scripture_ref && b.logos_scripture_text) b._logos = { selected_by: 'founder', source: 'King James Version' };
    else {
      const context = [ctx.projects && ctx.projects.slice(0, 3).map(p => p.title).join('; '), ctx.peace && ctx.peace.watchpoints && ctx.peace.watchpoints[0] && dec(ctx.peace.watchpoints[0].title)].filter(Boolean).join(' | ');
      view.innerHTML = '<div class="rc-note">Retrieving today’s LOGOS from the King James Version…</div>';
      const v = await logosService(b.logos_scripture_ref ? { ref: b.logos_scripture_ref, revelation: !b.logos_revelation } : { context });
      if (v) { b.logos_scripture_ref = v.ref; b.logos_scripture_text = v.text; if (!b.logos_revelation) b.logos_revelation = v.revelation; b._logos = { selected_by: b.logos_scripture_ref && founder && founder.logos_scripture_ref ? 'founder' : v.selected_by, source: v.source, revelation_by: !founder || !founder.logos_revelation ? v.revelation_by : null }; }
    }
    if (!(b.rhema_scripture_ref || b.rhema_scripture_text || b.rhema_revelation) && b.logos_scripture_text) {
      view.innerHTML = '<div class="rc-note">Drafting a RHEMA word from today’s LOGOS for your discernment…</div>';
      try {
        const res = await fetch('/api/gegraptai/rhema', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ logos_ref: b.logos_scripture_ref, logos_text: b.logos_scripture_text, context: [ctx.projects && ctx.projects.slice(0, 3).map(p => p.title).join('; ')].filter(Boolean).join(' | ') }) });
        const j = res.ok ? await res.json() : null; if (j && j.word) b._rhemaDraft = j;
      } catch { /* the report says plainly that no draft could be prepared */ }
    }
    if (!(b.directives && b.confession && (b.bridge_intel || b.personal_intel) && /revelation\s*:/i.test(String(b.world_intel || '')))) {
      view.innerHTML = '<div class="rc-note">Composing today’s Recommendation, Directives and Confession from the modules…</div>';
      b._composeTried = true; b._composed = await composeLive(b, ctx);
    }
    const at = new Date(); b._runId = runId(at); b._runAt = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    sub = `Run ${esc(b._runId)} · generated ${esc(at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }))} from live module records${founder ? ' and today’s Founder-established content' : ''} · held: reads the same every time until ↻ New run`;
  } else {
    await resolveScripture(b);
    sub = `Published archive · ${esc(longDate(b.briefing_date))}`;
  }
  const picker = published.length ? `<select class="rc-select" data-act="pick" aria-label="Choose a published briefing">${mode === 'now' ? '<option value="" selected disabled>Published archive…</option>' : ''}${published.map(r => `<option value="${esc(r.briefing_date)}"${b && r.briefing_date === b.briefing_date && mode !== 'now' ? ' selected' : ''}>${esc(longDate(r.briefing_date))}</option>`).join('')}</select>` : '';
  const head = `<header class="wr-mast"><div class="ddbb-kicker">GEGRAPTAI™ · DIVINE DAILY BREAD BRIEFING</div><h2 class="wr-title">Divine Daily Bread Briefing</h2><div class="wr-date">${esc(longDate(mode === 'now' ? todayISO() : b.briefing_date))}</div>${mode === 'now' && b._runId ? `<div class="wr-runid">Edition ${esc(todayISO())} · Revision ${esc(b._runId)} · generated ${esc(b._runAt)}</div>` : ''}<p class="wr-mission">What do I need to know? What requires my attention? What should I do?</p>${modeBar()}</header>`;
  const body = `<article class="wr-doc">${head}${await writtenDDBB(b, mode, ctx)}<footer class="wr-foot">${mode === 'now' ? 'Generated at run time from the DIMS modules. Scripture is retrieved word-for-word from the King James Version, never written by the system. LOGOS revelations marked DI² are explanations. A RHEMA drafted by DI² is shown as a draft until H. Michael Daniels discerns and owns it.' : 'From the published briefing archive (historical record).'} <span class="wr-key"><span class="tag t-scripture">Scripture</span> <span class="tag t-rhema">Rhema</span> <span class="tag t-intel">Intelligence</span> <span class="tag t-directive">Directive</span></span></footer></article>`;
  viewerShell('Divine Daily Bread Briefing', sub, body, `${picker}<button type="button" class="rc-btn gold" data-act="now">${mode === 'now' ? '↻ New run' : '▶ Generate now'}</button>`);
  let run = null;
  if (mode === 'now') { run = { date: todayISO(), id: b._runId, sub, html: body, b: { logos_scripture_ref: b.logos_scripture_ref, logos_scripture_text: b.logos_scripture_text, logos_revelation: b.logos_revelation, _rhemaDraft: b._rhemaDraft || null } }; saveRun(run); }
  wireDDBB(b, run);
}

// "Own this word" (approved by H. Michael Daniels 2026-12-05): saves the discerned RHEMA into today's
// ddbb_briefings record, creating today's record (with today's LOGOS) if there isn't one yet.
async function ownRhema(b, btn, held) {
  const st = view.querySelector('.rh-status'), D = b._rhemaDraft;
  if (!session) { st.textContent = 'Sign in first, then tap Own this word again.'; signIn(); return; }
  btn.disabled = true; st.textContent = 'Saving…';
  const word = [D.title, D.word].filter(Boolean).join('\n\n'), t = todayISO();
  const rhema = { rhema_scripture_ref: null, rhema_scripture_text: null, rhema_revelation: word }; // title + full word; the grounding verse is today's LOGOS
  try {
    const { data: existing, error: e1 } = await sb.from('ddbb_briefings').select('id').eq('briefing_date', t).limit(1);
    if (e1) throw e1;
    let res;
    if (existing && existing.length) res = await sb.from('ddbb_briefings').update(rhema).eq('id', existing[0].id).select('id');
    else res = await sb.from('ddbb_briefings').insert({ briefing_date: t, status: 'owned', logos_scripture_ref: b.logos_scripture_ref || null, logos_scripture_text: b.logos_scripture_text || null, logos_revelation: b.logos_revelation || null, ...rhema }).select('id');
    if (res.error) throw res.error;
    if (!res.data || !res.data.length) throw new Error('the record was not saved (check that you are signed in)');
    st.textContent = 'Owned ✓'; await loadPublished(); openDDBB('now', null, { fresh: true }); // the RHEMA changed, so a new run is written
  } catch (e) { btn.disabled = false; st.textContent = 'Could not save: ' + (e.message || e); }
}

async function openPeace() {
  show('view'); view.innerHTML = '<div class="rc-note">Running the Peace &amp; Safety summary…</div>';
  const w = await latestPeace(todayISO());
  const bar = w && w.risk_barometer ? `<div class="rc-chips">${Object.entries(w.risk_barometer).filter(([k]) => k !== 'note').map(([k, v]) => `<span class="rc-chip"><b>${esc(k.replace(/_/g, ' '))}</b> ${esc(v)}</span>`).join('')}</div>` : '';
  viewerShell('Peace & Safety Daily Summary', w ? `GRĒGOREŌ™ watch brief · ${esc(longDate(w.brief_date))} · run ${esc(nowStamp())}` : 'No brief found', `<div class="ddbb-doc">${sec('', 'Watch brief', 'intel', bar + peaceHTML(w, 10), '<a class="ddbb-more" href="/gregoreo/">Open GRĒGOREŌ™ →</a>')}</div>`);
}
async function openDesign(d, name) {
  show('view'); view.innerHTML = '<div class="rc-note">Running report…</div>';
  const src = SOURCES[d.source];
  try {
    const out = await runDesign(d), { rows, needsSignIn } = out; d = out.d || normalize(d);
    if (needsSignIn) { viewerShell(name, esc(src.label), `<div class="rc-note">This report reads ${esc(src.label)}, which requires signing in. <button type="button" class="rc-btn" data-act="signin">Sign in</button></div>`); view.querySelector('[data-act=signin]').onclick = signIn; return; }
    viewerShell(name, `${esc(src.label)} · ${rows.length} record${rows.length === 1 ? '' : 's'} · ${esc(MODES[modeOf(d)])} · run ${esc(nowStamp())}`, renderReport(d, rows), '<button type="button" class="rc-btn ghost" data-act="csv">⬇ CSV</button>');
    view.querySelector('[data-act=csv]').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCSV(d, rows)], { type: 'text/csv' })); a.download = name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '_') + '.csv'; a.click(); };
  } catch (e) { viewerShell(name, esc(src.label), `<div class="rc-note">The report could not run: ${esc(e.message)}</div>`); }
}

/* ---------------- Reports menu ---------------- */
function card(r, custom) {
  const src = r.design ? SOURCES[r.design.source] : null;
  const lock = src && src.auth && !session ? '<span class="rc-lock">Sign-in required</span>' : '';
  const actions = r.special === 'ddbb'
    ? `${loadRun() ? `<button type="button" class="rc-btn gold" data-run="${r.id}" data-mode="now">📄 Today’s run (${esc(loadRun().id.slice(-6, -4))}:${esc(loadRun().id.slice(-4, -2))})</button><button type="button" class="rc-btn ghost" data-run="${r.id}" data-mode="fresh">↻ New run</button>` : `<button type="button" class="rc-btn gold" data-run="${r.id}" data-mode="now">▶ Generate now</button>`}<button type="button" class="rc-btn ghost" data-run="${r.id}" data-mode="published">Published archive</button>`
    : `<button type="button" class="rc-btn" data-run="${r.id}">▶ Run</button>${r.design ? `<button type="button" class="rc-btn ghost" data-edit="${r.id}">${custom ? 'Edit' : 'Copy to designer'}</button>` : ''}${custom ? `<button type="button" class="rc-btn ghost danger" data-del="${r.id}">Delete</button>` : ''}`;
  return `<article class="rc-report${r.special === 'ddbb' ? ' featured' : ''}"><div class="rc-icon" aria-hidden="true">${r.icon || '📄'}</div><div class="rc-meta"><h3>${esc(r.name)}</h3><p>${esc(r.blurb || (src ? src.label : ''))}</p><div class="rc-tags">${src ? `<span class="rc-src">${esc(src.label)}</span>` : ''}${lock}</div></div><div class="rc-actions">${actions}</div></article>`;
}
function renderMenu() {
  const custom = loadCustom();
  menu.innerHTML = `<div class="rc-sectionhead"><h3>Reports</h3><span>${BUILTIN.length} standard</span></div>${BUILTIN.map(r => card(r)).join('')}
  <div class="rc-sectionhead"><h3>My custom reports</h3><button type="button" class="rc-btn gold" data-act="new">＋ Design a report</button></div>
  ${custom.length ? custom.map(r => card(r, true)).join('') : '<div class="rc-note">No custom reports yet. Use <b>Design a report</b> to build one — pick the data, the fields, filters and layout, then run and save it.</div>'}`;
  const all = [...BUILTIN, ...custom];
  menu.querySelectorAll('[data-run]').forEach(b => b.onclick = () => {
    const r = all.find(x => x.id === b.dataset.run);
    if (r.special === 'ddbb') b.dataset.mode === 'fresh' ? openDDBB('now', null, { fresh: true }) : openDDBB(b.dataset.mode); else if (r.special === 'peace') openPeace(); else openDesign(r.design, r.name);
  });
  menu.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { const r = all.find(x => x.id === b.dataset.edit); openDesigner(r, !custom.includes(r)); });
  menu.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (!confirm('Delete this custom report?')) return; saveCustom(loadCustom().filter(x => x.id !== b.dataset.del)); renderMenu(); });
  menu.querySelector('[data-act=new]').onclick = () => openDesigner(null);
}

/* ---------------- Report Designer (Access-style) ---------------- */
let editing = null;
function openDesigner(r, asCopy) {
  editing = r && !asCopy ? r.id : null;
  const d = r && r.design ? normalize(r.design) : { source: 'projects', fields: ['project_number', 'title', 'system_rac', 'action_owner'], filters: [], sort: 'system_rac', dir: 'asc', limit: 25, mode: 'narrative' };
  const name = r ? (asCopy ? r.name + ' (copy)' : r.name) : '';
  designer.innerHTML = `<div class="rc-designer">
    <div class="rc-step"><span>1</span><label>Report name<input class="rc-input" id="dzName" value="${esc(name)}" placeholder="e.g. RAC 1–2 projects for this week"></label></div>
    <div class="rc-step"><span>2</span><label>Report on<select class="rc-input" id="dzSource">${Object.entries(SOURCES).map(([k, s]) => `<option value="${k}"${k === d.source ? ' selected' : ''}>${esc(s.label)}${s.auth ? ' — sign-in' : ''}</option>`).join('')}</select></label></div>
    <div class="rc-step"><span>3</span><div class="rc-grow"><div class="rc-lbl">Fields to show <small>(first field is the headline)</small></div><div id="dzFields" class="rc-fieldgrid"></div></div></div>
    <div class="rc-step"><span>4</span><div class="rc-grow"><div class="rc-lbl">Filters</div><div id="dzFilters"></div><button type="button" class="rc-btn ghost" id="dzAddFilter">＋ Add filter</button><label class="rc-check"><input type="checkbox" id="dzOpen"${d.openOnly ? ' checked' : ''}> Open items only (hide completed / closed)</label></div></div>
    <div class="rc-step"><span>5</span><div class="rc-grow rc-row"><label>Sort by<select class="rc-input" id="dzSort"></select></label><label>Order<select class="rc-input" id="dzDir"><option value="asc"${d.dir !== 'desc' ? ' selected' : ''}>Ascending</option><option value="desc"${d.dir === 'desc' ? ' selected' : ''}>Descending</option></select></label><label>Limit<input class="rc-input" id="dzLimit" type="number" min="1" max="500" value="${Number(d.limit) || 25}"></label></div></div>
    <div class="rc-step"><span>6</span><div class="rc-grow"><div class="rc-lbl">Presentation <small>(Narrative is a written report; Tabular is rows and columns; Combined is a written summary with a chart and table)</small></div><div class="rc-layouts">${Object.entries(MODES).map(([k, l]) => `<label class="rc-layout"><input type="radio" name="dzMode" value="${k}"${modeOf(d) === k ? ' checked' : ''}><span>${k === 'narrative' ? '✍ ' : k === 'tabular' ? '▦ ' : '◧ '}${l}</span></label>`).join('')}</div></div></div>
    <div class="rc-designbar"><span id="dzErr" class="rc-err" role="alert"></span><button type="button" class="rc-btn ghost" id="dzCancel">Cancel</button><button type="button" class="rc-btn" id="dzRun">▶ Run</button><button type="button" class="rc-btn gold" id="dzSave">💾 Save report</button></div>
    <p class="rc-fine">Saved reports are kept in this browser for now. Saving them to DIMS for every device needs database approval.</p></div>`;
  const srcSel = $('#dzSource', designer);
  const drawFields = keep => {
    const s = SOURCES[srcSel.value], chosen = keep || [];
    $('#dzFields', designer).innerHTML = Object.entries(s.fields).map(([k, l]) => `<label class="rc-field"><input type="checkbox" value="${k}"${chosen.includes(k) ? ' checked' : ''}> ${esc(l)}</label>`).join('');
    $('#dzSort', designer).innerHTML = '<option value="">(none)</option>' + Object.entries(s.fields).map(([k, l]) => `<option value="${k}"${k === d.sort ? ' selected' : ''}>${esc(l)}</option>`).join('');
    $('#dzFilters', designer).innerHTML = '';
  };
  const addFilter = (f = {}) => {
    const s = SOURCES[srcSel.value], row = document.createElement('div');
    row.className = 'rc-filter';
    row.innerHTML = `<select class="rc-input" data-k="f">${Object.entries(s.fields).map(([k, l]) => `<option value="${k}"${k === f.f ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><select class="rc-input" data-k="op">${Object.entries(OPS).map(([k, l]) => `<option value="${k}"${k === f.op ? ' selected' : ''}>${l}</option>`).join('')}</select><input class="rc-input" data-k="v" value="${esc(f.v ?? '')}" placeholder="value"><button type="button" class="rc-btn ghost danger" aria-label="Remove filter">✕</button>`;
    row.querySelector('button').onclick = () => row.remove();
    $('#dzFilters', designer).appendChild(row);
  };
  drawFields(d.fields); (d.filters || []).forEach(addFilter);
  srcSel.onchange = () => { d.sort = ''; drawFields([]); };
  $('#dzAddFilter', designer).onclick = () => addFilter();
  const read = () => ({
    source: srcSel.value,
    fields: [...designer.querySelectorAll('#dzFields input:checked')].map(i => i.value),
    filters: [...designer.querySelectorAll('.rc-filter')].map(r => ({ f: r.querySelector('[data-k=f]').value, op: r.querySelector('[data-k=op]').value, v: r.querySelector('[data-k=v]').value })),
    openOnly: $('#dzOpen', designer).checked,
    sort: $('#dzSort', designer).value, dir: $('#dzDir', designer).value,
    limit: Number($('#dzLimit', designer).value) || 25,
    mode: (designer.querySelector('input[name=dzMode]:checked') || {}).value || 'narrative'
  });
  const err = $('#dzErr', designer);
  designer.addEventListener('input', () => { err.textContent = ''; });
  const check = (needName) => { const x = read(); if (!x.fields.length) { err.textContent = 'Choose at least one field.'; return null; } if (needName && !$('#dzName', designer).value.trim()) { err.textContent = 'Give the report a name first.'; return null; } return x; };
  $('#dzRun', designer).onclick = () => { const x = check(false); if (x) openDesign(x, $('#dzName', designer).value.trim() || 'Custom report'); };
  $('#dzSave', designer).onclick = () => {
    const x = check(true); if (!x) return;
    const list = loadCustom(), nm = $('#dzName', designer).value.trim(), src = SOURCES[x.source];
    const rec = { id: editing || 'c' + Date.now(), name: nm, icon: '🧩', blurb: `${src.label} · ${x.fields.length} fields · ${MODES[x.mode]}`, design: x };
    const i = list.findIndex(z => z.id === rec.id); if (i >= 0) list[i] = rec; else list.push(rec);
    if (!saveCustom(list)) { err.textContent = 'This browser would not save the report.'; return; }
    renderMenu(); show('menu');
  };
  $('#dzCancel', designer).onclick = () => show('menu');
  show('designer');
}

/* ---------------- Sign-in + start ---------------- */
async function signIn() { await import('/dome-sign-in.js'); const t = setInterval(async () => { if (await getSession()) { clearInterval(t); await start(); } }, 1500); setTimeout(() => clearInterval(t), 300000); }
async function start() {
  await getSession(); await loadPublished();
  const st = $('#rcStatus');
  st.innerHTML = session ? '<span class="rc-ok">● Signed in — all reports available</span>' : '<span class="rc-warn">● Signed out — TETELESTAI™ and DDBB archive reports need sign-in</span> <button type="button" class="rc-btn ghost" id="rcSignIn">Sign in</button>';
  const si = $('#rcSignIn'); if (si) si.onclick = signIn;
  renderMenu();
}
document.querySelectorAll('.rc-tab').forEach(t => t.onclick = () => t.dataset.tab === 'designer' ? openDesigner(null) : show('menu'));
start().then(() => { if (new URLSearchParams(location.search).get('ddbb') === 'today') openDDBB('now'); });
