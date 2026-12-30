import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGENTS, EVENT_TYPE, completion, prepareEntry, dedupeKey, etParts, provenance, readAll, safeLink, stateFor as state, summarize as sum, validate } from '../kubernesis/check-in-core.js';
import { SCENARIOS, recordInMemory } from '../kubernesis/check-in-synthetic.js';
const FROM = '2026-12-01', stateFor = (r, d, n) => state(r, d, n, FROM), summarize = (r, n, ok = true, from = FROM) => sum(r, n, ok, from);
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const D = '2026-12-30', at = hm => new Date(`${D}T${hm}:00-05:00`);
const row = (agent = 'claude', hm = '08:30', over = {}, meta = {}) => { const m = { agent, check_in_date: D, kind: 'daily', source: 'relayed', relayed_by: 'Nikao', reported_status: 'Working', ...meta };
  return { event_type: EVENT_TYPE, dedupe_key: dedupeKey(agent, D, m.kind, m.event_ref), created_at: at(hm).toISOString(), metadata: m, ...over }; };
const task = { task_number: 'TEST-1', verification_status: 'not_submitted' };
const ev = (kind, hm, ref, meta = {}, t = task) => row('claude', hm, { task: t }, { kind, event_ref: ref, ...meta });
const claude = (rows, hm) => summarize(rows, at(hm)).agents.find(a => a.key === 'claude');
const scene = k => { const x = SCENARIOS.find(s => s.key === k); return sum(x.rows, new Date(x.now), !x.unreadable, x.from); };

test('K1: deadline and missed boundaries with nothing recorded', () => {
  for (const [hm, s] of [['06:30', 'not_due'], ['09:00', 'not_due'], ['09:01', 'overdue'], ['10:59', 'overdue'], ['11:00', 'missed'], ['23:59', 'missed']]) assert.equal(stateFor(null, D, at(hm)), s, hm);
});
test('K2: recorded entries are judged by the database time', () => {
  for (const [hm, s] of [['09:00', 'on_time'], ['09:01', 'late'], ['10:59', 'late'], ['11:00', 'missed_recorded_later']]) assert.equal(stateFor(row('claude', hm), D, at('12:00')), s, hm);
});
test('K3: Eastern time holds in summer, winter and across the UTC date line', () => {
  assert.deepEqual(etParts('2026-07-01T13:00:00Z'), { date: '2026-07-01', minutes: 540 });
  assert.deepEqual(etParts('2026-12-30T14:00:00Z'), { date: D, minutes: 540 });
  assert.equal(etParts('2026-12-31T03:00:00Z').date, D);
});
test('K4: unreadable data is UNKNOWN, never missed or empty', () => {
  const s = summarize([], at('12:00'), false);
  assert.ok(s.agents.every(a => a.state === 'unknown')); assert.equal(s.received, null); assert.equal(s.anyEver, null);
});
test('K5: a real empty table is reported as empty; the team is exactly three', () => {
  const s = summarize([], at('12:00')); assert.equal(s.received, 0); assert.equal(s.anyEver, false); assert.deepEqual(AGENTS.map(a => a.name), ['Nikao', 'Claude', 'ChatGPT']);
});
test('K6: synthetic rows are Test Agent only, never counted, and must be fully labeled', () => {
  for (const x of SCENARIOS) for (const r of x.rows) { assert.equal(r.metadata.agent, 'test-agent'); assert.equal(r.metadata.test, true); assert.ok(r.dedupe_key.startsWith('TEST:')); }
  assert.equal(scene('ontime').received, 0); assert.equal(scene('ontime').anyEver, false); assert.equal(scene('ontime').test.state, 'on_time');
  assert.ok(!validate(row('claude', '08:30', {}, { test: true }), at('12:00')).ok);
});
test('K7: malformed rows are rejected', () => {
  const bad = [row('claude', '08:30', { dedupe_key: 'x' }), row('grok'), row('claude', '08:30', {}, { source: 'verified' }), row('claude', '08:30', {}, { relayed_by: '' }), row('claude', '08:30', {}, { reported_status: '' }), row('claude', '13:00'), row('claude', '08:30', {}, { check_in_date: '2026-12-31' }),
    row('claude', '08:30', {}, { context: 'BLUE' }), ev('started', '08:30', 'a', {}, null), ev('started', '08:30', ''), { event_type: EVENT_TYPE }];
  for (const b of bad) assert.ok(!validate(b, at('12:00')).ok);
  assert.equal(summarize(bad, at('12:00')).received, 0); assert.equal(scene('invalid').invalid.length, 1);
});
test('K8: relayed is labeled, and a direct claim is not treated as verified', () => {
  assert.equal(provenance(row()), 'RELAYED by Nikao · NOT VERIFIED');
  assert.match(provenance(row('claude', '08:30', {}, { source: 'direct' })), /NOT VERIFIED/);
});
test('K9: evidence links are https only', () => { assert.equal(safeLink('javascript:alert(1)'), null); assert.equal(safeLink('http://x.y'), null); assert.ok(safeLink('https://x.y')); });
test('K10: the only write is the guarded recording function; no delivery; the test site returns before any DIMS read', () => {
  const src = read('kubernesis/check-in-panel.js');
  assert.ok(!/\.(insert|update|upsert|delete)\(/.test(src));
  assert.deepEqual([...src.matchAll(/\.rpc\('([^']+)'/g)].map(m => m[1]), ['kubernesis_check_in_status', 'tetelestai_list_automations', 'kubernesis_record_check_in']);
  assert.ok(!/notification_outbox|email_send|net\.http/.test(src));
  assert.match(src, /async function load\(\) \{\n  if \(!live\) return paint\(\);/);
});
test('K11: six sections kept; no task titles or snapshot data in the public page', () => {
  const h = read('kubernesis/index.html');
  assert.ok(h.includes("const tabs=['Executive Decisions','Governance & Policy','Executive Oversight','Authorizations','Risk & Compliance','Executive Records']"));
  assert.ok(!/const SNAP|SNAP\.|Institutionalization Engine/.test(h));
});
test('K12: events never stand in for the daily check-in', () => { assert.equal(claude([ev('started', '08:30', 'a')], '11:00').state, 'missed'); });
test('K13: 90-minute checkpoint only while an assignment is active', () => {
  const s = ev('started', '09:00', 'a'), cp = (rows, hm) => claude(rows, hm).assignments[0]?.checkpoint;
  assert.equal(cp([s], '10:30'), 'current'); assert.equal(cp([s], '10:31'), 'overdue');
  assert.equal(cp([s, ev('checkpoint', '10:20', 'b')], '11:50'), 'current');
  assert.equal(cp([s, ev('blocked', '09:30', 'c')], '13:00'), 'none'); assert.equal(cp([s, ev('completed', '09:30', 'd')], '13:00'), 'none');
  assert.equal(cp([ev('checkpoint', '09:00', 'e')], '13:00'), undefined, 'no assignment, no checkpoint');
});
const REL = { hold: 'off', hold_by: 'Dominion1st', hold_reason: 'Recovered', release_basis: 'dominion1st_authorization', evidence_url: 'https://x.y/e', recorded_by: 'administrator session x' };
test('K14: a HOLD ends only on an authorized, evidenced release that names it (ChatGPT finding 1)', () => {
  const s = ev('started', '09:00', 'a'), on = ev('hold', '09:10', 'b', { hold: 'on', hold_by: 'Nikao', hold_reason: 'x', context: 'RED' }, null);
  const held = (...more) => claude([s, on, ...more], '13:00'), off = o => ev('hold', '09:20', 'c', { ...REL, release_of: on.dedupe_key, ...o }, null);
  assert.equal(held().holds.length, 1); assert.equal(held().context, 'RED'); assert.equal(held().assignments[0].checkpoint, 'paused');
  assert.equal(held(ev('hold', '09:20', 'c', { hold: 'off' }, null)).holds.length, 1, 'bare hold:off');
  assert.equal(held(ev('critical', '09:20', 'c', { hold: 'off' }, null)).holds.length, 1, 'hold:off inside another kind');
  for (const o of [{ release_basis: '' }, { release_basis: 'nikao_says' }, { evidence_url: '' }, { release_of: 'other' }, { recorded_by: 'database session' }, { recorded_by: '' }]) assert.equal(held(off(o)).holds.length, 1, JSON.stringify(o));
  assert.ok(held(off({ recorded_by: 'database session' })).holds[0].claim, 'unconfirmed release is shown as reported');
  const done = held(off({})); assert.equal(done.holds.length, 0); assert.equal(done.assignments[0].checkpoint, 'overdue');
  const second = ev('hold', '09:30', 'd', { hold: 'on', hold_by: 'Nikao', hold_reason: 'y' }, null); assert.equal(held(off({}), second).holds.length, 1, 'a release ends only the HOLD it names');
  assert.equal(claude([row()], '12:00').context, 'UNKNOWN');
});
test('K15: verified completion comes only from TETELESTAI', () => {
  assert.equal(completion(ev('completed', '09:00', 'a', { verified: true, reported_status: 'VERIFIED' })).verified, false);
  assert.equal(completion(ev('completed', '09:00', 'a', {}, { task_number: 'T', verification_status: 'verified_closed' })).verified, true);
});
test('K16: every scenario gives the state its label promises', () => {
  const st = k => (scene(k).test || scene(k).agents[0]).state;
  assert.deepEqual(['before', 'grace', 'missed', 'ontime', 'late', 'unreadable'].map(st), ['not_due', 'overdue', 'missed', 'on_time', 'late', 'unknown']);
  assert.equal(scene('active').test.assignments[0].checkpoint, 'current'); assert.equal(scene('checkpoint').test.assignments[0].checkpoint, 'overdue');
  assert.equal(scene('blocked').test.assignments[0].status, 'blocked'); assert.equal(scene('hold').test.assignments[0].checkpoint, 'paused');
  assert.deepEqual(['hold', 'holdbare', 'holdclaim', 'holdreleased'].map(k => scene(k).test.holds.length), [1, 1, 1, 0]); assert.equal(st('notyet'), 'not_operational');
  assert.deepEqual(scene('completed').test.assignments.map(a => completion(a.last).verified), [false, true]);
});

const input = (o = {}) => ({ agent: 'test-agent', kind: 'daily', source: 'relayed', relayed_by: 'Test Relay', reported_status: 'Synthetic', ...o });
test('K17: recording on the test site: first entry stands, repeats are refused, result passes the panel rules', () => {
  const rows = [], now = at('08:45');
  assert.equal(recordInMemory(rows, input(), now).recorded, true);
  assert.deepEqual([recordInMemory(rows, input({ reported_status: 'Changed' }), now).duplicate, rows.length, rows[0].metadata.reported_status], [true, 1, 'Synthetic']);
  assert.equal(recordInMemory(rows, input({ kind: 'started', task_number: 'TEST-1', event_ref: 'a' }), now).recorded, true);
  const s = summarize(rows, at('09:00')); assert.equal(s.invalid.length, 0); assert.equal(s.test.state, 'on_time'); assert.equal(s.test.assignments.length, 1); assert.equal(s.received, 0);
});
test('K18: the test site refuses to record a real agent', () => { for (const a of AGENTS) { const rows = []; assert.ok(recordInMemory(rows, input({ agent: a.key })).error); assert.equal(rows.length, 0); } });
test('K19: incomplete or dishonest entries are caught before sending', () => {
  for (const o of [{ relayed_by: '' }, { reported_status: ' ' }, { agent: 'nikao', relayed_by: 'Nikao' }, { kind: 'started', event_ref: 'a' }, { kind: 'blocked', event_ref: 'a', task_number: 'T' }, { evidence_url: 'http://x' }, { kind: 'hold', event_ref: 'a', hold: 'on' }, { kind: 'hold', event_ref: 'a', hold: 'off', hold_by: 'N', hold_reason: 'r' }, { kind: 'critical', event_ref: '' }, { source: '' }]) assert.equal(prepareEntry(input(o)).ok, false, JSON.stringify(o));
  const e = prepareEntry(input({ verified: 'yes', check_in_date: '2026-01-01', recorded_by: 'me' })).entry;
  assert.deepEqual(Object.keys(e).sort(), ['agent', 'kind', 'relayed_by', 'reported_status', 'source']);
});
test('K20: proposed SQL stays unapplied by location and is additive', () => {
  const q = read('supabase/proposed/TASK-0372_check_in_recording.sql'), body = q.replace(/--.*$/gm, '');
  assert.match(q, /PROPOSED, NOT APPLIED/); assert.ok(!/\b(drop|truncate|delete|alter)\b/i.test(body)); assert.ok(!/create (table|policy)|cron\.|net\.http|'email'|'webhook'/i.test(body));
});
const dbRows = process.env.CHECK_IN_ROWS;
test('K21: rows made by the real SQL function pass the panel rules', { skip: !dbRows && 'set CHECK_IN_ROWS' }, () => {
  const rows = JSON.parse(readFileSync(dbRows, 'utf8')), s = summarize(rows, new Date()); assert.ok(rows.length >= 3);
  assert.deepEqual(s.invalid.map(i => i.errors), []); assert.equal(s.received, 1); assert.ok(s.test.assignments.length);
});
test('K22: exact boundaries: 9:00:00 is on time, one millisecond later is not; same at 11:00 (ChatGPT finding 5)', () => {
  const t = x => new Date(`${D}T${x}-05:00`), rec = x => stateFor(row('claude', '08:00', { created_at: t(x).toISOString() }), D, t('12:00:00'));
  assert.deepEqual(['09:00:00.000', '09:00:00.001', '09:00:59.000', '10:59:59.999', '11:00:00.000'].map(x => stateFor(null, D, t(x))), ['not_due', 'overdue', 'overdue', 'overdue', 'missed']);
  assert.deepEqual(['09:00:00.000', '09:00:00.001', '09:00:59.000', '10:59:59.999', '11:00:00.000'].map(rec), ['on_time', 'late', 'late', 'late', 'missed_recorded_later']);
});
test('K23: nothing is late or missed before recording is in service (ChatGPT finding 3)', () => {
  for (const from of [null, '2026-12-31']) { const s = sum([], at('12:00'), true, from); assert.equal(s.operational, false); assert.ok(s.agents.every(a => a.state === 'not_operational')); }
  assert.equal(sum([], at('12:00'), true, D).agents[0].state, 'missed');
});
test('K24: history is read in full or not at all (ChatGPT finding 6)', async () => {
  const old = [ev('started', '08:00', 'old'), ev('hold', '08:01', 'h', { hold: 'on', hold_by: 'Nikao', hold_reason: 'x' }, null)];
  const all = [...old, ...Array.from({ length: 2500 }, (_, i) => row('claude', '08:30', {}, { kind: 'critical', event_ref: 'n' + i }))].map((r, i) => ({ ...r, id: String(i) }));
  const page = n => ({ data: all.slice(n, n + 1000), count: all.length });
  const rows = await readAll(page), c = claude(rows, '12:00');
  assert.equal(rows.length, 2502); assert.equal(c.holds.length, 1); assert.equal(c.assignments.length, 1);
  await assert.rejects(readAll(n => n ? { data: [], count: 2502 } : page(0)), /only 1000 of 2502/);
  await assert.rejects(readAll(() => ({ data: [], count: null })), /did not confirm/); await assert.rejects(readAll(() => ({ data: [], count: 60000 })), /not fully read/);
  await assert.rejects(readAll(() => ({ error: { message: 'denied' } })), /denied/);
});
