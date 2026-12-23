// YARATHĒKĒ™ — Download audio (approved by Dominion1st 2026-12-23, TEST SITE ONLY).
// Offered only when a teaching has a recorded audio file (audio_url). Teachings that
// only have the computer (text-to-speech) voice get no Download button.

const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;

export function recordedAudioUrl(t) {
  const u = t && typeof t.audio_url === 'string' ? t.audio_url.trim() : '';
  if (!u) return '';
  try {
    const p = new URL(u);
    if (p.protocol !== 'https:' && p.protocol !== 'http:') return '';
    return p.href;
  } catch (e) { return ''; }
}

export function hasRecordedAudio(t) { return !!recordedAudioUrl(t); }

// "The First Family" -> "The First Family.mp3". Only letters, digits, spaces and . _ -
export function audioFilename(t) {
  const url = recordedAudioUrl(t);
  let ext = '.mp3';
  try { const m = new URL(url).pathname.match(AUDIO_EXT); if (m) ext = '.' + m[1].toLowerCase(); } catch (e) {}
  const base = String((t && t.title) || 'Teaching')
    .replace(/[™®©]/g, '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[—–:]/g, ' - ')
    .replace(/[^A-Za-z0-9 ._-]+/g, ' ')
    .replace(/\s+/g, ' ').replace(/(\s-\s)+/g, ' - ')
    .trim().replace(/^[-. ]+|[-. ]+$/g, '')
    .slice(0, 90).trim();
  return (base || 'Teaching') + ext;
}

export function downloadButtonHtml(t) {
  if (!hasRecordedAudio(t)) return '';
  return '<button class="tb-btn" id="audioDownload" type="button" title="Download the recorded audio">⬇ <span class="lbl">Download audio</span></button>';
}

// Fetch the real file and save it under the teaching's title. If the audio host
// does not allow the fetch (CORS), fall back to opening the file itself, where
// the browser (and iOS Safari's share sheet) offers to save it.
export async function downloadAudio(t, { doc = document, fetchImpl = fetch, status = () => {} } = {}) {
  const url = recordedAudioUrl(t);
  if (!url) { status('No recorded audio for this teaching.'); return { ok: false, reason: 'no_audio' }; }
  const name = audioFilename(t);
  status('Preparing download…');
  try {
    const res = await fetchImpl(url, { mode: 'cors' });
    if (!res.ok) throw new Error('http_' + res.status);
    const blob = await res.blob();
    const href = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = href; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
    doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
    status('Downloaded “' + name + '”.');
    return { ok: true, method: 'blob', name };
  } catch (e) {
    const a = doc.createElement('a');
    a.href = url; a.download = name; a.target = '_blank'; a.rel = 'noopener'; a.style.display = 'none';
    doc.body.appendChild(a); a.click(); a.remove();
    status('Opened the audio file — use Save/Download (on iPhone: Share › Save to Files).');
    return { ok: true, method: 'open', name };
  }
}
