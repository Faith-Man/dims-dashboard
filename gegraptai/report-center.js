// GEGRAPTAI™ Report Center (owner correction 2026-12-04, ZK-2026-1203-01).
// The module IS the report center: a Reports menu (DDBB first), a viewer that runs any report,
// and an Access-style Report Designer (pick a source, fields, filters, sort, layout → run → save).
// Reads only. Saved designs live in this browser (localStorage) until database storage is approved.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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
    fields: { briefing_date: 'Date', status: 'Status', logos_scripture_ref: 'LOGOS', rhema_scripture_ref: 'RHEMA', world_intel: 'World intel', directives: 'Directives' } }
};
const OPS = { eq: 'equals', neq: 'does not equal', like: 'contains', gte: 'is at least', lte: 'is at most', empty: 'is empty', notempty: 'is not empty' };

/* ---------------- Built-in reports (the Reports menu) ---------------- */
const BUILTIN = [
  { id: 'ddbb', name: 'Divine Daily Bread Briefing (DDBB)', icon: '🍞', special: 'ddbb', blurb: 'The daily Kingdom briefing — what do I need to know, what requires my attention, what should I do. Published each morning at 6:00 AM; run it on demand any time.' },
  { id: 'priority', name: 'TETELESTAI™ Priority Report', icon: '⚔️', blurb: 'Open projects ranked by RAC and DEA rank — what matters most right now.', design: { source: 'projects', fields: ['project_number', 'title', 'system_rac', 'dea_rank_in_rac', 'readiness', 'action_owner', 'next_action', 'percent_complete'], filters: [{ f: 'status', op: 'neq', v: 'closed' }, { f: 'status', op: 'neq', v: 'complete' }], sort: 'system_rac', dir: 'asc', limit: 20, layout: 'table' } },
  { id: 'opentasks', name: 'Open Tasks by RAC', icon: '✅', blurb: 'Every open task, highest risk first.', design: { source: 'tasks', fields: ['task_number', 'title', 'system_rac', 'readiness', 'action_owner', 'next_action', 'target_date'], filters: [], openOnly: true, sort: 'system_rac', dir: 'asc', limit: 50, layout: 'table' } },
  { id: 'verify', name: 'Awaiting Verification', icon: '🔎', blurb: 'Work reported complete that still needs your verification.', design: { source: 'tasks', fields: ['task_number', 'title', 'completed_date', 'action_owner', 'next_action'], filters: [{ f: 'verification_status', op: 'neq', v: 'verified_closed' }, { f: 'status', op: 'eq', v: 'reported_complete' }], sort: 'completed_date', dir: 'desc', limit: 50, layout: 'table' } },
  { id: 'peace', name: 'Peace & Safety Daily Summary', icon: '🛡️', special: 'peace', blurb: 'The latest GRĒGOREŌ™ watch brief: overview, ranked watchpoints, and the Scripture anchor.' },
  { id: 'catalog', name: 'Teaching Library Catalog', icon: '📚', blurb: 'Published teachings in YARATHĒKĒ™, newest first.', design: { source: 'teachings', fields: ['title', 'series', 'content_type', 'scripture', 'published_date'], filters: [{ f: 'status', op: 'eq', v: 'published' }], sort: 'published_date', dir: 'desc', limit: 100, layout: 'table' } }
];
const STORE = 'gegraptai.customReports.v1';
const loadCustom = () => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } };
const saveCustom = list => { try { localStorage.setItem(STORE, JSON.stringify(list)); return true; } catch { return false; } };

let session = null;
async function getSession() { try { const { data } = await sb.auth.getSession(); session = data && data.session; } catch { session = null; } return session; }

/* ---------------- Query engine ---------------- */
async function runDesign(d) {
  const src = SOURCES[d.source];
  if (!src) throw new Error('Unknown data source');
  if (src.auth && !session) return { needsSignIn: true, rows: [] };
  const cols = [...new Set([...(d.fields || []), ...(d.openOnly ? ['status'] : [])])];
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
  return { rows };
}

function cell(v) {
  if (v == null || v === '') return '<span class="rc-dim">—</span>';
  if (typeof v === 'object') return esc(Array.isArray(v) ? v.join(', ') : JSON.stringify(v));
  if (/^\d{4}-\d{2}-\d{2}/.test(String(v))) return esc(shortDate(String(v).slice(0, 10)));
  return esc(dec(v));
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
  return [d.fields.map(k => q(src.fields[k] || k)).join(','), ...rows.map(r => d.fields.map(k => q(typeof r[k] === 'object' && r[k] ? JSON.stringify(r[k]) : r[k])).join(','))].join('\n');
}

/* ---------------- DDBB (report #1) ---------------- */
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
async function ddbbHTML(b, dateISO, live) {
  const S = (b && b.sections) || {};
  const watchSec = sec('H', 'Peace &amp; Safety Watch', 'intel', peaceHTML(await latestPeace(dateISO)), '<a class="ddbb-more" href="/gregoreo/">Full analysis in GRĒGOREŌ™ →</a>');
  const noWord = live && !b.logos_scripture_ref && !b.rhema_scripture_ref
    ? '<div class="rc-note">LOGOS and RHEMA come from the published morning briefing. None is published for today yet, so this on-demand run carries the live intelligence sections only.</div>' : '';
  return noWord + [
    sec('B', '60-Second Executive Brief', 'intel', val(S.executive_brief)),
    sec('C', 'Scripture Foundation', 'scripture', val(S.scripture_foundation || S.everyday_everything)),
    sec('D', 'LOGOS — What Has God Said?', 'scripture', word(b.logos_scripture_ref, b.logos_scripture_text, b.logos_revelation)),
    sec('E', 'RHEMA — Today’s Emphasis', 'rhema', word(b.rhema_scripture_ref, b.rhema_scripture_text, b.rhema_revelation), '<a class="ddbb-more" href="/neshamah/">RHEMA archive &amp; teaching →</a>'),
    sec('F', 'DI Executive Brief — Since Your Last Briefing', 'intel', val(S.since_last)),
    sec('G', 'World Intelligence', 'intel', val(b.world_intel)),
    watchSec,
    sec('I', 'Bridge Intelligence — What Does This Mean for Dominion1st?', 'intel', val(b.bridge_intel)),
    sec('I·2', 'Personal Intelligence', 'intel', val(b.personal_intel)),
    sec('J', 'DOME Command Status', 'intel', val(S.command_status)),
    sec('K', 'Teaching Continuity', 'intel', val(S.teaching_continuity), '<a class="ddbb-more" href="/yaratheke/">YARATHĒKĒ™ →</a>'),
    sec('L', 'OrEl™ Content Intelligence', 'intel', val(S.orel)),
    sec('M', 'Divine Directives', 'directive', val(b.directives)),
    sec('N', 'Today’s Priorities', 'directive', val(S.priorities)),
    sec('O', 'Top Projects &amp; Tasks', 'intel', val(b.top_tasks), '<a class="ddbb-more" href="/tetelestai/">Full records in TETELESTAI™ →</a>'),
    sec('P', 'Calendar &amp; Commitments', 'intel', val(S.calendar)),
    sec('Q', 'Communications', 'intel', val(S.communications)),
    sec('R', 'Watchlist', 'intel', val(S.watchlist)),
    sec('S', 'Dominion1st Declaration &amp; Confession', 'plain', val(b.confession)),
    sec('S·2', 'Prayer Focus', 'plain', val(S.prayer_focus)),
    sec('T', 'Dominion1st Oversight', 'intel', val(S.oversight) + val(b.dominion_status)),
    sec('U', 'Today’s Bread', 'plain', val(S.todays_bread))
  ].join('');
}
let published = [];
async function loadPublished() {
  if (!session) { published = []; return; }
  const { data, error } = await sb.from('ddbb_briefings').select('*').order('briefing_date', { ascending: false }).limit(200);
  published = (!error && data) ? data.filter(r => !r.status || !/draft/i.test(r.status)) : [];
}
// On-demand run: builds today's briefing from live module records; LOGOS/RHEMA/directives/confession
// are carried from today's published briefing only (never invented).
async function runDDBBNow() {
  const t = todayISO(), pub = published.find(r => r.briefing_date === t) || {};
  const b = { ...pub, briefing_date: t, sections: { ...(pub.sections || {}) } };
  const notes = [];
  if (session) {
    const [{ data: projects }, { data: tasks }] = await Promise.all([
      sb.from('projects').select('project_number,title,status,priority,system_rac,dea_rank_in_rac,stream').order('system_rac', { ascending: true }).order('dea_rank_in_rac', { ascending: true }).limit(80),
      sb.from('tasks').select('task_number,title,status,system_rac,readiness,verification_status,target_date,next_action').order('system_rac', { ascending: true }).limit(400)
    ]);
    const openP = (projects || []).filter(p => !OPEN.includes(String(p.status).toLowerCase()));
    const openT = (tasks || []).filter(x => !OPEN.includes(String(x.status).toLowerCase()) && x.status !== 'reported_complete');
    const awaiting = (tasks || []).filter(x => x.status === 'reported_complete' && x.verification_status !== 'verified_closed');
    const overdue = openT.filter(x => x.target_date && x.target_date < t);
    b.top_tasks = openP.slice(0, 10).map(p => ({ title: p.title, number: p.project_number, status: p.status, rac: p.system_rac, stream: p.stream }));
    b.sections.priorities = b.sections.priorities || openT.filter(x => x.readiness === 'ready').slice(0, 10).map(x => ({ title: x.title, number: x.task_number, rac: x.system_rac }));
    b.sections.watchlist = b.sections.watchlist || awaiting.slice(0, 10).map(x => ({ title: x.title, number: x.task_number, status: 'awaiting your verification' }));
    notes.push(`${openP.length} open projects`, `${openT.length} open tasks`, `${openT.filter(x => Number(x.system_rac) <= 2).length} at RAC 1–2`, `${overdue.length} past target date`, `${awaiting.length} awaiting your verification`);
  } else notes.push('Sign in to include TETELESTAI™ projects and tasks');
  const { data: teach } = await sb.from('teachings').select('title,series,published_date').eq('status', 'published').order('published_date', { ascending: false, nullsFirst: false }).limit(3);
  if (teach && teach.length) b.sections.teaching_continuity = b.sections.teaching_continuity || teach.map(x => ({ title: x.title, stream: x.series, status: x.published_date ? 'published ' + shortDate(x.published_date) : '' }));
  const w = await latestPeace(t);
  if (w && w.risk_barometer) notes.push(`Peace & Safety: ${w.risk_barometer.global_risk || 'monitored'}`);
  if (!b.sections.executive_brief) b.sections.executive_brief = 'Generated from live module records at ' + nowStamp() + ' — ' + notes.join(' · ') + '.';
  return b;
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
async function openDDBB(mode, dateISO) {
  show('view'); view.innerHTML = '<div class="rc-note">Running the Divine Daily Bread Briefing…</div>';
  let b, sub;
  if (mode === 'now') { b = await runDDBBNow(); sub = `On-demand run · ${esc(nowStamp())} · not a published briefing`; }
  else { b = dateISO ? published.find(r => r.briefing_date === dateISO) : published[0]; sub = b ? `Published briefing · ${esc(longDate(b.briefing_date))}` : ''; }
  const picker = published.length ? `<select class="rc-select" data-act="pick" aria-label="Choose a published briefing">${published.map(r => `<option value="${esc(r.briefing_date)}"${b && r.briefing_date === b.briefing_date && mode !== 'now' ? ' selected' : ''}>${esc(longDate(r.briefing_date))}</option>`).join('')}</select>` : '';
  const tools = `${picker}<button type="button" class="rc-btn" data-act="now">▶ Run now</button>`;
  const head = `<section class="ddbb-head"><div class="ddbb-kicker">GEGRAPTAI™ · DIVINE DAILY BREAD BRIEFING</div><h2 class="ddbb-title">DDBB</h2><div class="ddbb-date">${esc(longDate(b ? b.briefing_date : todayISO()))}</div><p class="ddbb-mission">What do I need to know? · What requires my attention? · What should I do?</p><div class="ddbb-legend"><span class="tag t-scripture">Scripture</span><span class="tag t-rhema">Rhema / Prophetic</span><span class="tag t-intel">Intelligence</span><span class="tag t-directive">Directive</span></div></section>`;
  let body;
  if (!b) body = head + `<div class="ddbb-empty"><strong>No published briefing ${session ? 'is available yet' : 'can be shown while signed out'}.</strong><br>The DDBB is published each morning at 6:00 AM and appears here. Use <b>▶ Run now</b> to build today’s briefing from live module records.</div>` + `<div class="ddbb-doc">${sec('H', 'Peace &amp; Safety Watch', 'intel', peaceHTML(await latestPeace(todayISO())))}</div>`;
  else body = head + `<div class="ddbb-doc">${await ddbbHTML(b, b.briefing_date, mode === 'now')}</div>`;
  viewerShell('Divine Daily Bread Briefing (DDBB)', sub || 'Latest published briefing', body, tools);
  view.querySelector('[data-act=now]').onclick = () => openDDBB('now');
  const pk = view.querySelector('[data-act=pick]'); if (pk) pk.onchange = () => openDDBB('published', pk.value);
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
    const { rows, needsSignIn } = await runDesign(d);
    if (needsSignIn) { viewerShell(name, esc(src.label), `<div class="rc-note">This report reads ${esc(src.label)}, which requires signing in. <button type="button" class="rc-btn" data-act="signin">Sign in</button></div>`); view.querySelector('[data-act=signin]').onclick = signIn; return; }
    viewerShell(name, `${esc(src.label)} · ${rows.length} record${rows.length === 1 ? '' : 's'} · run ${esc(nowStamp())}`, renderRows(d, rows), '<button type="button" class="rc-btn ghost" data-act="csv">⬇ CSV</button>');
    view.querySelector('[data-act=csv]').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toCSV(d, rows)], { type: 'text/csv' })); a.download = name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '_') + '.csv'; a.click(); };
  } catch (e) { viewerShell(name, esc(src.label), `<div class="rc-note">The report could not run: ${esc(e.message)}</div>`); }
}

/* ---------------- Reports menu ---------------- */
function card(r, custom) {
  const src = r.design ? SOURCES[r.design.source] : null;
  const lock = src && src.auth && !session ? '<span class="rc-lock">Sign-in required</span>' : '';
  const actions = r.special === 'ddbb'
    ? `<button type="button" class="rc-btn" data-run="${r.id}" data-mode="published">Open latest</button><button type="button" class="rc-btn gold" data-run="${r.id}" data-mode="now">▶ Run now</button>`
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
    if (r.special === 'ddbb') openDDBB(b.dataset.mode); else if (r.special === 'peace') openPeace(); else openDesign(r.design, r.name);
  });
  menu.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { const r = all.find(x => x.id === b.dataset.edit); openDesigner(r, !custom.includes(r)); });
  menu.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (!confirm('Delete this custom report?')) return; saveCustom(loadCustom().filter(x => x.id !== b.dataset.del)); renderMenu(); });
  menu.querySelector('[data-act=new]').onclick = () => openDesigner(null);
}

/* ---------------- Report Designer (Access-style) ---------------- */
let editing = null;
function openDesigner(r, asCopy) {
  editing = r && !asCopy ? r.id : null;
  const d = r && r.design ? JSON.parse(JSON.stringify(r.design)) : { source: 'projects', fields: ['project_number', 'title', 'system_rac', 'action_owner'], filters: [], sort: 'system_rac', dir: 'asc', limit: 25, layout: 'table' };
  const name = r ? (asCopy ? r.name + ' (copy)' : r.name) : '';
  designer.innerHTML = `<div class="rc-designer">
    <div class="rc-step"><span>1</span><label>Report name<input class="rc-input" id="dzName" value="${esc(name)}" placeholder="e.g. RAC 1–2 projects for this week"></label></div>
    <div class="rc-step"><span>2</span><label>Report on<select class="rc-input" id="dzSource">${Object.entries(SOURCES).map(([k, s]) => `<option value="${k}"${k === d.source ? ' selected' : ''}>${esc(s.label)}${s.auth ? ' — sign-in' : ''}</option>`).join('')}</select></label></div>
    <div class="rc-step"><span>3</span><div class="rc-grow"><div class="rc-lbl">Fields to show <small>(first field is the headline)</small></div><div id="dzFields" class="rc-fieldgrid"></div></div></div>
    <div class="rc-step"><span>4</span><div class="rc-grow"><div class="rc-lbl">Filters</div><div id="dzFilters"></div><button type="button" class="rc-btn ghost" id="dzAddFilter">＋ Add filter</button><label class="rc-check"><input type="checkbox" id="dzOpen"${d.openOnly ? ' checked' : ''}> Open items only (hide completed / closed)</label></div></div>
    <div class="rc-step"><span>5</span><div class="rc-grow rc-row"><label>Sort by<select class="rc-input" id="dzSort"></select></label><label>Order<select class="rc-input" id="dzDir"><option value="asc"${d.dir !== 'desc' ? ' selected' : ''}>Ascending</option><option value="desc"${d.dir === 'desc' ? ' selected' : ''}>Descending</option></select></label><label>Limit<input class="rc-input" id="dzLimit" type="number" min="1" max="500" value="${Number(d.limit) || 25}"></label></div></div>
    <div class="rc-step"><span>6</span><div class="rc-grow"><div class="rc-lbl">Layout</div><div class="rc-layouts">${[['table', '▦ Table'], ['cards', '▤ Cards'], ['list', '☰ List']].map(([k, l]) => `<label class="rc-layout"><input type="radio" name="dzLayout" value="${k}"${(d.layout || 'table') === k ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div></div></div>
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
    layout: (designer.querySelector('input[name=dzLayout]:checked') || {}).value || 'table'
  });
  const err = $('#dzErr', designer);
  designer.addEventListener('input', () => { err.textContent = ''; });
  const check = (needName) => { const x = read(); if (!x.fields.length) { err.textContent = 'Choose at least one field.'; return null; } if (needName && !$('#dzName', designer).value.trim()) { err.textContent = 'Give the report a name first.'; return null; } return x; };
  $('#dzRun', designer).onclick = () => { const x = check(false); if (x) openDesign(x, $('#dzName', designer).value.trim() || 'Custom report'); };
  $('#dzSave', designer).onclick = () => {
    const x = check(true); if (!x) return;
    const list = loadCustom(), nm = $('#dzName', designer).value.trim(), src = SOURCES[x.source];
    const rec = { id: editing || 'c' + Date.now(), name: nm, icon: '🧩', blurb: `${src.label} · ${x.fields.length} fields · ${x.layout}`, design: x };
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
start();
