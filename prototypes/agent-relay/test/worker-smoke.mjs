import assert from 'node:assert/strict';
// Run after: npx wrangler deploy --dry-run --outdir /tmp/relaybuild, then stub the .html import (see README).
const mod = await import(process.env.RELAY_BUNDLE || '/tmp/relaybuild/worker.js');
const w = mod.default;
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'pk', ANTHROPIC_MODEL: 'claude-sonnet-5-5', OPENAI_MODEL: 'gpt-test', ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'o',
  AI: { run: async () => ({ text: 'Stop.' }) } };
let calls = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push(String(url));
  const auth = (init.headers && (init.headers.authorization || init.headers.Authorization)) || '';
  if (String(url).endsWith('/auth/v1/user')) {
    if (auth === 'Bearer admin') return new Response(JSON.stringify({ id: 'u1', app_metadata: { dims_role: 'administrator' } }));
    if (auth === 'Bearer other') return new Response(JSON.stringify({ id: 'u2', app_metadata: {} }));
    return new Response('{}', { status: 401 });
  }
  if (String(url).includes('di_repository_search')) return new Response(JSON.stringify([{ ref: 'DIMS-ART-0002', title: 'Arch', source: 'Asset registry', status: 'active' }]));
  if (String(url).includes('anthropic')) return new Response(JSON.stringify({ model: 'claude-sonnet-5-5', content: [{ type: 'text', text: 'Next. Stop. Over.' }], usage: { input_tokens: 10, output_tokens: 5 } }));
  if (String(url).includes('openai')) return new Response(JSON.stringify({ model: 'gpt-test', choices: [{ message: { content: 'Hi' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } }));
  throw new Error('unexpected ' + url);
};
const req = (path, token, body, ct = 'application/json') => new Request('https://relay.test' + path, { method: 'POST', headers: token ? { authorization: 'Bearer ' + token, 'content-type': ct } : { 'content-type': ct }, body });
// 1 signed-out and non-admin refused
for (const t of [null, 'other', 'bad']) { const r = await w.fetch(req('/api/answer', t, JSON.stringify({ agent: 'claude', question: 'Q' })), env); assert.equal(r.status, 401, String(t)); }
assert.ok(!calls.some((u) => u.includes('anthropic')), 'no paid call for refused requests');
// 2 status lists both agents for admin
let r = await w.fetch(req('/api/status', 'admin', '{}'), env); assert.deepEqual((await r.json()).agents.map((a) => a.id), ['claude', 'chatgpt']);
// 3 agent text containing control words comes back as plain text, no parsing
r = await w.fetch(req('/api/answer', 'admin', JSON.stringify({ agent: 'claude', question: 'Q', mode: 'independent' })), env);
let d = await r.json(); assert.equal(d.text, 'Next. Stop. Over.'); assert.equal(d.parsed, undefined); assert.equal(d.records[0].ref, 'DIMS-ART-0002');
// 4 his own voice "Stop." is a control
r = await w.fetch(req('/api/transcribe', 'admin', new Uint8Array([1, 2, 3]), 'audio/mp4'), env);
d = await r.json(); assert.equal(d.parsed.control, 'stop');
// 5 missing OpenAI model => ChatGPT not connected (no guessing a model)
r = await w.fetch(req('/api/status', 'admin', '{}'), { ...env, OPENAI_MODEL: '' }); assert.deepEqual((await r.json()).agents.map((a) => a.id), ['claude']);
// 6 page served with CSP
r = await w.fetch(new Request('https://relay.test/'), env); assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
console.log('WORKER_TESTS_PASS 6/6');
