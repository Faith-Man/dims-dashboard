// CHAZONLUACH™ test screen (TASK-0083): DVP columns, King promotion gate, KUBERNĒSIS placement, no unguarded writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DVP, HOLDING, groupByStage, nextStage, isKing, checkPromotion, historyFor } from '../kubernesis/chazonluach/chazonluach-core.js';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const king = { user: { app_metadata: { dims_role: 'administrator' } } };
const reader = { user: { app_metadata: {} } };
const seed = { id: 'a', seed_number: 'ZERA-0006', stage: 'preparation' };

test('C1: the five DVP stages in order, plus Deferred and Retired', () => {
  assert.deepEqual(DVP.map(s => s.key), ['revelation', 'preparation', 'communication', 'implementation', 'manifestation']);
  assert.deepEqual(HOLDING.map(s => s.key), ['deferred', 'retired']);
});
test('C2: every column exists and seeds land in their own stage, sorted', () => {
  const g = groupByStage([{ seed_number: 'ZERA-0009', stage: 'preparation' }, { seed_number: 'ZERA-0006', stage: 'preparation' }, { seed_number: 'ZERA-0001', stage: 'deferred' }]);
  assert.equal(Object.keys(g).length, 7);
  assert.deepEqual(g.preparation.map(s => s.seed_number), ['ZERA-0006', 'ZERA-0009']);
  assert.equal(g.deferred.length, 1); assert.equal(g.manifestation.length, 0);
});
test('C3: next stage follows DVP; holding lanes resume at Revelation; Manifestation is last', () => {
  assert.equal(nextStage('revelation'), 'preparation');
  assert.equal(nextStage('implementation'), 'manifestation');
  assert.equal(nextStage('manifestation'), null);
  assert.equal(nextStage('deferred'), 'revelation');
});
test('C4: King gate — only the administrator (King) account passes', () => {
  assert.equal(isKing(king), true); assert.equal(isKing(reader), false); assert.equal(isKing(null), false);
  const r = checkPromotion({ session: reader, seed, to: 'communication', confirmText: 'ZERA-0006', note: 'x' });
  assert.equal(r.ok, false); assert.match(r.reasons.join(' '), /Only the King/);
});
test('C5: King gate needs the typed seed number, a reason, and a different stage', () => {
  assert.equal(checkPromotion({ session: king, seed, to: 'communication', confirmText: 'ZERA-0007', note: 'x' }).ok, false);
  assert.equal(checkPromotion({ session: king, seed, to: 'communication', confirmText: 'ZERA-0006', note: ' ' }).ok, false);
  assert.equal(checkPromotion({ session: king, seed, to: 'preparation', confirmText: 'ZERA-0006', note: 'x' }).ok, false);
  const ok = checkPromotion({ session: king, seed, to: 'communication', confirmText: 'zera-0006', note: 'Ready to write it plain' });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.change, { seed_id: 'a', seed_number: 'ZERA-0006', from_stage: 'preparation', to_stage: 'communication', note: 'Ready to write it plain' });
});
test('C6: history is per seed, newest first', () => {
  const h = historyFor([{ seed_id: 'a', changed_at: '2026-12-29T10:00:00Z' }, { seed_id: 'b', changed_at: '2026-12-29T11:00:00Z' }, { seed_id: 'a', changed_at: '2026-12-29T12:00:00Z' }], 'a');
  assert.deepEqual(h.map(x => x.changed_at), ['2026-12-29T12:00:00Z', '2026-12-29T10:00:00Z']);
});
test('C7: the screen reads the three ZERA tables and every write goes through guardedWrite (ruling E2)', () => {
  const src = read('kubernesis/chazonluach/chazonluach.js');
  for (const t of ['zera_seeds', 'zera_links', 'zera_stage_history']) assert.ok(src.includes(`sb.from('${t}').select(`), t);
  const writes = src.split('\n').filter(l => /\.(insert|update|upsert|delete|rpc)\(/.test(l));
  assert.equal(writes.length, 1, writes.join('\n'));
  assert.ok(writes[0].includes('guardedWrite('), writes[0]);
});
test('C8: placed under KUBERNĒSIS in the DOME menu, not under RHEMA', () => {
  const nav = read('dome-global-nav.js');
  const sys = nav.slice(nav.indexOf("label: 'ENTERPRISE / SYSTEM'"));
  assert.ok(sys.includes("['KUBERNĒSIS™ › CHAZONLUACH™ Vision Board', 'kubernesis/chazonluach/']"));
  const primary = nav.slice(nav.indexOf("label: 'PRIMARY DOME MODULES'"), nav.indexOf("label: 'ENTERPRISE / SYSTEM'"));
  assert.ok(!primary.includes('chazonluach'));
  assert.ok(!read('rhema/index.html').includes('chazonluach'));
});
