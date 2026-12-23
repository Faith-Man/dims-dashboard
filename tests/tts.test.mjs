// Faithman voice (Speechify) cache — cost-safety tests (Dec 23, 2026, test site only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleTts, chunkText, joinParts, cleanPart, textForTeaching, textForRhema } from '../src/tts.js';
import { handleAudioDownload, handleRhemaAudio } from '../src/yaratheke-audio.js';

const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_PUBLISHABLE_KEY: 'pk', SUPABASE_SERVICE_ROLE_KEY: 'sr', SPEECHIFY_API_KEY: 'sk-test', SPEECHIFY_VOICE_ID: 'faithman' };
const LONG = Array.from({ length: 30 }, (_, i) => `Paragraph ${i}. ` + 'God gave man dominion over the works of His hands. '.repeat(3)).join('\n\n');
const TEACH = { id: 'DIMS-TEACH-TEST', title: 'Test Teaching', content_md: '## Heading\n\n' + LONG, audio_url: null };
const RHEMA = { id: '11111111-2222-3333-4444-555555555555', briefing_date: '2026-12-20', rhema_scripture_ref: 'Psalms 8:6', rhema_scripture_text: 'Thou madest him to have dominion over the works of thy hands.', rhema_revelation: 'You were made to rule.' };
const FRAME = (() => { const f = new Uint8Array(417); f[0] = 0xff; f[1] = 0xfb; f[2] = 0x90; f[3] = 0x64; return f; })();
const mp3 = tag => { const id3 = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 4, tag, tag, tag, tag]); const o = new Uint8Array(id3.length + FRAME.length); o.set(id3); o.set(FRAME, id3.length); return o; };
const b64 = u => btoa(String.fromCharCode(...u));

function world({ admin = true, failAt = -1, delay = 0 } = {}) {
  const files = new Map(); const calls = { speechify: 0, inputs: [] };
  const f = async (url, init = {}) => {
    const u = new URL(String(url)); const m = init.method || 'GET';
    if (u.hostname === 'api.speechify.ai') {
      calls.speechify++; const body = JSON.parse(init.body); calls.inputs.push(body.input);
      assert.equal(init.headers.authorization, 'Bearer sk-test'); assert.equal(body.voice_id, 'faithman');
      if (delay) await new Promise(r => setTimeout(r, delay));
      if (calls.speechify - 1 === failAt) return new Response('{"error":"boom"}', { status: 500 });
      return Response.json({ audio_data: b64(mp3(calls.speechify)), audio_format: 'mp3', billable_characters_count: body.input.length });
    }
    if (u.pathname === '/auth/v1/user') return admin ? Response.json({ app_metadata: { dims_role: 'administrator' } }) : Response.json({ app_metadata: {} });
    if (u.pathname.startsWith('/rest/v1/')) { const id = u.searchParams.get('id').slice(3); const row = [TEACH, RHEMA].find(r => r.id === id); return Response.json(row ? [row] : []); }
    if (u.pathname.startsWith('/storage/v1/object/tts-audio/')) {
      const p = decodeURIComponent(u.pathname.slice('/storage/v1/object/tts-audio/'.length));
      if (m === 'GET') { if (!files.has(p)) return new Response('{}', { status: 400 }); const v = files.get(p); return new Response(v, { status: 200, headers: { 'content-type': typeof v === 'string' ? 'application/json' : 'audio/mpeg' } }); }
      if (m === 'POST' && files.has(p)) return new Response('{"statusCode":"409","error":"Duplicate"}', { status: 400 });
      const v = init.body instanceof Uint8Array ? init.body : String(init.body); files.set(p, v); return Response.json({ Key: p });
    }
    throw new Error('unexpected ' + url);
  };
  return { files, calls, f };
}
const gen = (w, item, key, extra = {}) => handleTts(new Request('https://x.test/api/tts/generate', { method: 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, body: JSON.stringify({ ...item, key, confirm: true, ...extra }) }), ENV, { fetchImpl: w.f });
const status = async (w, kind, id) => (await handleTts(new Request(`https://x.test/api/tts/status?kind=${kind}&id=${id}`), ENV, { fetchImpl: w.f })).json();

test('chunks stay under the 2,000-character Speechify limit and keep all text', () => {
  const t = textForTeaching(TEACH); const c = chunkText(t);
  assert.ok(c.length > 1); assert.ok(c.every(x => x.length <= 1900));
  assert.equal(c.join(' ').replace(/\s+/g, ' ').length, t.replace(/\s+/g, ' ').length);
});

test('MP3 parts join cleanly (ID3 tags removed)', () => {
  const j = joinParts([mp3(1), mp3(2)]);
  assert.equal(j.length, FRAME.length * 2); assert.equal(j[0], 0xff); assert.equal(cleanPart(mp3(1))[0], 0xff);
});

test('teaching: generate once, then Listen/Download reuse the cache with no new Speechify call', async () => {
  const w = world();
  const s0 = await status(w, 'teaching', TEACH.id);
  assert.equal(s0.state, 'none'); assert.ok(s0.parts > 1); assert.ok(s0.estimated_usd >= 0);
  assert.equal(w.calls.speechify, 0, 'status never charges');
  const r1 = await gen(w, { kind: 'teaching', id: TEACH.id }, s0.key); const b1 = await r1.json();
  assert.equal(r1.status, 200); assert.equal(b1.state, 'ready'); assert.equal(w.calls.speechify, s0.parts);
  const r2 = await gen(w, { kind: 'teaching', id: TEACH.id }, s0.key); const b2 = await r2.json();
  assert.equal(b2.new_calls, 0); assert.equal(w.calls.speechify, s0.parts, 'second generate is free');
  const s1 = await status(w, 'teaching', TEACH.id); assert.equal(s1.state, 'ready'); assert.ok(s1.generated_at);
  const before = w.calls.speechify;
  for (let i = 0; i < 3; i++) {
    const res = await handleAudioDownload(new Request(`https://x.test/api/yaratheke/audio?id=${TEACH.id}`), ENV, { fetchImpl: w.f });
    assert.equal(res.status, 200); assert.match(res.headers.get('content-disposition'), /Test Teaching\.mp3/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert.deepEqual(bytes, w.files.get(`teaching/${TEACH.id}/${s0.key.slice(0, 12)}/audio.mp3`));
  }
  assert.equal(w.calls.speechify, before, 'Listen/Download/Living Emblem never call Speechify');
});

test('double-click / concurrent requests cannot double-charge', async () => {
  const w = world({ delay: 5 });
  const s0 = await status(w, 'teaching', TEACH.id);
  const [a, b] = await Promise.all([gen(w, { kind: 'teaching', id: TEACH.id }, s0.key), gen(w, { kind: 'teaching', id: TEACH.id }, s0.key)]);
  assert.ok([a.status, b.status].includes(200));
  assert.equal(w.calls.speechify, s0.parts, 'each part paid for exactly once');
});

test('failure mid-way: not marked ready; retry pays only for missing parts', async () => {
  const w = world({ failAt: 2 });
  const s0 = await status(w, 'teaching', TEACH.id);
  const r1 = await gen(w, { kind: 'teaching', id: TEACH.id }, s0.key);
  assert.equal(r1.status, 502);
  const s1 = await status(w, 'teaching', TEACH.id); assert.equal(s1.state, 'error');
  assert.ok(![...w.files.keys()].some(k => k.endsWith('ready.json') || k.endsWith('current.json')));
  assert.equal((await handleAudioDownload(new Request(`https://x.test/api/yaratheke/audio?id=${TEACH.id}`), ENV, { fetchImpl: w.f })).status, 404);
  const r2 = await gen(w, { kind: 'teaching', id: TEACH.id }, s0.key);
  assert.equal(r2.status, 200);
  assert.equal(w.calls.speechify, s0.parts + 1, 'only the failed part was paid again');
});

test('safeguards: owner only, confirmation, current estimate, server-side key', async () => {
  const w = world({ admin: false }); const s0 = await status(w, 'teaching', TEACH.id);
  assert.equal((await gen(w, { kind: 'teaching', id: TEACH.id }, s0.key)).status, 403);
  assert.equal((await gen(w, { kind: 'teaching', id: TEACH.id }, s0.key, { confirm: false })).status, 400);
  const w2 = world(); assert.equal((await gen(w2, { kind: 'teaching', id: TEACH.id }, 'a'.repeat(64))).status, 409);
  const r = await handleTts(new Request('https://x.test/api/tts/generate', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ kind: 'teaching', id: TEACH.id, key: s0.key, confirm: true }) }), { ...ENV, SPEECHIFY_API_KEY: '' }, { fetchImpl: w2.f });
  assert.equal(r.status, 503); assert.deepEqual((await r.json()).need, ['SPEECHIFY_API_KEY', 'SPEECHIFY_VOICE_ID']);
  assert.equal(w.calls.speechify + w2.calls.speechify, 0);
  const st = await status(w2, 'teaching', TEACH.id); assert.doesNotMatch(JSON.stringify(st), /sk-test/);
});

test('text comes only from the record, never from the request', async () => {
  const w = world(); const s0 = await status(w, 'teaching', TEACH.id);
  await gen(w, { kind: 'teaching', id: TEACH.id }, s0.key, { text: 'INJECTED' });
  assert.ok(w.calls.inputs.every(x => !x.includes('INJECTED')));
});

test('RHEMA is switched off (A1 T-SC5) and never charges', async () => {
  const w = world(); const s0 = await status(w, 'rhema', RHEMA.id);
  assert.equal(s0.state, 'blocked');
  const r = await gen(w, { kind: 'rhema', id: RHEMA.id }, 'a'.repeat(64));
  assert.equal(r.status, 409); assert.equal(w.calls.speechify, 0);
  assert.equal((await handleRhemaAudio(new Request(`https://x.test/api/rhema/audio?id=${RHEMA.id}`), ENV, { fetchImpl: w.f })).status, 404);
  assert.match(textForRhema(RHEMA), /Psalms 8:6/); // text builder ready for when it is enabled
});

test('recorded teachings are never generated', async () => {
  const w = world(); TEACH.audio_url = 'https://pub-abc.r2.dev/x.mp3';
  try { assert.equal((await status(w, 'teaching', TEACH.id)).state, 'recorded'); } finally { TEACH.audio_url = null; }
});
