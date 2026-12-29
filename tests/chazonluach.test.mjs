// CHAZONLUACH™ guided DVP redesign (TASK-0083, Screen Design Specification v1.0, test only).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DVP, DISPOSITIONS, KEYS, countBy, groupBy, reconcile, search, historyNotes, transitions, blockersFor, evaluateGate, isKing } from '../kubernesis/chazonluach/chazonluach-core.js';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const fixture = JSON.parse(read('kubernesis/chazonluach/approved-fixture.json'));
const king = { user: { app_metadata: { dims_role: 'administrator' } } };
const reader = { user: { app_metadata: {} } };

// Live ZERA as read on 2026-12-29 (seed numbers and stages only).
const LIVE = { 'ZERA-0001': 'deferred', 'ZERA-0002': 'deferred', 'ZERA-0003': 'deferred', 'ZERA-0004': 'revelation', 'ZERA-0006': 'preparation', 'ZERA-0007': 'deferred', 'ZERA-0009': 'preparation', 'ZERA-0012': 'deferred', 'ZERA-0013': 'deferred', 'ZERA-0015': 'deferred', 'ZERA-0016': 'revelation', 'ZERA-0017': 'revelation', 'ZERA-0018': 'revelation', 'ZERA-0019': 'deferred', 'ZERA-0020': 'deferred' };
const live = Object.entries(LIVE).map(([n, st], i) => ({ id: 'id' + i, seed_number: n, stage: st, title: 'Seed ' + n, legacy_ref: n === 'ZERA-0019' ? 'TASK-0098' : 'TASK-0' + i }));

test('Z1: five progressive DVP stages in order; Deferred and Retired are dispositions, not steps 6-7', () => {
  assert.deepEqual(DVP.map(s => [s.step, s.key, s.verb]), [[1, 'revelation', 'Capture'], [2, 'preparation', 'Examine'], [3, 'communication', 'Present'], [4, 'implementation', 'Execute'], [5, 'manifestation', 'Verify']]);
  assert.deepEqual(DISPOSITIONS.map(d => d.key), ['deferred', 'retired']);
  for (const d of DISPOSITIONS) assert.equal(d.step, undefined);
  for (const s of [...DVP, ...DISPOSITIONS]) { assert.ok(s.purpose.length > 10); assert.ok(s.guidance.length > 10); }
});
test('Z2: approved fixture reconciles 15 = 3 + 2 + 0 + 0 + 0 + 10 + 0, with 24 source links', () => {
  assert.deepEqual(fixture.counts, { revelation: 3, preparation: 2, communication: 0, implementation: 0, manifestation: 0, deferred: 10, retired: 0 });
  assert.equal(Object.values(fixture.counts).reduce((a, b) => a + b, 0), 15);
  assert.equal(Object.keys(fixture.seeds).length, 15); assert.equal(fixture.source_links, 24);
  assert.deepEqual(countBy(Object.entries(fixture.seeds).map(([n, st]) => ({ seed_number: n, stage: st }))), fixture.counts);
});
test('Z3: live mode flags ZERA-0018 (live Revelation vs approved Deferred) and reports live 4/9, never correcting it', () => {
  const r = reconcile(live, fixture);
  assert.equal(r.liveCounts.revelation, 4); assert.equal(r.liveCounts.deferred, 9);
  assert.equal(r.approvedCounts.revelation, 3); assert.equal(r.approvedCounts.deferred, 10);
  const st = r.flags.filter(f => f.kind === 'stage');
  assert.equal(st.length, 1); assert.equal(st[0].seed, 'ZERA-0018'); assert.equal(st[0].live, 'revelation'); assert.equal(st[0].approved, 'deferred');
  assert.equal(live.find(s => s.seed_number === 'ZERA-0018').stage, 'revelation', 'live data is not altered');
});
test('Z4: ZERA-0019 scope flag and the TASK-0298 not-certified flag are carried', () => {
  const r = reconcile(live, fixture);
  const sc = r.flags.find(f => f.kind === 'scope');
  assert.equal(sc.seed, 'ZERA-0019'); assert.match(sc.text, /Near-Real-Time DMI Mail Intelligence only/); assert.match(sc.text, /dedicated-email/);
  const rec = r.flags.find(f => f.kind === 'record');
  assert.equal(rec.ref, 'TASK-0298'); assert.match(rec.text, /not certified/);
  assert.equal(r.flags.length, 3);
});
test('Z5: missing or extra seeds are flagged, not hidden', () => {
  const r = reconcile([...live.slice(1), { id: 'x', seed_number: 'ZERA-0099', stage: 'revelation' }], fixture);
  assert.ok(r.flags.some(f => f.kind === 'missing' && f.seed === 'ZERA-0001'));
  assert.ok(r.flags.some(f => f.kind === 'not-in-fixture' && f.seed === 'ZERA-0099'));
});
test('Z6: approved view groups by approved stage; live view by live stage', () => {
  assert.equal(groupBy(live).revelation.length, 4);
  assert.equal(groupBy(live, s => fixture.seeds[s.seed_number]).revelation.length, 3);
  assert.equal(Object.keys(groupBy([])).length, KEYS.length);
});
test('Z7: search matches title, ZERA number and source reference (including linked refs)', () => {
  const links = [{ seed_id: 'id4', ref: 'PROJ-0031' }];
  assert.deepEqual(search(live, links, 'zera-0019').map(s => s.seed_number), ['ZERA-0019']);
  assert.deepEqual(search(live, links, 'TASK-0098').map(s => s.seed_number), ['ZERA-0019']);
  assert.deepEqual(search(live, links, 'proj-0031').map(s => s.seed_number), ['ZERA-0006']);
  assert.equal(search(live, links, '  ').length, 0);
});
test('Z8: history is labeled incomplete; ZERA copy date is not passed off as the original date', () => {
  const n = historyNotes({ captured_at: '2026-12-29', legacy_ref: 'PROJ-0039' }, [{ changed_at: '2026-12-29T13:37:08Z' }]);
  assert.match(n[0], /incomplete/); assert.match(n[0], /PROJ-0039/); assert.match(n[1], /copied into ZERA/);
  assert.equal(historyNotes({ captured_at: '2026-08-20' }, [{ changed_at: '2026-12-29T13:40:16Z' }]).length, 1);
});
test('Z9: one step at a time — no skipping; dispositions only return to Revelation', () => {
  assert.deepEqual(transitions('revelation'), { approve: 'preparation', hold: 'revelation', return: null });
  assert.deepEqual(transitions('communication'), { approve: 'implementation', hold: 'communication', return: 'preparation' });
  assert.equal(transitions('manifestation').approve, null);
  assert.deepEqual(transitions('deferred'), { approve: 'revelation', hold: 'deferred', return: null });
});
test('Z10: gate — only Dominion1st decides; 3N1 agreement alone never authorizes', () => {
  const seed = { seed_number: 'ZERA-0006', stage: 'preparation' };
  const ev = DVP[1].evidence;
  const r = evaluateGate({ session: reader, seed, action: 'approve', checks: ev, reason: 'r', proposer: 'Nikao', agreement3n1: true });
  assert.equal(r.ok, false); assert.equal(r.agreementCounted, false); assert.match(r.reasons.join(' '), /3N1 agreement alone is not authorization/);
  assert.equal(isKing(king), true); assert.equal(isKing(reader), false);
});
test('Z11: gate — Approve needs every evidence item, a reason, a proposer and no blockers', () => {
  const seed = { seed_number: 'ZERA-0006', stage: 'preparation' };
  const ev = DVP[1].evidence;
  assert.equal(evaluateGate({ session: king, seed, action: 'approve', checks: ev.slice(1), reason: 'r', proposer: 'p' }).ok, false);
  assert.equal(evaluateGate({ session: king, seed, action: 'approve', checks: ev, reason: '', proposer: 'p' }).ok, false);
  assert.equal(evaluateGate({ session: king, seed, action: 'approve', checks: ev, reason: 'r', proposer: '' }).ok, false);
  assert.equal(evaluateGate({ session: king, seed, action: 'approve', checks: ev, reason: 'r', proposer: 'p', blockers: ['x'] }).ok, false);
  const ok = evaluateGate({ session: king, seed, action: 'approve', checks: ev, reason: 'Ready', proposer: 'Nikao' });
  assert.equal(ok.ok, true); assert.deepEqual(ok.decision, { seed_number: 'ZERA-0006', action: 'approve', from_stage: 'preparation', to_stage: 'communication', reason: 'Ready', proposer: 'Nikao', approver: 'Dominion1st' });
  assert.equal(evaluateGate({ session: king, seed: { seed_number: 'Z', stage: 'revelation' }, action: 'return', reason: 'r', proposer: 'p' }).ok, false);
});
test('Z12: a flagged seed carries its flag as a blocker', () => {
  const r = reconcile(live, fixture);
  assert.ok(blockersFor({ seed_number: 'ZERA-0018', stage: 'revelation', why_it_matters: 'x' }, r.flags).some(b => /approved stage is Deferred/.test(b)));
  assert.equal(blockersFor({ seed_number: 'ZERA-0006', stage: 'preparation' }, r.flags).length, 0);
});
test('Z13: the screen reads the three ZERA tables and contains no database write of any kind', () => {
  const src = read('kubernesis/chazonluach/chazonluach.js');
  for (const t of ['zera_seeds', 'zera_links', 'zera_stage_history']) assert.ok(src.includes(`sb.from('${t}').select(`), t);
  assert.equal(src.split('\n').filter(l => /\.(insert|update|upsert|delete|rpc)\(/.test(l)).length, 0);
  assert.ok(!/guardedWrite|zera_promote/.test(src));
  assert.ok(!/draggable|dragstart|ondrop/i.test(src + read('kubernesis/chazonluach/index.html')), 'no drag-to-promote');
});
test('Z14: royal/gold system, 48px targets, reduced motion, mobile one-stage, tablet 2 / desktop 3+ columns', () => {
  const h = read('kubernesis/chazonluach/index.html');
  for (const c of ['#07152F', '#102A62', '#0B2048', '#16336B', '#E5BD62', '#F7D98B', '#F5F7FF', '#C0CEE9']) assert.ok(h.includes(c), c);
  assert.match(h, /min-height:48px/); assert.match(h, /prefers-reduced-motion:reduce/);
  assert.match(h, /@media \(min-width:768px\)\{\s*\.cz-board\{grid-template-columns:repeat\(2/);
  assert.match(h, /@media \(min-width:1024px\)\{\s*\.cz-board\{grid-template-columns:repeat\(3/);
  assert.match(h, /aria-modal="true"/); assert.match(h, /KUBERNĒSIS™<\/a> › <b>ZERA<\/b> › CHAZONLUACH™/);
  assert.match(h, /Write the vision, and make it plain upon tables, that he may run that readeth it\./);
});
test('Z15: placed under KUBERNĒSIS in the DOME menu, not under RHEMA or the primary modules', () => {
  const nav = read('dome-global-nav.js');
  assert.ok(nav.slice(nav.indexOf("label: 'ENTERPRISE / SYSTEM'")).includes("'kubernesis/chazonluach/'"));
  assert.ok(!nav.slice(nav.indexOf("label: 'PRIMARY DOME MODULES'"), nav.indexOf("label: 'ENTERPRISE / SYSTEM'")).includes('chazonluach'));
  assert.ok(!read('rhema/index.html').includes('chazonluach'));
});
