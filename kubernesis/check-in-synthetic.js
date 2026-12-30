// Synthetic scenarios for the test site (TASK-0372). Test Agent only: no activity is ever invented for Nikao, Claude or ChatGPT.
// Fixed test clock and in-memory rows. Nothing here reads or writes DIMS.
import { EVENT_TYPE, dedupeKey, etParts, prepareEntry } from './check-in-core.js?v=20261229d';
const D = '2026-12-30', at = hm => `${D}T${hm}:00-05:00`;
const T = (n, v = 'not_submitted') => ({ task_number: n, title: 'Synthetic assignment', verification_status: v });
let id = 0;
const row = (hm, kind, meta = {}, task = null) => { const ref = kind === 'daily' ? '' : `r${++id}`;
  return { id: `synthetic-${id}-${kind}`, event_type: EVENT_TYPE, created_at: at(hm), dedupe_key: dedupeKey('test-agent', D, kind, ref, true), task,
    metadata: { test: true, agent: 'test-agent', check_in_date: D, kind, event_ref: ref, source: 'relayed', relayed_by: 'Test Relay', reported_at: at(hm), reported_status: 'Synthetic status', ...meta } }; };
const daily = (hm, m) => row(hm, 'daily', { reported_status: 'Ready', next_action: 'Start synthetic assignment', context: 'GREEN', ...m });
const start = row('09:10', 'started', { reported_status: 'Started' }, T('TEST-0001'));
// Stands in for the database function on the test site: same key, same first-entry-wins rule, this browser tab only.
export function recordInMemory(rows, input, now = new Date()) {
  const p = prepareEntry(input);
  if (!p.ok || p.entry.agent !== 'test-agent') return { error: p.errors[0] || 'Only the Test Agent can be recorded on the test site.' };
  if (p.entry.hold === 'off' && !rows.some(r => r.dedupe_key === p.entry.release_of && r.metadata.hold === 'on')) return { error: 'A HOLD release must name an existing HOLD.' };
  const { task_number, ...m } = p.entry, date = etParts(now).date, key = dedupeKey(m.agent, date, m.kind, m.event_ref, true);
  if (rows.some(r => r.dedupe_key === key)) return { recorded: false, duplicate: true, dedupe_key: key };
  rows.push({ id: `memory-${rows.length}`, event_type: EVENT_TYPE, created_at: now.toISOString(), dedupe_key: key, task: task_number ? { task_number, title: 'Synthetic', verification_status: 'not_submitted' } : null,
    metadata: { ...m, test: true, check_in_date: date, verification_status: 'not_verified', recorded_by: 'administrator session (simulated)' } });
  return { recorded: true, duplicate: false, dedupe_key: key };
}
export const RECORDING = { key: 'record', label: 'Record an entry yourself · uses the time now', recording: true, rows: [], from: '2026-12-29', get now() { return new Date().toISOString(); } };
const crit = row('10:00', 'critical', { reported_status: 'Critical', context: 'RED' });
const held = row('10:01', 'hold', { reported_status: 'HOLD declared', hold: 'on', hold_by: 'Test Relay', hold_reason: 'Synthetic context loss' });
const release = (hm, by) => row(hm, 'hold', { reported_status: 'Release', hold: 'off', hold_by: 'Test Relay', hold_reason: 'Synthetic recovery confirmed', release_of: held.dedupe_key, release_basis: 'dominion1st_authorization', evidence_url: 'https://example.com/synthetic-release', recorded_by: by });
const bare = row('10:30', 'hold', { reported_status: 'Release', hold: 'off', hold_by: 'Test Relay', hold_reason: 'Says it is fine' });
export const SCENARIOS = [
  RECORDING,
  { key: 'notyet', label: '12:00 PM · recording not in service yet', now: at('12:00'), rows: [], from: null },
  { from: '2026-12-01', key: 'before', label: '8:30 AM · nothing recorded, not due', now: at('08:30'), rows: [] },
  { from: '2026-12-01', key: 'grace', label: '9:30 AM · overdue, inside grace', now: at('09:30'), rows: [] },
  { from: '2026-12-01', key: 'missed', label: '11:00 AM · missed', now: at('11:00'), rows: [] },
  { from: '2026-12-01', key: 'ontime', label: '9:05 AM · recorded on time', now: at('09:05'), rows: [daily('08:45')] },
  { from: '2026-12-01', key: 'late', label: '10:15 AM · recorded late', now: at('10:15'), rows: [daily('10:05')] },
  { from: '2026-12-01', key: 'active', label: '10:00 AM · active assignment, checkpoint current', now: at('10:00'), rows: [daily('08:45'), start] },
  { from: '2026-12-01', key: 'checkpoint', label: '11:15 AM · 90-minute checkpoint overdue', now: at('11:15'), rows: [daily('08:45'), start] },
  { from: '2026-12-01', key: 'blocked', label: '11:15 AM · blocked, no checkpoint due', now: at('11:15'), rows: [daily('08:45'), start, row('10:00', 'blocked', { reported_status: 'Blocked', blocker: 'Synthetic blocker' }, T('TEST-0001'))] },
  { from: '2026-12-01', key: 'hold', label: '11:15 AM · SELAH HOLD, CONTEXT RED', now: at('11:15'), rows: [daily('08:45'), start, crit, held] },
  { from: '2026-12-01', key: 'holdbare', label: '11:15 AM · HOLD “released” with no evidence: HOLD stays', now: at('11:15'), rows: [daily('08:45'), start, held, bare] },
  { from: '2026-12-01', key: 'holdclaim', label: '11:15 AM · release reported, not authorized: HOLD stays', now: at('11:15'), rows: [daily('08:45'), start, held, release('10:40', 'database session')] },
  { from: '2026-12-01', key: 'holdreleased', label: '11:15 AM · release authorized with evidence: HOLD ends', now: at('11:15'), rows: [daily('08:45'), start, held, release('10:40', 'administrator session (simulated)')] },
  { from: '2026-12-01', key: 'completed', label: '1:00 PM · reported complete vs verified', now: at('13:00'), rows: [daily('08:45'), start,
    row('10:30', 'completed', { reported_status: 'Reported complete', completed: 'Synthetic result', evidence_url: 'https://example.com/synthetic-evidence' }, T('TEST-0001', 'awaiting_verification')),
    row('12:00', 'completed', { reported_status: 'Reported complete', completed: 'Second synthetic result' }, T('TEST-0002', 'verified_closed'))] },
  { from: '2026-12-01', key: 'invalid', label: '12:00 PM · malformed entry rejected', now: at('12:00'), rows: [{ ...daily('08:45'), dedupe_key: 'TEST:wrong-key' }] },
  { key: 'unreadable', label: 'Data cannot be read · everything UNKNOWN', now: at('12:00'), rows: [], unreadable: true }
];
