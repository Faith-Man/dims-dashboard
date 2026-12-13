// YARATHĒKĒ™ read-along player — test build (RAQIA only), 2026-11-29.
// Plays a recorded narration of a teaching section and highlights the words on the page as they are spoken,
// scrolling to follow. Turns on only for teachings listed in audio/manifest.json.
// Timing data: ElevenLabs with-timestamps (per character), reshaped to one entry per word:
//   [word, start_seconds, end_seconds, sentence_index, paragraph_index]
// The spoken words are lined up with the words on the page when the teaching opens (in order, tolerating
// words that appear on only one side — e.g. callout labels, Greek letters, Strong's numbers).
(function () {
  'use strict';
  const BASE = new URL('./', document.currentScript ? document.currentScript.src : location.href);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let manifest = null, state = null;

  // ---------- styles ----------
  const css = document.createElement('style');
  css.textContent = `
.ra-on .ra-w{cursor:pointer;border-radius:3px}
.ra-w.ra-sent{background:rgba(255,214,90,.30);box-shadow:0 0 0 .14em rgba(255,214,90,.30)}
.ra-w.ra-cur{background:#ffd65a;box-shadow:0 0 0 .14em #ffd65a;color:#0b1733}
.ra-section-mark{display:inline-block;margin:0 0 .4em;font:800 .72rem Inter,sans-serif;letter-spacing:.04em;color:#0c1475;background:#fff4cc;border:1px solid #d6b75d;border-radius:999px;padding:3px 10px}
#raBar{gap:10px}
#raBar .ra-title{font:800 .78rem Inter,sans-serif;white-space:nowrap}
#raBar .ra-time{font:700 .78rem Inter,sans-serif;min-width:86px;text-align:center;font-variant-numeric:tabular-nums}
#raBar input[type=range]{width:min(260px,40vw);accent-color:#d6b75d}
#raBar .ra-follow{width:auto;padding:0 12px;font:800 .75rem Inter,sans-serif;background:#d6b75d;color:#0c1475;border-color:#d6b75d}
#raBar .ra-follow[hidden]{display:none}
@media(max-width:620px){#raBar .ra-title{display:none}#raBar input[type=range]{width:34vw}}
@media print{#raBar{display:none!important}}
#raBar .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}`;
  document.head.appendChild(css);

  // ---------- helpers ----------
  const norm = w => w.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9]/g, '');
  const fmt = s => { s = Math.max(0, s || 0); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
  async function getManifest() {
    if (!manifest) manifest = await fetch(new URL('audio/manifest.json', BASE)).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    return manifest;
  }

  // Wrap every word of one section (heading → next H2) in a span and return the spans in reading order.
  function wrapSection(content, heading) {
    const want = norm(heading);
    const heads = [...content.querySelectorAll('h1,h2')];
    const h = heads.find(x => norm(x.textContent).startsWith(want));
    if (!h) return null;
    const nodes = [];
    for (let n = h.nextElementSibling; n && !/^H[12]$/.test(n.tagName); n = n.nextElementSibling) nodes.push(n);
    const spans = [];
    for (const node of nodes) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
        acceptNode: t => {
          if (!t.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const p = t.parentElement;
          // Callout labels such as KEY REVELATION are not spoken.
          if (p && p.tagName === 'STRONG' && p.parentElement && p.parentElement.classList.contains('special') && p === p.parentElement.firstElementChild) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const texts = []; while (walker.nextNode()) texts.push(walker.currentNode);
      for (const t of texts) {
        const frag = document.createDocumentFragment();
        for (const part of t.nodeValue.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); continue; }
          const sp = document.createElement('span'); sp.className = 'ra-w'; sp.textContent = part;
          frag.appendChild(sp); spans.push(sp);
        }
        t.parentNode.replaceChild(frag, t);
      }
    }
    return { heading: h, spans };
  }

  // Line up spoken words with page words: longest common subsequence on normalised words.
  function align(spoken, page) {
    const a = spoken.map(w => norm(w[0])), b = page.map(s => norm(s.textContent));
    const n = a.length, m = b.length, W = m + 1, L = new Int32Array((n + 1) * W);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      L[i * W + j] = (a[i] && a[i] === b[j]) ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
    const map = new Array(n).fill(-1);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[i] && a[i] === b[j]) { map[i] = j; i++; j++; }
      else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) i++; else j++;
    }
    return map;
  }

  function build(entry, data, content) {
    const sec = wrapSection(content, entry.heading);
    if (!sec || !sec.spans.length) return null;
    const words = data.words, map = align(words, sec.spans);
    // Give every spoken word a page word to light up (unmatched words borrow the previous match).
    let last = -1; const shown = map.map(j => (j >= 0 ? (last = j) : last));
    // Page range for each spoken sentence.
    const sent = new Map();
    words.forEach((w, i) => { if (map[i] < 0) return; const r = sent.get(w[3]) || [Infinity, -1]; r[0] = Math.min(r[0], map[i]); r[1] = Math.max(r[1], map[i]); sent.set(w[3], r); });
    sec.spans.forEach((sp, j) => { const i = map.indexOf(j); if (i >= 0) sp.dataset.t = words[i][1]; });
    const matched = map.filter(j => j >= 0).length;
    return { ...sec, words, map, shown, sent, matched };
  }

  // ---------- player ----------
  function stop() {
    if (!state) return;
    state.audio.pause(); cancelAnimationFrame(state.raf);
    if (state.blobUrl) URL.revokeObjectURL(state.blobUrl);
    state.bar && state.bar.remove();
    document.querySelectorAll('.ra-cur,.ra-sent').forEach(e => e.classList.remove('ra-cur', 'ra-sent'));
    state.article && state.article.classList.remove('ra-on');
    state = null;
  }

  function idxAt(words, t) {
    let lo = 0, hi = words.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (words[mid][1] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans;
  }

  function paint() {
    const s = state; if (!s) return;
    const t = s.audio.currentTime, i = idxAt(s.m.words, t);
    if (i !== s.cur) {
      s.cur = i;
      s.lastCur && s.lastCur.classList.remove('ra-cur');
      const j = i >= 0 ? s.m.shown[i] : -1;
      const sp = j >= 0 ? s.m.spans[j] : null;
      if (sp) { sp.classList.add('ra-cur'); s.lastCur = sp; }
      const sn = i >= 0 ? s.m.words[i][3] : -1;
      if (sn !== s.sentNo) {
        s.sentNo = sn;
        s.sentSpans.forEach(e => e.classList.remove('ra-sent'));
        const r = s.m.sent.get(sn);
        s.sentSpans = r ? s.m.spans.slice(r[0], r[1] + 1) : [];
        s.sentSpans.forEach(e => e.classList.add('ra-sent'));
      }
      if (sp && s.follow) follow(sp);
    }
    s.timeEl.textContent = (s.blocked && s.audio.paused) ? 'Tap ▶ to play' : fmt(t) + ' / ' + fmt(s.audio.duration || s.m.words.at(-1)[2]);
    if (!s.seeking) s.range.value = String(Math.round((t / (s.audio.duration || 1)) * 1000));
    if (!s.audio.paused) s.raf = requestAnimationFrame(paint);
  }

  // Keep the spoken line comfortably in view (between ~22% and ~68% of the screen height).
  function follow(sp) {
    const r = sp.getBoundingClientRect(), vh = innerHeight;
    if (r.top < vh * 0.22 || r.bottom > vh * 0.68) {
      state.auto = performance.now();
      sp.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }
  }

  function userScrolled() {
    if (!state || state.audio.paused || !state.follow) return;
    if (performance.now() - state.auto < 900) return; // our own scrolling
    state.follow = false; state.followBtn.hidden = false;
  }
  ['wheel', 'touchmove'].forEach(ev => addEventListener(ev, userScrolled, { passive: true }));
  addEventListener('keydown', e => { if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) userScrolled(); });

  function makeBar(entry) {
    const old = document.getElementById('raBar'); if (old) old.remove();
    const bar = document.createElement('div');
    bar.className = 'player-bar'; bar.id = 'raBar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Read-along player');
    bar.innerHTML = `<span class="ra-title">🎧 ${entry.voice} · ${entry.section}</span>
<button type="button" class="ra-back" aria-label="Back 10 seconds">⏪</button>
<button type="button" class="ra-play" aria-label="Pause">⏸</button>
<span class="ra-time">0:00 / 0:00</span>
<input type="range" min="0" max="1000" value="0" aria-label="Position in recording">
<button type="button" class="ra-follow" hidden>Follow along</button>
<button type="button" class="ra-close" aria-label="Close read-along">✕</button>
<span class="sr-only ra-live" aria-live="polite"></span>`;
    document.body.appendChild(bar);
    return bar;
  }

  async function start(entry, article) {
    stop();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    const pb = document.getElementById('playerBar'); if (pb) pb.hidden = true;
    const content = article.querySelector('.governed-content');
    const data = await fetch(new URL(entry.words, BASE)).then(r => r.json());
    if (!article.isConnected) return;
    const m = article._ra || (article._ra = build(entry, data, content));
    if (!m) { alert('The read-along could not find the "' + entry.section + '" section on this page.'); return; }
    const bar = makeBar(entry);
    const timeEl0 = bar.querySelector('.ra-time'); timeEl0.textContent = 'Loading…';
    // Load the whole recording into memory first: the site's first response for the MP3 is not seekable,
    // so clicking a word or dragging the slider would snap back to 0:00. From memory every position works.
    let blobUrl;
    try { blobUrl = URL.createObjectURL(await fetch(new URL(entry.audio, BASE)).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); })); }
    catch (err) { timeEl0.textContent = 'Audio unavailable'; return; }
    if (!article.isConnected || !bar.isConnected) { URL.revokeObjectURL(blobUrl); return; }
    const audio = new Audio(blobUrl); audio.preload = 'auto';
    state = { audio, blobUrl, bar, article, m, cur: -2, sentNo: -2, sentSpans: [], lastCur: null, follow: true, auto: 0, raf: 0, seeking: false, blocked: false,
      timeEl: bar.querySelector('.ra-time'), range: bar.querySelector('input'), followBtn: bar.querySelector('.ra-follow'), playBtn: bar.querySelector('.ra-play') };
    article.classList.add('ra-on');
    const live = bar.querySelector('.ra-live');
    const setPlay = playing => { state.playBtn.textContent = playing ? '⏸' : '▶'; state.playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play'); };
    audio.addEventListener('play', () => { state.blocked = false; setPlay(true); state.raf = requestAnimationFrame(paint); });
    audio.addEventListener('pause', () => { setPlay(false); paint(); });
    audio.addEventListener('ended', () => { setPlay(false); live.textContent = 'Finished.'; state.lastCur && state.lastCur.classList.remove('ra-cur'); state.sentSpans.forEach(e => e.classList.remove('ra-sent')); state.cur = -2; state.sentNo = -2; });
    audio.addEventListener('loadedmetadata', paint);
    state.playBtn.onclick = () => { if (audio.paused) { audio.play().catch(e => { state.blocked = true; state.timeEl.textContent = 'Could not play (' + (e && e.name ? e.name : 'error') + ') — tap ▶ again.'; }); } else audio.pause(); };
    bar.querySelector('.ra-back').onclick = () => { audio.currentTime = Math.max(0, audio.currentTime - 10); paint(); };
    bar.querySelector('.ra-close').onclick = stop;
    state.followBtn.onclick = () => { state.follow = true; state.followBtn.hidden = true; if (state.lastCur) follow(state.lastCur); };
    state.range.addEventListener('input', () => { state.seeking = true; audio.currentTime = (Number(state.range.value) / 1000) * (audio.duration || 0); paint(); });
    state.range.addEventListener('change', () => { state.seeking = false; });
    // Scroll to the section, then play.
    state.auto = performance.now();
    m.heading.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    live.textContent = 'Playing the ' + entry.section + ' in ' + entry.voice + '.';
    audio.play().catch(() => { state.blocked = true; setPlay(false); state.timeEl.textContent = 'Tap ▶ to play'; live.textContent = 'Press play to start.'; });
  }

  // Click a highlighted-capable word to jump the recording to it.
  document.addEventListener('click', e => {
    const w = e.target.closest && e.target.closest('.ra-on .ra-w[data-t]');
    if (!w || !state) return;
    state.audio.currentTime = Number(w.dataset.t); state.follow = true; state.followBtn.hidden = true;
    if (state.audio.paused) state.audio.play(); else paint();
  });

  // ---------- wiring to the reader ----------
  addEventListener('yaratheke:closed', stop);
  addEventListener('yaratheke:opened', e => attach(e.detail && e.detail.id));
  async function attach(id) {
    stop(); const list = (await getManifest())[id];
    if (!list || !list.length) return;
    const entry = list[0];
    const article = document.querySelector('#readPane article.reader');
    const bar = document.querySelector('#readPane .reader-toolbar');
    if (!article || !bar || bar.querySelector('#raOpen')) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tb-btn primary'; btn.id = 'raOpen';
    btn.title = 'Read-along: ' + entry.section + ' in ' + entry.voice;
    btn.innerHTML = '🎧 <span class="lbl">Read-along</span>';
    btn.onclick = () => start(entry, article);
    const listen = bar.querySelector('#ttsOpen');
    if (listen) { bar.insertBefore(btn, listen); } else bar.appendChild(btn);
    // Device-voice Listen stops the read-along so two voices never play at once.
    if (listen) listen.addEventListener('click', stop);
  }
  // If a teaching was already open before this script loaded (linked with ?t=), attach to it now.
  const linked = new URLSearchParams(location.search).get('t');
  if (linked && document.querySelector('#readPane article.reader')) attach(linked);
})();
