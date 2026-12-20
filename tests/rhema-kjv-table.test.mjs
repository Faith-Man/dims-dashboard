// A1 v1.2 B3A (ruling E3) — server-side kjv_verses read with the existing service key (T-K1, T-K4, T-N6, T-K7, T-NM1).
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

test('T-N6 / T-K4: table unreachable (throw, 503, timeout) fails closed; one call, no retry, no fallback', async () => {
  for (const opts of [{ throws: true }, { status: 503 }, { never: true }]) {
    const f = stub([], opts);
    const k = await kjvFromTable(env, { book: 'Psalms', chapter: 127, start: 1, end: 1 }, { fetchImpl: f, timeoutMs: 50 });
    assert.equal(k.ok, false); assert.equal(k.reason, 'kjv_unreachable'); assert.equal(f.calls.length, 1);
  }
  const src = fs.readFileSync(new URL('../src/shamar-worker.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('async function handleRhemaDraft'), src.indexOf('\n}\n', src.indexOf('async function handleRhemaDraft')));
  assert.ok(!/kjvLookup|bible-api/.test(body), 'RHEMA path must never call kjvLookup / bible-api.com');
});

test('T-K1: exactly one narrow GET with the exact parameters', async () => {
  const f = stub(fx('kjv-psalms-127-1.json').rows);
  await kjvFromTable(env, { book: 'Psalms', chapter: 127, start: 1, end: 1 }, { fetchImpl: f });
  assert.equal(f.calls.length, 1); const { url, init } = f.calls[0];
  assert.equal(init.method, 'GET'); assert.equal(url.pathname, '/rest/v1/kjv_verses');
  assert.equal(url.searchParams.get('select'), 'book,chapter,verse,text'); assert.equal(url.searchParams.get('book'), 'eq.Psalms');
  assert.equal(url.searchParams.get('chapter'), 'eq.127'); assert.deepEqual(url.searchParams.getAll('verse'), ['gte.1', 'lte.1']);
  assert.equal(url.searchParams.get('order'), 'verse.asc'); assert.equal(url.searchParams.get('limit'), '1');
});

test('T-K7: the service key is referenced only inside src/, and RHEMA uses it only in kjvFromTable', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'src' || e.name === 'tests' ? [] : e.isDirectory() ? walk(`${d}/${e.name}`) : /\.(js|mjs|html)$/.test(e.name) ? [`${d}/${e.name}`] : []);
  for (const file of walk(new URL('..', import.meta.url).pathname.replace(/\/$/, ''))) assert.ok(!fs.readFileSync(file, 'utf8').includes('SUPABASE_SERVICE_ROLE_KEY'), file);
  const src = fs.readFileSync(new URL('../src/shamar-worker.js', import.meta.url), 'utf8');
  const a = src.indexOf('async function handleRhemaDraft'), h = src.slice(a, src.indexOf('\n}\n', a));
  assert.ok(!h.includes('SUPABASE_SERVICE_ROLE_KEY'), 'handler must not touch the key directly');
});
