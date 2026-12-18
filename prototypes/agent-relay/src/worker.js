// TASK-0375 — Agent Voice Relay Worker (TEST ONLY: deploys as its own Worker, agent-relay-test).
// No production use without Dominion1st's separate approval.
// Secrets (set by Dominion1st via `wrangler secret put`, never in code or chat): ANTHROPIC_API_KEY, OPENAI_API_KEY.
// Vars: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, ANTHROPIC_MODEL, OPENAI_MODEL, TRANSCRIPT_FOLDER_ID.
import { AGENTS, MODES, buildPrompt, parseUtterance, resolveOrder } from './relay-core.js';
import PAGE from './page.html';

const JSON_H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_H });
const SECURITY_H = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://*.supabase.co; media-src 'self' blob:; img-src 'self' data:; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'microphone=(self)',
};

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

async function askClaude(env, { system, user }, signal) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal,
    headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.ANTHROPIC_MODEL, max_tokens: 600, system, messages: [{ role: 'user', content: user }] }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Anthropic ${r.status}: ${d?.error?.message || 'error'}`);
  return { text: (d.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim(), usage: { input: d.usage?.input_tokens, output: d.usage?.output_tokens }, model: d.model };
}

async function askChatGPT(env, { system, user }, signal) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', signal,
    headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: env.OPENAI_MODEL, max_completion_tokens: 600, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${d?.error?.message || 'error'}`);
  return { text: String(d.choices?.[0]?.message?.content || '').trim(), usage: { input: d.usage?.prompt_tokens, output: d.usage?.completion_tokens }, model: d.model };
}

function b64(buf) {
  let s = ''; const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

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

    if (url.pathname === '/api/status') return json({ ok: true, agents: available(env).map((a) => ({ id: a, name: AGENTS[a].name })) });

    if (url.pathname === '/api/transcribe') {
      const buf = await request.arrayBuffer();
      if (!buf.byteLength || buf.byteLength > 8_000_000) return json({ error: 'Audio missing or too long' }, 400);
      const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: b64(buf) });
      const text = String(r?.text || '').trim();
      // Control words come only from THIS transcript (his own push-to-talk). Agent text is never parsed.
      return json({ text, parsed: parseUtterance(text) });
    }

    if (url.pathname === '/api/parse') {
      let b; try { b = await request.json(); } catch { return json({ error: 'Invalid body' }, 400); }
      const text = String(b.text || '').slice(0, 4000);
      return json({ text, parsed: parseUtterance(text) });
    }

    if (url.pathname === '/api/answer') {
      let b; try { b = await request.json(); } catch { return json({ error: 'Invalid body' }, 400); }
      const agent = String(b.agent || '');
      if (!available(env).includes(agent)) return json({ error: `${agent} is not connected` }, 400);
      const question = String(b.question || '').trim();
      if (!question || question.length > 4000) return json({ error: 'Question required (under 4,000 characters)' }, 400);
      const mode = MODES.includes(b.mode) ? b.mode : 'independent';
      const prior = Array.isArray(b.prior) ? b.prior.filter((p) => AGENTS[p?.agent] && typeof p.text === 'string') : [];
      const recs = await records(request, env, question);
      const prompt = buildPrompt({ agent, question, mode, prior, records: recs, wrap: Boolean(b.wrap) });
      try {
        const t0 = Date.now();
        const out = agent === 'claude' ? await askClaude(env, prompt, request.signal) : await askChatGPT(env, prompt, request.signal);
        console.log(JSON.stringify({ event: 'relay_answer', agent, mode, model: out.model, usage: out.usage, ms: Date.now() - t0 }));
        return json({ agent, text: out.text, usage: out.usage, model: out.model, records: recs.slice(0, 8).map((r) => ({ ref: r.ref, title: r.title, status: r.status })) });
      } catch (e) {
        if (request.signal?.aborted) return json({ error: 'cancelled' }, 499);
        console.error(JSON.stringify({ event: 'relay_answer_failed', agent, error: String(e.message || e) }));
        return json({ error: String(e.message || e) }, 502);
      }
    }
    return json({ error: 'Not found' }, 404);
  },
};

export { resolveOrder };
