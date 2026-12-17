import test from 'node:test';
import assert from 'node:assert/strict';
import { diFold, diExpandQuery, diGovernRank, diGovernTopic, DI_GOVERN_RE, diSource } from '../src/shamar-worker.js';

test('accent folding treats YARATHĒKĒ and Yaratheke the same', () => {
  assert.equal(diFold('YARATHĒKĒ'), 'yaratheke');
  assert.equal(diFold('GRĒGOREŌ'), 'gregoreo');
  assert.equal(diFold('DI²'), 'di2');
});
test('alias expansion adds the accented canonical name for unaccented input', () => {
  const q = diExpandQuery('Where should media production live, yaratheke or orel?');
  assert.match(q, /YARATHĒKĒ/); assert.match(q, /OrEl/);
});
test('accented input also gets the unaccented alias', () => {
  assert.match(diExpandQuery('Does YARATHĒKĒ own media?'), /\byaratheke\b/);
});
test('placement and existence questions take the governed path', () => {
  for (const q of ['Where should Intelligent Media Production live?', 'Which module owns quotes?', 'Is there already a task for repository retrieval?', 'Has this already been decided?', 'Is this superseded?'])
    assert.equal(DI_GOVERN_RE.test(q), true, q);
  for (const q of ['What requires my attention?', 'What did I teach about healing?', 'Find my sermon on faith'])
    assert.equal(DI_GOVERN_RE.test(q), false, q);
});
test('governing records rank first and superseded records rank last', () => {
  const rows = [
    { source:'YARATHĒKĒ teaching', ref:'DIMS-TEACH-0072', status:'active' },
    { source:'Asset registry', ref:'DIMS-ART-0002-v1.0', status:'superseded' },
    { source:'TETELESTAI task', ref:'TASK-0077', status:'in_progress' },
    { source:'Asset registry', ref:'DIMS-ART-0002', status:'active' },
    { source:'Architecture decision', ref:'c4580d5b', status:'approved', title:'EBYC' },
    { source:'Architecture decision', ref:'61db4378', status:'proposed', title:'PROPOSED ADR — Public Website' },
    { source:'Asset registry', ref:'DIMS-ART-0011', status:'approved', title:'OIKONOMOS — Stewardship Emblem' }];
  rows[3].title = 'DIMS-ART-0002 — DOME Eight-Module Architecture v2.1';
  const order = diGovernRank(rows).map(r => r.ref);
  assert.deepEqual(order, ['DIMS-ART-0002','c4580d5b','TASK-0077','61db4378','DIMS-TEACH-0072','DIMS-ART-0011','DIMS-ART-0002-v1.0']);
});
test('existing routing is unchanged', () => {
  assert.equal(diSource('What did I teach about healing?'), 'teachings');
  assert.equal(diSource('divine healing'), 'both');
});

test('placement wording is stripped so the topic is what gets searched', () => {
  assert.equal(diGovernTopic('Where should Intelligent Media Production live?'), 'Intelligent Media Production');
  assert.equal(diGovernTopic('Is there already a task for repository retrieval?'), 'repository retrieval?');
});
