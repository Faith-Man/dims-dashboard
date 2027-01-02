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

// "✨ Living Emblem" beside Download: same rule — only teachings with recorded audio.
export function emblemLinkHtml(t) {
  if (!hasRecordedAudio(t) || !t.id) return '';
  return '<a class="tb-btn" id="livingEmblem" href="./emblem/?t=' + encodeURIComponent(t.id) + '" title="Play with the Living Emblem" aria-label="Open Living Emblem player">▶ <span>Player</span></a>';
}

export function audioDownloadHref(t) {
  return t && t.id ? '/api/yaratheke/audio?id=' + encodeURIComponent(t.id) : '';
}

// The site itself serves the recorded file as an attachment named after the teaching
// (see src/yaratheke-audio.js), so a plain same-site link saves it, iPhone included,
// without loading the whole file into page memory.
export async function downloadAudio(t, { doc = document, status = () => {} } = {}) {
  const href = hasRecordedAudio(t) ? audioDownloadHref(t) : '';
  if (!href) { status('No recorded audio for this teaching.'); return { ok: false, reason: 'no_audio' }; }
  const name = audioFilename(t);
  const a = doc.createElement('a');
  a.href = href; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
  doc.body.appendChild(a); a.click(); a.remove();
  status('Downloading “' + name + '”…');
  return { ok: true, method: 'attachment', name, href };
}
