// YARATHĒKĒ Download audio (Dec 23, 2026, test site only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordedAudioUrl, hasRecordedAudio, audioFilename, downloadButtonHtml, downloadAudio } from '../yaratheke/audio-download.js';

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
  return { clicks, body: { appendChild() {} }, createElement() { const a = { style: {}, click() { clicks.push({ href: a.href, download: a.download, target: a.target }); }, remove() {} }; return a; } };
}

test('downloads the actual file as a blob with the title filename', async () => {
  const doc = fakeDoc(); const calls = [];
  const r = await downloadAudio(LESSON, { doc, fetchImpl: async (u) => { calls.push(u); return { ok: true, blob: async () => new Blob(['ID3']) }; } });
  assert.deepEqual(calls, [LESSON.audio_url]);
  assert.equal(r.method, 'blob');
  assert.equal(doc.clicks[0].download, 'The First Family.mp3');
  assert.match(doc.clicks[0].href, /^blob:/);
});

test('falls back to opening the file when the host blocks fetch (iOS/CORS)', async () => {
  const doc = fakeDoc();
  const r = await downloadAudio(LESSON, { doc, fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
  assert.equal(r.method, 'open');
  assert.equal(doc.clicks[0].href, LESSON.audio_url);
  assert.equal(doc.clicks[0].target, '_blank');
});

test('no audio: no fetch, no click', async () => {
  const doc = fakeDoc(); let fetched = false;
  const r = await downloadAudio(TTS_ONLY, { doc, fetchImpl: async () => { fetched = true; } });
  assert.equal(r.ok, false); assert.equal(fetched, false); assert.equal(doc.clicks.length, 0);
});

test('reader toolbar places the button beside Listen and binds it', () => {
  const src = readFileSync(new URL('../yaratheke/live-library.js', import.meta.url), 'utf8');
  assert.match(src, /id="ttsOpen">🔊 <span class="lbl">Listen<\/span><\/button>\n  \$\{downloadButtonHtml\(t\)\}/);
  assert.match(src, /getElementById\('audioDownload'\)/);
  assert.match(src, /from '\.\/audio-download\.js'/);
});
