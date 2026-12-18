// TASK-0375 — Agent Voice Relay Worker (TEST ONLY: deploys as its own Worker, agent-relay-test).
// No production use without Dominion1st's separate approval.
// Secrets (set by Dominion1st via `wrangler secret put`, never in code or chat): ANTHROPIC_API_KEY, OPENAI_API_KEY.
// Vars: see wrangler.jsonc. Every safeguard var is required; if one is missing or out of range, no paid call is made.
import { AGENTS, MODES, buildPrompt, ensureOver, parseUtterance, resolveOrder } from './relay-core.js';
import { MAX_OUTPUT_TOKENS, applyOp, emptyState, estimateTokens, readSafeguards, validUsage } from './ledger.js';
import PAGE from './page.html';

const JSON_H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_H });
const SECURITY_H = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.supabase.co; media-src 'self' blob:; img-src 'self' data:; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'microphone=(self)',
};
const ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const ANTHROPIC_EFFORT = 'low'; // lowest effort level that between_tools accepts on Claude Sonnet 5.5
const OPENAI_EFFORTS = ['minimal', 'low']; // gpt-6.2-sol rejects "none"; "minimal" is not confirmed by OpenAI's docs

// Only Dominion1st's signed-in DOME session with the DIMS administrator role (same rule as di2-google).
export async function authorize(request, env) {
  const auth = request.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(auth)) return null;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: auth } });
  if (!r.ok) return null;
  const u = await r.json();
  return u?.app_metadata?.dims_role === 'administrator' ? u : null;
}

function available(env) {
  return ['claude', 'chatgpt'].filter((a) => (a === 'claude' ? env.ANTHROPIC_API_KEY && env.ANTHROPIC_MODEL : env.OPENAI_API_KEY && env.OPENAI_MODEL));
}

// ---------- persistent, concurrency-safe ledger (one Durable Object instance for the whole relay) ----------
export class RelayBudget {
  constructor(state, env) {
    this.sql = state.storage.sql;
    this.env = env;
    this.sql.exec('CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY CHECK (id = 1), state TEXT NOT NULL)');
  }
  async fetch(request) {
    const op = await request.json().catch(() => ({}));
    const { ok, errors, cfg } = readSafeguards(this.env);
    if (!ok && op.op !== 'shutdown' && op.op !== 'stop') {
      return Response.json({ ok: false, status: 503, code: 'safeguards_not_configured', message: `Safeguards not configured: ${errors.join(', ')}. No paid calls will be made.`, retry: false });
    }
    // Synchronous read-modify-write: nothing can interleave between the read and the write, so no two
    // requests can both pass a limit at once.
    const row = this.sql.exec('SELECT state FROM ledger WHERE id = 1').toArray()[0];
    const state = row ? JSON.parse(row.state) : emptyState();
    const result = applyOp(state, op, cfg, Date.now());
    this.sql.exec('INSERT INTO ledger (id, state) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET state = excluded.state', JSON.stringify(state));
    return Response.json(result);
  }
}

async function ledger(env, op) {
  const stub = env.BUDGET.get(env.BUDGET.idFromName('agent-relay'));
  const r = await stub.fetch('https://ledger/op', { method: 'POST', body: JSON.stringify(op) });
  return r.json();
}

// Mandatory switches: every safeguard configured AND RELAY_ENABLED is exactly "on".
function gate(env) {
  const s = readSafeguards(env);
  if (!s.ok) return json({ error: `Safeguards not configured: ${s.errors.join(', ')}. No paid calls will be made.`, code: 'safeguards_not_configured', retry: false }, 503);
  if (!s.cfg.enabled) return json({ error: 'The relay is switched off (RELAY_ENABLED is not "on").', code: 'relay_disabled', retry: false }, 503);
  return null;
}
const refusal = (r) => json({ error: r.message, code: r.code, retry: false }, r.status || 429);

// ---------- provider calls ----------
export class ProviderError extends Error {
  constructor(provider, status, body) {
    super(`${provider} ${status}: ${body?.error?.message || 'error'}`);
    Object.assign(this, classifyProviderError(provider, status, body));
    this.upstreamStatus = status;
    // Release only clear provider refusals; 5xx, 408 and network errors are ambiguous.
    this.definiteRejection = [400, 401, 403, 404, 413, 422, 429].includes(status);
  }
}

// Spending-cap and credit errors are reported plainly and never retried.
export function classifyProviderError(provider, status, body) {
  const err = body?.error || {};
  const msg = String(err.message || '');
  const name = provider === 'anthropic' ? 'Anthropic' : 'OpenAI';
  const cap = (message) => ({ code: 'provider_spend_cap', httpStatus: 429, providerCap: true, userMessage: message });
  if (provider === 'anthropic') {
    if (status === 429 && err.details?.error_code === 'enforced_spend_limit_reached') return cap('Anthropic spending cap for your usage tier is reached. Claude is paused until the 1st of next month (UTC).');
    if (status === 400 && /reached your specified (workspace )?API usage limits/i.test(msg)) return cap('The Anthropic monthly spending limit you set is reached. Claude is paused until next month or until you raise it.');
    if (/credit balance is too low/i.test(msg)) return cap('Anthropic credit balance is used up. Claude is paused until credit is added.');
  } else {
    const code = String(err.code || '');
    if (['organization_spend_limit_exceeded', 'project_spend_limit_exceeded', 'api_key_spend_limit_exceeded', 'organization_usage_limit_exceeded'].includes(code)) return cap(`The OpenAI spending limit is reached (${code}). ChatGPT is paused until next month or until you raise it.`);
    if (code === 'credit_balance_exhausted' || code === 'insufficient_quota') return cap('OpenAI credit balance is used up. ChatGPT is paused until credit is added.');
  }
  if (status === 429) return { code: 'provider_rate_limited', httpStatus: 429, providerCap: false, userMessage: `${name} is busy (rate limit). Wait a moment and ask again.` };
  if (status === 401 || status === 403) return { code: 'provider_auth', httpStatus: 502, providerCap: false, userMessage: `${name} refused the API key.` };
  return { code: 'provider_error', httpStatus: 502, providerCap: false, userMessage: `${name} error ${status}: ${msg || 'no details'}` };
}

export function anthropicBody(env, { system, user }) {
  return {
    model: env.ANTHROPIC_MODEL, max_tokens: MAX_OUTPUT_TOKENS,
    thinking: { type: 'between_tools' }, // lowest thinking setting on Claude Sonnet 5.5 (no up-front thinking)
    output_config: { effort: ANTHROPIC_EFFORT },
    system, messages: [{ role: 'user', content: user }],
  };
}

export function openaiBody(env, { system, user }) {
  const effort = OPENAI_EFFORTS.includes(env.OPENAI_REASONING_EFFORT) ? env.OPENAI_REASONING_EFFORT : 'low';
  return {
    model: env.OPENAI_MODEL, max_completion_tokens: MAX_OUTPUT_TOKENS, reasoning_effort: effort,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  };
}

async function askClaude(env, prompt, signal) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal,
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify(anthropicBody(env, prompt)),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ProviderError('anthropic', r.status, d);
  let text = (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
  if (!text && d.stop_reason === 'refusal') text = 'I can\u2019t answer that one.';
  if (!text && d.stop_reason === 'max_tokens') text = '(My answer was cut off before any words came back.)';
  return { text, usage: { input: d.usage?.input_tokens, output: d.usage?.output_tokens }, model: d.model, cutOff: d.stop_reason === 'max_tokens' };
}

async function askChatGPT(env, prompt, signal) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', signal,
    headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(openaiBody(env, prompt)),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ProviderError('openai', r.status, d);
  const choice = d.choices?.[0] || {};
  let text = String(choice.message?.content || '').trim();
  if (!text && choice.finish_reason === 'length') text = '(My answer was cut off before any words came back.)';
  // completion_tokens includes reasoning tokens, which are billed as output.
  return { text, usage: { input: d.usage?.prompt_tokens, output: d.usage?.completion_tokens, reasoning: d.usage?.completion_tokens_details?.reasoning_tokens || 0 }, model: d.model, cutOff: choice.finish_reason === 'length' };
}

async function records(request, env, question) {
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/di_repository_search`, {
      method: 'POST', signal: request.signal,
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: request.headers.get('authorization'), 'content-type': 'application/json' },
      body: JSON.stringify({ p_query: String(question).slice(0, 500), p_limit: 8 }),
    });
    return r.ok ? await r.json() : [];
  } catch { return []; }
}

function b64(buf) {
  let s = ''; const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function readJson(request) { try { return await request.json(); } catch { return null; } }

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_H } });
    }
    if (request.method === 'GET' && url.pathname === '/api/public-config') {
      return json({ supabaseUrl: env.SUPABASE_URL, publishableKey: env.SUPABASE_PUBLISHABLE_KEY, transcriptFolderId: env.TRANSCRIPT_FOLDER_ID || null, test: true });
    }
    if (!url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const user = await authorize(request, env);
    if (!user) return json({ error: 'Dominion1st sign-in required' }, 401);

    // Stop and emergency shutdown always work, even when the relay is off or misconfigured.
    if (url.pathname === '/api/stop') {
      const b = await readJson(request);
      if (!ID_RE.test(String(b?.roundId || ''))) return json({ error: 'Round id missing' }, 400);
      return json(await ledger(env, { op: 'stop', roundId: b.roundId }));
    }
    if (url.pathname === '/api/shutdown') {
      const r = await ledger(env, { op: 'shutdown' });
      console.log(JSON.stringify({ event: 'relay_shutdown' }));
      return json(r);
    }

    const s = readSafeguards(env);
    if (url.pathname === '/api/status') {
      const usage = s.ok ? await ledger(env, { op: 'usage' }) : null;
      return json({ ok: true, agents: available(env).map((a) => ({ id: a, name: AGENTS[a].name })), enabled: s.cfg.enabled, safeguards: s.ok ? 'ok' : s.errors, usage });
    }
    if (url.pathname === '/api/usage') {
      if (!s.ok) return gate(env);
      return json(await ledger(env, { op: 'usage' }));
    }
    if (url.pathname === '/api/resume') {
      const b = await readJson(request);
      if (b?.confirm !== 'RESUME') return json({ error: 'Type RESUME to confirm.', code: 'confirm_required' }, 400);
      if (!s.ok) return gate(env);
      const r = await ledger(env, { op: 'resume' });
      console.log(JSON.stringify({ event: 'relay_resumed' }));
      return json(r);
    }
    if (url.pathname === '/api/parse') {
      const b = await readJson(request);
      if (!b) return json({ error: 'Invalid body' }, 400);
      const text = String(b.text || '').slice(0, 4000);
      return json({ text, parsed: parseUtterance(text) });
    }

    // Everything below can cost money: both mandatory switches must pass first.
    const closed = gate(env);
    if (closed) return closed;

    if (url.pathname === '/api/round') {
      const b = await readJson(request);
      if (!b) return json({ error: 'Invalid body' }, 400);
      const avail = available(env);
      const order = Array.isArray(b.order) ? b.order.filter((a, i, arr) => avail.includes(a) && arr.indexOf(a) === i) : [];
      if (!order.length) return json({ error: 'No connected agent was called on.', code: 'not_called' }, 400);
      const mode = MODES.includes(b.mode) ? b.mode : 'independent';
      const r = await ledger(env, { op: 'round', roundId: String(b.roundId || ''), order, mode });
      return r.ok ? json({ ok: true, order, mode }) : refusal(r);
    }

    if (url.pathname === '/api/transcribe') {
      const buf = await request.arrayBuffer();
      if (!buf.byteLength || buf.byteLength > 8_000_000) return json({ error: 'Audio missing or too long' }, 400);
      const g = await ledger(env, { op: 'transcribe' });
      if (!g.ok) return refusal(g);
      const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: b64(buf) });
      const text = String(r?.text || '').trim();
      // Control words come only from THIS transcript (his own push-to-talk). Agent text is never parsed.
      return json({ text, parsed: parseUtterance(text) });
    }

    if (url.pathname === '/api/answer') {
      const b = await readJson(request);
      if (!b) return json({ error: 'Invalid body' }, 400);
      const agent = String(b.agent || '');
      if (!available(env).includes(agent)) return json({ error: `${agent} is not connected` }, 400);
      const roundId = String(b.roundId || ''), requestId = String(b.requestId || '');
      if (!ID_RE.test(roundId) || !ID_RE.test(requestId)) return json({ error: 'Round and request ids are required', code: 'bad_request_id' }, 400);
      const question = String(b.question || '').trim();
      if (!question || question.length > 4000) return json({ error: 'Question required (under 4,000 characters)' }, 400);
      const mode = MODES.includes(b.mode) ? b.mode : 'independent';
      const prior = Array.isArray(b.prior) ? b.prior.filter((p) => AGENTS[p?.agent] && typeof p.text === 'string') : [];
      const recs = await records(request, env, question);
      const prompt = buildPrompt({ agent, question, mode, prior, records: recs, wrap: Boolean(b.wrap) });
      const estInput = estimateTokens(prompt.system, prompt.user);

      const res = await ledger(env, { op: 'reserve', requestId, roundId, agent, mode, wrap: Boolean(b.wrap), estInput });
      if (!res.ok) {
        console.log(JSON.stringify({ event: 'relay_refused', agent, code: res.code }));
        return refusal(res);
      }
      const t0 = Date.now();
      let out;
      try {
        out = agent === 'claude' ? await askClaude(env, prompt, request.signal) : await askChatGPT(env, prompt, request.signal);
      } catch (e) {
        const aborted = Boolean(request.signal?.aborted) || e?.name === 'AbortError';
        const providerFail = e instanceof ProviderError;
        await ledger(env, { op: 'settle', requestId, outcome: aborted ? 'aborted' : providerFail && e.definiteRejection ? 'provider_error' : 'uncertain', providerCap: Boolean(e?.providerCap) });
        if (aborted) return json({ error: 'cancelled', code: 'cancelled', retry: false }, 499);
        console.error(JSON.stringify({ event: 'relay_answer_failed', agent, code: e?.code || 'error', error: String(e?.message || e) }));
        return json({ error: e?.userMessage || String(e?.message || e), code: e?.code || 'error', retry: false }, e?.httpStatus || 502);
      }
      const settled = await ledger(env, { op: 'settle', requestId, outcome: validUsage(out.usage) ? 'ok' : 'uncertain', usage: out.usage });
      console.log(JSON.stringify({ event: 'relay_answer', agent, mode, model: out.model, usage: out.usage, costUsd: settled.costUsd, ms: Date.now() - t0 }));
      if (settled.roundStopped) return json({ error: 'This round was stopped. No more agent turns.', code: 'round_stopped', retry: false }, 409);
      return json({ agent, text: ensureOver(out.text), usage: out.usage, costUsd: settled.costUsd, accountingUncertain: Boolean(settled.uncertain), accountingFault: Boolean(settled.accountingFault), cutOff: out.cutOff, model: out.model, records: recs.slice(0, 8).map((r) => ({ ref: r.ref, title: r.title, status: r.status })) });
    }
    return json({ error: 'Not found' }, 404);
  },
};

export { resolveOrder };
