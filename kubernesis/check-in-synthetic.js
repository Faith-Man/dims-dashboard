// Synthetic scenarios for the test site (TASK-0372). Test Agent only: no activity is ever invented for Nikao, Claude or ChatGPT.
// Fixed test clock and in-memory rows. Nothing here reads or writes DIMS.
import { EVENT_TYPE, dedupeKey } from './check-in-core.js?v=20261229b';
const D = '2026-12-30', at = hm => `${D}T${hm}:00-05:00`;
const T = (n, v = 'not_submitted') => ({ task_number: n, title: 'Synthetic assignment', verification_status: v });
let id = 0;
const row = (hm, kind, meta = {}, task = null) => { const ref = kind === 'daily' ? '' : `r${++id}`;
  return { id: `synthetic-${id}-${kind}`, event_type: EVENT_TYPE, created_at: at(hm), dedupe_key: dedupeKey('test-agent', D, kind, ref, true), task,
    metadata: { test: true, agent: 'test-agent', check_in_date: D, kind, event_ref: ref, source: 'relayed', relayed_by: 'Test Relay', reported_at: at(hm), reported_status: 'Synthetic status', ...meta } }; };
const daily = (hm, m) => row(hm, 'daily', { reported_status: 'Ready', next_action: 'Start synthetic assignment', context: 'GREEN', ...m });
const start = row('09:10', 'started', { reported_status: 'Started' }, T('TEST-0001'));
export const SCENARIOS = [
  { key: 'before', label: '8:30 AM · nothing recorded, not due', now: at('08:30'), rows: [] },
  { key: 'grace', label: '9:30 AM · overdue, inside grace', now: at('09:30'), rows: [] },
  { key: 'missed', label: '11:00 AM · missed', now: at('11:00'), rows: [] },
  { key: 'ontime', label: '9:05 AM · recorded on time', now: at('09:05'), rows: [daily('08:45')] },
  { key: 'late', label: '10:15 AM · recorded late', now: at('10:15'), rows: [daily('10:05')] },
  { key: 'active', label: '10:00 AM · active assignment, checkpoint current', now: at('10:00'), rows: [daily('08:45'), start] },
  { key: 'checkpoint', label: '11:15 AM · 90-minute checkpoint overdue', now: at('11:15'), rows: [daily('08:45'), start] },
  { key: 'blocked', label: '11:15 AM · blocked, no checkpoint due', now: at('11:15'), rows: [daily('08:45'), start, row('10:00', 'blocked', { reported_status: 'Blocked', blocker: 'Synthetic blocker' }, T('TEST-0001'))] },
  { key: 'hold', label: '11:15 AM · SELAH HOLD, CONTEXT RED', now: at('11:15'), rows: [daily('08:45'), start, row('10:00', 'critical', { reported_status: 'Critical', context: 'RED', hold: 'on', hold_by: 'Test Relay', hold_reason: 'Synthetic context loss' })] },
  { key: 'completed', label: '1:00 PM · reported complete vs verified', now: at('13:00'), rows: [daily('08:45'), start,
    row('10:30', 'completed', { reported_status: 'Reported complete', completed: 'Synthetic result', evidence_url: 'https://example.com/synthetic-evidence' }, T('TEST-0001', 'awaiting_verification')),
    row('12:00', 'completed', { reported_status: 'Reported complete', completed: 'Second synthetic result' }, T('TEST-0002', 'verified_closed'))] },
  { key: 'invalid', label: '12:00 PM · malformed entry rejected', now: at('12:00'), rows: [{ ...daily('08:45'), dedupe_key: 'TEST:wrong-key' }] },
  { key: 'unreadable', label: 'Data cannot be read · everything UNKNOWN', now: at('12:00'), rows: [], unreadable: true }
];
