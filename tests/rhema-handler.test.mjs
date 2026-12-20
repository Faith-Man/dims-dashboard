// A1 v1.2/v1.3 — RHEMA Worker handler and service-role KJV read (T-P1, T-P1b, T-N1–T-N4, T-N7, T-K2, T-K3, T-K5, T-K6, T-K8, T-S1, T-NM1).
// Fixtures and stubs only: no live database, no live service key, no Workers AI, no real network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleRhemaDraft, kjvFromTable } from '../src/shamar-worker.js';

const FAKE_KEY = 'TEST-ONLY-NOT-A-REAL-KEY';
const env = { SUPABASE_URL: 'https://example.invalid', SUPABASE_SERVICE_ROLE_KEY: FAKE_KEY };
const fx = n => JSON.parse(fs.readFileSync(new URL(`./fixtures/rhema/${n}`, import.meta.url), 'utf8'));
// T-NM1: any real network call or any non-GET call fails the test.
globalThis.fetch = async (url, init = {}) => { throw new Error(`T-NM1: real network call blocked: ${(init.method || 'GET')} ${url}`); };
const logs = [];
for (const k of ['log', 'error', 'warn']) { console[k] = (...a) => logs.push(a.map(String).join(' ')); }
function stub(rowsOrFn, opts = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url: new URL(url), init });
    if ((init.method || 'GET') !== 'GET') throw new Error('T-K8: non-GET call');
    if (!String(url).startsWith('https://example.invalid/')) throw new Error('T-NM1: non-stub host');
    if (opts.never) return new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));
    if (opts.throws) throw new Error('down');
    if (opts.status) return new Response('{}', { status: opts.status });
    const rows = typeof rowsOrFn === 'function' ? rowsOrFn() : rowsOrFn;
    return new Response(JSON.stringify(rows), { status: 200 });
  };
  f.calls = calls; return f;
}
const aiFor = out => { const a = async () => ({ text: JSON.stringify(out), model: 'stub' }); a.n = 0; const w = async m => { w.n++; return a(m); }; w.n = 0; return w; };
const req = body => new Request('https://example.invalid/api/gegraptai/rhema', { method: 'POST', body: JSON.stringify(body) });
const LOGOS = { logos_ref: 'John 1:1', logos_text: 'In the beginning was the Word, and the Word was with God, and the Word was God.' };
const good = { title: 'Building With the Lord', supporting_ref: 'Psalms 127:1', exposition: 'The psalm teaches that labour without the LORD is vain.', application: 'Begin the day by committing the work to Him.' };

test('T-P1: valid supporting passage passes; text equals the kjv_verses fixture exactly', async () => {
  const rows = fx('kjv-psalms-127-1.json').rows, f = stub(rows);
  const r = await handleRhemaDraft(req({ purpose: 'daily', ...LOGOS }), env, { ai: aiFor(good), fetchImpl: f });
  assert.equal(r.status, 200); const j = await r.json();
  assert.equal(j.supporting_text, rows[0].text); assert.equal(j.supporting_ref, 'Psalms 127:1'); assert.equal(f.calls.length, 1);
});
test('T-P1b: a two-verse range joins rows with one space in verse order', async () => {
  const rows = fx('kjv-proverbs-3-5-6.json').rows;
  const r = await handleRhemaDraft(req({ ...LOGOS }), env, { ai: aiFor({ ...good, supporting_ref: 'Proverbs 3:5-6' }), fetchImpl: stub(rows) });
  assert.equal((await r.json()).supporting_text, `${rows[0].text} ${rows[1].text}`);
});
test('T-N1 / T-K2: missing verse and partial rows fail closed with missing_verse', async () => {
  for (const [ref, rows] of [['Psalms 151:1', fx('kjv-empty.json').rows], ['Proverbs 3:5-6', fx('kjv-partial.json').rows]]) {
    const r = await handleRhemaDraft(req(LOGOS), env, { ai: aiFor({ ...good, supporting_ref: ref }), fetchImpl: stub(rows) });
    assert.equal(r.status, 422); assert.deepEqual(await r.json(), { error: 'rhema_unverified', reason: 'missing_verse' });
  }
});
test('T-N2 / T-N2b / T-K3: equal or overlapping LOGOS fails closed before any table request; shares_logos is ignored', async () => {
  for (const [sup, logos] of [['John 1:1', 'John 1:1'], ['John 1:1-3', 'John 1:2']]) {
    const f = stub([]);
    const r = await handleRhemaDraft(req({ logos_ref: logos, logos_text: 'x' }), env, { ai: aiFor({ ...good, supporting_ref: sup, shares_logos: true, shares_logos_reason: 'the text requires it' }), fetchImpl: f });
    assert.equal(r.status, 422); assert.equal((await r.json()).reason, 'same_as_logos'); assert.equal(f.calls.length, 0);
  }
});
test('T-N3: the model’s own verse text is ignored; only the table text is used', async () => {
  const rows = fx('kjv-psalms-127-1.json').rows;
  const r = await handleRhemaDraft(req(LOGOS), env, { ai: aiFor({ ...good, supporting_text: 'Invented wording', text: 'x' }), fetchImpl: stub(rows) });
  assert.equal((await r.json()).supporting_text, rows[0].text);
});
test('T-N4: first-person divine wording is rejected', async () => {
  for (const exposition of ['Thus says the Lord: I am with you today.', 'I will guard your endeavors this week.', 'My child, rest in this word.']) {
    const f = stub([]);
    const r = await handleRhemaDraft(req(LOGOS), env, { ai: aiFor({ ...good, exposition }), fetchImpl: f });
    assert.equal((await r.json()).reason, 'first_person_divine'); assert.equal(f.calls.length, 0);
  }
});
test('T-N7 / T-S1: purpose other than daily → 400 on_demand_deferred, AI called 0 times; daily and absent proceed', async () => {
  for (const purpose of ['on_demand', 'foo']) {
    const ai = aiFor(good), r = await handleRhemaDraft(req({ purpose, ...LOGOS }), env, { ai, fetchImpl: stub([]) });
    assert.equal(r.status, 400); assert.deepEqual(await r.json(), { error: 'on_demand_deferred' }); assert.equal(ai.n, 0);
  }
  for (const body of [{ purpose: 'daily', ...LOGOS }, { ...LOGOS }]) {
    const r = await handleRhemaDraft(req(body), env, { ai: aiFor(good), fetchImpl: stub(fx('kjv-psalms-127-1.json').rows) });
    assert.equal(r.status, 200);
  }
});
test('T-K5: unparseable or oversized references fail before any request', async () => {
  for (const ref of ['Psalms 127:1; DROP', 'Psalms&select=*', 'Foo 1:1', 'John 1:1-2:3', 'Psalms 119:1-40']) {
    const f = stub([]);
    const r = await handleRhemaDraft(req(LOGOS), env, { ai: aiFor({ ...good, supporting_ref: ref }), fetchImpl: f });
    assert.equal((await r.json()).reason, 'unparseable_ref', ref); assert.equal(f.calls.length, 0);
  }
});
test('T-K6 / T-K8: no key exposure in any response or log; GET only, no Prefer header', async () => {
  const f = stub([], { status: 503 });
  const r = await handleRhemaDraft(req(LOGOS), env, { ai: aiFor(good), fetchImpl: f });
  const txt = await r.text() + [...r.headers].join(' ');
  for (const bad of [FAKE_KEY, 'Bearer', 'example.invalid']) assert.ok(!txt.includes(bad), `response contains ${bad}`);
  for (const line of logs) for (const bad of [FAKE_KEY, 'Bearer', 'apikey', 'example.invalid']) assert.ok(!line.includes(bad), `log contains ${bad}: ${line}`);
  for (const c of f.calls) { assert.equal(c.init.method, 'GET'); assert.ok(!Object.keys(c.init.headers || {}).some(h => /prefer/i.test(h))); }
});
