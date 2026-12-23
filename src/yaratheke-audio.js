// YARATHĒKĒ™ Download audio (Dominion1st approved 2026-12-23, TEST SITE ONLY).
// GET /api/yaratheke/audio?id=DIMS-TEACH-0092
// Reads the teaching's own audio_url (read-only, publishable key), then streams that
// file back from this site with Content-Disposition: attachment and the teaching's
// title as the filename. iPhone Safari honours this header, so the file saves as a
// download. Only a teaching's recorded audio is served: no URL is taken from the caller.
import { audioFilename, recordedAudioUrl } from '../yaratheke/audio-download.js';
import { cachedAudioResponse } from './tts.js';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ALLOWED_AUDIO_HOSTS = [/^pub-[a-z0-9]+\.r2\.dev$/i];

function asciiName(name) { return name.replace(/[^\x20-\x7E]/g, '').replace(/["\\]/g, '') || 'Teaching.mp3'; }

export function contentDisposition(name) {
  return `attachment; filename="${asciiName(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export async function handleAudioDownload(request, env, { fetchImpl = fetch } = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ID_RE.test(id)) return Response.json({ error: 'invalid_id' }, { status: 400 });
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return Response.json({ error: 'not_configured' }, { status: 503 });

  const q = new URLSearchParams({ select: 'id,title,audio_url', id: `eq.${id}`, limit: '1' });
  const meta = await fetchImpl(`${env.SUPABASE_URL}/rest/v1/teachings?${q}`, {
    method: 'GET', headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`, accept: 'application/json' }
  });
  if (!meta.ok) return Response.json({ error: 'lookup_failed' }, { status: 502 });
  const rows = await meta.json();
  const t = Array.isArray(rows) ? rows[0] : null;
  const src = recordedAudioUrl(t);
  if (!t) return Response.json({ error: 'no_recorded_audio' }, { status: 404 });
  if (!src) {
    // No recording: serve the one cached Faithman (Speechify) MP3, if it was generated. Never generates.
    const cached = await cachedAudioResponse(env, 'teaching', t.id, request, { fetchImpl });
    if (!cached) return Response.json({ error: 'no_recorded_audio' }, { status: 404 });
    return attachment(cached, audioFilename({ ...t, audio_url: 'https://x/a.mp3' }), request);
  }
  const host = new URL(src).hostname;
  if (new URL(src).protocol !== 'https:' || !ALLOWED_AUDIO_HOSTS.some(re => re.test(host))) return Response.json({ error: 'audio_host_not_allowed' }, { status: 403 });

  const upstream = await fetchImpl(src, { method: request.method, headers: request.headers.get('range') ? { range: request.headers.get('range') } : {} });
  if (!upstream.ok && upstream.status !== 206) return Response.json({ error: 'audio_unavailable' }, { status: 502 });
  return attachment(upstream, audioFilename(t), request);
}

export function attachment(upstream, name, request) {
  const h = new Headers();
  for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) { const v = upstream.headers.get(k); if (v) h.set(k, v); }
  if (!h.get('content-type') || !/audio/.test(h.get('content-type'))) h.set('content-type', 'audio/mpeg');
  if (!h.get('accept-ranges')) h.set('accept-ranges', 'bytes');
  h.set('content-disposition', contentDisposition(name));
  h.set('cache-control', 'private, max-age=300');
  h.set('x-content-type-options', 'nosniff');
  return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: h });
}

// RHEMA: GET /api/rhema/audio?id=<briefing uuid> — the one cached Faithman MP3. Never generates.
export async function handleRhemaAudio(request, env, { fetchImpl = fetch } = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'invalid_id' }, { status: 400 });
  const cached = await cachedAudioResponse(env, 'rhema', id, request, { fetchImpl });
  if (!cached) return Response.json({ error: 'no_cached_audio' }, { status: 404 });
  return attachment(cached, 'RHEMA ' + id.slice(0, 8) + '.mp3', request);
}
