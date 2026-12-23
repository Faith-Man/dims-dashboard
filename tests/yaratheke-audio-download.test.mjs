// YARATHĒKĒ Download audio (Dec 23, 2026, test site only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordedAudioUrl, hasRecordedAudio, audioFilename, downloadButtonHtml, downloadAudio } from '../yaratheke/audio-download.js';
import { handleAudioDownload, contentDisposition } from '../src/yaratheke-audio.js';

// Live rows as read from Supabase teachings on 2026-12-23 (read-only).
const LESSON = { id: 'DIMS-TEACH-0092', title: 'The First Family', audio_url: 'https://pub-73f5e18aa55c45d5825ffdec0dc70026.r2.dev/the-first-family-lesson-one.mp3' };
const TTS_ONLY = { id: 'DIMS-TEACH-0002', title: 'KEEP THE GARDEN™ — Lesson One: Marriage Began With God', audio_url: null };

test('Lesson One DIMS-TEACH-0092 shows Download audio', () => {
  assert.equal(hasRecordedAudio(LESSON), true);
  assert.match(downloadButtonHtml(LESSON), /id="audioDownload"/);
  assert.match(downloadButtonHtml(LESSON), /⬇ <span class="lbl">Download audio<\/span>/);
  assert.equal(audioFilename(LESSON), 'The First Family.mp3');
});

test('TTS-only teaching DIMS-TEACH-0002 gets no button', () => {
  assert.equal(hasRecordedAudio(TTS_ONLY), false);
  assert.equal(downloadButtonHtml(TTS_ONLY), '');
  for (const v of ['', '   ', 'not a url', 'javascript:alert(1)', undefined]) assert.equal(hasRecordedAudio({ audio_url: v }), false);
});

test('filename is title-based and safe', () => {
  assert.equal(audioFilename({ title: TTS_ONLY.title, audio_url: 'https://x.test/a.M4A?v=1' }), 'KEEP THE GARDEN - Lesson One - Marriage Began With God.m4a');
  assert.equal(audioFilename({ title: 'YARATHĒKĒ / Test #1', audio_url: 'https://x.test/a' }), 'YARATHEKE Test 1.mp3');
  assert.equal(recordedAudioUrl(LESSON), LESSON.audio_url);
});

function fakeDoc() {
  const clicks = [];
  return { clicks, body: { appendChild() {} }, createElement() { const a = { style: {}, click() { clicks.push({ href: a.href, download: a.download }); }, remove() {} }; return a; } };
}

test('Download saves through the site with the title filename', async () => {
  const doc = fakeDoc();
  const r = await downloadAudio(LESSON, { doc });
  assert.equal(r.method, 'attachment');
  assert.equal(doc.clicks[0].href, '/api/yaratheke/audio?id=DIMS-TEACH-0092');
  assert.equal(doc.clicks[0].download, 'The First Family.mp3');
});

test('no audio: no link clicked', async () => {
  const doc = fakeDoc();
  const r = await downloadAudio(TTS_ONLY, { doc });
  assert.equal(r.ok, false); assert.equal(doc.clicks.length, 0);
});

const ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_PUBLISHABLE_KEY: 'pk' };
function fakeFetch(row, audioStatus = 200) {
  const calls = [];
  const f = async (u, init = {}) => {
    calls.push({ u: String(u), method: init.method });
    if (String(u).startsWith('https://sb.test/')) return new Response(JSON.stringify(row ? [row] : []), { status: 200 });
    return new Response('ID3audio', { status: audioStatus, headers: { 'content-type': 'audio/mpeg', 'content-length': '8' } });
  };
  f.calls = calls; return f;
}

test('Worker: Lesson One streams as an attachment named after the title', async () => {
  const f = fakeFetch(LESSON);
  const res = await handleAudioDownload(new Request('https://x.test/api/yaratheke/audio?id=DIMS-TEACH-0092'), ENV, { fetchImpl: f });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'audio/mpeg');
  assert.equal(res.headers.get('content-disposition'), contentDisposition('The First Family.mp3'));
  assert.match(res.headers.get('content-disposition'), /^attachment; filename="The First Family.mp3"/);
  assert.equal(await res.text(), 'ID3audio');
  assert.match(f.calls[0].u, /teachings\?select=id%2Ctitle%2Caudio_url&id=eq.DIMS-TEACH-0092/);
  assert.equal(f.calls[0].method, 'GET');
  assert.equal(f.calls[1].u, LESSON.audio_url);
});

test('Worker: TTS-only teaching returns 404 and never fetches audio', async () => {
  const f = fakeFetch(TTS_ONLY);
  const res = await handleAudioDownload(new Request('https://x.test/api/yaratheke/audio?id=DIMS-TEACH-0002'), ENV, { fetchImpl: f });
  assert.equal(res.status, 404); assert.equal(f.calls.length, 1);
});

test('Worker: bad id, other hosts and writes are refused', async () => {
  const f = fakeFetch({ ...LESSON, audio_url: 'https://evil.test/x.mp3' });
  assert.equal((await handleAudioDownload(new Request('https://x.test/api/yaratheke/audio?id=a%27b'), ENV, { fetchImpl: f })).status, 400);
  assert.equal((await handleAudioDownload(new Request('https://x.test/api/yaratheke/audio?id=X'), ENV, { fetchImpl: f })).status, 403);
  assert.equal((await handleAudioDownload(new Request('https://x.test/api/yaratheke/audio?id=X', { method: 'POST' }), ENV, { fetchImpl: f })).status, 405);
});

test('reader toolbar places the button beside Listen and binds it', () => {
  const src = readFileSync(new URL('../yaratheke/live-library.js', import.meta.url), 'utf8');
  assert.match(src, /id="ttsOpen">🔊 <span class="lbl">Listen<\/span><\/button>\n  \$\{downloadButtonHtml\(t\)\}/);
  assert.match(src, /getElementById\('audioDownload'\)/);
  assert.match(src, /from '\.\/audio-download\.js(\?v=\w+)?'/);
});

test('Worker routes /api/yaratheke/audio', () => {
  const src = readFileSync(new URL('../src/dome-worker.js', import.meta.url), 'utf8');
  assert.match(src, /url\.pathname === '\/api\/yaratheke\/audio'\) return withDomeHeaders\(await handleAudioDownload\(request, env\)\)/);
});

// Living Emblem (Dec 23, 2026, test site only)
import { emblemLinkHtml } from '../yaratheke/audio-download.js';
import { teachingIdFrom, fmt } from '../yaratheke/emblem/emblem-util.js';
test('Living Emblem link only for recorded-audio teachings', () => {
  assert.match(emblemLinkHtml(LESSON), /href="\.\/emblem\/\?t=DIMS-TEACH-0092"/);
  assert.equal(emblemLinkHtml(TTS_ONLY), '');
  const src = readFileSync(new URL('../yaratheke/live-library.js', import.meta.url), 'utf8');
  assert.match(src, /\$\{downloadButtonHtml\(t\)\}\$\{emblemLinkHtml\(t\)\}/);
});
test('Living Emblem plays the one library original by teaching id', () => {
  const js = readFileSync(new URL('../yaratheke/emblem/emblem.js', import.meta.url), 'utf8');
  assert.match(js, /audio\.src = src/);
  assert.match(js, /const src = audioDownloadHref\(data\)/);
  assert.doesNotMatch(js, /\.mp3['"]/);
  assert.doesNotMatch(js, /\.(insert|update|upsert|delete|rpc)\(/);
  assert.equal(teachingIdFrom('?t=DIMS-TEACH-0092'), 'DIMS-TEACH-0092');
  assert.equal(teachingIdFrom('?t=a%27b'), '');
  assert.equal(fmt(125), '2:05'); assert.equal(fmt(NaN), '0:00');
});

// Living Emblem share preview (Dec 23, 2026, test site only)
import { buildEmblemMeta, lookupTeaching, OG_RENDERED } from '../src/yaratheke-emblem-meta.js';
import { existsSync } from 'node:fs';
test('share metadata: dynamic title, 1200x630 card, absolute URLs', () => {
  const m = buildEmblemMeta({ origin: 'https://x.test', id: 'DIMS-TEACH-0092', title: 'The First Family', series: 'In the Beginning' });
  assert.match(m, /property="og:title" content="The First Family — Living Emblem"/);
  assert.match(m, /property="og:image" content="https:\/\/x\.test\/yaratheke\/emblem\/og\/DIMS-TEACH-0092\.png"/);
  assert.match(m, /og:image:width" content="1200"/); assert.match(m, /og:image:height" content="630"/);
  assert.match(m, /twitter:card" content="summary_large_image"/);
  assert.match(buildEmblemMeta({ origin: 'https://x.test', id: 'OTHER', title: 'A "quoted" <b>' }), /og\/default\.png.*|content="A &quot;quoted&quot; &lt;b&gt; — Living Emblem"/s);
  for (const id of [...OG_RENDERED, 'default']) assert.ok(existsSync(new URL(`../yaratheke/emblem/og/${id}.png`, import.meta.url)), id);
});
test('share metadata lookup is a read-only GET and rejects bad ids', async () => {
  const calls = [];
  const f = async (u, init) => { calls.push(init.method); return new Response(JSON.stringify([{ id: 'DIMS-TEACH-0092', title: 'The First Family' }])); };
  assert.equal((await lookupTeaching({ SUPABASE_URL: 'https://sb', SUPABASE_PUBLISHABLE_KEY: 'k' }, 'DIMS-TEACH-0092', f)).title, 'The First Family');
  assert.equal(await lookupTeaching({ SUPABASE_URL: 'https://sb', SUPABASE_PUBLISHABLE_KEY: 'k' }, "x'y", f), null);
  assert.deepEqual(calls, ['GET']);
});
test('player: bottom controls with 44px targets', () => {
  const h = readFileSync(new URL('../yaratheke/emblem/index.html', import.meta.url), 'utf8');
  assert.match(h, /<div class="bar">\s*<div class="controls">/);
  assert.match(h, /button\.play\{width:56px;height:56px;min-width:44px;min-height:44px/);
  assert.match(h, /input\[type=range\]\{[^}]*height:44px/);
});
