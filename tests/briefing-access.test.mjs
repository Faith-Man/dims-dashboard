// TASK-0011 / TASK-0064: the briefing AI services answer only the administrator and the site's own scheduled run. Stubbed network; no real AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/dome-worker.js';
import shamar from '../src/shamar-worker.js';
import { INTERNAL } from '../src/internal-call.js';
let ai = 0, rpc = 'real';
const env = { SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'k', ASSETS: { fetch: () => new Response('') }, AI: { run: async () => { ai++; return { response: '{"ref":"John 1:1"}' }; } } };
const J = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (u, o = {}) => { u = String(u); const t = (o.headers && o.headers.authorization) || '';
  if (u.includes('/rpc/med_is_admin')) { if (rpc === 'down') throw new Error('down'); if (rpc === 'error') return J({}, 500); return t === 'Bearer admin' ? J(true) : t === 'Bearer ordinary' ? J(false) : J({}, 401); }
  if (u.includes('/rest/v1/')) return J([]); return J({ verses: [{ book_name: 'John', chapter: 1, verse: 1, text: 'In the beginning was the Word' }], reference: 'John 1:1', text: 'In the beginning was the Word' }); };
const call = async (path, token, body = { logos_ref: 'John 1:1', logos_text: 'In the beginning was the Word', context: 'x' }, extra = {}) => { ai = 0; const r = await worker.fetch(new Request('https://t.test/api/gegraptai/' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...extra }, body: JSON.stringify(body) }), env, {}); return [r.status, ai]; };
for (const p of ['logos', 'rhema', 'compose']) test(`${p}: signed-out, forged and ordinary callers are refused with no AI call; the administrator is served`, async () => {
  assert.deepEqual(await call(p, ''), [401, 0]); assert.deepEqual(await call(p, 'forged'), [401, 0]); assert.deepEqual(await call(p, 'ordinary'), [403, 0]);
  const [s, n] = await call(p, 'admin'); assert.ok(![401, 403].includes(s) && n > 0, `status ${s}, AI ${n}`);
  for (const m of ['down', 'error']) { rpc = m; assert.deepEqual(await call(p, 'admin'), [503, 0]); } rpc = 'real';
});
test('a request cannot claim to be the scheduled run', async () => { assert.deepEqual(await call('compose', '', { internal: true, ctx: { internal: 'INTERNAL' } }, { 'x-internal': 'true' }), [401, 0]); });
test('the scheduled run inside the Worker is served without a session', async () => { ai = 0; const r = await shamar.fetch(new Request('https://t.test/api/gegraptai/compose', { method: 'POST', body: JSON.stringify({ logos_ref: 'John 1:1', logos_text: 'x', context: 'x' }) }), env, { internal: INTERNAL }); assert.ok(![401, 403].includes(r.status) && ai > 0); });
test('a plain KJV lookup stays open and uses no AI; asking for an explanation does not', async () => { const [s, n] = await call('logos', '', { ref: 'John 1:1', revelation: false }); assert.ok(s !== 401 && n === 0, `${s} ${n}`); assert.deepEqual(await call('logos', '', { ref: 'John 1:1' }), [401, 0]); });
test('end to end inside the Worker: the 6 AM scheduled path still gets LOGOS, RHEMA calls and composition through the sign-in gate', async () => {
  const { buildScheduledRun, nyParts } = await import('../src/ddbb-scheduled.js'); const seen = [];
  const inner = { fetch: async (r, e, c) => { const x = await shamar.fetch(r, e, c); seen.push([new URL(r.url).pathname.split('/').pop(), x.status]); return x; } };
  const { b } = await buildScheduledRun(inner, { ...env, SUPABASE_SERVICE_ROLE_KEY: 's' }, 'https://t.test', nyParts());
  assert.ok(b.logos_scripture_text, 'LOGOS present'); assert.deepEqual([...new Set(seen.map(x => x[0]))], ['logos', 'rhema', 'compose']); assert.ok(!seen.some(x => [401, 403].includes(x[1])), JSON.stringify(seen));
});
