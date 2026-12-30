// CHAZONLUACH™ guided DVP redesign (TASK-0083, Screen Design Specification v1.0, test only).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DVP, DISPOSITIONS, KEYS, countBy, groupBy, reconcile, search, historyNotes, transitions, blockersFor, evaluateGate, isKing, displayFor, fmtET, reactivationCondition, previousStage, evidenceFor, isVerifiedResolution } from '../kubernesis/chazonluach/chazonluach-core.js';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const fixture = JSON.parse(read('kubernesis/chazonluach/approved-fixture.json'));
const king = { user: { app_metadata: { dims_role: 'administrator' } } };
const reader = { user: { app_metadata: {} } };

// Live ZERA as read on 2026-12-29 (seed numbers and stages only).
const LIVE = { 'ZERA-0001': 'deferred', 'ZERA-0002': 'deferred', 'ZERA-0003': 'deferred', 'ZERA-0004': 'revelation', 'ZERA-0006': 'preparation', 'ZERA-0007': 'deferred', 'ZERA-0009': 'preparation', 'ZERA-0012': 'deferred', 'ZERA-0013': 'deferred', 'ZERA-0015': 'deferred', 'ZERA-0016': 'revelation', 'ZERA-0017': 'revelation', 'ZERA-0018': 'revelation', 'ZERA-0019': 'deferred', 'ZERA-0020': 'deferred' };
const unverified = (() => { const u = JSON.parse(JSON.stringify(fixture)); u.scope['ZERA-0019'].resolution = { applied_at: '2026-12-30 6:51 AM ET', evidence: 'x', verified_by: '', verified_at: '' }; return u; })();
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
  assert.equal(r.flags.find(f => f.kind === 'scope'), undefined, 'ZERA-0019 scope flag closed by verified resolution (msg 58)');
  const unres = JSON.parse(JSON.stringify(fixture)); unres.scope['ZERA-0019'].resolution = null;
  const sc = reconcile(live, unres).flags.find(f => f.kind === 'scope');
  assert.equal(sc.seed, 'ZERA-0019'); assert.match(sc.text, /Near-Real-Time DMI Mail Intelligence only/); assert.match(sc.text, /dedicated-email/);
  const rec = r.flags.find(f => f.kind === 'record');
  assert.equal(rec.ref, 'TASK-0298'); assert.match(rec.text, /not certified/);
  assert.equal(r.flags.length, 2, 'ZERA-0018 stage (in this test data) + TASK-0298');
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
test('Z9: one step forward only; Return for revision keeps the current stage (no backward simulation)', () => {
  assert.deepEqual(transitions('revelation'), { approve: 'preparation', hold: 'revelation', return: 'revelation' });
  assert.deepEqual(transitions('communication'), { approve: 'implementation', hold: 'communication', return: 'communication' });
  assert.equal(transitions('manifestation').approve, null);
  const r = evaluateGate({ session: king, seed: { seed_number: 'ZERA-0006', stage: 'preparation' }, action: 'return', reason: 'Needs a clearer strategy', proposer: 'ChatGPT' });
  assert.equal(r.ok, true); assert.equal(r.decision.to_stage, 'preparation'); assert.equal(r.decision.from_stage, 'preparation');
});
test('Z10: gate — only Dominion1st decides; 3N1 agreement alone never authorizes', () => {
  const seed = { seed_number: 'ZERA-0006', stage: 'preparation' };
  const ev = DVP[1].evidence;
  const r = evaluateGate({ session: reader, seed, action: 'approve', checks: ev.map(item => ({ item, ref: 'x' })), reason: 'r', proposer: 'Nikao', agreement3n1: true });
  assert.equal(r.ok, false); assert.equal(r.agreementCounted, false); assert.match(r.reasons.join(' '), /3N1 agreement alone is not authorization/);
  assert.equal(isKing(king), true); assert.equal(isKing(reader), false);
});
test('Z11: gate — Approve needs every evidence item, a reason, a proposer and no blockers', () => {
  const seed = { seed_number: 'ZERA-0006', stage: 'preparation' };
  const ev = DVP[1].evidence;
  const refd = ev.map((item, i) => ({ item, ref: 'TASK-09' + i }));
  assert.equal(evaluateGate({ session: king, seed, action: 'approve', checks: refd.slice(1), reason: 'r', proposer: 'p' }).ok, false);
  assert.equal(evaluateGate({ session: king, seed, action: 'approve', checks: refd, reason: '', proposer: 'p' }).ok, false);
  assert.equal(evaluateGate({ session: king, seed, action: 'approve', checks: refd, reason: 'r', proposer: '' }).ok, false);
  assert.equal(evaluateGate({ session: king, seed, action: 'approve', checks: refd, reason: 'r', proposer: 'p', blockers: ['x'] }).ok, false);
  const noRef = evaluateGate({ session: king, seed, action: 'approve', checks: ev.map(item => ({ item, ref: ' ' })), reason: 'r', proposer: 'p' });
  assert.equal(noRef.ok, false); assert.match(noRef.reasons.join(' '), /needs a reference/);
  const ok = evaluateGate({ session: king, seed, action: 'approve', checks: refd, reason: 'Ready', proposer: 'Nikao' });
  assert.equal(ok.ok, true); assert.deepEqual(ok.decision, { seed_number: 'ZERA-0006', action: 'approve', from_stage: 'preparation', to_stage: 'communication', reason: 'Ready', proposer: 'Nikao', approver: 'Dominion1st', evidence: refd });
  assert.equal(evaluateGate({ session: king, seed: { seed_number: 'Z', stage: 'manifestation' }, action: 'approve', reason: 'r', proposer: 'p' }).ok, false);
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

test('Z16: Approved view shows ZERA-0019 narrowed scope only; Live keeps the original record and its flag', () => {
  const seed = { seed_number: 'ZERA-0019', title: 'DMI mail future options: dedicated DMI address and near-real-time inbound (Gmail push)', description: 'dmi@dominion1st.org is only a proposal; Gmail push…' };
  const a = displayFor(seed, fixture, 'approved');
  assert.equal(a.title, 'Near-Real-Time DMI Mail Intelligence'); assert.equal(a.narrowed, true);
  assert.ok(!/dedicated DMI address\b(?! proposal is outside)/.test(a.title));
  const l = displayFor(seed, fixture, 'live');
  assert.equal(l.title, seed.title); assert.equal(l.description, seed.description); assert.equal(l.narrowed, false);
  assert.ok(reconcile(live, unverified).flags.some(f => f.kind === 'scope' && f.seed === 'ZERA-0019'));
  assert.deepEqual(displayFor({ seed_number: 'ZERA-0006', title: 'T', description: 'D' }, fixture, 'approved'), { title: 'T', description: 'D', narrowed: false, note: null });
  assert.deepEqual(search(live.map(x => ({ ...x, alt_title: displayFor(x, fixture, 'approved').title })), [], 'near-real-time').map(s => s.seed_number), ['ZERA-0019']);
});
test('Z17: reactivation uses the previous stage when history shows it; otherwise Revelation with a confirmation item', () => {
  const seed = { seed_number: 'Z', stage: 'deferred' };
  const hist = [{ to_stage: 'deferred', from_stage: 'preparation', changed_at: '2026-12-30T15:00:00Z' }];
  assert.equal(previousStage(seed, hist), 'preparation');
  assert.equal(transitions('deferred', 'preparation').approve, 'preparation');
  assert.equal(previousStage(seed, [{ to_stage: 'deferred', from_stage: null }]), null);
  const t = transitions('deferred', null); assert.equal(t.approve, 'revelation'); assert.equal(t.knownPrevious, false); assert.equal(t.return, 'deferred');
  assert.ok(evidenceFor(seed, null).some(e => /previous stage is not recorded/.test(e)));
  assert.ok(!evidenceFor(seed, 'preparation').some(e => /previous stage/.test(e)));
  assert.equal(previousStage({ stage: 'preparation' }, hist), null);
});
test('Z18: Deferred detail shows review trigger/date, or says the reactivation condition is not recorded', () => {
  assert.deepEqual(reactivationCondition({}), [['Reactivation condition', 'Reactivation condition not recorded.']]);
  assert.deepEqual(reactivationCondition({ review_trigger: 'After the DIMS finish line', review_date: '2027-02-01' }), [['Review trigger', 'After the DIMS finish line'], ['Review date', '2027-02-01']]);
});
test('Z19: history times are always Eastern Time', () => {
  assert.equal(fmtET('2026-12-29T13:40:16.532902+00:00'), 'Dec 29, 2026, 8:40 AM ET');
  assert.equal(fmtET('2026-07-04T16:00:00Z'), 'Jul 4, 2026, 12:00 PM ET');
  assert.match(historyNotes({ legacy_ref: 'TASK-0083' }, [{ changed_at: '2026-12-29T13:40:16Z' }])[0], /8:40 AM ET/);
  assert.equal(historyNotes({ captured_at: '2026-12-28' }, [{ changed_at: '2026-12-29T03:00:00Z' }]).length, 2, 'uses the Eastern date, not UTC');
});
test('Z20: fixture scope and closure flags cannot disappear without verified reconciliation evidence', () => {
  assert.ok(fixture.scope['ZERA-0019'], 'ZERA-0019 scope entry must stay in the fixture (its resolution record is the audit trail)');
  assert.ok(fixture.record_flags.some(r => r.ref === 'TASK-0298'), 'TASK-0298 closure flag must stay in the fixture');
  assert.equal(isVerifiedResolution(fixture.scope['ZERA-0019'].resolution), true, 'verified by ChatGPT msg 58');
  assert.match(fixture.scope['ZERA-0019'].resolution.verified_by, /msg 58/);
  assert.equal(isVerifiedResolution(fixture.record_flags.find(r => r.ref === 'TASK-0298').resolution), false);
  const partial = JSON.parse(JSON.stringify(fixture)); partial.scope['ZERA-0019'].resolution = { evidence: 'x', verified_by: '' };
  partial.record_flags[0].resolution = { evidence: 'TASK-0373 note', verified_by: 'ChatGPT' };
  const r = reconcile(live, partial);
  assert.ok(r.flags.some(f => f.kind === 'scope' && /without full verification evidence/.test(f.text)));
  assert.ok(r.flags.some(f => f.kind === 'record' && /without full verification evidence/.test(f.text)));
  const done = JSON.parse(JSON.stringify(fixture)); done.scope['ZERA-0019'].resolution = { evidence: 'ZERA-0019 narrowed in ZERA', verified_by: 'ChatGPT', verified_at: '2027-01-02' };
  assert.ok(!reconcile(live, done).flags.some(f => f.kind === 'scope'));
});
test('Z21: TASK-0298 flag documents each original requirement from the records and keeps the closure uncertified', () => {
  const f = reconcile(live, fixture).flags.find(x => x.ref === 'TASK-0298');
  assert.match(f.text, /not certified/);
  const items = f.requirements.map(q => q.item).join(' | ');
  for (const k of ['spelling', 'approves', 'DIMS-DSN-0001 v3', 'hotspots', 'clockwise']) assert.ok(items.includes(k), k);
  assert.ok(f.requirements.filter(q => q.disposition === 'Not recorded.').length >= 3);
  assert.ok(f.requirements.some(q => /TASK-0373 item \(4\)/.test(q.disposition)));
});
test('Z22: the gate takes an evidence reference beside each checkbox and stays locked', () => {
  const src = read('kubernesis/chazonluach/chazonluach.js');
  assert.match(src, /Reference for this evidence/); assert.match(src, /Locked · test simulation · nothing is saved/);
  assert.match(src, /Return for revision/); assert.match(src, /fmtET\(h\.changed_at\)/);
});

test('Z23: once the live record matches the approved scope, the flag says so but stays until verified', () => {
  const fixed = live.map(x => x.seed_number === 'ZERA-0019' ? { ...x, title: 'Near-Real-Time DMI Mail Intelligence' } : x);
  const f = reconcile(fixed, unverified).flags.find(x => x.kind === 'scope');
  assert.ok(f, 'flag still shown'); assert.equal(f.matches, true); assert.match(f.text, /now matches the approved scope/); assert.match(f.text, /stays until/);
  assert.ok(!/dedicated-email/.test(f.text), 'no longer claims the old wider scope');
  const unfixed = reconcile(live, unverified).flags.find(x => x.kind === 'scope');
  assert.equal(reconcile(fixed, fixture).flags.find(x => x.kind === 'scope'), undefined, 'verified (msg 58): flag closes');
  assert.equal(unfixed.matches, false); assert.match(unfixed.text, /dedicated-email/);
  const st = reconcile(live.map(x => x.seed_number === 'ZERA-0018' ? { ...x, stage: 'deferred' } : x), fixture).flags.filter(x => x.kind === 'stage');
  assert.equal(st.length, 0, 'stage flag clears when live equals approved');
});
