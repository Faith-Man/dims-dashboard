// GEGRAPTAI™ Report Center (owner correction 2026-12-04, ZK-2026-1203-01).
// The module IS the report center: a Reports menu (DDBB first), a viewer that runs any report,
// and an Access-style Report Designer (pick a source, fields, filters, sort, layout → run → save).
// Reads only. Saved designs live in this browser (localStorage) until database storage is approved.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { present } from './ddbb-present.js?v=20261230a'; // mobile presentation (design only)
import { ruleB } from '/assets/dome-rule-b.js?v=20261220'; // Rule B counting (Dominion1st 2026-12-19, TASK-0378)
import { SHARED_WRITES_ENABLED, guardedWrite } from '/assets/dome-write-guard.js?v=20261220a'; // ruling E2: no shared writes on RAQIA
import { HEADINGS, MSG } from '/assets/rhema-validate.js?v=20261220a'; // A1 v1.2 B4 exact headings, B3.5/B10 exact wording
import { deliveryStatus } from './ddbb-delivery-status.js?v=20270101a';
import { checkShown, readShown } from './ddbb-edition.js?v=20270101a'; // TASK-0011: what is shown = what was saved
import { checkRun } from '/assets/ddbb-integrity.js?v=20261230b'; // TASK-0011: shown run = saved run // TASK-0011: delivery status from evidence, not old notes
// Generate labels (A1 v1.2 B10): on the test branch Generate builds a browser-only preview and writes nothing.
const GEN = SHARED_WRITES_ENABLED
  ? { btn: '▶ Generate now', bar: ' Generate', title: 'Generate now', aria: 'Generate now — write a new run of today’s briefing' }
  : { btn: '▶ Generate test preview', bar: ' Generate preview', title: 'Generate test preview', aria: 'Generate test preview — builds today’s briefing in this browser only; nothing is saved to DIMS' };
const GEN_LABEL = GEN.btn.replace('▶ ', '');
const previewBanner = html => `<div class="rc-preview-banner" role="status" style="margin:0 0 12px;padding:10px 14px;border:2px dashed #d6b75d;border-radius:10px;background:#fff8e6;color:#5a4410;font:700 14px/1.45 Arial,sans-serif">${esc(MSG.previewBanner)}</div>${html}`;

const sb = createClient('https://sdquzhsylqpbhrmqjqgk.supabase.co', 'sb_publishable_volaz6N52Pc4rdh8a4dfEw_MjJ73How');
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dec = s => { const t = document.createElement('textarea'); t.innerHTML = String(s ?? ''); return t.value; };
const day = d => d ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00' : d) : null;
const longDate = d => { const x = day(d); return x ? x.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '—'; };
const shortDate = d => { const x = day(d); return x ? x.toLocaleDateString() : ''; };
// While a saved server edition is written, its own date is "today" (3N1 msg 82, item 4), so it reads the same on any later day.
let AS_OF = null;
const todayISO = () => { if (AS_OF) return AS_OF; const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const nowStamp = () => new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
// Rule B (2026-12-19): a row counts as open only when ruleB(row) === 'open'. Deferred = parked, not open.
const isOpenRow = r => ruleB(r) === 'open';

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
  if (d.openOnly) rows = rows.filter(isOpenRow);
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
  if (has('target_date')) s.push(r.target_date < todayISO() && isOpenRow(r) ? `Its target date passed ${plural(daysPast(r.target_date), 'day')} ago (${esc(shortDate(r.target_date))}), so it needs a decision: finish it, re-date it, or close it.` : `It is due ${esc(longDate(r.target_date))}.`);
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
const aiHeaders = () => ({ 'content-type': 'application/json', ...(session ? { authorization: `Bearer ${session.access_token}` } : {}) });
async function logosService(body) {
  try {
    const res = await fetch('/api/gegraptai/logos', { method: 'POST', headers: aiHeaders(), body: JSON.stringify(body) });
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
  const tag = { scripture: 'Scripture', rhema: 'RHEMA / Exposition', intel: 'Intelligence', directive: 'Directive' }[kind] || '';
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
  window.scrollTo({ top: Math.max(0, $('.rc-wrap').offsetTop - 8), behavior: 'smooth' });
}
function viewerShell(title, sub, body, tools = '', opts = {}) {
  const back = opts.ddbb ? '' : '<button type="button" class="rc-btn ghost" data-act="back">← Back</button>';
  const menuBtn = '<span class="rc-menuwrap"><button type="button" class="rc-btn ghost" data-act="menu" aria-haspopup="true" aria-expanded="false">☰ Briefing menu</button><span class="rc-pop" hidden>' + (opts.ddbb ? `<span class="rc-popset">${prefsSelect()}</span>` : '') + (opts.ddbb && !SHARED_WRITES_ENABLED ? '<button type="button" data-go="srvtest" title="The DIMS server builds today’s briefing now; nothing is saved">🛰 Test server delivery (nothing saved)</button>' : '') + '<button type="button" data-go="designer">🛠 Report Designer</button><button type="button" data-go="reports">📋 Other reports</button>' + (opts.ddbb ? '' : '<button type="button" data-go="ddbb">🍞 Today’s briefing</button>') + '</span></span>';
  view.innerHTML = `<div class="rc-viewbar no-print">${back}${tools}<button type="button" class="rc-btn ghost" data-act="print">🖨 Print</button><span class="rc-spacer"></span>${menuBtn}</div>
  <div class="rc-printhead"><div class="rc-kicker">GEGRAPTAI™ · REPORT</div><h2>${esc(title)}</h2><div class="rc-sub">${sub}</div></div>${body}`;
  const bk = view.querySelector('[data-act=back]'); if (bk) bk.onclick = () => openDDBB('now');
  view.querySelector('[data-act=print]').onclick = () => window.print();
  wireMenu(view);
}
function wireMenu(root) { // the module menu: Report Designer and the other reports live here, not on the page
  const btn = root.querySelector('[data-act=menu]'), pop = root.querySelector('.rc-pop'); if (!btn || !pop) return;
  btn.onclick = () => { pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); };
  pop.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { pop.hidden = true; const g = b.dataset.go; if (g === 'srvtest') serverTestRun(); else if (g === 'designer') openDesigner(null); else if (g === 'reports') { renderMenu(); show('menu'); } else openDDBB('now'); });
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
function part(kind, title, body, extra = '', label = '', num = '', sub = '') {
  if (!body) return '';
  const tag = label || { scripture: 'Scripture', rhema: 'RHEMA / Exposition', intel: 'Intelligence', directive: 'Directive' }[kind] || '';
  return `<section class="wr-part k-${kind || 'plain'}"><div class="wr-parthead">${num ? `<span class="wr-num" style="display:inline-block;font:800 12px Arial,sans-serif;letter-spacing:.08em;color:#17399a;background:#e8efff;border-radius:999px;padding:2px 9px;margin:0 8px 6px 0">${num}</span>` : ''}${tag ? `<span class="tag t-${kind}">${tag}</span>` : ''}<h3>${title}</h3>${sub ? `<p class="wr-sub" style="margin:2px 0 0"><i>${sub}</i></p>` : ''}</div>${body}${extra}</section>`;
}
function wordBlock(label, ref, text, rev) {
  if (!ref && !text && !rev) return '';
  const paras = String(dec(rev || '')).split(/\n\s*\n|\n/).map(x => x.trim()).filter(Boolean);
  const titled = paras.length > 1 && paras[0].length <= 90 && !/[,;]$/.test(paras[0]);
  const revHTML = paras.map((x, i) => i === 0 && titled ? `<p class="rh-title">${esc(x)}</p>` : `<p>${esc(sentence(x))}</p>`).join('');
  return `<p class="wr-label">${label}</p>${(ref || text) ? `<blockquote class="ddbb-verse">${text ? `“${esc(String(text).replace(/^["“]|["”]$/g, ''))}”` : ''}${ref ? `<cite>${esc(ref)}</cite>` : ''}</blockquote>` : ''}${revHTML}`;
}
const recLink = (num, kind) => num ? `/tetelestai/?${(kind || (/^PROJ-|^RB-001$/i.test(num) ? 'project' : 'task'))}=${encodeURIComponent(num)}` : '/tetelestai/';
// One line per item: what it needs from the Founder (Dec 5 review). Read from the record's own state; never invented.
function neededFromYou(x, kind) {
  const rac = Number(x.system_rac) || null, overdue = x.target_date && x.target_date < todayISO();
  const t = kind === 'verify' ? 'Verify the work was actually done, then mark it verified so it closes for good.'
    : overdue ? 'Decide: finish it, give it a new target date, or close it.'
    : x.readiness === 'waiting_for_user' ? 'Your review or approval is what it is waiting on.'
    : x.readiness === 'blocked' ? 'Clear the blocker named in its next step, or reassign it.'
    : rac === 1 ? 'Confirm it is worked today — or lower its rating if Extremely High is not right.'
    : 'Confirm it should move today; nothing else is needed from you unless it stalls.';
  return `<p class="wr-needed"><span class="wr-label">Needed from you</span> ${esc(t)}</p>`;
}
function explainItem(x, kind) {
  const rac = Number(x.system_rac) || null, head = `${kind === 'verify' ? '' : racBadge(x.system_rac)}<a class="wr-reclink" href="${recLink(x.number, x._kind)}"><strong>${esc(dec(x.title))}</strong></a>${x.number ? ` <span class="wr-num">${esc(x.number)}</span>` : ''}`;
  const od = daysOver(x.target_date), meta = kind === 'verify' ? '' : `<p class="ch-meta">${pctBar(x.percent_complete)}${od ? `<span class="ch-over">${plural(od, 'day')} overdue</span>` : ''}</p>`;
  const s = [];
  if (rac) s.push(`It is rated RAC ${rac} — ${RAC_NAME[rac] || ''} risk${x.dea_rank_in_rac ? `, ranked ${ord(x.dea_rank_in_rac)} at that level` : ''}.`);
  if (READY[x.readiness]) s.push(READY[x.readiness]);
  if (x.target_date && x.target_date < todayISO()) s.push(`Its target date passed ${plural(daysPast(x.target_date), 'day')} ago (${shortDate(x.target_date)}), so it needs a decision: finish it, give it a new date, or close it.`);
  else if (x.target_date) s.push(`It is due ${longDate(x.target_date)}.`);
  if (x.percent_complete) s.push(`It is ${x.percent_complete}% complete.`);
  if (x.next_action) s.push(`The recorded next step is: “${esc(String(dec(x.next_action)).replace(/\s+/g, ' ').trim().replace(/[.]$/, ''))}.”`);
  if (kind !== 'verify' && rac) s.push(WHY(rac));
  return `<div class="wr-item ch-row"><p class="wr-itemhead">${head}</p>${meta}${neededFromYou(x, kind)}<p>${s.join(' ')}</p></div>`;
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
function anchorBlock(a) { return `<div class="wr-anchor"><p class="wr-label">Standing definition · ${esc(a.name)} — ${esc(a.def)}</p>${kjvVerse(a.ref)}</div>`; }
const todayBreak = label => `<div class="wr-break" role="separator"><span>${label}</span></div>`;
const sameRef = (a, b) => !!a && !!b && String(a).replace(/\(KJV\)|\s+/gi, '').toLowerCase() === String(b).replace(/\(KJV\)|\s+/gi, '').toLowerCase();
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
function oversightBars(ctx) { // the eight areas on one shared scale: open projects AND tasks (the same items Section 03 counts), RAC 1–2 share marked
  const names = ['Core', 'Teaching Archives', 'Admin/Legal', 'Branding/Design', 'Prophetic Systems', 'Finance (DTS)', 'Media', 'Legacy'], NONE = 'No open project linked';
  const areaOf = p => AREAS.find(([, re]) => re.test(`${p.stream || ''} ${p.title || ''}`))[0];
  const projArea = new Map(ctx.projects.map(p => [p.id, areaOf(p)]));
  const by = Object.fromEntries([...names, NONE].map(n => [n, { p: [], t: [] }]));
  for (const p of ctx.projects) by[areaOf(p)].p.push(p);
  for (const t of ctx.tasks) by[projArea.get(t.project_id) || NONE].t.push(t); // a task sits in its project's area
  const T = riskTotals(ctx);
  const rows = [...names, NONE].filter(n => n !== NONE || by[n].t.length).map(n => { const { p, t } = by[n], all = [...p, ...t], top = p[0] || t[0]; return { label: n, n: all.length, hi: all.filter(isHigh).length, note: top ? `${plural(p.length, 'project')}, ${plural(t.length, 'task')}. Leading: ${esc(dec(top.title))}${RAC(top) ? ` (RAC ${RAC(top)})` : ''}.` : 'No open item on record — unverified, not assumed healthy.' }; });
  const sumN = rows.reduce((a, r) => a + r.n, 0), sumHi = rows.reduce((a, r) => a + r.hi, 0);
  const lead = [...rows].sort((a, c) => c.n - a.n)[0], hiAreas = rows.filter(r => r.hi).map(r => `${r.label} (${r.hi})`);
  return `${hbars(rows, { label: 'Open items by oversight area', noteModes: 'm l', unit: n => n === 1 ? 'open item' : 'open items', scale: `Bars: open projects and tasks per area, on one shared scale, longest first; a task counts in its project's area. The red part is the share at RAC 1–2. Totals: ${sumN} open items, ${sumHi} at RAC 1–2 — the same count as Section 03.` })}<p class="ch-explain">${esc(`Most open work sits in ${lead.label} (${plural(lead.n, 'open item')}). ${hiAreas.length ? `RAC 1–2 items: ${andList(hiAreas)}.` : 'No area carries a RAC 1–2 item.'}`)}</p>${sumN !== T.total || sumHi !== T.by[1] + T.by[2] ? '<p class="ch-note">Count check failed: the area totals do not match Section 03. Report this to Claude.</p>' : ''}`;
}
function oversightExceptions(ctx) {
  if (!ctx.signedIn) return '<p>Oversight exceptions unverified — sign in to read TETELESTAI™.</p>';
  const ex = ctx.projects.filter(isHigh).map(p => [AREAS.find(([, re]) => re.test(`${p.stream || ''} ${p.title || ''}`))[0], p]);
  return ex.length ? `<p>Projects at RAC 1–2: ${ex.slice(0, 6).map(([a, p]) => `<strong>${esc(a)}</strong> — ${esc(dec(p.title))}`).join('; ')}${ex.length > 6 ? `; and ${ex.length - 6} more` : ''}.</p>` : '<p>No oversight area carries a RAC 1–2 exception.</p>';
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
// The newest saved 6:00 AM run: a row, null if there is none, undefined if it could not be read.
async function lastScheduledRun() {
  try { const { data, error } = await sb.from('ddbb_test_runs').select('run_id,run_date,generated_at').eq('trigger', 'scheduled-6am').order('generated_at', { ascending: false }).limit(1); return error ? undefined : (data && data[0]) || null; } catch { return undefined; }
}
// Today's delivery and yesterday's are separate lines, so a pending morning never hides or repeats a missed day.
const deliveryRows = d => [['Scheduled 6:00 AM delivery (test)', d.text, d.kind], ...(d.previous ? [['Scheduled 6:00 AM delivery, yesterday (test)', d.previous.text, d.previous.kind]] : [])];
function heartbeatRows(list, checkedAt = Date.now()) {
  return (list || []).map(h => {
    const iv = String(h.expected_interval || '').match(/(\d+):(\d+):(\d+)/), ms = iv ? ((+iv[1] * 60 + +iv[2]) * 60 + +iv[3]) * 1000 : 0, age = h.last_run_at ? checkedAt - new Date(h.last_run_at).getTime() : Infinity;
    const fresh = ms && age <= ms * 2, okRun = String(h.last_status).toLowerCase() === 'ok';
    return [h.label, h.last_run_at ? `${okRun && fresh ? 'OK' : !fresh ? 'Stale — unverified' : 'Problem: ' + h.last_status} · last run ${new Date(h.last_run_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })} ET` : 'Unverified — never reported', okRun && fresh ? 'ok' : 'bad'];
  });
}
async function statusRows(ctx, b, run) { // DOME System Status: live checks first; anything not re-checked today is marked unverified
  if (ctx._status) return ctx._status;
  const rows = [];
  if (ctx.server) { // a saved server edition: only what its snapshot recorded. Live checks are shown apart from it (showLiveNow).
    rows.push(['KJV Scripture service', b && b.logos_scripture_text ? 'Verified when this edition was built' : 'Unavailable when this edition was built', b && b.logos_scripture_text ? 'ok' : 'bad']);
    rows.push(['DI² composition', `${run.di ? (b._composeReason ? `Partly available — ${b._composeReason}` : 'Available when this edition was built') : `Unavailable when this edition was built — record-based fallbacks used${b && b._composeReason ? `. Reason: ${b._composeReason}` : ''}`}${b && b._composeInfo ? ` · ${b._composeInfo}` : ''}`, run.di && !b._composeReason ? 'ok' : 'bad']);
    rows.push(['TETELESTAI™ records', `Read when this edition was built — ${plural(riskTotals(ctx).projects, 'open project')}, ${plural(riskTotals(ctx).tasks, 'open task')}`, 'ok']);
    rows.push(['GRĒGOREŌ™ world watch', ctx.peace ? `Latest brief ${longDate(ctx.peace.brief_date)}` : 'Unverified — no brief found', ctx.peace ? 'ok' : 'unv']);
    return (ctx._status = rows);
  }
  rows.push(['KJV Scripture service', run.kjv ? 'Verified this run' : 'Unavailable this run', run.kjv ? 'ok' : 'bad']);
  rows.push(['DI² composition', run.di === true ? (b && b._composeReason ? `Partly available this run — ${b._composeReason}` : 'Available this run') + (b && b._composeInfo ? ` · ${b._composeInfo}` : '') : run.di === false ? `Unavailable this run — record-based fallbacks used${b && b._composeReason ? `. Reason: ${b._composeReason}` : ''}${b && b._composeInfo ? ` · ${b._composeInfo}` : ''}` : 'Not needed this run', run.di === false || (b && b._composeReason) ? 'bad' : 'ok']);
  rows.push(['TETELESTAI™ records', ctx.signedIn ? `Read live — ${plural(riskTotals(ctx).projects, 'open project')}, ${plural(riskTotals(ctx).tasks, 'open task')}` : 'Unverified — sign in to read', ctx.signedIn ? 'ok' : 'unv']);
  rows.push(['GRĒGOREŌ™ world watch', ctx.peace ? `Latest brief ${longDate(ctx.peace.brief_date)}` : 'Unverified — no brief found', ctx.peace ? 'ok' : 'unv']);
  // TASK-0011 (3N1 msgs 44/45): on the test site the 6:00 AM delivery is checked from the saved runs every time;
  // the old recorded "delivery blocked" note (Dec 4) is replaced by this evidence, not hidden.
  if (ctx.signedIn && !SHARED_WRITES_ENABLED) {
    const last = await lastScheduledRun();
    ctx.delivery = deliveryStatus(last);
    rows.push(...deliveryRows(ctx.delivery));
  }
  if (ctx.signedIn) {
    try {
      if (!ctx.heartbeat) { const { data } = await sb.from('teaching_sync_heartbeat').select('label,expected_interval,last_run_at,last_status').order('component'); ctx.heartbeat = data || []; ctx.checkedAt = Date.now(); }
      rows.push(...heartbeatRows(ctx.heartbeat, ctx.checkedAt));
    } catch { rows.push(['Teaching sync heartbeat', 'Unverified — could not be read', 'unv']); }
  }
  const last = (b && b.dominion_status && !b._live) ? { r: b } : { r: published.find(r => r.dominion_status && typeof r.dominion_status === 'object' && !Array.isArray(r.dominion_status['DIMS System Status'])) };
  if (last.r && last.r.dominion_status) for (const [k, v] of Object.entries(last.r.dominion_status)) {
    if (k === 'source' || typeof v === 'object') continue;
    if (ctx.delivery && /ddbb.?delivery/i.test(k)) continue; // superseded by the live delivery check above
    const t = dec(String(v)), k2 = /block|fail|error|down/i.test(t) ? 'bad' : /progress|pending|partial/i.test(t) ? 'prog' : 'unv';
    rows.push([k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Ddbb|Dims|Dome|Pr|Di|V\d)\b/g, w => w.toUpperCase()), `${t} — as recorded ${shortDate(last.r.briefing_date)}; not re-checked today`, k2]);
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
  const rec = ctx.server ? null : published.find(r => r.dominion_status && typeof r.dominion_status === 'object' && r.dominion_status.ddbb_delivery); // a saved edition raises no alert from outside its snapshot
  if (ALERT_POLICY.ddbbDelivery && ctx.delivery) { // test site: the alert follows today's evidence
    if (ctx.delivery.state === 'missed') add({ id: 'DDBB-DELIVERY', severity: 'Critical · scheduled DDBB', title: 'Today’s 6:00 AM DDBB delivery was not saved', why: `${ctx.delivery.text}.`, consequence: 'The briefing did not arrive on its own this morning.', action: 'Claude checks the timer and the server log, then runs a test delivery.', owner: 'Claude (Technical Lead)', link: '#sec-10' });
    if (ctx.delivery.previous && ctx.delivery.previous.state === 'missed') add({ id: 'DDBB-DELIVERY-PREV', severity: 'Critical · scheduled DDBB', title: 'Yesterday’s 6:00 AM DDBB delivery was not saved', why: `${ctx.delivery.previous.text}.`, consequence: 'That morning’s briefing did not arrive on its own.', action: 'Claude checks the timer and the server log. Today’s run is reported separately.', owner: 'Claude (Technical Lead)', link: '#sec-10' });
  } else if (ALERT_POLICY.ddbbDelivery && rec && /block|fail/i.test(String(rec.dominion_status.ddbb_delivery))) add({ id: 'DDBB-DELIVERY', severity: 'Critical · scheduled DDBB', title: 'Scheduled 6:00 AM DDBB delivery not running', why: `Recorded as “${dec(String(rec.dominion_status.ddbb_delivery))}”.`, consequence: 'The briefing does not arrive on its own each morning.', action: 'The Founder decides which ChatGPT scheduled-task slot to free.', owner: 'H. Michael Daniels', link: '#sec-10', verified: `as recorded ${shortDate(rec.briefing_date)} (not re-checked today)` });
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
  const T = riskTotals(ctx), top = ctx.signedIn ? ctx.projects.slice(0, 3) : [], D = b && b._rhemaWord;
  const owned = b && (b.rhema_revelation || b.rhema_scripture_text);
  const rhemaStatus = owned ? `Recorded${b.status === 'owned' ? ' (owned under the Dec 5, 2026 practice)' : ''}${String(b.rhema_revelation || '').split('\n')[0].length <= 90 ? `: “${esc(String(b.rhema_revelation || '').split('\n')[0])}”` : ''}` : D ? `Supporting Scripture verified against the King James Version (${esc(D.supporting_ref)})${D.title ? `: “${esc(D.title)}”` : ''}` : 'No RHEMA verified today';
  const lead = ctx.peace && (ctx.peace.watchpoints || [])[0];
  const fi = FOUNDER_INTENT.today || FOUNDER_INTENT.standing;
  const t0 = top[0], nx = t0 && t0.next_action ? String(dec(t0.next_action)).replace(/\s+/g, ' ').trim().replace(/[.]$/, '') : '';
  const intent = fi ? `<p class="wr-intent">${esc(fi)}</p><p class="wr-source">The Founder’s ${FOUNDER_INTENT.today ? 'stated intent for today' : 'standing intent'}.</p>`
    : ctx.signedIn ? `<dl class="wr-intentdl"><dt>Purpose</dt><dd>${b && b.logos_scripture_ref ? `Walk in today’s word (${esc(b.logos_scripture_ref)}) while ` : ''}advancing the work that carries the most risk.</dd><dt>Key objective</dt><dd>${t0 ? `<strong>${esc(dec(t0.title))}</strong> (${esc(t0.number)} · RAC ${esc(t0.system_rac || '?')})${nx ? ` — ${esc(nx)}` : ''}.` : 'No open project is ranked.'}</dd><dt data-modes="m l">Desired end state</dt><dd data-modes="m l">By day’s close: the key objective moved forward${T.awaiting ? `, the ${plural(T.awaiting, 'item')} awaiting verification decided` : ''}${T.overdue ? `, the ${plural(T.overdue, 'overdue task')} resolved` : ''}, and every critical alert answered.</dd></dl><p class="wr-proposed">Proposed interpretation — a recommendation, not a Founder declaration. No Founder-stated or standing intent is recorded for today; this is derived from the current TETELESTAI™ ranking.</p>`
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
  if (b._rhemaWord && b._rhemaWord.title) lines.push(`RHEMA title: ${b._rhemaWord.title}`);
  const w = ctx.peace, world = [b.world_intel, w && dec(w.global_overview), w && (w.watchpoints || []).slice(0, 3).map(x => dec(x.title)).join('; ')].filter(Boolean).join('\n');
  const t0 = performance.now();
  try {
    const res = await fetch('/api/gegraptai/compose', { method: 'POST', headers: aiHeaders(), body: JSON.stringify({ logos_ref: b.logos_scripture_ref, logos_text: b.logos_scripture_text, context: lines.join('\n'), world }) });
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
    sb.from('teachings').select('title,series,published_date,summary').eq('status', 'published').order('published_date', { ascending: false, nullsFirst: false }).order('title', { ascending: true }).limit(2),
    latestPeace(dateISO || t)
  ]);
  ctx.teachings = (teach && teach.data) || []; ctx.peace = peace;
  try { const { data: dr } = await sb.from('teachings').select('title,summary,created_at').eq('status', 'draft').order('created_at', { ascending: false }).limit(1); ctx.draft = (dr || [])[0] || null; } catch { ctx.draft = null; }
  ctx.tcount = await teachingCounts();
  if (session) {
    const [{ data: projects }, { data: tasks }] = await Promise.all([
      sb.from('projects').select('id,project_number,title,stream,status,verification_status,action_owner,system_rac,dea_rank_in_rac,readiness,next_action,percent_complete,target_date').order('system_rac', { ascending: true, nullsFirst: false }).order('dea_rank_in_rac', { ascending: true, nullsFirst: false }).order('project_number', { ascending: true }).limit(120),
      sb.from('tasks').select('task_number,project_id,title,status,action_owner,system_rac,dea_rank_in_rac,readiness,verification_status,target_date,completed_date,next_action,percent_complete').order('system_rac', { ascending: true, nullsFirst: false }).order('dea_rank_in_rac', { ascending: true, nullsFirst: false }).order('task_number', { ascending: true }).limit(500)
    ]);
    // Rule B (Dominion1st 2026-12-19): status + verification_status read together; deferred is parked, not open.
    ctx.projects = (projects || []).filter(isOpenRow).map(p => ({ ...p, number: p.project_number, _kind: 'project' }));
    ctx.tasks = (tasks || []).filter(isOpenRow).map(x => ({ ...x, number: x.task_number, _kind: 'task' }));
    ctx.awaiting = (tasks || []).filter(x => ruleB(x) === 'waiting').map(x => ({ ...x, number: x.task_number }));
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
  const items = [...ctx.projects.slice(0, 3), ...ctx.tasks.filter(x => x.readiness === 'ready' || RAC(x) === 1 || (x.readiness === 'waiting_for_user' && (RAC(x) || 9) <= 2)).slice(0, 2)].sort((a, c) => (RAC(a) || 9) - (RAC(c) || 9) || (Number(a.dea_rank_in_rac) || 99) - (Number(c.dea_rank_in_rac) || 99)); // most severe first
  if (!items.length) return '<p>No open work is currently ranked for attention.</p>';
  const rest = ctx.projects.slice(3, 8).map(x => `<strong>${esc(dec(x.title))}</strong>`);
  const lvl = x => { const r = Number(x.system_rac) || 9; return r <= 2 ? 's m l' : r === 3 ? 'm l' : 'l'; };
  const imm = items.filter(x => (Number(x.system_rac) || 9) <= 2).length;
  return `${V('m l', '<p>These are the items TETELESTAI™ ranks highest by risk and readiness. Each one is described with what it is, why it matters, and the next step on record.</p>')}<p class="ch-scale">Most severe first. The colored badge is the risk level (RAC); the bar is how much of the work is done.</p>${V('s', `<p>${imm ? `Immediate — ${plural(imm, 'item')} at RAC 1–2:` : 'No item at RAC 1–2 requires immediate action.'}</p>`)}${items.map(x => V(lvl(x), explainItem(x))).join('')}${rest.length ? V('l', `<p class="wr-also">Also open, in order of priority: ${andList(rest)}.</p>`) : ''}`;
}
function waiting(ctx) {
  if (!ctx.signedIn || !ctx.awaiting.length) return '';
  const a = ctx.awaiting, shown = a.slice(0, 3);
  return `<p>${plural(a.length, 'item was', 'items were')} reported complete and ${a.length === 1 ? 'is' : 'are'} waiting for you to confirm the work was actually done. Verifying closes ${a.length === 1 ? 'it' : 'them'} permanently and clears ${a.length === 1 ? 'it' : 'them'} from every list.</p><div data-modes="m l">${shown.map(x => `<div class="wr-item"><p class="wr-itemhead"><a class="wr-reclink" href="${recLink(x.number, 'task')}"><strong>${esc(dec(x.title))}</strong></a> <span class="wr-num">${esc(x.number)}</span></p>${neededFromYou(x, 'verify')}<p>${x.completed_date ? `Reported complete on ${esc(longDate(x.completed_date))}. ` : ''}${x.next_action ? `What to check: “${esc(String(dec(x.next_action)).replace(/\s+/g, ' ').trim().replace(/[.]$/, ''))}.”` : 'Open it in TETELESTAI™ to review the evidence.'}</p></div>`).join('')}${a.length > 3 ? `<p class="wr-also">${plural(a.length - 3, 'more item is', 'more items are')} waiting in the Awaiting Verification report.</p>` : ''}</div>`;
}
function worldWatch(w) {
  if (!w) return '';
  // The SHAMAR "AI synthesis unavailable" note is a system failure, not intelligence: it is reported under DOME System Status.
  const ov = String(dec(w.global_overview || '')).trim().replace(/\s*Automated AI synthesis was unavailable,?\s*so this source-grounded watch brief lists observed headlines without adding unverified conclusions\.?/i, '').trim();
  const att = `From GRĒGOREŌ™’s Peace &amp; Safety brief${w.brief_date ? ` of ${esc(longDate(w.brief_date))}` : ''}: `;
  const pts = w.watchpoints || [];
  return `${ov ? V('m l', `<p>${att}${esc(sentence(ov))}</p>`) : ''}${watchIndicators(w)}${pts.length ? `<p class="ch-scale">Status as rated in the GRĒGOREŌ™ brief${w.brief_date ? ` of ${esc(longDate(w.brief_date))}` : ''}. Intelligence is qualitative, so concerns carry a status, not a percentage.</p>` : ''}${w.scripture_anchor ? V('m l', `<p class="ddbb-anchor">${esc(dec(w.scripture_anchor))}</p>`) : ''}`;
}
const shamarNoAI = w => !!w && /automated ai synthesis was unavailable/i.test(String(dec(w.global_overview || '')));


/* ---------------- GEGRAPTAI™ chart components (Dec 7 spec: see the condition · understand the meaning · know the direction) ----------------
   One set of reusable pieces for every section. Every number is printed on the chart; every chart carries its meaning in words
   beside it and a text equivalent for screen readers and Listen. No hover, no animation, no horizontal scrolling. */
const TONE = { red: '#B42318', amber: '#B54708', gold: '#D4AF37', blue: '#2E5BBA', green: '#236E53', gray: '#98A2B3', navy: '#101C59', purple: '#7045A6' };
const RAC_TONE = { 1: 'red', 2: 'amber', 3: 'gold', 4: 'blue', 5: 'green' };
function kpiCards(cards) { // [{ n, label, meaning, tone }]
  return `<div class="ch-kpis" role="list">${cards.map(c => `<div class="ch-kpi ch-t-${c.tone || 'navy'}" role="listitem"><b>${esc(String(c.n))}</b><span class="ch-kpi-l">${esc(c.label)}</span><span class="ch-kpi-m">${esc(c.meaning)}</span></div>`).join('')}</div>`;
}
function racBadge(r) { const n = RAC({ system_rac: r }); return n ? `<span class="ch-badge ch-t-${RAC_TONE[n]}">RAC ${n} · ${RAC_NAME[n]}</span>` : '<span class="ch-badge ch-t-gray">Unscored</span>'; }
function pctBar(pct) { // a real measurement: how much of the item is done
  const v = Number(pct); if (!Number.isFinite(v) || pct === null || pct === '') return '<span class="ch-pct ch-pct-none">% complete not recorded</span>';
  const w = Math.max(0, Math.min(100, Math.round(v)));
  return `<span class="ch-pct" role="img" aria-label="${w}% complete"><span class="ch-pct-track"><span class="ch-pct-fill" style="width:${w}%"></span></span><span class="ch-pct-n">${w}% complete</span></span>`;
}
const daysOver = d => d && d < todayISO() ? Math.round((day(todayISO()) - day(d)) / 864e5) : 0;
function hbars(rows, opts = {}) { // [{ label, n, sub, hi, note, href }] — one shared scale; longest first unless an order is given
  const list = opts.keepOrder ? rows : [...rows].sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...list.map(r => r.n));
  return `<div class="ch-bars" role="list" aria-label="${esc(opts.label || 'Bar chart')}">${list.map(r => { const w = Math.round(r.n / max * 100), hw = r.hi ? Math.round(r.hi / max * 100) : 0;
    return `<div class="ch-bar" role="listitem"><div class="ch-bar-top"><span class="ch-bar-l">${r.href ? `<a href="${r.href}">${esc(r.label)}</a>` : esc(r.label)}</span><span class="ch-bar-n">${esc(String(r.n))}${opts.unit ? ` ${esc(opts.unit(r.n))}` : ''}${r.hi ? ` · <span class="ch-hi">${r.hi} at RAC 1–2</span>` : ''}</span></div><span class="ch-bar-track" aria-hidden="true"><span class="ch-bar-fill" style="width:${w}%"></span>${hw ? `<span class="ch-bar-hi" style="width:${hw}%"></span>` : ''}</span>${r.note ? `<p class="ch-bar-note" data-modes="${opts.noteModes || 's m l'}">${r.note}</p>` : ''}</div>`; }).join('')}</div>${opts.scale ? `<p class="ch-scale">${esc(opts.scale)}</p>` : ''}`;
}
function stackBar(segs, label) { // one bar split into labeled counts (e.g. watch levels)
  const segsF = segs.filter(x => x[1] > 0), total = segsF.reduce((a, x) => a + x[1], 0); if (!total) return '';
  return `<div class="ch-stack" role="img" aria-label="${esc(label + ': ' + segsF.map(([l, n]) => `${l} ${n}`).join(', '))}"><span class="ch-stack-track">${segsF.map(([l, n, t]) => `<span class="ch-stack-seg ch-bg-${t}" style="flex:${n}">${n}</span>`).join('')}</span><span class="ch-stack-key">${segsF.map(([l, n, t]) => `<span><i class="ch-bg-${t}"></i>${esc(l)} <b>${n}</b></span>`).join('')}</span></div>`;
}
// Teaching pipeline, in two designs for the Founder to choose between (pipeline left to right · circle). Same counts in both.
function teachingStages(c) {
  return [['Draft', c.draft, 'gray'], ['Approved', c.approved, 'gold'], ['Active · in progress', c.activeProgress, 'blue'], ['Active · publishing', c.activePublishing, 'purple'], ['Published', c.published, 'green']];
}
function pipelineLine(stages) {
  return `<div class="ch-pipe" role="list" aria-label="Teaching pipeline: ${esc(stages.map(([l, n]) => `${l} ${n}`).join(', '))}">${stages.map(([l, n, t], i) => `<div class="ch-pipe-step ch-t-${t}" role="listitem"><b>${n}</b><span>${esc(l)}</span></div>${i < stages.length - 1 ? '<span class="ch-pipe-arrow" aria-hidden="true">›</span>' : ''}`).join('')}</div>`;
}
function pipelineCircle(stages, total) { // a workflow ring: equal segments (not a pie), each labeled with its count
  const n = stages.length, R = 70, C = 2 * Math.PI * R, gap = 6, seg = C / n - gap;
  const arcs = stages.map(([, , t], i) => `<circle r="${R}" cx="100" cy="100" fill="none" stroke="${TONE[t]}" stroke-width="22" stroke-dasharray="${seg} ${C - seg}" transform="rotate(${-90 + i * 360 / n + (gap / C) * 180} 100 100)"/>`).join('');
  const labels = stages.map(([l, c, t], i) => { const a = (-90 + (i + 0.5) * 360 / n) * Math.PI / 180, x = 100 + R * Math.cos(a), y = 100 + R * Math.sin(a); return `<text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}" text-anchor="middle" class="ch-ring-n">${c}</text>`; }).join('');
  return `<figure class="ch-ring"><svg viewBox="0 0 200 200" role="img" aria-label="Teaching pipeline: ${esc(stages.map(([l, c]) => `${l} ${c}`).join(', '))}">${arcs}${labels}<text x="100" y="96" text-anchor="middle" class="d1">${total}</text><text x="100" y="114" text-anchor="middle" class="d2">in the pipeline</text></svg><figcaption>${stages.map(([l, c, t], i) => `<span><i style="background:${TONE[t]}"></i>${i + 1}. ${esc(l)} <b>${c}</b></span>`).join('')}<span class="ch-note">Read clockwise from the top. Segments are stages, not shares.</span></figcaption></figure>`;
}
function teachingPipeline(c) {
  if (!c) return '<p class="ch-none">The teaching pipeline was not recorded with this edition.</p>';
  const st = teachingStages(c), total = st.reduce((a, x) => a + x[1], 0);
  return `<p class="wr-label">Teaching pipeline · ${total} teachings</p><div class="dv-pipe-line">${pipelineLine(st)}</div><div class="dv-pipe-circle">${pipelineCircle(st, total)}</div><p class="ch-explain" data-modes="m l">${esc(`Draft ${c.draft} and approved ${c.approved} are still being prepared. Of the ${c.activeProgress + c.activePublishing} active teachings, ${c.activePublishing} are in the YARATHĒKĒ™ library (publishing) and ${c.activeProgress} ${c.activeProgress === 1 ? 'is' : 'are'} not yet in it (in progress). ${c.published} are formally published.`)}</p>${V('l', `<p class="wr-source">Counted from the YARATHĒKĒ™ teaching records: “publishing” means an active teaching already in the library; “in progress” means active but not yet added to it. Archived (${c.archived}) and institutionalized (${c.institutionalized}) teachings are left out until the Founder rules on them.</p>`)}`;
}
// World Intelligence status conventions (spec): Immediate attention · Elevated concern · Monitoring · Not assessed.
const WATCH = p => /critical/i.test(p || '') ? ['Immediate attention', 'red'] : /high/i.test(p || '') ? ['Elevated concern', 'amber'] : /medium|low|moderate/i.test(p || '') ? ['Monitoring', 'blue'] : ['Not assessed', 'gray'];
function watchIndicators(w) {
  const pts = (w && w.watchpoints) || []; if (!pts.length) return '';
  const lv = ['Immediate attention', 'Elevated concern', 'Monitoring', 'Not assessed'].map(l => [l, pts.filter(x => WATCH(x.priority)[0] === l).length, { 'Immediate attention': 'red', 'Elevated concern': 'amber', Monitoring: 'blue', 'Not assessed': 'gray' }[l]]);
  return `<p class="wr-label">Watch concerns · ${pts.length}</p>${stackBar(lv, 'Watch level')}<div class="ch-watch" role="list">${pts.map(x => { const [l, t] = WATCH(x.priority); return `<div class="ch-watch-row" role="listitem"><span class="ch-badge ch-t-${t}">${esc(l)}</span><p class="ch-watch-t">${esc(dec(x.title))}</p>${x.description ? V('l', `<p class="ch-bar-note">${esc(sentence(dec(x.description).replace(/\s+/g, ' ').trim()))}</p>`) : ''}</div>`; }).join('')}</div>`;
}

/* ---------------- Dec 5 review (Founder + Nikao): archive integrity, written status, charts ---------------- */
// A published edition is a record: it is shown from what was stored with it, never recomputed from today's data.
// Teaching pipeline counts (Founder, Dec 7): "active" is split into publishing (already in the YARATHĒKĒ™ library) and
// in progress (not yet in it). Archived and institutionalized are counted but kept out of the pipeline for now.
async function teachingCounts() {
  try {
    const { data, error } = await sb.from('teachings').select('status,library_added_at').limit(2000); if (error || !data) return null;
    const c = { draft: 0, approved: 0, activeProgress: 0, activePublishing: 0, published: 0, archived: 0, institutionalized: 0 };
    for (const t of data) { const st = String(t.status || '').toLowerCase(); if (st === 'active') t.library_added_at ? c.activePublishing++ : c.activeProgress++; else if (st in c) c[st]++; }
    return c;
  } catch { return null; }
}
async function archiveContext(dateISO) {
  const [teach, draft, peace] = await Promise.all([
    sb.from('teachings').select('title,series,published_date,summary').eq('status', 'published').lte('published_date', dateISO).order('published_date', { ascending: false, nullsFirst: false }).limit(1),
    sb.from('teachings').select('title,summary,created_at').eq('status', 'draft').lte('created_at', dateISO + 'T23:59:59').order('created_at', { ascending: false }).limit(1),
    latestPeace(dateISO)
  ]);
  return { signedIn: false, archived: true, stamp: longDate(dateISO), teachings: (teach && teach.data) || [], draft: ((draft && draft.data) || [])[0] || null, peace };
}
const TT = v => Array.isArray(v) ? v : (() => { try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } })();
function briefKPIs(T) { // the principal numerical overview: every other section reads these same figures
  if (!T) return '';
  const hi = T.by[1] + T.by[2];
  return kpiCards([
    { n: T.projects, label: 'Open projects', meaning: 'Projects still open in TETELESTAI™.', tone: 'navy' },
    { n: T.tasks, label: 'Open tasks', meaning: 'Tasks still open.', tone: 'blue' },
    { n: T.overdue, label: 'Overdue', meaning: T.overdue ? 'Open tasks past their target date — each needs finish, re-date or close.' : 'No open task is past its target date.', tone: T.overdue ? 'red' : 'green' },
    { n: hi, label: 'RAC 1–2', meaning: hi ? 'Rated Extremely High or High risk — they set the order of the day.' : 'Nothing at the two highest risk levels.', tone: hi ? 'amber' : 'green' }
  ]);
}
function recordedKPIs(b) { // a published edition shows only what it recorded
  const tt = TT(b.top_tasks), rows = recordedRows(b.dominion_status), ok = rows.filter(r => r[2] === 'ok').length, bad = rows.filter(r => r[2] === 'bad').length, unv = rows.filter(r => r[2] === 'unv').length;
  if (!tt.length && !rows.length) return '';
  return kpiCards([
    { n: tt.length, label: 'Priority items', meaning: 'Priority items recorded in this edition.', tone: 'navy' },
    { n: tt.filter(x => /high/i.test(x.priority || '')).length, label: 'High priority', meaning: 'Recorded as high priority that day.', tone: 'amber' },
    { n: rows.length ? `${ok}/${rows.length}` : '—', label: 'Checks healthy', meaning: 'System checks recorded as healthy.', tone: 'green' },
    { n: bad + unv, label: 'Blocked or unverified', meaning: 'Checks that were blocked or could not be confirmed.', tone: bad ? 'red' : 'gold' }
  ]);
}
const insights = html => html ? `<div class="ch-insights"><p class="ch-ins-h">Key Insights</p>${html}</div>` : '';
function recordedBrief(b) {
  const tt = TT(b.top_tasks), ds = b.dominion_status && typeof b.dominion_status === 'object' ? b.dominion_status : {};
  const rows = recordedRows(ds), ok = rows.filter(r => r[2] === 'ok').length, bad = rows.filter(r => r[2] === 'bad').length, unv = rows.filter(r => r[2] === 'unv').length, prog = rows.filter(r => r[2] === 'prog').length; // same categories as the cards and charts
  const p = [`This is the published edition of ${esc(longDate(b.briefing_date))}, shown exactly as it was recorded.`];
  if (tt.length) p.push(`It recorded ${plural(tt.length, 'priority item')}${tt.filter(x => /high/i.test(x.priority || '')).length ? `, ${tt.filter(x => /high/i.test(x.priority || '')).length} of them high priority` : ''}; the most pressing was <strong>${esc(dec(tt[0].title))}</strong>.`);
  if (rows.length) p.push(`System status that day: ${ok} of ${plural(rows.length, 'check')} healthy${bad ? `, ${bad} blocked` : ''}${unv ? `, ${unv} not verified` : ''}${prog ? `, ${prog} in progress` : ''}.`);
  p.push('Figures that are computed when the briefing runs — open counts and risk totals — were not stored with this edition, so they are not shown here rather than being recomputed from today’s records.');
  return p.map(x => `<p>${x}</p>`).join('');
}
function recordedNeed(x) {
  const st = String(x.status || '').toLowerCase(), hi = /high/i.test(x.priority || '');
  const t = /progress/.test(st) ? 'Nothing is needed from you unless it has stalled; check its progress on the record.'
    : hi ? 'Decide whether it starts now, and who carries it.' : 'No action is needed from you today.';
  return `<p class="wr-needed"><span class="wr-label">Needed from you</span> ${esc(t)}</p>`;
}
function recordedAttention(b) {
  const tt = TT(b.top_tasks); if (!tt.length) return prose(b.top_tasks);
  return tt.map((x, i) => `<div class="wr-item"${i >= 5 ? ' data-modes="m l"' : ''}><p class="wr-itemhead"><a class="wr-reclink" href="${recLink(x.code)}"><strong>${esc(dec(x.title))}</strong></a>${x.code ? ` <span class="wr-num">${esc(x.code)}</span>` : ''}</p>${recordedNeed(x)}<p>${esc(sentence([x.status && `Status: ${x.status}`, x.priority && `${x.priority} priority`, x.stream && `${x.stream} stream`].filter(Boolean).join(' · ')))}</p></div>`).join('');
}
function recordedOversight(b) {
  const tt = TT(b.top_tasks); if (!tt.length) return '<p>No oversight items were recorded with this edition.</p>';
  const by = {}; tt.forEach(x => { const k = x.stream || 'Unassigned'; (by[k] = by[k] || []).push(x); });
  const streams = Object.entries(by).sort((a, c) => c[1].length - a[1].length);
  const bars = hbars(streams.map(([k, v]) => ({ label: k, n: v.length, note: v.map(x => `<a href="${recLink(x.code)}">${esc(dec(x.title))}</a>${x.status ? ` (${esc(String(x.status).toLowerCase())})` : ''}`).join('; ') + '.' })), { label: 'Recorded priority items by stream', unit: n => n === 1 ? 'item' : 'items', scale: 'Bars: priority items recorded that day, per stream, longest first.' });
  return `<p>This edition recorded ${plural(tt.length, 'priority item')} across ${plural(streams.length, 'stream')}.</p>${bars}`;
}
// Status rows from a published record's dominion_status: [name, status, ok|bad|unv|prog]
function recordedRows(ds) {
  if (!ds || typeof ds !== 'object') return [];
  const list = Array.isArray(ds['DIMS System Status']) ? ds['DIMS System Status'].map(x => [x.title, x.status]) : Object.entries(ds).filter(([k, v]) => k !== 'source' && typeof v !== 'object').map(([k, v]) => [k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Ddbb|Dims|Dome|Pr|Di|V\d)\b/g, w => w.toUpperCase()), String(v)]);
  return list.map(([n, v]) => { const t = dec(String(v || '')); return [dec(String(n || '')), t, /block|fail|error|down/i.test(t) ? 'bad' : /unverified|outstanding|not yet|unknown|missing|stale/i.test(t) ? 'unv' : /progress|pending|partial/i.test(t) ? 'prog' : 'ok']; });
}
// What a problem means and what to do — so a status word is never left on its own.
const EXPLAIN = [
  [/scheduled 6:00 AM delivery/i, 'The DIMS server saves the briefing at 6:00 AM Eastern each day on the test site; this line is checked from the saved runs every time the briefing opens.', 'Nothing to do when it says Delivered. If it says no run was saved, Claude checks the timer and server log and runs a test delivery.'],
  [/ddbb.?delivery/i, 'The briefing is not sent on its own at 6:00 AM; it appears only when someone opens it.', 'Decide where the 6:00 AM delivery runs (see About GEGRAPTAI™); Claude then switches it on and confirms the first send.'],
  [/backup/i, 'No independent check has confirmed that the latest backup can actually be restored.', 'Run the RB-001 restore check and record the result.'],
  [/DI² composition/i, 'DI² could not write the Revelations, recommendation and today’s directives, so record-based text was used.', 'Claude checks the Workers AI logs; a new run retries.'],
  [/Revelation/i, 'A Revelation was not written for one or more intelligence parts, so none is shown rather than one being made up.', 'Start a new run once DI² is available.'],
  [/KJV/i, 'Verse text could not be retrieved, so Scripture may be missing.', 'Start a new run; Claude checks the KJV service if it persists.'],
  [/AI summary/i, 'SHAMAR collected the headlines, but its AI summary step did not run, so World Intelligence lists headlines without SHAMAR’s analysis.', 'Claude checks SHAMAR’s summary step.'],
  [/gr[eē]gore|watch/i, 'The world-watch brief is old or missing.', 'Check SHAMAR’s collection job.'],
  [/raqia|integration|sign-?off/i, 'The work is built but not yet signed off.', 'Review it and give your sign-off, or list what is still needed.'],
  [/pr\b|pull request|in progress/i, 'The change is still being worked on.', 'No action unless it stalls.'],
  [/./, 'Its status could not be confirmed when the briefing was written.', 'Re-check it and record the result.']
];
function statusWritten(rows, note = '') {
  if (!rows.length) return '<p>No system status was recorded.</p>';
  const ok = rows.filter(r => r[2] === 'ok'), bad = rows.filter(r => r[2] === 'bad'), unv = rows.filter(r => r[2] === 'unv'), prog = rows.filter(r => r[2] === 'prog');
  const head = `<p>${plural(ok.length, 'check')} healthy${bad.length ? `, ${bad.length} blocked` : ''}${unv.length ? `, ${unv.length} not verified` : ''}${prog.length ? `, ${prog.length} in progress` : ''}.${note}</p>`;
  const chart = donut([['Healthy', ok.length, '#236E53'], ['Blocked', bad.length, '#B42318'], ['Not verified', unv.length, '#98A2B3'], ['In progress', prog.length, '#B54708']], `${ok.length}/${rows.length}`, 'healthy', `${plural(rows.length, 'check')}`);
  const item = r => { const [, mean, act] = EXPLAIN.find(([re]) => re.test(`${r[0]} ${r[1]}`)); return `<div class="wr-item wr-st-${r[2]}"><p class="wr-itemhead"><strong>${esc(r[0])}</strong> — ${esc(r[1])}</p>${V('m l', `<p><em>What it means:</em> ${esc(mean)} <em>Action:</em> ${esc(act)}</p>`)}</div>`; };
  return head + chart + bad.map(item).join('') + V('m l', [...unv, ...prog].map(item).join('')) + V('l', ok.length ? `<p class="wr-also">Healthy: ${esc(andList(ok.map(r => r[0])))}.</p>` : '');
}
// A circular diagram (donut) with a written legend — read by screen readers through its label.
function donut(segs, center, sub, what) {
  segs = segs.filter(x => x[1] > 0); const total = segs.reduce((a, x) => a + x[1], 0); if (!total) return '';
  let a = -90; const R = 42, C = 2 * Math.PI * R;
  const arcs = segs.map(([, n, c]) => { const len = n / total * C, o = `<circle r="${R}" cx="60" cy="60" fill="none" stroke="${c}" stroke-width="18" stroke-dasharray="${len} ${C - len}" transform="rotate(${a} 60 60)"/>`; a += n / total * 360; return o; }).join('');
  const label = `${what || `${total} ${sub}`}: ${segs.map(([l, n]) => `${l.replace(/ · /g, ', ')}, ${n}`).join('; ')}.`; // the spoken label carries every number exactly as the legend shows it
  return `<figure class="wr-donut"><svg viewBox="0 0 120 120" role="img" aria-label="${esc(label)}">${arcs}<text x="60" y="58" text-anchor="middle" class="d1">${esc(center)}</text><text x="60" y="74" text-anchor="middle" class="d2">${esc(sub)}</text></svg><figcaption>${segs.map(([l, n, c]) => `<span><i style="background:${c}"></i>${esc(l)} <b>${n}</b></span>`).join('')}</figcaption></figure>`;
}
const RAC_MEANS = { 1: 'act on it today', 2: 'high risk — it sets the order of the day', 3: 'serious — schedule it', 4: 'medium — routine progress', 5: 'low — when capacity allows' };
function racKey(T) {
  if (!T) return '';
  return `<ul class="ch-key">${[1, 2, 3, 4, 5].map(n => `<li><span class="ch-badge ch-t-${RAC_TONE[n]}">RAC ${n} · ${RAC_NAME[n]}</span> <b>${T.by[n]}</b> — ${esc(RAC_MEANS[n])}.</li>`).join('')}<li><span class="ch-badge ch-t-gray">Not yet scored</span> <b>${T.unscored}</b> — no RAC yet; never counted as zero risk. Score it so it is prioritized.</li></ul>`;
}
function checkKey(rows) { // published editions: every recorded check, its result, and what that result means
  return `<ul class="ch-key">${rows.map(r => { const e = EXPLAIN.find(([re]) => re.test(`${r[0]} ${r[1]}`)); const tag = { ok: ['Healthy', 'green'], bad: ['Blocked', 'red'], unv: ['Not verified', 'gray'], prog: ['In progress', 'amber'] }[r[2]]; return `<li><span class="ch-badge ch-t-${tag[1]}">${tag[0]}</span> <b>${esc(r[0])}</b> — ${esc(r[1])}${r[2] !== 'ok' ? `. <em>What it means:</em> ${esc(e[1])}` : '.'}</li>`; }).join('')}</ul>`;
}
function racDonut(T) {
  if (!T) return '';
  return donut([['RAC 1 · Extremely High', T.by[1], '#B42318'], ['RAC 2 · High', T.by[2], '#ef6c00'], ['RAC 3 · Serious', T.by[3], '#D4AF37'], ['RAC 4 · Medium', T.by[4], '#5b8def'], ['RAC 5 · Low', T.by[5], '#236E53'], ['Not yet scored', T.unscored, '#98a2b3']], String(T.total), 'open items', `${T.total} open items by risk level`);
}
function recordedAssessment(b) {
  const rows = recordedRows(b.dominion_status), tt = TT(b.top_tasks);
  const bad = rows.filter(r => r[2] === 'bad'), unv = rows.filter(r => r[2] === 'unv');
  const p = [`On ${longDate(b.briefing_date)} governance rested on ${plural(tt.length, 'recorded priority item')}${tt.length ? `, led by ${dec(tt[0].title)}` : ''}.`];
  if (bad.length || unv.length) p.push(`Oversight gaps that day: ${andList([...bad, ...unv].map(r => `${r[0]} (${r[1].split(';').pop().trim().toLowerCase()})`))}. Each needs an owner and a date so the record stays honest.`);
  else p.push('No oversight gap was recorded that day.');
  return donut([['Healthy', rows.filter(r => r[2] === 'ok').length, '#236E53'], ['Blocked', bad.length, '#B42318'], ['Not verified', unv.length, '#98A2B3'], ['In progress', rows.filter(r => r[2] === 'prog').length, '#B54708']], String(rows.length), 'checks', `${plural(rows.length, 'check')}`) + `<p class="wr-label">The ${plural(rows.length, 'recorded check')}</p>` + checkKey(rows) + `<p class="wr-label">Executive assessment</p>` + p.map(x => `<p>${esc(x)}</p>`).join('');
}
// Day-specific directives drawn from what the briefing found (alerts, overdue work, blocked delivery).
function findingDirectives({ alerts = [], rows = [], overdue = 0, awaiting = 0 }) {
  const d = [], seen = new Set();
  for (const x of alerts.filter(x => /RAC 1/.test(x.severity))) d.push(`Act today on ${x.title} (${x.id}) — it is rated Extremely High.`);
  for (const r of rows.filter(r => r[2] === 'bad' || r[2] === 'unv')) { const e = EXPLAIN.find(([re]) => re.test(`${r[0]} ${r[1]}`)); if (e === EXPLAIN[EXPLAIN.length - 1] || /no action/i.test(e[2]) || seen.has(e[2])) continue; seen.add(e[2]); d.push(`${r[0]}: ${e[2]}`); }
  if (overdue) d.push(`Decide on the ${plural(overdue, 'overdue task')} — finish, re-date, or close.`);
  if (awaiting) d.push(`Verify the ${plural(awaiting, 'item')} reported complete so they close for good.`);
  return d;
}
// 06: housekeeping goes to a status note; a recommendation names its owner and action.
function intelProse(v) {
  const paras = String(dec(v || '')).split(/\n{2,}|\n(?=\S)/).map(x => x.trim()).filter(Boolean);
  const notes = [], main = [];
  for (const p of paras) {
    if (/^\d+\.\s*operational leadership\b|credit interruption/i.test(p)) { notes.push(p.replace(/^\d+\.\s*/, '')); continue; }
    let t = p;
    if (/^\d+\.\s*teaching development\b/i.test(p) && !/owner:/i.test(p)) t += ' Owner: H. Michael Daniels. Action: decide whether to capture it as a teaching-development note in YARATHĒKĒ™.';
    else if (/\brecommend/i.test(p) && !/owner:/i.test(p)) t += ' Owner: H. Michael Daniels (decision).';
    main.push(t);
  }
  return { html: main.map(x => /^revelation\s*:/i.test(x) ? revLine(x.replace(/^revelation\s*:\s*/i, '')) : `<p>${esc(sentence(x))}</p>`).join(''), notes };
}
function teachingLine(ctx) {
  const t = ctx.teachings && ctx.teachings[0], n = ctx.draft;
  if (!t) return '';
  const what = t.summary ? ` It teaches: ${sentence(dec(t.summary))}` : '';
  return `<p>The latest published teaching is <strong>${esc(dec(t.title))}</strong>${t.published_date ? ` (${esc(longDate(t.published_date))})` : ''}.${esc(what)}</p>${n ? `<p><strong>Next:</strong> ${esc(dec(n.title))} is in development${n.summary ? ` — ${esc(sentence(dec(n.summary)))}` : '.'}</p>` : ''}`;
}
async function writtenDDBB(b, mode, ctx0) {
  const live = mode === 'now' || !b;
  // A published edition reads only what was stored with it (plus that day's watch brief and library); never today's records.
  const ctx = ctx0 || (live ? await liveContext(todayISO()) : await archiveContext(b.briefing_date)), S = (b && b.sections) || {};
  const L = (b && b._logos) || {};
  const logosNote = L.selected_by ? `<p class="wr-source">Verse ${L.selected_by === 'founder' ? 'from today’s established briefing record' : `selected by ${esc(L.selected_by)}`} · text retrieved word-for-word from the ${esc(L.source || 'King James Version')}${L.revelation_by ? ` · revelation: ${esc(L.revelation_by)}` : ''}.</p>` : '';
  // A1 v1.2 (rulings R1–R3, B3.4, E1–E3): RHEMA is exposition grounded in its own supporting KJV passage.
  // A stored RHEMA is shown exactly as recorded, read-only, with its recorded label (B5). Nothing is owned or drafted here any more.
  const recorded = b && (b.rhema_scripture_ref || b.rhema_scripture_text || b.rhema_revelation);
  const W = b && b._rhemaWord;
  const rhRepeat = recorded && sameRef(b.rhema_scripture_ref, b.logos_scripture_ref);
  const drawn = rhRepeat ? `<p class="wr-drawn">Drawn from ${esc(String(b.rhema_scripture_ref).replace(/\s*\(KJV\)\s*/i, ''))}, written out above.</p>` : '';
  const recLabel = recorded ? `Recorded ${esc(longDate(b.briefing_date))}${b.status === 'owned' ? ' · owned under the Dec 5, 2026 practice.' : '.'}` : '';
  const paras = t => String(t || '').split(/\n\s*\n|\n/).map(x => x.trim()).filter(Boolean).map(x => `<p>${esc(x)}</p>`).join('');
  const rhemaBody = recorded
    ? `<p class="wr-label rh-recorded">${recLabel}</p>${drawn}${wordBlock('The word for this day', rhRepeat ? null : b.rhema_scripture_ref, rhRepeat ? null : b.rhema_scripture_text, b.rhema_revelation)}`
    : mode !== 'now' ? ''
    : W ? `<div class="rh-word"><p class="wr-label">Scripture</p><blockquote class="ddbb-verse rh-scripture">“${esc(W.supporting_text)}”<cite>${esc(W.supporting_ref)} (KJV)</cite></blockquote>${W.title ? `<p class="rh-title">${esc(W.title)}</p>` : ''}<p class="wr-label">Exposition</p>${paras(W.exposition)}<p class="wr-label">Application</p>${paras(W.application)}<p class="wr-source">Exposition drafted by DI² · Supporting Scripture verified against the King James Version.</p></div>`
    : `<p class="rc-missing">${esc(MSG.unverified)}</p>`;
  // "Go deeper" names exactly the record being shown (A1 v1.3 A1.3-B): a briefing record, a stored edition, or a test preview.
  const deep = recorded && b.id ? { src: 'briefing', id: b.id, date: b.briefing_date }
    : mode === 'now' && W && b._runId ? { src: SHARED_WRITES_ENABLED ? 'edition' : 'preview', id: b._runId, date: todayISO() } : null;
  const goDeeper = deep ? `<a class="ddbb-more rh-deeper" href="/rhema/?src=${encodeURIComponent(deep.src)}&amp;id=${encodeURIComponent(deep.id)}&amp;date=${encodeURIComponent(deep.date)}">Go deeper in RHEMA →</a>` : '';
  const teach = prose(S.teaching_continuity) || teachingLine(ctx);
  const C = (b && b._composed) || null, FB = live ? recommendFallback(ctx) : { bridge: [], personal: [] };
  const byDI = C ? `<p class="wr-source">Composed by DI² at run time from today’s LOGOS${C.grounded_in ? ` (${esc(C.grounded_in)})` : ''} and the live module records.</p>` : '';
  // Intelligence (2025 original structure): World, Bridge and Personal intel, each closed by its Revelation.
  // A Revelation that could not be written is reported under DOME System Status, not inside the intelligence.
  const noRev = t => !/revelation\s*:/i.test(String(t || ''));
  const missingRev = [];
  const rv = (t, part) => { const h = revLine(t, 'DI²'); if (!h && live) missingRev.push(part); return h; };
  const notes = [];
  const intel = (stored, composed, fb, rev, part) => {
    if (stored) { const x = intelProse(stored); notes.push(...x.notes); return x.html + (live && noRev(stored) ? rv(rev, part) : ''); }
    if (!live) return '';
    return (composed && composed.length ? composed : fb).map(x => `<p>${esc(sentence(x))}</p>`).join('') + rv(rev, part);
  };
  const bridgeHTML = intel(b && b.bridge_intel, C && C.bridge, FB.bridge, C && C.bridge_revelation, 'For Dominion1st');
  const personalHTML = intel(b && b.personal_intel, C && C.personal, FB.personal, C && C.personal_revelation, 'For you personally');
  const recSource = live && !(b && (b.bridge_intel || b.personal_intel)) ? (C ? byDI : (bridgeHTML || personalHTML ? '<p class="wr-source">Composed from the live TETELESTAI™ and GRĒGOREŌ™ records (DI² was not available to write it out).</p>' : '')) : '';
  const statusNote = notes.length ? `<div class="wr-statusnote"><p class="wr-label">Status note</p>${notes.map(n => `<p>${esc(sentence(n))}</p>`).join('')}</div>` : '';
  const recHTML = (bridgeHTML ? `<p class="wr-label">For Dominion1st</p>${bridgeHTML}` : '') + (personalHTML ? `<p class="wr-label">For you personally</p>${personalHTML}` : '') + (bridgeHTML || personalHTML ? recSource : '') + statusNote;
  const worldStored = b && b.world_intel ? intelProse(b.world_intel).html : '';
  const worldRev = live && noRev(b && b.world_intel) ? rv(C && C.world_revelation, 'World Intelligence') : '';
  const worldHTML = `${worldStored ? `<div class="wr-intel">${worldStored}</div>` : ''}${worldWatch(ctx.peace)}${worldRev}`;
  // Status rows: live checks for a run; the recorded statuses for a published edition. Failure notices live here.
  const T0 = live ? riskTotals(ctx) : null;
  const run = { kjv: Object.keys(KJV).length > 0, di: C ? true : (b && b._composeTried ? false : undefined) };
  let rows = live ? [...await statusRows(ctx, b, run)] : recordedRows(b && b.dominion_status);
  if (live && shamarNoAI(ctx.peace)) rows.push(['GRĒGOREŌ™ AI summary', 'Did not run when the watch brief was collected — headlines only', 'bad']);
  if (live && missingRev.length) rows.push(['DI² Revelations', `Not written this run for ${andList(missingRev)}`, 'bad']);
  const alerts = live ? criticalAlerts(ctx, b, rows) : [];
  // Divine Directives: the four standing lines are the charge; today's directives come from what this briefing found.
  const numbered = (arr, from = 1) => arr.map((d, i) => `<p><strong>${i + from}.</strong> ${esc(sentence(dec(String(d).replace(/^\d+[.)]\s*/, ''))))}</p>`).join('');
  const found = findingDirectives(live ? { alerts, rows, overdue: (ctx.overdue || []).length, awaiting: (ctx.awaiting || []).length } : { rows });
  let dirHTML = '';
  if (b && b.directives) {
    const charge = String(dec(b.directives)).split(/\n+/).map(x => x.trim()).filter(Boolean);
    dirHTML = V('m l', `<p class="wr-label">Standing charge</p>${numbered(charge)}`) + (found.length ? `<p class="wr-label">For today — from what this briefing found</p>${numbered(found)}` : '');
  } else if (live) {
    const composed = C && C.directives.length ? C.directives : directivesFallback(ctx);
    const extra = found.filter(f => !composed.includes(f));
    dirHTML = V('m l', `<p class="wr-label">Standing charge</p>${numbered(STANDING_DIRECTIVES)}`) + (composed.length || extra.length ? `<p class="wr-label">For today</p>${numbered(composed)}${V('m l', `${extra.length ? `<p class="wr-label">From what this briefing found</p>${numbered(extra)}` : ''}`)}${C && C.directives.length ? byDI : ''}` : '');
  }
  let conHTML = '';
  if (b && b.confession) conHTML = `<div class="wr-declare">${prose(b.confession)}</div>`;
  else if (live) conHTML = `<p class="wr-label">Standing confession</p><div class="wr-declare">${STANDING_CONFESSION.map(x => `<p>${esc(x)}</p>`).join('')}</div>${C && C.confession.length ? `<p class="wr-label">For today</p><div class="wr-declare">${C.confession.map(x => `<p>${esc(sentence(x))}</p>`).join('')}</div>${byDI}` : ''}`;
  // KUBERNĒSIS: its two standing passages now live in About GEGRAPTAI™; the section carries the written assessment and a chart.
  const govShort = !T0 ? '' : `<p>${[T0.by[1] && `${plural(T0.by[1], 'item')} at RAC 1`, T0.overdue && `${plural(T0.overdue, 'overdue task')}`, T0.awaiting && `${plural(T0.awaiting, 'item')} awaiting verification`].filter(Boolean).length ? `Critical governance issues: ${esc(andList([T0.by[1] && `${plural(T0.by[1], 'item')} at RAC 1`, T0.overdue && `${plural(T0.overdue, 'overdue task')}`, T0.awaiting && `${plural(T0.awaiting, 'item')} awaiting verification`].filter(Boolean)))}.` : 'No critical governance issue in this run.'}</p>`;
  const kub = live ? (ctx.signedIn ? `<p class="wr-label">Open work by risk level</p>${racDonut(T0)}${V('m l', racKey(T0))}` + V('s', govShort) + V('m l', `<p class="wr-label">Executive assessment</p>${governanceAssessment(ctx)}`) : governanceAssessment(ctx)) : recordedAssessment(b);
  const ds = b && b.dominion_status, dsList = ds && Array.isArray(ds['DIMS System Status']);
  const over = live ? (ctx.signedIn ? oversightBars(ctx) + V('m l', oversightExceptions(ctx)) + V('l', `<p class="wr-source">Each open project is placed in an area by its stream and title (anything not matched sits under Core). ${esc(riskLine(riskTotals(ctx)))}</p>`) : '<p>Oversight unverified — sign in to read TETELESTAI™.</p>') : dsList ? oversightRecorded(ds) : recordedOversight(b);
  const grp = (n, t) => `<div class="wr-group" data-modes="s m l"><span>${n}</span>${t}</div>`;
  // Three written versions: every section is written once; data-modes says which version carries each part (s/m/l).
  // Section ids keep their original numbers (links and alerts point at them); the printed numbers follow the new order.
  const M = (html, id) => html ? html.replace(/^<section /, `<section data-modes="s m l" id="sec-${id}" `) : '';
  const cmd = live ? commandBlock(ctx, b, rows, alerts) : '';
  return [
    grp('I', 'Spiritual Orientation'),
    M(part('scripture', HEADINGS.logos, anchorBlock(ANCHOR.logos) + todayBreak('Today’s word') + (mode === 'now' && b && !b.logos_scripture_ref ? '<p class="rc-missing">⚠ Today’s LOGOS could not be retrieved from the King James Version just now. Tap ${esc(GEN.btn)} to try again; the report will not show a reference or a verse it could not verify.</p>' : '') + wordBlock('What has God said today?', b && b.logos_scripture_ref, b && b.logos_scripture_text, b && b.logos_revelation) + (b && b.logos_scripture_ref && !b.logos_scripture_text ? '<p class="rc-missing">⚠ verse text missing</p>' : '') + logosNote, '', '', '01', HEADINGS.logosSub), '01'),
    M(part('rhema', HEADINGS.rhema, anchorBlock(ANCHOR.rhema) + todayBreak('Today’s RHEMA') + rhemaBody, goDeeper, '', '02', HEADINGS.rhemaSub), '02'),
    cmd ? `<div data-modes="s m l">${cmd}</div>` : '',
    grp('II', 'Executive Briefing'),
    M(part('intel', '03 · In Brief', (S.executive_brief && !live) ? prose(S.executive_brief) : live ? briefKPIs(T0) + insights(inBrief(ctx, b)) : recordedKPIs(b) + insights(recordedBrief(b)), '', 'Status'), '03'),
    M(part('plain', '04 · Dominion1st Declaration &amp; Confession', conHTML, '', 'Declaration'), '12'),
    M(part('intel', '05 · What Requires Your Attention', live ? attention(ctx) : recordedAttention(b), '', 'Priorities'), '04'),
    live ? M(part('intel', 'Waiting on You', waiting(ctx), '', 'Verification'), 'verification') : '',
    M(part('intel', '06 · World Intelligence', worldHTML, V('m l', '<a class="ddbb-more" href="/gregoreo/">Full analysis in GRĒGOREŌ™ →</a>')), '05'),
    M(part('intel', '07 · What This Means for Dominion1st', recHTML, '', 'Recommendation'), '06'),
    M(part('intel', '08 · Teaching Continuity', teachingPipeline(live ? ctx.tcount : null) + teach, V('m l', '<a class="ddbb-more" href="/yaratheke/">YARATHĒKĒ™ library →</a>'), 'Teaching'), '07'),
    grp('III', 'Governance &amp; Oversight'),
    M(part('gov', '09 · KUBERNĒSIS™ — Oversight Console', kub, '', 'Governance'), '08'),
    M(part('gov', '10 · Dominion1st Oversight', over, '', 'Oversight'), '09'),
    M(part('gov', '11 · DOME System Status', statusWritten(rows), '', 'Status'), '10'),
    grp('IV', 'Divine Strategy &amp; Direction'),
    M(part('directive', '12 · Divine Directives', dirHTML), '11'),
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
const RUN_KEY = 'gegraptai-ddbb-run-v5'; // v5: Dec 7 chart build — a run saved on a device before it has no chart markup and is not shown; // v4: Dec 5 review structure (12 sections, renamed divisions) // v2: three-mode briefing (runs saved before it lack the mode markup)
// Three presentation modes of ONE briefing. Switching modes only changes what is shown — it never regenerates.
const MODE_KEY = 'gegraptai-ddbb-mode', MODE_NAMES = { short: 'Short Command Brief', medium: 'Medium', long: 'Long — full briefing' };
function prefMode() { const u = new URLSearchParams(location.search).get('mode'); if (MODE_NAMES[u]) return u; try { const m = localStorage.getItem(MODE_KEY); if (MODE_NAMES[m]) return m; } catch { /* default */ } return 'short'; }
function setPrefMode(m) { try { localStorage.setItem(MODE_KEY, m); } catch { /* this session only */ } }
function modeBar() {
  return `<div class="wr-modes no-print" role="group" aria-label="Briefing length">${Object.entries({ short: 'Short', medium: 'Medium', long: 'Long' }).map(([k, l]) => `<button type="button" class="wr-mode" data-mode-pick="${k}" aria-pressed="false">${l}</button>`).join('')}<button type="button" class="wr-mode wr-listen" data-act="listen" aria-pressed="false">🔊 Listen</button></div><p id="ddbbListenNote" class="wr-listennote no-print" role="status" hidden></p>`;
}
// Briefing preferences live in About GEGRAPTAI™ (Dec 5 review), not in the briefing.
function prefsSelect() { return `<label class="gg-prefmode">Open briefings in <select data-act="prefmode">${Object.entries(MODE_NAMES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>`; }
function prefsHTML() {
  return `<p><span class="label">Briefing settings</span></p><div class="wr-prefs">${prefsSelect()}</div><p>6:00 AM delivery: ${SHARED_WRITES_ENABLED ? 'Short Command Brief · <strong>not active here</strong> (production delivery awaits the King’s approval).' : '<strong>active on the test site</strong> — the DIMS server saves the briefing at 6:00 AM Eastern each day (approved Dec 28). Production delivery awaits the King’s approval.'}</p>`;
}
function wirePrefs() { // every "Open briefings in" control on the page (Menu and About) reads and writes the same setting
  document.querySelectorAll('[data-act=prefmode]').forEach(pm => { pm.value = prefMode(); pm.onchange = () => { setPrefMode(pm.value); document.querySelectorAll('[data-act=prefmode]').forEach(o => { o.value = pm.value; }); applyMode(pm.value); }; });
}
// About GEGRAPTAI™ (Menu › ⓘ About): the permanent Scriptures that left the daily report. Verse text is retrieved
// word-for-word from the King James Version, never written by the system. Genesis 1:26–28 is written out once.
async function fillAbout() {
  document.querySelectorAll('[data-gg-prefs]').forEach(x => { if (!x.dataset.filled) { x.innerHTML = prefsHTML(); x.dataset.filled = '1'; } });
  wirePrefs();
  const boxes = [...document.querySelectorAll('[data-gg-about-scripture]')].filter(x => !x.dataset.filled); if (!boxes.length) return;
  boxes.forEach(x => { x.dataset.filled = 'loading'; });
  await ensureKJV();
  const ev = EVERYDAY.filter(r => !FOUNDATION.includes(r));
  const html = `<div class="gg-about-block"><p><span class="label">Scripture Foundation</span></p><p>The permanent foundation of the briefing. Matthew 4:4 (written out above): man lives by every word that proceeds out of the mouth of God. Genesis 1:26–28 is the governing LOGOS of the Dominion1st assignment — made in God’s image to have dominion — distinct from each day’s LOGOS.</p>${kjvVerse('Genesis 1:26-28')}</div>
  <div class="gg-about-block"><p><span class="label">Everyday Everything™</span></p><p>Christ holds all things together, and in Him we have been given all things that pertain to life and godliness. Everyday Everything™ is dominion over all of it.</p>${ev.map(kjvVerse).join('')}<p class="gg-note">The fifth Everyday Everything™ Scripture, Genesis 1:26–28, is written out once, under Scripture Foundation above.</p></div>
  <div class="gg-about-block"><p><span class="label">KUBERNĒSIS™</span></p><p>KUBERNĒSIS is the governing gift — oversight that keeps every member of the body working in its place.</p>${KUB.map(kjvVerse).join('')}</div>`;
  boxes.forEach(x => { x.innerHTML = html; x.dataset.filled = '1'; });
}
function applyMode(m, save) {
  const doc = view.querySelector('.wr-doc'); if (!doc) return;
  for (const k of Object.keys(MODE_NAMES)) doc.classList.toggle('mode-' + k, k === m);
  doc.dataset.mode = m;
  view.querySelectorAll('[data-mode-pick]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.modePick === m)));
  if (save) setPrefMode(m);
}
// Listen (Dec 5 review: "taps to Stop, no audio, never returns"). Causes fixed here: the whole briefing was queued as
// hundreds of utterances at once (iOS Safari drops a large queue silently), no voice/language was set, and nothing reset
// the button when speech never started. Now: one utterance at a time, chained on onend; a watchdog resets the button
// and says why if no audio starts within 4 seconds.
let listenState = null;
function listenReset(btn, msg) {
  try { speechSynthesis.cancel(); } catch { /* none */ }
  listenState = null;
  for (const b of document.querySelectorAll('[data-act=listen]')) { b.setAttribute('aria-pressed', 'false'); b.removeAttribute('aria-label'); b.innerHTML = '<span class="wr-licon">🔊</span> <span class="wr-ltxt">Listen</span>'; }
  document.querySelectorAll('[data-act=listenpause]').forEach(b => b.remove());
  const n = document.getElementById('ddbbListenNote'); if (n) { n.textContent = msg || ''; n.hidden = !msg; }
}
// Pause / Resume (3N1 msg 44): a separate labelled button beside Stop while audio plays.
function listenPauseLabel(b, paused) { b.setAttribute('aria-pressed', String(paused)); b.setAttribute('aria-label', paused ? 'Resume reading aloud' : 'Pause reading aloud'); b.innerHTML = paused ? '<span class="wr-licon">▶</span> <span class="wr-ltxt">Resume</span>' : '<span class="wr-licon">⏸</span> <span class="wr-ltxt">Pause</span>'; }
function listenPause() {
  const st = listenState; if (!st) return;
  const synth = window.speechSynthesis;
  st.paused = !st.paused;
  try { if (st.paused) synth.pause(); else synth.resume(); } catch { /* browser without pause support */ }
  document.querySelectorAll('[data-act=listenpause]').forEach(b => listenPauseLabel(b, st.paused));
}
function listen(btn) { // reads aloud exactly what the current version shows
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') { listenReset(btn, 'Audio is not supported in this browser.'); return; }
  if (listenState) { listenReset(btn); return; }
  const doc = view.querySelector('.wr-doc'); if (!doc) return;
  const clone = doc.cloneNode(true);
  clone.querySelectorAll('.no-print, .wr-key, .rh-actions, .ddbb-more, .wr-golink, svg, .wr-mast').forEach(x => x.remove());
  clone.querySelectorAll('.rh-draft').forEach(x => { const p = document.createElement('p'); p.textContent = 'This older edition contains a RHEMA draft, which is not read aloud.'; x.replaceWith(p); });
  const host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px'; host.className = doc.className; host.appendChild(clone); document.body.appendChild(host);
  const parts = clone.innerText.split(/\n+/).map(t => t.replace(/\s+/g, ' ').trim()).filter(t => t.length > 1); host.remove();
  if (!parts.length) { listenReset(btn, 'There is nothing to read in this version.'); return; }
  const voices = synth.getVoices(), voice = voices.find(v => /^en[-_]US/i.test(v.lang) && v.localService) || voices.find(v => /^en/i.test(v.lang)) || null;
  const st = listenState = { i: 0, started: false };
  for (const b of document.querySelectorAll('[data-act=listen]')) {
    b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'Stop reading aloud'); b.innerHTML = '<span class="wr-licon">⏹</span> <span class="wr-ltxt">Stop</span>';
    const p = document.createElement('button'); p.type = 'button'; p.className = b.className + ' wr-listenpause'; p.dataset.act = 'listenpause'; listenPauseLabel(p, false); p.onclick = listenPause; b.before(p);
  }
  const note = document.getElementById('ddbbListenNote'); if (note) note.hidden = true;
  const next = () => {
    if (listenState !== st) return;
    if (st.i >= parts.length) { listenReset(btn); return; }
    const u = new SpeechSynthesisUtterance(parts[st.i++]); u.lang = 'en-US'; u.rate = 1; if (voice) u.voice = voice;
    u.onstart = () => { st.started = true; };
    // A line that "ends" without ever starting means the device made no sound (no speech engine, or speech blocked):
    // stop and say so instead of racing silently through the whole briefing.
    u.onend = () => { if (listenState === st && !st.started) { listenReset(btn, 'No audio played on this device. On iPhone, check that the side Ring/Silent switch is not on silent and the volume is up, then tap Listen again.'); return; } next(); };
    u.onerror = e => { if (listenState === st && e.error !== 'interrupted' && e.error !== 'canceled') listenReset(btn, `Audio stopped: ${e.error}.`); };
    synth.speak(u);
  };
  try { synth.cancel(); } catch { /* none */ }
  next(); // the first utterance is spoken inside the tap, which iOS requires
  setTimeout(() => { if (listenState === st && !st.started && !st.paused && !synth.speaking) listenReset(btn, 'No audio started. On iPhone, check that the side Ring/Silent switch is not on silent and the volume is up, then tap Listen again.'); }, 4000);
}
let heldMem = null;
function loadLocalRun() { let r = heldMem; try { r = JSON.parse(localStorage.getItem(RUN_KEY) || 'null') || heldMem; } catch { /* storage off: memory only */ } return r || null; }
// Opening the briefing shows the latest existing run — on any device — and never writes a new one (Dec 6 review).
// A new run is written only by Generate (there is no scheduled delivery). On RAQIA (A1 ruling E2) the run is a browser-only
// test preview: it is held on this device and nothing is written to the shared database.
async function loadRun() {
  const local = loadLocalRun();
  if (!session) return null; // signed out: show nothing rather than an older copy held on this device
  const cands = [];
  try {
    const { data } = await sb.from('ddbb_runs').select('run_id,run_date,generated_at,sub,html,meta').order('generated_at', { ascending: false }).limit(1);
    const r = data && data[0];
    if (r) cands.push({ date: r.run_date, id: r.run_id, sub: r.sub, html: r.html, b: (r.meta && r.meta.b) || null, at: r.generated_at });
  } catch { /* fall back below */ }
  // TASK-0011 (King 2026-12-28): on the test site, the DIMS server's scheduled delivery saves runs to ddbb_test_runs
  // (6:00 AM ET daily, or a manual test trigger). The page writes the document from the run's saved snapshot.
  if (!SHARED_WRITES_ENABLED) {
    try {
      const { data } = await sb.from('ddbb_test_runs').select('run_id,run_date,generated_at,sub,meta,trigger').order('generated_at', { ascending: false }).limit(1);
      const r = data && data[0];
      // Integrity is checked on the data exactly as loaded, before anything renders or changes it.
      if (r && r.meta && r.meta.b && r.meta.ctx) cands.push({ server: true, trigger: r.trigger, date: r.run_date, id: r.run_id, sub: r.sub, html: null, b: r.meta.b, ctx: r.meta.ctx, at: r.generated_at, integrity: await checkRun(r.meta) });
    } catch { /* table not reachable: keep the other runs */ }
  }
  if (local && local.at) cands.push(local);
  if (!cands.length) return local || null;
  return cands.reduce((best, c) => (!best || new Date(c.at) > new Date(best.at)) ? c : best, null); // ties keep the shared run first
}
// TASK-0011 non-saving test trigger: the DIMS server builds today's briefing (same path as the 6 AM timer) and returns it.
async function serverTestRun() {
  if (!session) return signIn();
  show('view'); view.innerHTML = '<div class="rc-note">The DIMS server is building today’s briefing (LOGOS, RHEMA verification and composition can take up to a minute)… Nothing is saved.</div>';
  try {
    const res = await fetch('/api/gegraptai/ddbb-scheduled', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ force: true }) });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || !j.run) { view.innerHTML = `<div class="rc-note">The server test run did not complete (${esc((j && (j.detail || j.error)) || 'HTTP ' + res.status)}). Nothing was saved.</div>`; return; }
    const held = j.run; await ensureKJV(); held.html = await serverRunHTML(held);
    const banner = `<div class="rc-preview-banner" role="status" style="margin:0 0 12px;padding:10px 14px;border:2px dashed #d6b75d;border-radius:10px;background:#fff8e6;color:#5a4410;font:700 14px/1.45 Arial,sans-serif">Server test run — built by the DIMS server in ${esc(String(j.seconds))} s and shown here only. Nothing was saved. (The daily 6:00 AM delivery saves its own run on the test site; production awaits the King’s approval.)</div>`;
    viewerShell('Divine Daily Bread Briefing', `${held.sub} · content ${fingerprint(held.html)}`, banner + held.html, `<button type="button" class="rc-btn gold" data-act="now">${esc(GEN.btn)}</button>`, { ddbb: true });
    wireDDBB(held.b, held); enhanceKPIs(held);
  } catch (e) { view.innerHTML = `<div class="rc-note">The server test run did not complete (${esc(e.message || e)}). Nothing was saved.</div>`; }
}
// Live checks, shown above the saved edition and never written into it (3N1 msg 82, item 4). It also states, on every
// screen size, whether the saved data and the text on the page still match. Not printed and not read aloud.
async function showLiveNow(held) {
  const doc = view.querySelector('.wr-doc'); if (!doc) return;
  const counts = Object.fromEntries([...doc.querySelectorAll('#sec-03 .ch-kpi')].map(c => [c.querySelector('.ch-kpi-l').textContent, Number(c.querySelector('b').textContent)]));
  const shown = checkShown(held, { ...readShown(doc), counts });
  const saved = held.integrity || { state: 'error', text: 'Saved-run check: unavailable' };
  const tone = { match: 'ok', mismatch: 'bad', none: 'unv', error: 'unv', unavailable: 'unv' };
  const box = document.createElement('section'); box.className = 'ddbb-live no-print'; box.setAttribute('aria-label', 'Live checks, not part of the saved edition');
  const line = (t, k) => `<li class="lv-${k}"><strong>${{ ok: 'OK', bad: 'Problem', unv: 'Not verified', prog: 'Pending' }[k]}</strong> ${esc(t)}</li>`;
  const draw = rows => { box.innerHTML = `<p class="lv-h">Live checks · ${esc(new Date().toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }))} ET</p><p class="lv-n">Checked now. Not part of the saved edition below, which is dated ${esc(longDate(held.date))}.</p><ul>${line(saved.text, tone[saved.state])}${line(shown.text, tone[shown.state])}${rows}</ul>`; };
  draw(line('Reading the delivery record…', 'prog')); doc.before(box);
  const rows = deliveryRows(deliveryStatus(await lastScheduledRun()));
  try { const { data, error } = await sb.from('teaching_sync_heartbeat').select('label,expected_interval,last_run_at,last_status').order('component'); if (error) throw error; rows.push(...heartbeatRows(data)); } catch { rows.push(['Teaching sync heartbeat', 'Unverified — could not be read', 'unv']); }
  draw(rows.map(([n, t, k]) => line(`${n}: ${t}`, k)).join(''));
}
// A server-delivered run stores the data snapshot; the document is written from it exactly as Generate would write it.
async function serverRunHTML(held) {
  AS_OF = held.date; // written from the snapshot alone: no live read, no new composition, and the edition's own date
  try { return await serverEdition(held); } finally { AS_OF = null; }
}
async function serverEdition(held) {
  const b = held.b, ctx = held.ctx;
  const head = `<header class="wr-mast"><div class="ddbb-kicker">GEGRAPTAI™ · DIVINE DAILY BREAD BRIEFING</div><h2 class="wr-title">Divine Daily Bread Briefing</h2><div class="wr-date">${esc(longDate(held.date))}</div><div class="wr-runid">Edition ${esc(held.date)} · Revision ${esc(b._runId || held.id)} · delivered by the DIMS server ${esc(b._runAt || '')} ET</div><p class="wr-mission">What do I need to know? What requires my attention? What should I do?</p>${modeBar()}</header>`;
  return `<article class="wr-doc">${head}${await writtenDDBB(b, 'now', ctx)}<footer class="wr-foot">Delivered by the DIMS server’s scheduled run (${held.trigger === 'manual-test' ? 'manual test trigger' : 'daily 6:00 AM ET'}) from the DIMS modules · test site. Scripture is retrieved word-for-word from the King James Version, never written by the system. LOGOS revelations marked DI² are explanations. The RHEMA exposition is drafted by DI²; its supporting Scripture is verified against the King James Version. <span class="wr-key"><span class="tag t-scripture">Scripture</span> <span class="tag t-rhema">Rhema</span> <span class="tag t-intel">Intelligence</span> <span class="tag t-directive">Directive</span></span></footer></article>`;
}
function saveRun(r) {
  r.at = r.at || new Date().toISOString(); heldMem = r;
  try { localStorage.setItem(RUN_KEY, JSON.stringify(r)); } catch { /* memory only */ }
  r.preview = !SHARED_WRITES_ENABLED;
  if (session) guardedWrite(() => sb.from('ddbb_runs').insert({ run_id: r.id, run_date: r.date, generated_at: r.at, sub: r.sub, html: r.html, meta: { b: r.b } })).then(() => {}, () => {});
}
// A short fingerprint of the stored run's text: the same revision shows the same fingerprint on every load and device.
const fingerprint = html => { let h = 5381; for (let i = 0; i < html.length; i++) h = ((h << 5) + h + html.charCodeAt(i)) >>> 0; return h.toString(16).toUpperCase().padStart(8, '0'); };
// ---- Section 03 trends + status words (Founder approval, Dec 7 8:48 AM) ----
// Added on display from the STORED runs in DIMS (ddbb_runs) — never invented, and the stored text is not changed.
// The history for a run is that run and the runs stored before it, so the same revision always shows the same trend.
function runMetrics(html) {
  const num = re => { const m = html.match(re); return m ? Number(m[1]) : null; };
  const card = l => num(new RegExp(`<b>(\\d+)</b><span class="ch-kpi-l">${l}<`));
  const carry = html.match(/carrying (\d+) open projects? and (\d+) open tasks?/);
  return {
    projects: card('Open projects') ?? (carry ? Number(carry[1]) : null),
    tasks: card('Open tasks') ?? (carry ? Number(carry[2]) : null),
    overdue: card('Overdue') ?? num(/(\d+) tasks? ha(?:ve|s) passed/),
    hi: card('RAC 1–2') ?? num(/(\d+) items? (?:are|is) rated at the two highest/) ?? (/Nothing is rated at the two highest/.test(html) ? 0 : null),
    rac1: num(/RAC 1 · Extremely High <b>(\d+)<\/b>/)
  };
}
const STATUS = { ok: ['On Track', 'green'], watch: ['Watch', 'amber'], risk: ['At Risk', 'red'] };
function statusWord(key, m, first) { // the rule is stated on the page under the cards and in the build report
  const v = m[key]; if (v == null) return null;
  if (key === 'projects' || key === 'tasks') { // growth across the stored runs shown
    if (!first || first[key] == null) return null;
    return v <= first[key] ? 'ok' : (v - first[key]) / first[key] <= 0.05 ? 'watch' : 'risk';
  }
  if (key === 'overdue') { if (!v) return 'ok'; return m.tasks && v / m.tasks > 0.10 ? 'risk' : 'watch'; }
  if (key === 'hi') { if (!v) return 'ok'; const all = (m.projects || 0) + (m.tasks || 0); return (m.rac1 || 0) > 0 || (all && v / all > 0.10) ? 'risk' : 'watch'; }
  return null;
}
function sparkline(vals, label) {
  const W = 120, H = 30, P = 3, lo = Math.min(...vals), hi = Math.max(...vals), n = vals.length;
  const x = i => P + (n === 1 ? (W - 2 * P) / 2 : i * (W - 2 * P) / (n - 1)), y = v => hi === lo ? H / 2 : H - P - (v - lo) / (hi - lo) * (H - 2 * P);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return `<svg class="ch-spark-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(n - 1).toFixed(1)}" cy="${y(vals[n - 1]).toFixed(1)}" r="3" fill="currentColor"/></svg>`;
}
async function enhanceKPIs(held) {
  const cards = view.querySelectorAll('.ch-kpis .ch-kpi'); if (!cards.length || !held || !held.html || !session) return;
  let rows = [];
  try {
    const q = sb.from('ddbb_runs').select('run_id,generated_at,html').order('generated_at', { ascending: false }).limit(12);
    const { data } = held.at ? await q.lte('generated_at', held.at) : await q;
    rows = (data || []).filter(r => r.run_id !== held.id);
  } catch { /* no history: cards stay as written */ }
  const hist = [...rows.reverse().map(r => ({ id: r.run_id, at: r.generated_at, m: runMetrics(r.html || '') })), { id: held.id, at: held.at, m: runMetrics(held.html) }];
  const keys = { 'Open projects': 'projects', 'Open tasks': 'tasks', 'Overdue': 'overdue', 'RAC 1–2': 'hi' };
  const cur = hist[hist.length - 1].m;
  const day = a => a ? new Date(a).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  cards.forEach(c => {
    const key = keys[(c.querySelector('.ch-kpi-l') || {}).textContent]; if (!key || c.querySelector('.ch-spark, .ch-status')) return;
    const pts = hist.filter(h => h.m[key] != null), first = pts.length > 1 ? pts[0].m : null;
    const st = statusWord(key, cur, first);
    if (st) c.querySelector('b').insertAdjacentHTML('afterend', `<span class="ch-status ch-st-${STATUS[st][1]}">${STATUS[st][0]}</span>`);
    if (pts.length >= 2) {
      const vals = pts.map(h => h.m[key]), d = vals[vals.length - 1] - vals[0];
      c.insertAdjacentHTML('beforeend', `<span class="ch-spark">${sparkline(vals, `${c.querySelector('.ch-kpi-l').textContent} over ${pts.length} stored runs, oldest to newest: ${vals.join(', ')}`)}<span class="ch-spark-n">${pts.length} runs · ${esc(day(pts[0].at))}–${esc(day(pts[pts.length - 1].at))} · ${d === 0 ? 'no change' : d > 0 ? `up ${d}` : `down ${-d}`}</span></span>`);
    }
  });
  const grid = view.querySelector('.ch-kpis');
  if (grid && !view.querySelector('.ch-status-rule')) grid.insertAdjacentHTML('afterend', `<p class="ch-scale ch-status-rule">Trends: each stored run of this briefing up to this one (${hist.length} ${hist.length === 1 ? 'run' : 'runs'}). Status words — projects and tasks: On Track if not above the first run shown, Watch if up by 5% or less, At Risk if up by more. Overdue: On Track at 0, Watch up to 10% of open tasks, At Risk above that. RAC 1–2: On Track at 0, At Risk if any item is RAC 1 or RAC 1–2 is over 10% of open items, otherwise Watch.</p>`);
}
// ---- Visual-first presentation (Nikao lead, Dec 7 10:43 AM) — reshapes the STORED run on display; the stored text is not changed ----
const secByNum = n => [...view.querySelectorAll('.wr-doc section')].find(x => new RegExp(`^${n}\\b`).test((x.querySelector('h3') || {}).textContent || ''));
// 05: five full-width bars, one per item — the bar is the item's face (RAC badge, % complete as the fill, days overdue prominent).
function bars05() {
  const sec = secByNum('05'); if (!sec || sec.querySelector('.ch-face')) return;
  sec.querySelectorAll('.ch-row').forEach(row => {
    const badge = row.querySelector('.wr-itemhead .ch-badge'), tone = badge ? ([...badge.classList].find(c => /^ch-t-/.test(c)) || 'ch-t-gray') : 'ch-t-gray';
    const pctTxt = (row.querySelector('.ch-pct-n') || {}).textContent || '', pct = Number((pctTxt.match(/(\d+)%/) || [])[1]);
    const od = Number(((row.querySelector('.ch-over') || {}).textContent || '').replace(/[^\d]/g, '')) || 0;
    const due = (row.textContent.match(/It is due ([^.]+)\./) || [])[1];
    const late = od ? `<b>${od}</b><span>days overdue</span>` : due ? `<b class="ch-face-ok">Due</b><span>${esc(due)}</span>` : `<b class="ch-face-ok">—</b><span>no target date</span>`;
    const w = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
    const face = `<div class="ch-face ${tone}" role="img" aria-label="${esc(`${badge ? badge.textContent : 'Unscored'}; ${Number.isFinite(pct) ? `${pct}% complete` : 'percent complete not recorded'}; ${od ? `${od} days overdue` : due ? `due ${due}` : 'no target date'}`)}"><span class="ch-face-fill" style="width:${w}%"></span><span class="ch-face-l">${badge ? badge.outerHTML : '<span class="ch-badge ch-t-gray">Unscored</span>'}<span class="ch-face-pct">${Number.isFinite(pct) ? `${pct}% complete` : '% complete not recorded'}</span></span><span class="ch-face-r">${late}</span></div>`;
    row.classList.add('ch-row-face');
    if (badge) badge.remove();
    const meta = row.querySelector('.ch-meta'); if (meta) meta.remove();
    row.querySelector('.wr-itemhead').insertAdjacentHTML('afterend', face);
  });
  const sc = sec.querySelector('.ch-scale'); if (sc) sc.textContent = 'Most severe first. Each bar is one item: the color is its risk level (RAC), the fill is how much of the work is done, and the number on the right is how many days it is overdue.';
}
// 08: the teaching chart is a proportional donut (one ring, segment size = share of the total). The pipeline is retired.
function donut08() {
  const sec = secByNum('08'); if (!sec || sec.querySelector('.ch-tdonut')) return;
  const steps = [...sec.querySelectorAll('.dv-pipe-line .ch-pipe-step')].map(x => [x.querySelector('span').textContent, Number(x.querySelector('b').textContent), ([...x.classList].find(c => /^ch-t-/.test(c)) || 'ch-t-gray').slice(5)]);
  if (!steps.length) return;
  const total = steps.reduce((a, x) => a + x[1], 0);
  const html = `<div class="ch-tdonut">${donut(steps.map(([l, n, t]) => [l, n, TONE[t] || '#98A2B3']), String(total), 'in the pipeline', `${total} teachings by stage`)}</div>`;
  const line = sec.querySelector('.dv-pipe-line'), circ = sec.querySelector('.dv-pipe-circle');
  line.insertAdjacentHTML('beforebegin', html); line.remove(); if (circ) circ.remove();
}
// 09: horizontal bars by RAC level, most severe first, each with its count and share of all open items.
function racBars09() {
  const sec = secByNum('09'); if (!sec || sec.querySelector('.ch-racbars')) return;
  const fig = [...sec.querySelectorAll('.wr-donut')].find(f => /RAC 1/.test(f.textContent)); if (!fig) return;
  const segs = [...fig.querySelectorAll('figcaption span')].map(x => [x.childNodes[1] ? x.childNodes[1].textContent.trim() : x.textContent.replace(/\d+$/, '').trim(), Number((x.querySelector('b') || {}).textContent)]);
  const by = l => (segs.find(([k]) => k.startsWith(l)) || [l, 0])[1];
  const total = segs.reduce((a, x) => a + x[1], 0);
  const levels = [[1, 'Extremely High', 'red'], [2, 'High', 'amber'], [3, 'Serious', 'gold'], [4, 'Medium', 'blue'], [5, 'Low', 'green']];
  const rows = [...levels.map(([n, name, t]) => ({ label: `RAC ${n} · ${name}`, n: by(`RAC ${n}`), t })), { label: 'Not yet scored', n: by('Not yet scored'), t: 'gray' }];
  const max = Math.max(1, ...rows.map(r => r.n)), pc = n => total ? (n / total * 100) : 0; const pcs = n => pc(n) < 1 && n ? '<1' : pc(n).toFixed(0); // one formatter for what is shown and what is read aloud
  const html = `<div class="ch-racbars" role="list" aria-label="${esc(`${total} open items by risk level, most severe first: ${rows.map(r => `${r.label}, ${r.n} (${pcs(r.n) === '<1' ? 'under 1' : pcs(r.n)}%)`).join('; ')}.`)}"><p class="ch-racbars-h"><b>${total}</b> open items by risk level</p>${rows.map(r => `<div class="ch-racbar ch-t-${r.t}" role="listitem"><div class="ch-racbar-top"><span class="ch-racbar-l">${esc(r.label)}</span><span class="ch-racbar-n"><b>${r.n}</b> · ${pcs(r.n)}%</span></div><span class="ch-racbar-track">${r.n ? `<span class="ch-racbar-fill" style="width:${Math.round(r.n / max * 100)}%"></span>` : ''}</span></div>`).join('')}<p class="ch-scale">Most severe first. Bar length is the number of items on one shared scale; the percentage is each level's share of the ${total} open items.</p></div>`;
  fig.insertAdjacentHTML('beforebegin', html); fig.remove();
}
// Generate, Print, the archive and the briefing menu move into the sticky top bar; the light strip above the briefing goes.
function controlsToBar() {
  const tools = view.querySelector('.dp-bar .dp-tools'), vb = view.querySelector('.rc-viewbar'); if (!tools || !vb || tools.querySelector('.dp-gen')) return;
  const gen = vb.querySelector('[data-act=now]'), wrap = vb.querySelector('.rc-menuwrap'), pop = wrap && wrap.querySelector('.rc-pop');
  if (gen) { gen.className = 'dp-gen'; gen.innerHTML = `<span aria-hidden="true">⟳</span><span class="dp-gen-t">${esc(GEN.bar)}</span>`; gen.title = GEN.title; gen.setAttribute('aria-label', GEN.aria); tools.prepend(gen); }
  if (wrap && pop) {
    const btn = wrap.querySelector('[data-act=menu]'); if (btn) { btn.className = 'dp-menu'; btn.textContent = '☰'; btn.setAttribute('aria-label', 'Briefing menu'); }
    const pk = vb.querySelector('[data-act=pick]'), pr = vb.querySelector('[data-act=print]');
    if (pr) { pr.className = ''; pop.prepend(pr); }
    if (pk) { const lab = document.createElement('label'); lab.className = 'rc-popset'; lab.textContent = 'Published archive '; lab.appendChild(pk); pop.prepend(lab); }
    wrap.classList.add('dp-menuwrap'); tools.appendChild(wrap);
  }
  vb.hidden = true;
}
function runId(d) { const p = n => String(n).padStart(2, '0'); return `DDBB-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; }
function wireDDBB(b, held) {
  view.querySelector('.rc-printhead').hidden = true;
  // The content code is shown on the visible revision line (added on display — the stored text itself is not changed).
  if (held && held.html) view.querySelectorAll('.wr-runid').forEach(x => { if (!x.querySelector('.wr-fp')) x.insertAdjacentHTML('beforeend', ` · <span class="wr-fp">Content ${fingerprint(held.html)}</span>`); });
  present(view, { modeNames: MODE_NAMES }); // five-division layout; reshapes what was written, never rewrites it
  if (held && held.html) { bars05(); donut08(); racBars09(); } // runs only — a published edition (e.g. Dec 4) is left exactly as it was
  controlsToBar();
  const urlMode = new URLSearchParams(location.search).get('mode');
  applyMode(MODE_NAMES[urlMode] ? urlMode : prefMode()); // the "Open briefings in" setting decides how a briefing opens
  fillAbout();
  view.querySelectorAll('[data-mode-pick]').forEach(x => x.onclick = () => applyMode(x.dataset.modePick, false)); // changes this reading only; the default is the setting
  wirePrefs();
  listenReset(); view.querySelectorAll('[data-act=listen]').forEach(ls => ls.onclick = () => listen(ls));
  // An alert or link pointing at a section this mode hides opens the Long briefing there.
  view.querySelectorAll('.wr-doc a[href^="#sec-"]').forEach(a => a.onclick = e => { const t = view.querySelector(a.getAttribute('href')); if (t && (a.dataset.golong || !t.offsetParent)) applyMode('long'); if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth' }); } });
  view.querySelector('[data-act=now]').onclick = () => openDDBB('now', null, { fresh: true });
  const pk = view.querySelector('[data-act=pick]'); if (pk) pk.onchange = () => openDDBB('published', pk.value);
}
async function openDDBB(mode, dateISO, opts = {}) {
  if (mode === 'published' && dateISO === todayISO()) return openDDBB('now'); // today in the archive = today's latest run, not the copy frozen earlier today (which is kept, unchanged, as the record)
  const held = mode === 'now' && !opts.fresh ? await loadRun() : null;
  if (mode === 'now' && !opts.fresh && !held) { // nothing has been generated yet: say so — do not generate on open
    show('view');
    viewerShell('Divine Daily Bread Briefing', 'No briefing has been generated yet', (SHARED_WRITES_ENABLED ? '<div class="rc-note">No briefing run exists yet. Tap <strong>▶ Generate now</strong> to write today’s briefing.</div>' : '<div class="rc-note">No briefing run exists yet. Tap ▶ Generate test preview to build today’s briefing in this browser (test site: nothing is saved to DIMS).</div>'), `<button type="button" class="rc-btn gold" data-act="now">${esc(GEN.btn)}</button>`, { ddbb: true });
    view.querySelector('[data-act=now]').onclick = () => openDDBB('now', null, { fresh: true });
    if (!session) { // the latest run is kept in DIMS and read only when signed in — never fall back to an old copy on this device
      view.querySelector('.rc-note').innerHTML = 'You are signed out. The latest briefing run is kept in DIMS and opens once you sign in. <button type="button" class="rc-btn gold" data-act="signin-run">Sign in</button>';
      view.querySelector('[data-act=signin-run]').onclick = signIn;
    }
    return;
  }
  if (held) { // re-read: the latest run, word for word
    show('view');
    if (held.server && !held.html) { await ensureKJV(); held.html = await serverRunHTML(held); }
    if (held.date !== todayISO()) held.sub = `${held.sub} · <strong>latest run (${esc(longDate(held.date))})</strong> — tap ${esc(GEN.btn)} for today`;
    if (held.integrity && !held._intShown) { held._intShown = true; held.sub = `${held.sub} · ${held.integrity.state === 'mismatch' ? `<strong class="wr-bad">${esc(held.integrity.text)}</strong>` : esc(held.integrity.text)}`; }
    const picker = published.length ? `<select class="rc-select" data-act="pick" aria-label="Choose a published briefing"><option value="" selected disabled>Published archive…</option>${published.map(r => `<option value="${esc(r.briefing_date)}">${esc(longDate(r.briefing_date))}</option>`).join('')}</select>` : '';
    viewerShell('Divine Daily Bread Briefing', `${held.sub} · content ${fingerprint(held.html)}`, held.preview ? previewBanner(held.html) : held.html, `${picker}<button type="button" class="rc-btn gold" data-act="now">${esc(GEN.btn)}</button>`, { ddbb: true });
    wireDDBB(held.b, held); if (held.server) showLiveNow(held); enhanceKPIs(held); return;
  }
  show('view'); view.innerHTML = '<div class="rc-note">Writing the Divine Daily Bread Briefing…</div>';
  let b = null, sub, ctx = null;
  await ensureKJV();
  if (mode !== 'now') { b = dateISO ? published.find(r => r.briefing_date === dateISO) : published[0]; if (!b) mode = 'now'; }
  // A frozen edition is shown exactly as it was published — nothing on it is recomputed.
  if (mode !== 'now' && b && b.frozen && b.frozen.html) {
    const picker = `<select class="rc-select" data-act="pick" aria-label="Choose a published briefing">${published.map(r => `<option value="${esc(r.briefing_date)}"${r.briefing_date === b.briefing_date ? ' selected' : ''}>${esc(longDate(r.briefing_date))}</option>`).join('')}</select>`;
    viewerShell('Divine Daily Bread Briefing', `Published edition · ${esc(longDate(b.briefing_date))} · frozen ${esc(b.frozen.frozen_at || '')}`, b.frozen.html, `${picker}<button type="button" class="rc-btn gold" data-act="now">${esc(GEN.btn)}</button>`, { ddbb: true });
    wireDDBB(b, null); return;
  }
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
      view.innerHTML = '<div class="rc-note">Preparing today’s RHEMA and verifying its supporting passage against the King James Version…</div>';
      try {
        const res = await fetch('/api/gegraptai/rhema', { method: 'POST', headers: aiHeaders(), body: JSON.stringify({ purpose: 'daily', logos_ref: b.logos_scripture_ref, logos_text: b.logos_scripture_text, context: [ctx.projects && ctx.projects.slice(0, 3).map(p => p.title).join('; ')].filter(Boolean).join(' | ') }) });
        const j = res.ok ? await res.json() : null; if (j && j.supporting_text && j.exposition) b._rhemaWord = j;
      } catch { /* fail closed: the report says plainly that no verified RHEMA is shown */ }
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
  const body = `<article class="wr-doc">${head}${await writtenDDBB(b, mode, ctx)}<footer class="wr-foot">${mode === 'now' ? 'Generated at run time from the DIMS modules. Scripture is retrieved word-for-word from the King James Version, never written by the system. LOGOS revelations marked DI² are explanations. The RHEMA exposition is drafted by DI²; its supporting Scripture is verified against the King James Version.' : 'From the published briefing archive (historical record).'} <span class="wr-key"><span class="tag t-scripture">Scripture</span> <span class="tag t-rhema">Rhema</span> <span class="tag t-intel">Intelligence</span> <span class="tag t-directive">Directive</span></span></footer></article>`;
  viewerShell('Divine Daily Bread Briefing', mode === 'now' ? `${sub} · content ${fingerprint(body)}` : sub, mode === 'now' && !SHARED_WRITES_ENABLED ? previewBanner(body) : body, `${picker}<button type="button" class="rc-btn gold" data-act="now">${esc(GEN.btn)}</button>`, { ddbb: true });
  let run = null;
  if (mode === 'now') { run = { date: todayISO(), id: b._runId, sub, html: body, b: { logos_scripture_ref: b.logos_scripture_ref, logos_scripture_text: b.logos_scripture_text, logos_revelation: b.logos_revelation, _rhemaWord: b._rhemaWord || null } }; saveRun(run); }
  wireDDBB(b, run); if (run) enhanceKPIs(run);
  if (opts.freeze && mode === 'now') freezeEdition(body, b); // the edition written to the record is frozen as it reads now
}

// Freeze at publication (Dec 5 review): the record keeps the briefing exactly as written — all three versions —
// so the archive is a true historical record and never recomputes when it is opened later.
async function freezeEdition(html, b) {
  if (!session) return;
  try {
    const frozen = { html, run_id: b._runId || null, frozen_at: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }), version: 'ddbb-v4' };
    const res = await guardedWrite(() => sb.from('ddbb_briefings').update({ frozen }).eq('briefing_date', todayISO()));
    if (res.skipped) return; const { error } = res;
    if (!error) await loadPublished();
  } catch { /* the edition stays readable; it is frozen on the next successful save */ }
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
    ? `${loadLocalRun() ? `<button type="button" class="rc-btn gold" data-run="${r.id}" data-mode="now">📄 Today’s run (${esc(loadLocalRun().id.slice(-6, -4))}:${esc(loadLocalRun().id.slice(-4, -2))})</button><button type="button" class="rc-btn ghost" data-run="${r.id}" data-mode="fresh">↻ New run</button>` : `<button type="button" class="rc-btn gold" data-run="${r.id}" data-mode="now">${esc(GEN.btn)}</button>`}<button type="button" class="rc-btn ghost" data-run="${r.id}" data-mode="published">Published archive</button>`
    : `<button type="button" class="rc-btn" data-run="${r.id}">▶ Run</button>${r.design ? `<button type="button" class="rc-btn ghost" data-edit="${r.id}">${custom ? 'Edit' : 'Copy to designer'}</button>` : ''}${custom ? `<button type="button" class="rc-btn ghost danger" data-del="${r.id}">Delete</button>` : ''}`;
  return `<article class="rc-report${r.special === 'ddbb' ? ' featured' : ''}"><div class="rc-icon" aria-hidden="true">${r.icon || '📄'}</div><div class="rc-meta"><h3>${esc(r.name)}</h3><p>${esc(r.blurb || (src ? src.label : ''))}</p><div class="rc-tags">${src ? `<span class="rc-src">${esc(src.label)}</span>` : ''}${lock}</div></div><div class="rc-actions">${actions}</div></article>`;
}
function renderMenu() {
  const custom = loadCustom();
  menu.innerHTML = `<div class="rc-viewbar no-print"><button type="button" class="rc-btn ghost" data-act="toddbb">← Today’s briefing</button></div><div class="rc-sectionhead"><h3>Reports</h3><span>${BUILTIN.length} standard</span></div>${BUILTIN.map(r => card(r)).join('')}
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
  menu.querySelector('[data-act=toddbb]').onclick = () => openDDBB('now');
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
  $('#dzCancel', designer).onclick = () => openDDBB('now');
  show('designer');
}

/* ---------------- Sign-in + start ---------------- */
async function signIn() { await import('/dome-sign-in.js'); const t = setInterval(async () => { if (await getSession()) { clearInterval(t); await start(); } }, 1500); setTimeout(() => clearInterval(t), 300000); }
async function start() {
  await getSession(); await loadPublished();
  const st = $('#rcStatus');
  // Module page (Dec 5 review): one title, the briefing, Generate, Print — Report Designer in the menu.
  // A status line appears only when something needs doing (signing in).
  if (session) { st.hidden = true; st.innerHTML = ''; }
  else { st.hidden = false; st.innerHTML = '<span class="rc-warn">● Signed out — sign in to read TETELESTAI™ and the briefing archive.</span> <button type="button" class="rc-btn ghost" id="rcSignIn">Sign in</button>'; const si = $('#rcSignIn'); if (si) si.onclick = signIn; }
  renderMenu(); fillAbout();
  // The DOME menu builds "About GEGRAPTAI™" from its template when the page frame is ready — fill it as soon as it appears.
  const aboutWatch = new MutationObserver(() => { if (document.querySelector('[data-gg-about-scripture]:not([data-filled]), [data-gg-prefs]:not([data-filled])')) fillAbout(); });
  aboutWatch.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('load', fillAbout);
}
start().then(() => { const q = new URLSearchParams(location.search); if (q.get('report') === 'menu') show('menu'); else if (q.get('designer')) openDesigner(null); else openDDBB('now'); });
