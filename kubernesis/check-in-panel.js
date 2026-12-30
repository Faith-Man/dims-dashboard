// KUBERNĒSIS Executive Command Center: 3N1 check-ins in Executive Oversight (TASK-0372).
// Production address: signed-in, read-only DIMS data. Every other address: synthetic Test Agent only, no DIMS data read.
// The only write is kubernesis_record_check_in, on the production address, by a signed-in administrator. It is not installed yet. DSCC assesses health; there is no DSCC health feed yet (TASK-0338), so health is UNKNOWN.
import { AGENTS, EVENT_TYPE, STATE_LABEL, TEST_AGENT, KINDS, CONTEXTS, RELEASE_BASES, completion, readAll, summarize, prepareEntry, provenance, safeLink, fmtET, etParts } from './check-in-core.js?v=20261229d';
import { RECORDING, SCENARIOS, recordInMemory } from './check-in-synthetic.js?v=20261229d';

const LIVE_HOST = 'dome-dashboard.dominion1st-integrated-management-system-dims.workers.dev';
const live = location.hostname === LIVE_HOST;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TETELESTAI = '/tetelestai/?task=', LIVE = '<span class="tag t-live">LIVE READ</span>', SYN = '<span class="tag t-illu">TEST · SYNTHETIC</span>';
const UNKNOWN = '<b class="ci-unknown">UNKNOWN</b>', OVERSIGHT = 2, REFRESH_MS = 5 * 60000, PAGE = 1000;
const st = { sb: null, phase: live ? 'loading' : 'synthetic', error: '', rows: [], readAt: null, scan: null, tab: 0, kpi: null, from: null, canRecord: false, scenario: RECORDING, form: {}, note: null, saving: false };

async function client() {
  if (!st.sb) {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    st.sb = createClient('https://sdquzhsylqpbhrmqjqgk.supabase.co', 'sb_publishable_volaz6N52Pc4rdh8a4dfEw_MjJ73How');
  }
  return st.sb;
}
async function load() {
  if (!live) return paint();
  try {
    const sb = await client(), { data: { session } } = await sb.auth.getSession();
    if (!session) { Object.assign(st, { phase: 'signed_out', rows: [], readAt: null, kpi: null, scan: null }); return paint(); }
    const count = () => sb.from('tasks').select('id', { count: 'exact', head: true }).not('queue_position', 'is', null);
    const [ci, status, auto, rac, unscored, open] = await Promise.all([
      readAll(n => sb.from('notifications').select('id,event_type,dedupe_key,metadata,created_at,task:tasks(task_number,title,verification_status)', { count: 'exact' }).eq('event_type', EVENT_TYPE).order('created_at').order('id').range(n, n + PAGE - 1))
        .then(data => ({ data }), error => ({ error })),
      sb.rpc('kubernesis_check_in_status'),
      sb.rpc('tetelestai_list_automations'),
      count().in('system_rac', [1, 2]), count().is('system_rac', null).lt('next_follow_up_date', etParts(new Date()).date), count()
    ]);
    st.kpi = [rac, unscored, open].map(r => r.error ? null : r.count);
    st.scan = auto.error ? null : (auto.data || []).find(a => a.execution_target === 'dims.notification_scan') || null;
    const missing = status.error?.code === 'PGRST202', bad = ci.error || (!missing && status.error);   // PGRST202 = function not installed
    st.from = status.data?.operational_from || null; st.canRecord = status.data?.can_record === true;
    if (bad) Object.assign(st, { phase: 'error', error: bad.message, rows: [], readAt: null });
    else Object.assign(st, { phase: 'ready', error: '', rows: ci.data || [], readAt: new Date() });
  } catch (e) {
    Object.assign(st, { phase: 'error', error: e?.message || 'connection failed', rows: [], readAt: null, kpi: null, scan: null });
  }
  paint();
}
const now = () => live ? new Date() : new Date(st.scenario.now);
const summary = () => live ? summarize(st.rows, now(), st.phase === 'ready', st.from) : summarize(st.scenario.rows, now(), !st.scenario.unreadable, st.scenario.from);

const line = (k, v) => v ? `<p><b>${k}:</b> ${esc(v)}</p>` : '';
const taskLink = t => live ? `<a href="${TETELESTAI}${encodeURIComponent(t)}">${esc(t)}</a>` : esc(t);
function entry(row) {
  const m = row.metadata, link = safeLink(m.evidence_url);
  return `<p class="ci-prov">${esc(provenance(row))}</p>${line('Reported status', m.reported_status)}${line('Next action', m.next_action)}${line('Blocker', m.blocker)}
    ${link ? `<p><b>Evidence:</b> <a href="${esc(link)}" target="_blank" rel="noopener noreferrer">open link</a> (not checked by this panel)</p>` : ''}
    <small>${esc(m.kind)} · recorded ${esc(fmtET(row.created_at))}${m.reported_at ? ` · says it happened ${esc(fmtET(m.reported_at))}` : ''}</small>`;
}
function work(a) {
  const n = a.task.task_number;
  if (a.status === 'completed') { const c = completion(a.last); return `<li>${taskLink(n)}: <b class="${c.verified ? 'ci-ok' : 'ci-warn'}">${esc(c.label)}</b>${line('Completed', a.last.metadata.completed)}</li>`; }
  if (a.status === 'blocked') return `<li>${taskLink(n)}: <b class="ci-bad">BLOCKED</b> ${esc(a.last.metadata.blocker || 'no reason given')} · checkpoints paused</li>`;
  const c = { current: `next checkpoint by ${fmtET(a.dueAt)}`, overdue: `CHECKPOINT OVERDUE since ${fmtET(a.dueAt)}`, paused: 'checkpoints paused by SELAH HOLD' }[a.checkpoint];
  return `<li>${taskLink(n)}: <b>Reported active</b> · <span class="${a.checkpoint === 'overdue' ? 'ci-bad' : ''}">${esc(c)}</span></li>`;
}
function card(a) {
  const latest = a.latest && a.latest !== a.row ? a.latest : null;
  return `<article class="ci-card ci-${a.state}"><h4>${esc(a.name)} <small>${esc(a.role)}</small></h4>
    ${a.holds.map(h => `<p class="ci-hold">✋ SELAH HOLD · ${esc(h.row.metadata.hold_reason)} · declared by ${esc(h.row.metadata.hold_by)} (reported), ${esc(fmtET(h.row.created_at))}${h.claim ? '<br>Release REPORTED but not confirmed from Dominion1st’s own sign-in. HOLD stays in force.' : ''}</p>`).join('')}
    ${a.critical.map(c => `<p class="ci-hold">🚨 CRITICAL · second channel: ${esc(c.metadata.second_channel ? c.metadata.second_channel + ' (reported)' : 'NOT CONFIRMED')} · independently checked: NOT CONFIRMED</p>`).join('')}
    <p class="ci-state">Daily: ${esc(STATE_LABEL[a.state])}</p>${a.row ? entry(a.row) : ''}${latest ? `<p><b>Latest event</b></p>${entry(latest)}` : ''}
    <p><b>Assignments</b></p>${a.assignments.length ? `<ul>${a.assignments.map(work).join('')}</ul>` : `<p>${a.state === 'unknown' ? UNKNOWN : 'None recorded.'}</p>`}
    <dl><dt>CONTEXT</dt><dd><b class="ci-ctx-${esc(a.context)}">${esc(a.context)}</b>${a.context === 'UNKNOWN' ? '' : ' (reported)'}</dd><dt>Identity</dt><dd>${UNKNOWN}</dd><dt>Connection</dt><dd>${UNKNOWN}</dd><dt>Health (DSCC)</dt><dd>${UNKNOWN}</dd></dl></article>`;
}
const BLANK = () => ({ agent: live ? '' : TEST_AGENT.key, kind: 'daily', source: 'relayed', event_ref: crypto.randomUUID() });
st.form = BLANK();
const opts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}"${v === (cur || '') ? ' selected' : ''}>${esc(l)}</option>`).join('');
const activeHolds = agent => { const s = summary(), a = live ? s.agents.find(x => x.key === agent) : s.test; return (a?.holds || []).map(h => [h.row.dedupe_key, `${h.row.metadata.hold_reason} (${fmtET(h.row.created_at)})`]); };
function recorder() {
  const f = st.form, inp = (k, l, max = 500) => `<label>${l}<input data-ci="${k}" maxlength="${max}" value="${esc(f[k])}" autocomplete="off"></label>`;
  const sel = (k, l, list) => `<label>${l}<select data-ci="${k}">${opts(list, f[k])}</select></label>`;
  return `<form id="ciForm" class="ci-form" novalidate><h4>Record a check-in${live ? '' : ' · TEST AGENT ONLY'}</h4>
    <div class="ci-fields">${live ? sel('agent', 'Agent', [['', 'Choose…'], ...AGENTS.map(a => [a.key, a.name])]) : '<label>Agent<input value="Test Agent (synthetic)" disabled></label>'}
    ${sel('kind', 'Kind', KINDS.map(k => [k, k === 'hold' ? 'SELAH HOLD' : k[0].toUpperCase() + k.slice(1)]))}${sel('source', 'How it arrived', [['relayed', 'Relayed by someone'], ['direct', 'Claims to be direct']])}
    ${f.source === 'relayed' ? inp('relayed_by', 'Relayed by', 80) : ''}${inp('reported_status', 'Reported status')}${f.kind === 'daily' ? '' : inp('task_number', ['critical', 'hold'].includes(f.kind) ? 'TETELESTAI task (optional)' : 'TETELESTAI task', 20)}
    ${inp('next_action', 'Next action')}${f.kind === 'completed' ? inp('completed', 'What was completed') : ''}${f.kind === 'blocked' ? inp('blocker', 'Blocker') : ''}${f.kind === 'critical' ? inp('second_channel', 'Second channel used') : ''}${inp('evidence_url', 'Evidence link (https)')}
    ${sel('context', 'CONTEXT', [['', 'Not reported'], ...CONTEXTS.map(c => [c, c])])}${f.kind === 'hold' ? sel('hold', 'HOLD action', [['', 'Choose…'], ['on', 'Declare HOLD'], ['off', 'Release HOLD']]) + inp('hold_by', 'Declared or released by') + inp('hold_reason', 'Reason') : ''}
    ${f.kind === 'hold' && f.hold === 'off' ? sel('release_of', 'HOLD to release', [['', 'Choose…'], ...activeHolds(f.agent)]) + sel('release_basis', 'Authorized by', [['', 'Choose…'], ...Object.entries(RELEASE_BASES)]) : ''}</div>
    <button type="submit" id="ciSave"${st.saving ? ' disabled' : ''}>${st.saving ? 'Recording…' : 'Record entry'}</button> <span id="ciNote" role="status" class="${st.note?.ok ? 'ci-ok' : 'ci-warn'}">${esc(st.note?.text)}</span>
    <p><small>${live ? 'Saved to DIMS notifications, in-app only.' : 'Kept in this browser tab only. Nothing is saved to DIMS.'} The date and time are set when it is recorded. Every entry is marked NOT VERIFIED. One daily check-in per agent per day: the first one stands.</small></p></form>`;
}
async function save(ev) {
  ev.preventDefault();
  if (st.saving) return;
  const p = prepareEntry(st.form);
  if (!p.ok) { st.note = { text: p.errors.join(' ') }; return paint(); }
  let out;
  if (!live) out = recordInMemory(RECORDING.rows, st.form);
  else {
    st.saving = true; st.note = null; paint();
    try {
      const { data, error } = await (await client()).rpc('kubernesis_record_check_in', { p_entry: p.entry });
      out = error ? { error: error.code === 'PGRST202' ? 'Recording is not installed in DIMS yet.' : error.message } : data;
    } catch (e) { out = { error: `${e?.message || 'Connection failed'}. It may or may not have been recorded. Try again: a repeat cannot create a second record.`, unsure: true }; }
    st.saving = false;
  }
  if (out?.recorded === true) { st.note = { ok: true, text: `Recorded. ${live ? '' : 'Test tab only.'}` }; st.form = { ...BLANK(), agent: st.form.agent, relayed_by: st.form.relayed_by }; }
  else if (out?.duplicate === true) st.note = { text: 'Not recorded: this check-in already exists. The first one stands.' };
  else st.note = { text: out?.unsure ? out.error : `Nothing was recorded. ${out?.error || 'DIMS gave no confirmation.'}` };
  if (live) await load(); else paint();
}
function panel() {
  const s = summary();
  // On the test site the three real agents are never read, so they stay UNKNOWN whatever the scenario shows.
  const team = live ? s.agents : summarize([], now(), false).agents;
  const test = live ? s.test : s.readable ? (s.test || summarizeEmptyTest(s)) : { ...summarize([], now(), false).agents[0], ...TEST_AGENT };
  const msg = !live ? 'This is the test site. Oversight and check-ins do not read or write DIMS here, so the three real agents show UNKNOWN. Only the synthetic Test Agent below is exercised. <b>The DI² panel is separate:</b> after sign-in it may access live systems. Do not use its Ask, Save, Apply corrections, Replace original or Acknowledge buttons in this test.'
    : st.phase === 'loading' ? 'Reading check-ins…'
    : st.phase === 'signed_out' ? 'Check-ins are private. Sign in to read them. Until then every state is UNKNOWN. <button type="button" id="ciSignIn">Sign in</button>'
    : st.phase === 'error' ? `Could not read check-ins: ${esc(st.error)}. Every state is UNKNOWN.`
    : !s.operational ? `<b>Not yet operational.</b> ${st.from ? `The first check-in is due ${esc(st.from)} by 9:00 AM ET.` : 'Check-ins cannot be recorded in DIMS yet.'} No agent is late or missed.`
    : s.anyEver ? '' : '<b>No check-in has ever been recorded.</b> “Missed” means only that no record exists. It does not say whether an agent was working.';
  const received = live && s.received != null ? (s.operational || s.received ? `${s.received} of ${AGENTS.length}` : 'Not yet operational') : 'UNKNOWN';
  const picker = live ? '' : `<label for="ciScenario"><b>Test scenario</b></label> <select id="ciScenario">${SCENARIOS.map(x => `<option value="${x.key}"${x === st.scenario ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select><p><small>Test clock: ${esc(fmtET(now()))}</small></p>${st.scenario.recording ? recorder() : ''}`;
  return `<section class="ci" aria-labelledby="ciTitle"><div class="ci-head"><h3 id="ciTitle">3N1 CHECK-INS ${live ? LIVE : SYN}</h3>${live ? '<button type="button" id="ciRefresh">Refresh</button>' : ''}</div>
    <p class="ci-rule">Daily check-in due <b>9:00 AM ET</b> · missed at <b>11:00 AM ET</b> · checkpoint every <b>90 minutes</b> during an active assignment only · received today: <b>${received}</b></p>
    ${msg ? `<p class="notice" role="status">${msg}</p>` : ''}
    <div class="ci-grid">${team.map(card).join('')}</div>
    ${test ? `<div class="ci-test"><h4>TEST AREA · synthetic, never counted</h4>${picker}<div aria-live="polite">${card(test)}</div></div>` : ''}
    ${live && st.phase === 'ready' && st.canRecord ? recorder() : ''}
    ${s.invalid.length ? `<p class="ci-warn">⚠ ${s.invalid.length} record(s) rejected and not counted: ${esc([...new Set(s.invalid.flatMap(i => i.errors))].join('; '))}.</p>` : ''}
    <small>${live ? (st.readAt ? `Read ${esc(fmtET(st.readAt))}. Refreshes every 5 minutes while open. ` : 'Not read yet. ') : ''}Everything an entry says is reported, not verified. Completion counts as verified only when TETELESTAI says so. DSCC assesses health and has no feed yet (TASK-0338). The 6:30 AM ET daily verification is separate and unchanged. In-app only: recording sends no email or webhook, and cannot verify or close a task. A critical alert still needs a second channel under DIMS-POL-0003.${st.scan ? ` Existing notification scan (not a check-in job): last ran ${esc(st.scan.last_run_at ? fmtET(st.scan.last_run_at) : 'never')}, ${esc(st.scan.latest_run_status || 'result unknown')}.` : ''}</small></section>`;
}
function summarizeEmptyTest(s) { return { ...s.agents[0], ...TEST_AGENT }; }   // no rows: same clock rules, no entries

function paint() {
  const s = live ? summary() : null, off = live ? 'UNKNOWN' : 'Not read';
  ['kpiRac', 'kpiUnscored', 'kpiOpen'].forEach((id, i) => { if ($(id)) $(id).textContent = st.kpi?.[i] ?? off; });
  if ($('kpiCheck')) $('kpiCheck').textContent = s?.received == null ? off : !s.operational && !s.received ? 'Not yet' : `${s.received}/${AGENTS.length}`;
  if ($('kpiAsOf')) $('kpiAsOf').textContent = !live ? 'Test site: these numbers are not read from DIMS.' : st.readAt ? `Read ${fmtET(st.readAt)}.` : st.phase === 'signed_out' ? 'Sign in to read live numbers.' : st.phase === 'error' ? 'Could not read live numbers.' : 'Reading…';
  if (!live) for (const t of document.querySelectorAll('#content .t-live, #kpiTitle .t-live')) if (t.textContent === 'LIVE READ') t.textContent = 'NOT READ ON TEST';
  if (st.tab !== OVERSIGHT) return;
  let host = $('checkIns');
  if (!host) { host = document.createElement('div'); host.id = 'checkIns'; $('content').prepend(host); }
  const focus = document.activeElement?.id;
  host.innerHTML = panel();
  if ($('ciRefresh')) $('ciRefresh').onclick = load;
  if ($('ciSignIn')) $('ciSignIn').onclick = async () => { await import('/dome-sign-in.js'); window.domeShowSignIn?.(); };
  if ($('ciScenario')) $('ciScenario').onchange = e => { st.scenario = SCENARIOS.find(x => x.key === e.target.value); paint(); };
  if ($('ciForm')) {
    $('ciForm').onsubmit = save;
    for (const el of document.querySelectorAll('[data-ci]')) {
      const k = el.dataset.ci;
      el.oninput = () => { st.form[k] = el.value; };
      if (el.tagName === 'SELECT') el.onchange = () => { st.form[k] = el.value; st.note = null; paint(); document.querySelector(`[data-ci="${k}"]`)?.focus(); };
    }
  }
  if (['ciRefresh', 'ciScenario', 'ciSave'].includes(focus)) $(focus)?.focus();
}

// Read-only DEA queue and unscored list, replacing the Dec 15 snapshot. DEA's own queue_position is shown, never recalculated.
window.liveTasks = async kind => {
  const title = kind === 'rac' ? 'Top of the DEA queue' : 'Unscored work overdue for RAC';
  const say = h => window.pop(`<h2>${title} ${live ? LIVE : SYN}</h2>${h}`);
  if (!live) return say('<p class="notice">Test site: this list is not read from DIMS. On the production site it reads TETELESTAI after sign-in.</p>');
  say('<p>Reading…</p>');
  try {
    const sb = await client(), { data: { session } } = await sb.auth.getSession();
    if (!session) return say('<p class="notice">TETELESTAI tasks are private. Sign in from Executive Oversight to read them.</p>');
    let q = sb.from('tasks').select('task_number,title,status,system_rac,queue_position').not('queue_position', 'is', null).order('queue_position');
    q = kind === 'rac' ? q.in('system_rac', [1, 2]).limit(8) : q.is('system_rac', null).lt('next_follow_up_date', etParts(new Date()).date).limit(50);
    const { data, error } = await q;
    if (error) throw error;
    say(`<p class="notice">Read ${esc(fmtET(new Date()))}. Read-only.</p>` + (data.length ? window.list(data.map(t => ['#' + esc(t.queue_position), taskLink(t.task_number), t.system_rac ? 'RAC ' + esc(t.system_rac) : 'No RAC', esc(t.title), esc(t.status)])) : '<p>None.</p>'));
  } catch (e) { say(`<p class="notice">Could not read TETELESTAI: ${esc(e?.message || 'connection failed')}. State UNKNOWN.</p>`); }
};

const baseShow = window.show;
window.show = i => { st.tab = i; baseShow(i); paint(); };
const fromHash = () => { if (location.hash === '#oversight') window.show(OVERSIGHT); };
addEventListener('hashchange', fromHash);
fromHash(); paint(); load();
if (live) {
  const typing = () => !!document.activeElement?.dataset?.ci;
  setInterval(() => { if (!document.hidden && !typing()) paint(); }, 60000);
  setInterval(() => { if (!document.hidden && !typing()) load(); }, REFRESH_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (!st.readAt || Date.now() - st.readAt > REFRESH_MS)) load(); });
}
