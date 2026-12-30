import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGENTS, EVENT_TYPE, completion, dedupeKey, etParts, provenance, safeLink, stateFor, summarize, validate } from '../kubernesis/check-in-core.js';
import { SCENARIOS } from '../kubernesis/check-in-synthetic.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const D = '2026-12-30', at = hm => new Date(`${D}T${hm}:00-05:00`);
const row = (agent = 'claude', hm = '08:30', over = {}, meta = {}) => { const m = { agent, check_in_date: D, kind: 'daily', source: 'relayed', relayed_by: 'Nikao', reported_status: 'Working', ...meta };
  return { event_type: EVENT_TYPE, dedupe_key: dedupeKey(agent, D, m.kind, m.event_ref), created_at: at(hm).toISOString(), metadata: m, ...over }; };
const task = { task_number: 'TEST-1', verification_status: 'not_submitted' };
const ev = (kind, hm, ref, meta = {}, t = task) => row('claude', hm, { task: t }, { kind, event_ref: ref, ...meta });
const claude = (rows, hm) => summarize(rows, at(hm)).agents.find(a => a.key === 'claude');
const scene = k => { const x = SCENARIOS.find(s => s.key === k); return summarize(x.rows, new Date(x.now), !x.unreadable); };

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
test('K10: no write, no delivery; the test site returns before any DIMS read', () => {
  const src = read('kubernesis/check-in-panel.js');
  assert.ok(!/\.(insert|update|upsert|delete)\(/.test(src));
  assert.deepEqual([...src.matchAll(/\.rpc\('([^']+)'/g)].map(m => m[1]), ['tetelestai_list_automations']);
  assert.ok(!/notification_outbox|webhook|email_send/.test(src));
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
test('K14: SELAH HOLD pauses checkpoints until released; CONTEXT defaults to UNKNOWN', () => {
  const s = ev('started', '09:00', 'a'), on = ev('critical', '09:10', 'b', { hold: 'on', context: 'RED' }, null), off = ev('critical', '09:20', 'c', { hold: 'off' }, null);
  const h = claude([s, on], '13:00'); assert.ok(h.hold); assert.equal(h.context, 'RED'); assert.equal(h.assignments[0].checkpoint, 'paused');
  const r = claude([s, on, off], '13:00'); assert.equal(r.hold, null); assert.equal(r.assignments[0].checkpoint, 'overdue');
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
  assert.deepEqual(scene('completed').test.assignments.map(a => completion(a.last).verified), [false, true]);
});
