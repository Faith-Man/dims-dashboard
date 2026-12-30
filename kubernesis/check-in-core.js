// 3N1 check-in rules (TASK-0372; design ruling 2026-12-29). Pure functions: no network, no database, no DOM.
// A check-in is one row in public.notifications, written through the existing dims_internal.enqueue_notification:
//   entity_type 'system' or 'task' (the table allows only system/project/task) · event_type 'agent_check_in'
//   task_id     the TETELESTAI task (required for started/checkpoint/blocked/completed)
//   dedupe_key  daily: 'agent_check_in:<agent>:<YYYY-MM-DD ET>:daily'   events: '...:<kind>:<event_ref>'  (unique in the database)
//   metadata    { agent, check_in_date, kind, event_ref, source: 'relayed'|'direct', relayed_by, reported_at, reported_status,
//                 completed, next_action, blocker, evidence_url, context, second_channel,
//                 hold: 'on'|'off', hold_by, hold_reason, release_of, release_basis,      (kind 'hold' only)
//                 recorded_by }                                                          (set by the database, never by the entry)
// Synthetic rows: agent 'test-agent' only, dedupe_key starting 'TEST:', metadata.test = true. Test Agent is not a 3N1 member.
export const EVENT_TYPE = 'agent_check_in';
export const TZ = 'America/New_York';
export const DEADLINE_MIN = 9 * 60, MISSED_MIN = 11 * 60, CHECKPOINT_MIN = 90;
export const KINDS = ['daily', 'started', 'checkpoint', 'blocked', 'completed', 'critical', 'hold'];
export const RELEASE_BASES = { dominion1st_authorization: 'Dominion1st’s authorization', second_channel_verification: 'Completed second-channel verification' };
const TASK_KINDS = ['started', 'checkpoint', 'blocked', 'completed'];
export const CONTEXTS = ['GREEN', 'AMBER', 'RED', 'UNKNOWN'];
export const AGENTS = [
  { key: 'nikao', name: 'Nikao', role: 'Coordination' },
  { key: 'claude', name: 'Claude', role: 'Technical delivery' },
  { key: 'chatgpt', name: 'ChatGPT', role: 'Design authority and verification' }
];
export const TEST_AGENT = { key: 'test-agent', name: 'Test Agent', role: 'SYNTHETIC · not a 3N1 member' };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/, REF_RE = /^[A-Za-z0-9._-]{1,64}$/;
const text = v => typeof v === 'string' ? v.trim() : '';
const ms = v => new Date(v ?? NaN).getTime();

export function etParts(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) + (d.getUTCSeconds() + d.getUTCMilliseconds() / 1000) / 60 };
}
export function fmtET(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return 'time unknown';
  return new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d) + ' ET';
}
export const dedupeKey = (agent, date, kind = 'daily', ref = '', test = false) => `${test ? 'TEST:' : ''}${EVENT_TYPE}:${agent}:${date}:${kind}${kind === 'daily' ? '' : ':' + ref}`;
export const isTest = row => text(row?.dedupe_key).startsWith('TEST:') || row?.metadata?.test === true || text(row?.metadata?.agent) === TEST_AGENT.key;

export function validate(row, now = new Date()) {
  const errors = [], m = row?.metadata && typeof row.metadata === 'object' ? row.metadata : {}, test = isTest(row);
  const agent = text(m.agent), date = text(m.check_in_date), kind = text(m.kind), ref = text(m.event_ref);
  if (row?.event_type !== EVENT_TYPE) errors.push('wrong event type');
  if (test) { if (!(agent === TEST_AGENT.key && m.test === true && text(row.dedupe_key).startsWith('TEST:'))) errors.push('test row is not fully labeled as a test'); }
  else if (!AGENTS.some(a => a.key === agent)) errors.push('unknown agent');
  if (!DATE_RE.test(date)) errors.push('check-in date missing or malformed');
  if (!KINDS.includes(kind)) errors.push('unknown check-in kind');
  if (kind !== 'daily' && !REF_RE.test(ref)) errors.push('event reference missing or malformed');
  if (TASK_KINDS.includes(kind) && !text(row?.task?.task_number)) errors.push('no governed TETELESTAI task');
  if (!['relayed', 'direct'].includes(m.source)) errors.push('source must be relayed or direct');
  if (m.source === 'relayed' && !text(m.relayed_by)) errors.push('relayed entry does not say who relayed it');
  if (!text(m.reported_status)) errors.push('reported status missing');
  if (m.context != null && !CONTEXTS.includes(m.context)) errors.push('unknown CONTEXT state');
  if ((kind === 'hold') !== (m.hold != null)) errors.push('SELAH HOLD must be its own entry');
  if (m.hold != null && !['on', 'off'].includes(m.hold)) errors.push('unknown SELAH HOLD value');
  if (m.hold === 'off' && !(RELEASE_BASES[m.release_basis] && safeLink(m.evidence_url) && text(m.release_of))) errors.push('HOLD release has no authorized basis and evidence');
  const at = ms(row?.created_at);
  if (Number.isNaN(at)) errors.push('recorded time missing');
  else {
    if (at > ms(now) + 5 * 60000) errors.push('recorded time is in the future');
    if (DATE_RE.test(date) && date > etParts(at).date) errors.push('check-in date is later than the day it was recorded');
  }
  if (row?.dedupe_key !== dedupeKey(agent, date, kind, ref, test)) errors.push('duplicate-protection key does not match the entry');
  return { ok: errors.length === 0, errors, agent, date, kind };
}

// Lateness uses the database time the row was recorded, never a time the entry claims for itself.
// from = first Eastern date a check-in is due. No date means recording is not in service, so nothing can be missed.
export function stateFor(row, date, now = new Date(), from = null) {
  if (!row && (!from || date < from)) return 'not_operational';
  if (row) {
    const at = etParts(row.created_at);
    if (at.date === date && at.minutes <= DEADLINE_MIN) return 'on_time';
    if (at.date === date && at.minutes < MISSED_MIN) return 'late';
    return 'missed_recorded_later';
  }
  const n = etParts(now);
  if (date > n.date) return 'not_due';
  if (date < n.date) return 'missed';
  if (n.minutes <= DEADLINE_MIN) return 'not_due';
  return n.minutes < MISSED_MIN ? 'overdue' : 'missed';
}
export const STATE_LABEL = {
  on_time: 'Recorded on time', late: 'Recorded late', missed_recorded_later: 'Missed · recorded after 11:00 AM ET',
  not_operational: 'Not yet operational', not_due: 'Not due yet · due 9:00 AM ET', overdue: 'Overdue · missed at 11:00 AM ET', missed: 'Missed · nothing recorded by 11:00 AM ET', unknown: 'UNKNOWN'
};

// Completion is "verified" only when TETELESTAI itself says so. An entry's own claim is always "reported".
export const completion = row => row?.task?.verification_status === 'verified_closed'
  ? { verified: true, label: 'VERIFIED in TETELESTAI' }
  : { verified: false, label: `REPORTED complete · TETELESTAI verification: ${text(row?.task?.verification_status).replace(/_/g, ' ') || 'UNKNOWN'}` };

// 90-minute checkpoints apply only while a governed assignment is active: not when blocked, completed or under SELAH HOLD.
export function assignments(rows, now, hold) {
  const by = new Map();
  for (const r of [...rows].sort((a, b) => ms(a.created_at) - ms(b.created_at))) {
    const kind = r.metadata.kind, t = r.task?.task_number;
    if (!TASK_KINDS.includes(kind) || !t) continue;
    const cur = by.get(t);
    if (kind === 'checkpoint' && (!cur || cur.status === 'completed')) continue;   // a checkpoint cannot start or reopen work
    by.set(t, { task: r.task, status: kind === 'started' ? 'active' : kind === 'checkpoint' ? (cur.status) : kind, last: r });
  }
  return [...by.values()].map(a => {
    let checkpoint = 'none';
    if (a.status === 'active') checkpoint = hold ? 'paused' : ms(now) - ms(a.last.created_at) > CHECKPOINT_MIN * 60000 ? 'overdue' : 'current';
    return { ...a, checkpoint, dueAt: a.status === 'active' ? new Date(ms(a.last.created_at) + CHECKPOINT_MIN * 60000) : null };
  });
}

// A HOLD ends only when a complete release names it AND the database shows Dominion1st's signed-in administrator session recorded that release.
// Anything less is shown as a reported release, and the HOLD stays.
const names = (r, h) => r.metadata.hold === 'off' && r.metadata.release_of === h.dedupe_key && ms(r.created_at) >= ms(h.created_at);
const released = (r, h) => names(r, h) && text(r.metadata.recorded_by).startsWith('administrator session');

function evaluate(agent, rows, date, now, from) {
  const mine = rows.filter(r => r.metadata.agent === agent.key).sort((a, b) => ms(b.created_at) - ms(a.created_at));
  const daily = mine.find(r => r.metadata.kind === 'daily' && r.metadata.check_in_date === date) || null;
  const holds = mine.filter(h => h.metadata.hold === 'on' && !mine.some(r => released(r, h))).map(row => ({ row, claim: mine.find(r => names(r, row)) || null }));
  return { ...agent, state: stateFor(daily, date, now, from), row: daily, latest: mine[0] || null, holds,
    context: mine.find(r => r.metadata.context)?.metadata.context || 'UNKNOWN',
    assignments: assignments(mine, now, holds.length > 0), critical: mine.filter(r => r.metadata.kind === 'critical' && etParts(r.created_at).date === date) };
}
const blank = a => ({ ...a, state: 'unknown', row: null, latest: null, holds: [], context: 'UNKNOWN', assignments: [], critical: [] });

// readable = false (signed out, read error, not loaded) always yields UNKNOWN: an unread table is not an empty one.
export function summarize(rows, now = new Date(), readable = true, from = null) {
  const date = etParts(now).date;
  if (!readable) return { date, readable, agents: AGENTS.map(blank), test: null, received: null, anyEver: null, invalid: [] };
  const invalid = [], valid = [], tests = [];
  for (const row of rows || []) {
    const v = validate(row, now);
    if (!v.ok) invalid.push({ row, ...v }); else (isTest(row) ? tests : valid).push(row);
  }
  const agents = AGENTS.map(a => evaluate(a, valid, date, now, from));
  return { date, readable, agents, test: tests.length ? evaluate(TEST_AGENT, tests, date, now, from) : null, operational: !!from && date >= from, received: agents.filter(a => a.row).length, anyEver: valid.length > 0, invalid };
}

// Nothing in DIMS can verify an agent's identity or connection yet, so the panel never claims it, whatever the row says.
export function provenance(row) {
  const m = row?.metadata || {};
  return m.source === 'relayed' ? `RELAYED by ${text(m.relayed_by)} · NOT VERIFIED` : 'Claims to be direct · NOT VERIFIED';
}
export function safeLink(value) {
  try { const u = new URL(text(value)); return u.protocol === 'https:' ? u.href : null; } catch { return null; }
}

// Recording. The database repeats every check and sets the date, time, recorder and "not verified" itself; this only catches mistakes early.
export const RECORD_FIELDS = ['agent', 'kind', 'source', 'relayed_by', 'reported_status', 'next_action', 'blocker', 'evidence_url', 'context', 'hold', 'hold_by', 'hold_reason', 'release_of', 'release_basis', 'second_channel', 'completed', 'task_number', 'event_ref'];
export function prepareEntry(input) {
  const e = {}, errors = [];
  for (const k of RECORD_FIELDS) if (text(input[k])) e[k] = text(input[k]);
  if (e.kind === 'daily') delete e.event_ref;
  if (e.source === 'direct') delete e.relayed_by;
  if (e.kind !== 'hold') for (const k of ['hold', 'hold_by', 'hold_reason']) delete e[k];
  if (e.hold !== 'off') for (const k of ['release_of', 'release_basis']) delete e[k];
  if (![TEST_AGENT, ...AGENTS].some(a => a.key === e.agent)) errors.push('Choose an agent.');
  if (!KINDS.includes(e.kind)) errors.push('Choose what kind of entry this is.');
  if (!['relayed', 'direct'].includes(e.source)) errors.push('Say whether this was relayed or direct.');
  if (e.source === 'relayed' && !e.relayed_by) errors.push('Say who relayed it.');
  if (e.source === 'relayed' && e.relayed_by?.toLowerCase() === e.agent) errors.push('An agent cannot relay itself.');
  if (!e.reported_status) errors.push('Enter the reported status.');
  if (TASK_KINDS.includes(e.kind) && !e.task_number) errors.push('This kind of entry needs a TETELESTAI task number.');
  if (e.kind === 'blocked' && !e.blocker) errors.push('Name the blocker.');
  if (e.kind && e.kind !== 'daily' && !REF_RE.test(e.event_ref || '')) errors.push('Event reference missing.');
  if (e.evidence_url && !safeLink(e.evidence_url)) errors.push('Evidence must be an https link.');
  if (e.context && !CONTEXTS.includes(e.context)) errors.push('Unknown CONTEXT state.');
  if (e.kind === 'hold' && (!['on', 'off'].includes(e.hold) || !e.hold_by || !e.hold_reason)) errors.push('SELAH HOLD needs declare or release, who and why.');
  if (e.hold === 'off' && !(e.release_of && RELEASE_BASES[e.release_basis] && e.evidence_url)) errors.push('A release needs the HOLD it ends, its authorized basis and an evidence link.');
  for (const k in e) if (e[k].length > 500) errors.push(`${k.replace(/_/g, ' ')} is longer than 500 characters.`);
  return { ok: !errors.length, errors, entry: e };
}

// Reads every page, oldest first, until the server's own count is reached. Falling short is an error, never a silent gap:
// a lost page could hide an outstanding assignment or an active HOLD.
export async function readAll(page, max = 50000) {
  const rows = [], seen = new Set();
  for (;;) {
    const { data, error, count } = await page(rows.length);
    if (error) throw new Error(error.message || 'read failed');
    if (!Number.isInteger(count)) throw new Error('the server did not confirm how many records exist');
    if (count > max) throw new Error(`more than ${max} records; history was not fully read`);
    for (const r of data) if (!seen.has(r.id)) { seen.add(r.id); rows.push(r); }
    if (rows.length >= count) return rows;
    if (!data.length) throw new Error(`only ${rows.length} of ${count} records could be read`);
  }
}
