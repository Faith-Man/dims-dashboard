// TASK-0375 Worker smoke test: runs the real bundled Worker with every network call mocked. No API calls, no charges.
// Run after: npx wrangler deploy --dry-run --outdir <dir>   then: RELAY_BUILD=<dir> node test/worker-smoke.mjs
// The RelayBudget Durable Object runs against a real SQLite database (node:sqlite) so its SQL is exercised too.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dir = process.env.RELAY_BUILD || '/tmp/relaybuild';
const src = fs.readFileSync(path.join(dir, 'worker.js'), 'utf8')
  .replace(/^import PAGE from "\.\/[0-9a-f]+-page\.html";$/m, 'const PAGE = "<!doctype html><title>stub</title>";');
assert.ok(!/from "\.\/[0-9a-f]+-page\.html"/.test(src), 'page import stubbed');
const stubbed = path.join(dir, 'worker.smoke.mjs');
fs.writeFileSync(stubbed, src);
const mod = await import(stubbed);
const w = mod.default;

const SAFE = {
  RELAY_ENABLED: 'on', RELAY_TIME_ZONE: 'America/New_York',
  DAILY_RESPONSE_LIMIT: '150', PER_MINUTE_LIMIT: '6', MAX_INPUT_TOKENS: '6000', DAILY_TRANSCRIBE_LIMIT: '200',
  ANTHROPIC_PRICE_IN_PER_MTOK: '2', ANTHROPIC_PRICE_OUT_PER_MTOK: '10', OPENAI_PRICE_IN_PER_MTOK: '2', OPENAI_PRICE_OUT_PER_MTOK: '10',
  ANTHROPIC_DAILY_USD: '0.50', ANTHROPIC_MONTHLY_USD: '5', OPENAI_DAILY_USD: '0.50', OPENAI_MONTHLY_USD: '5',
};

// Durable Object namespace backed by a real SQLite database.
function sqliteNamespace(envRef) {
  const db = new DatabaseSync(':memory:');
  const sql = { exec: (q, ...params) => { const st = db.prepare(q); const rows = /^\s*select/i.test(q) ? st.all(...params) : (st.run(...params), []); return { toArray: () => rows }; } };
  let inst = null;
  return { idFromName: (n) => n, get: () => ({ fetch: (u, init) => { inst ||= new mod.RelayBudget({ storage: { sql } }, envRef()); return inst.fetch(new Request(u, init)); } }) };
}
function makeEnv(over = {}) {
  let env;
  env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'pk', ANTHROPIC_MODEL: 'claude-sonnet-5-5', OPENAI_MODEL: 'gpt-6.2-sol', OPENAI_REASONING_EFFORT: 'low',
    ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'o', AI: { run: async () => ({ text: 'Stop.' }) }, ...SAFE, ...over };
  env.BUDGET = sqliteNamespace(() => env);
  return env;
}

// Mocked network. Provider replies can be switched per test.
let calls = [], bodies = [];
let anthropicReply = () => new Response(JSON.stringify({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: 'Next. Stop. Over.' }], usage: { input_tokens: 1000, output_tokens: 100 } }));
let openaiReply = () => new Response(JSON.stringify({ model: 'gpt-6.2-sol', choices: [{ finish_reason: 'stop', message: { content: 'Hi from ChatGPT.' } }], usage: { prompt_tokens: 900, completion_tokens: 120, completion_tokens_details: { reasoning_tokens: 20 } } }));
globalThis.fetch = async (url, init = {}) => {
  url = String(url); calls.push(url);
  if (init.body && typeof init.body === 'string') bodies.push({ url, body: JSON.parse(init.body) });
  const auth = (init.headers && (init.headers.authorization || init.headers.Authorization)) || '';
  if (url.endsWith('/auth/v1/user')) {
    if (auth === 'Bearer admin') return new Response(JSON.stringify({ id: 'u1', app_metadata: { dims_role: 'administrator' } }));
    if (auth === 'Bearer other') return new Response(JSON.stringify({ id: 'u2', app_metadata: {} }));
    return new Response('{}', { status: 401 });
  }
  if (url.includes('di_repository_search')) return new Response(JSON.stringify([{ ref: 'DIMS-ART-0002', title: 'Arch', source: 'Asset registry', status: 'active' }]));
  if (url.includes('api.anthropic.com')) return anthropicReply();
  if (url.includes('api.openai.com')) return openaiReply();
  throw new Error('unexpected ' + url);
};
const paid = () => calls.filter((u) => u.includes('api.anthropic.com') || u.includes('api.openai.com')).length;
const req = (p, token, body, ct = 'application/json') => new Request('https://relay.test' + p, { method: 'POST', headers: token ? { authorization: 'Bearer ' + token, 'content-type': ct } : { 'content-type': ct }, body: typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body) });
let n = 0; const uid = (p) => `${p}-${String(++n).padStart(8, '0')}`;
async function post(env, p, body, token = 'admin') { const r = await w.fetch(req(p, token, body), env); return { status: r.status, d: await r.json() }; }
async function newRound(env, order = ['claude', 'chatgpt']) { const roundId = uid('round'); const r = await post(env, '/api/round', { roundId, order, mode: 'independent' }); assert.equal(r.status, 200, JSON.stringify(r.d)); return roundId; }
const answer = (env, roundId, agent, extra = {}) => post(env, '/api/answer', { roundId, requestId: uid('req'), agent, question: 'Q', mode: 'independent', ...extra });
let passed = 0; const ok = (name) => { passed++; console.log('  ✔', name); };

// ---- original checks ----
{
  const env = makeEnv();
  for (const t of [null, 'other', 'bad']) { const r = await w.fetch(req('/api/answer', t, { agent: 'claude', question: 'Q' }), env); assert.equal(r.status, 401, String(t)); }
  assert.equal(paid(), 0); ok('signed-out and non-admin refused before any paid call');
  let r = await post(env, '/api/status', {}); assert.deepEqual(r.d.agents.map((a) => a.id), ['claude', 'chatgpt']); assert.equal(r.d.safeguards, 'ok'); ok('status lists both agents and safeguards ok');
  const round = await newRound(env);
  r = await answer(env, round, 'claude');
  assert.equal(r.status, 200); assert.equal(r.d.text, 'Next. Stop. Over.'); assert.equal(r.d.parsed, undefined); assert.equal(r.d.records[0].ref, 'DIMS-ART-0002'); ok('agent text with control words comes back as plain text, never parsed');
  r = await w.fetch(req('/api/transcribe', 'admin', new Uint8Array([1, 2, 3]), 'audio/mp4'), env); assert.equal((await r.json()).parsed.control, 'stop'); ok('his own voice "Stop." is a control');
  r = await post(makeEnv({ OPENAI_MODEL: '' }), '/api/status', {}); assert.deepEqual(r.d.agents.map((a) => a.id), ['claude']); ok('missing OpenAI model => ChatGPT not connected');
  r = await w.fetch(new Request('https://relay.test/'), env); assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/); ok('page served with CSP');
}

// ---- thinking effort, output cap, model ----
{
  const env = makeEnv(); bodies = [];
  const round = await newRound(env);
  await answer(env, round, 'claude'); await answer(env, round, 'chatgpt');
  const a = bodies.find((b) => b.url.includes('anthropic')).body, o = bodies.find((b) => b.url.includes('openai')).body;
  assert.equal(a.max_tokens, 600); assert.deepEqual(a.thinking, { type: 'between_tools' }); assert.deepEqual(a.output_config, { effort: 'low' }); assert.equal(a.model, 'claude-sonnet-5-5');
  assert.equal(o.max_completion_tokens, 600); assert.equal(o.reasoning_effort, 'low'); assert.equal(o.model, 'gpt-6.2-sol');
  ok('both models use lowest thinking setting and a 600-token cap; ChatGPT is gpt-6.2-sol');
  bodies = []; const env2 = makeEnv({ OPENAI_REASONING_EFFORT: 'high' }); await answer(env2, await newRound(env2), 'chatgpt');
  assert.equal(bodies.find((b) => b.url.includes('openai')).body.reasoning_effort, 'low'); ok('a higher effort setting is ignored (only minimal/low allowed)');
}

// ---- speaking protocol ----
{
  const env = makeEnv();
  const round = await newRound(env, ['chatgpt']);
  let r = await answer(env, round, 'claude'); assert.equal(r.status, 403); assert.equal(r.d.code, 'not_called');
  r = await answer(env, round, 'chatgpt'); assert.equal(r.d.text, 'Hi from ChatGPT. Over.');
  ok('only the agent he called on answers, and every answer ends with "Over."');
  r = await answer(env, round, 'chatgpt'); assert.equal(r.d.code, 'already_answered'); ok('one answer per agent per round');
  const before = paid();
  const r2 = await newRound(env);
  await post(env, '/api/stop', { roundId: r2 });
  r = await answer(env, r2, 'claude'); assert.equal(r.status, 409); assert.equal(r.d.code, 'round_stopped'); assert.equal(paid(), before);
  ok('Stop blocks every further turn on the server, with no paid call');
}

// ---- duplicate protection ----
{
  const env = makeEnv(); const round = await newRound(env);
  const requestId = uid('req');
  let r = await post(env, '/api/answer', { roundId: round, requestId, agent: 'claude', question: 'Q' }); assert.equal(r.status, 200);
  const before = paid();
  r = await post(env, '/api/answer', { roundId: round, requestId, agent: 'claude', question: 'Q', wrap: true }); assert.equal(r.d.code, 'duplicate_request'); assert.equal(paid(), before);
  r = await post(env, '/api/answer', { roundId: round, agent: 'claude', question: 'Q' }); assert.equal(r.status, 400); assert.equal(paid(), before);
  ok('duplicate or id-less requests are refused before any paid call');
}

// ---- concurrency: 10 simultaneous answers, exactly 6 get through ----
{
  const env = makeEnv(); const before = paid();
  const rounds = []; for (let i = 0; i < 5; i++) rounds.push(await newRound(env));
  const results = await Promise.all(rounds.flatMap((rid) => [answer(env, rid, 'claude'), answer(env, rid, 'chatgpt')]));
  assert.equal(results.filter((x) => x.status === 200).length, 6);
  assert.equal(results.filter((x) => x.d.code === 'minute_limit').length, 4);
  assert.equal(paid() - before, 6);
  ok('10 simultaneous answers: exactly 6 pass the per-minute limit (counters are concurrency-safe)');
}

// ---- mandatory switches ----
{
  for (const over of [{ RELAY_ENABLED: undefined }, { RELAY_ENABLED: 'off' }, { DAILY_RESPONSE_LIMIT: undefined }, { PER_MINUTE_LIMIT: '20' }, { OPENAI_MONTHLY_USD: '' }]) {
    const env = makeEnv(over); const before = paid();
    const r = await post(env, '/api/round', { roundId: uid('round'), order: ['claude'] });
    const a = await answer(env, uid('round'), 'claude');
    assert.equal(r.status, 503); assert.equal(a.status, 503); assert.ok(['relay_disabled', 'safeguards_not_configured'].includes(a.d.code)); assert.equal(paid(), before);
  }
  ok('relay switched off or any safeguard missing => every paid path refused (fail closed)');
  const env = makeEnv(); const round = await newRound(env);
  let r = await post(env, '/api/shutdown', {}); assert.equal(r.d.shutdown, true);
  const before = paid();
  r = await answer(env, round, 'claude'); assert.equal(r.d.code, 'shutdown');
  r = await post(env, '/api/round', { roundId: uid('round'), order: ['claude'] }); assert.equal(r.d.code, 'shutdown');
  r = await w.fetch(req('/api/transcribe', 'admin', new Uint8Array([1]), 'audio/mp4'), env); assert.equal(r.status, 503);
  assert.equal(paid(), before);
  r = await post(env, '/api/resume', {}); assert.equal(r.d.code, 'confirm_required');
  r = await post(env, '/api/resume', { confirm: 'RESUME' }); assert.equal(r.d.shutdown, false);
  r = await answer(env, await newRound(env), 'claude'); assert.equal(r.status, 200);
  ok('emergency shutdown blocks answers, rounds and voice; resume needs typed RESUME');
  r = await post(makeEnv({ RELAY_ENABLED: 'off' }), '/api/shutdown', {}); assert.equal(r.d.shutdown, true); ok('shutdown and stop work even when the relay is off');
}

// ---- provider spending-cap errors: plain message, no retry, provider blocked ----
{
  const cases = [
    ['claude', () => new Response(JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: 'spend cap', details: { error_code: 'enforced_spend_limit_reached' } } }), { status: 429 }), /Anthropic spending cap/],
    ['claude', () => new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'You have reached your specified API usage limits.' } }), { status: 400 }), /monthly spending limit you set/],
    ['chatgpt', () => new Response(JSON.stringify({ error: { code: 'project_spend_limit_exceeded', message: 'limit' } }), { status: 429 }), /OpenAI spending limit is reached/],
    ['chatgpt', () => new Response(JSON.stringify({ error: { code: 'api_key_spend_limit_exceeded', message: 'limit' } }), { status: 429 }), /OpenAI spending limit/],
  ];
  for (const [agent, reply, msg] of cases) {
    const env = makeEnv();
    const saveA = anthropicReply, saveO = openaiReply;
    if (agent === 'claude') anthropicReply = reply; else openaiReply = reply;
    const before = paid();
    let r = await answer(env, await newRound(env), agent);
    assert.equal(r.status, 429); assert.equal(r.d.code, 'provider_spend_cap'); assert.equal(r.d.retry, false); assert.match(r.d.error, msg);
    assert.equal(paid() - before, 1, 'exactly one call, no automatic retry');
    r = await answer(env, await newRound(env), agent);
    assert.equal(r.d.code, 'provider_spend_cap'); assert.equal(paid() - before, 1, 'blocked without calling the provider again');
    const u = await post(env, '/api/usage', {}); assert.equal(u.d.providers[agent].providerCapReached, true); assert.equal(u.d.providers[agent].month.usd, 0, 'refused call costs nothing');
    anthropicReply = saveA; openaiReply = saveO;
  }
  ok('provider spending-cap errors: clear message, retry:false, one call only, provider blocked for the month');
  const env = makeEnv(); const saveA = anthropicReply;
  anthropicReply = () => new Response(JSON.stringify({ error: { type: 'rate_limit_error', message: 'slow down' } }), { status: 429 });
  const r = await answer(env, await newRound(env), 'claude'); assert.equal(r.d.code, 'provider_rate_limited'); assert.equal(r.d.retry, false);
  anthropicReply = saveA; ok('ordinary provider rate limit is reported, not retried, and not treated as a spending cap');
}

// ---- usage reporting and input limit ----
{
  const env = makeEnv(); const round = await newRound(env);
  await answer(env, round, 'claude'); await answer(env, round, 'chatgpt');
  const u = (await post(env, '/api/usage', {})).d;
  assert.equal(u.responses.today, 2); assert.equal(u.responses.limit, 150); assert.equal(u.responses.perMinute, 6);
  assert.equal(u.providers.claude.today.calls, 1); assert.equal(u.providers.claude.today.input, 1000); assert.equal(u.providers.claude.today.output, 100);
  assert.equal(u.providers.claude.today.usd, 0.003); // 1000*$2 + 100*$10 per million
  assert.equal(u.providers.chatgpt.today.usd, 0.003); // 900*$2 + 120*$10 per million
  assert.equal(u.providers.chatgpt.month.budgetUsd, 5); assert.equal(u.providers.claude.today.budgetUsd, 0.5);
  ok('usage report per provider: calls, tokens, real cost, budgets');
  const small = makeEnv({ MAX_INPUT_TOKENS: '500' }); const before = paid();
  const r = await post(small, '/api/answer', { roundId: await newRound(small), requestId: uid('req'), agent: 'claude', question: 'x'.repeat(3000) });
  assert.equal(r.status, 413); assert.equal(r.d.code, 'input_too_long'); assert.equal(paid(), before);
  ok('input-token limit refuses an oversized turn before any paid call');
}

// ---- Independent architect review regressions ----
{
  const env=makeEnv(), round=await newRound(env);
  const before=paid();
  const r=await answer(env,round,'chatgpt',{mode:'discussion',prior:[{agent:'claude',text:'must not share'}]});
  assert.equal(r.d.code,'mode_mismatch'); assert.equal(paid(),before);
  ok('registered independent mode cannot be overridden by the answer request');
}
{
  const env=makeEnv(), save=anthropicReply;
  anthropicReply=()=>new Response(JSON.stringify({error:{message:'upstream server error'}}),{status:503});
  const before=paid();
  const r=await answer(env,await newRound(env),'claude');
  assert.equal(r.status,502); assert.equal(paid(),before+1);
  const u=(await post(env,'/api/usage',{})).d.providers.claude;
  assert.equal(u.today.usd,0.018); assert.equal(u.today.uncertainUsd,0.018);
  anthropicReply=save;
  ok('an ambiguous provider 503 retains the full reservation, no retry');
}
{
  const env=makeEnv(), save=openaiReply;
  openaiReply=()=>new Response(JSON.stringify({model:'gpt-6.2-sol',choices:[{message:{content:'Hi'}}]}));
  const r=await answer(env,await newRound(env),'chatgpt');
  assert.equal(r.status,200); assert.equal(r.d.accountingUncertain,true);
  const u=(await post(env,'/api/usage',{})).d.providers.chatgpt;
  assert.equal(u.today.usd,0.018); assert.equal(u.today.uncertainUsd,0.018);
  openaiReply=save;
  ok('successful response without usage retains the full reservation');
}
{
  const env=makeEnv(), save=anthropicReply;
  anthropicReply=()=>new Response(JSON.stringify({model:'claude-sonnet-5-5',content:[{type:'text',text:'Hi'}],usage:{input_tokens:7000,output_tokens:600}}));
  let r=await answer(env,await newRound(env),'claude');
  assert.equal(r.d.accountingFault,true); assert.equal(r.d.costUsd,0.02);
  const before=paid();
  r=await answer(env,await newRound(env),'claude');
  assert.equal(r.d.code,'accounting_fault'); assert.equal(paid(),before);
  anthropicReply=save;
  ok('usage beyond reserved ceiling is counted and permanently pauses the provider pending review');
}

// ---- page script parses ----
{
  const html = fs.readFileSync(new URL('../src/page.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  new Function(script); // throws on a syntax error
  ok('page script parses');
}

fs.rmSync(stubbed);
console.log(`WORKER_TESTS_PASS ${passed}/${passed}`);
