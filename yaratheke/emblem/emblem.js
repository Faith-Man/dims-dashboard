// YARATHĒKĒ™ Living Emblem (Dominion1st approved 2026-12-23, TEST SITE ONLY).
// Plays a teaching's ONE recorded audio original from the library, by teaching id,
// through the same-site route /api/yaratheke/audio — no copied MP3s. The emblem
// glows and pulses with the voice. Read-only: nothing is written anywhere.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { hasRecordedAudio, audioDownloadHref, audioFilename } from '../audio-download.js';

import { teachingIdFrom, fmt } from './emblem-util.js';

async function main() {
  const $ = id => document.getElementById(id);
  const app = $('app'), msg = m => { $('msg').textContent = m; };
  const id = teachingIdFrom(location.search);
  if (!id) { $('title').textContent = 'No teaching selected'; msg('Open a teaching in YARATHĒKĒ and choose ✨ Living Emblem.'); return; }
  $('read').href = '../?t=' + encodeURIComponent(id);
  const supabase = createClient('https://sdquzhsylqpbhrmqjqgk.supabase.co', 'sb_publishable_volaz6N52Pc4rdh8a4dfEw_MjJ73How');
  const { data, error } = await supabase.from('teachings').select('id,title,series,audio_url').eq('id', id).maybeSingle();
  if (error || !data) { $('title').textContent = 'Teaching not found'; msg('This teaching could not be loaded.'); return; }
  $('title').textContent = data.title || 'Teaching';
  document.title = (data.title || 'Teaching') + ' — Living Emblem';
  if (data.series && String(data.series).toLowerCase() !== 'standalone') $('series').textContent = data.series;
  if (!hasRecordedAudio(data)) {
    // No recording: use the one cached Faithman MP3 if it has been generated (never generates here).
    let st = {}; try { st = await (await fetch('/api/tts/status?kind=teaching&id=' + encodeURIComponent(id), { cache: 'no-store' })).json(); } catch (e) {}
    if (st.state !== 'ready') { msg('This teaching has no audio yet, so the Living Emblem has nothing to play.'); return; }
    data.audio_url = location.origin + '/api/yaratheke/audio?id=' + encodeURIComponent(id);
  }

  const src = audioDownloadHref(data);
  const dl = $('download'); dl.href = src; dl.download = audioFilename(data); dl.hidden = false;
  const audio = new Audio(); audio.preload = 'metadata'; audio.src = src;
  audio.setAttribute('playsinline', ''); audio.style.display = 'none'; document.body.appendChild(audio);
  const play = $('play'), seek = $('seek'), time = $('time');
  play.disabled = false; seek.disabled = false;

  let ctx = null, analyser = null, buf = null, raf = 0, smooth = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function setupAnalyser() {
    if (ctx || reduce) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); const node = ctx.createMediaElementSource(audio);
      analyser = ctx.createAnalyser(); analyser.fftSize = 512; buf = new Uint8Array(analyser.frequencyBinCount);
      node.connect(analyser); analyser.connect(ctx.destination);
    } catch (e) { ctx = null; analyser = null; } // falls back to the gentle breathing glow
  }
  function frame() {
    let e = 0;
    if (analyser) { analyser.getByteFrequencyData(buf); let s = 0; const n = Math.min(64, buf.length); for (let i = 2; i < n; i++) s += buf[i]; e = Math.min(1, (s / (n - 2)) / 150); }
    smooth = smooth * 0.75 + e * 0.25;
    app.style.setProperty('--e', smooth.toFixed(3));
    raf = requestAnimationFrame(frame);
  }
  function setIdle(on) { app.classList.toggle('idle', on || !analyser); }

  play.onclick = async () => {
    setupAnalyser();
    if (ctx && ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) {} }
    if (audio.paused) {
      try { await audio.play(); } catch (e) { msg('Tap ▶ again to play.'); return; }
    } else audio.pause();
  };
  audio.onplay = () => { play.textContent = '⏸'; play.setAttribute('aria-label', 'Pause'); msg(''); setIdle(false); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };
  audio.onpause = () => { play.textContent = '▶'; play.setAttribute('aria-label', 'Play'); setIdle(true); cancelAnimationFrame(raf); app.style.setProperty('--e', '0'); };
  audio.onended = () => { msg('Finished.'); };
  audio.onerror = () => { msg('The audio could not be loaded.'); };
  audio.ontimeupdate = () => { const d = audio.duration; if (isFinite(d) && d > 0) { seek.value = String(Math.round(audio.currentTime / d * 1000)); seek.style.setProperty('--p', (audio.currentTime / d * 100).toFixed(2) + '%'); } time.textContent = fmt(audio.currentTime) + ' / ' + fmt(d); };
  audio.onloadedmetadata = audio.ontimeupdate;
  seek.oninput = () => { const d = audio.duration; seek.style.setProperty('--p', (seek.value / 10) + '%'); if (isFinite(d) && d > 0) audio.currentTime = seek.value / 1000 * d; };
}

main();
