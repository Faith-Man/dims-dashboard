// DOME™ cockpit — TASK-0334 test build (RAQIA only).
// The ring tilts and turns in CSS (--rot); modules and satellites are placed each frame on the same geometry,
// layered front-to-back so the back of the orbit passes behind the city.
(function () {
  const scene = document.getElementById('scene');
  if (!scene) return;

  // Geometry — must match cockpit.css. Units: cqw (1% of scene width).
  const CX = 50, CY = 40;            // ring centre on screen
  const D = 64;                      // ring image width
  const PAD_R = 0.383 * D;           // pad centres: 38.3% of the ring image width (measured on the Recraft file)
  const TILT = Math.cos(50 * Math.PI / 180); // 50° tilt from the screen → ellipse height factor
  const SEAT = 0.6;                  // emblem base sits slightly below the pad centre
  const RING_PERIOD = 140;           // seconds per full orbit of the ring
  const SAT = { cx: 50, cy: 38, rx: 44, ry: 9 };

  const mods = [...scene.querySelectorAll('.mod')].map(el => ({ el, a: +el.dataset.a }));
  const sats = [...scene.querySelectorAll('.sat')].map(el => ({ el, period: +el.dataset.period, phase: +el.dataset.phase }));
  const rad = d => d * Math.PI / 180;

  function place(t) {
    const rot = (t / RING_PERIOD) * 360;
    scene.style.setProperty('--rot', rot + 'deg');
    for (const m of mods) {
      const p = rad(m.a + rot);
      const x = CX + PAD_R * Math.sin(p);
      const y = CY - PAD_R * Math.cos(p) * TILT + SEAT;
      const depth = -Math.cos(p);                 // +1 = nearest the viewer, -1 = farthest
      const k = 1 + 0.12 * depth;
      m.el.style.transform = `translate(${x}cqw, ${y}cqw) translate(-50%, -100%) scale(${k.toFixed(3)})`;
      m.el.style.zIndex = depth < 0 ? 11 + Math.round((depth + 1) * 4) : 30 + Math.round(depth * 8);
    }
    for (const s of sats) {
      const p = rad(s.phase + (t / s.period) * 360);
      const x = SAT.cx + SAT.rx * Math.sin(p);
      const y = SAT.cy - SAT.ry * Math.cos(p);
      const depth = -Math.cos(p);
      const k = 1 + 0.15 * depth;
      s.el.style.transform = `translate(${x}cqw, ${y}cqw) translate(-50%, -50%) scale(${k.toFixed(3)})`;
      s.el.style.zIndex = depth < 0 ? 5 : 45;
    }
  }

  // Motion: pauses on hover (easier clicking), with the button, or entirely for "reduce motion".
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let t = 0, last = null, paused = false, hover = false;
  function frame(now) {
    if (last !== null && !paused && !hover && !still.matches) t += (now - last) / 1000;
    last = now;
    place(t);
    requestAnimationFrame(frame);
  }
  place(0);
  requestAnimationFrame(frame);
  scene.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hover = true; });
  scene.addEventListener('pointerleave', () => { hover = false; });

  const btn = document.getElementById('pause');
  if (btn) btn.addEventListener('click', () => {
    paused = !paused;
    btn.setAttribute('aria-pressed', String(paused));
    btn.textContent = paused ? '▶ Resume orbit' : '⏸ Pause orbit';
  });
  if (btn && still.matches) btn.hidden = true;

  // Stars (stand-in sky): one tiny element, many box-shadows. Seeded so the sky is the same on every visit.
  const stars = document.getElementById('stars');
  if (stars) {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dots = [];
    for (let i = 0; i < 260; i++) {
      const x = (rnd() * 100).toFixed(2), y = (rnd() * 60).toFixed(2), s = rnd();
      const c = s > .93 ? 'rgba(255,236,190,.95)' : s > .6 ? 'rgba(220,230,255,.8)' : 'rgba(200,210,255,.45)';
      dots.push(`${x}cqw ${y}cqw 0 ${s > .93 ? '.12cqw' : '0'} ${c}`);
    }
    stars.style.boxShadow = dots.join(',');
  }

  // DI² opens the DI companion (same behaviour as the official art pages).
  document.querySelectorAll('[data-di2]').forEach(el => el.addEventListener('click', e => {
    e.preventDefault();
    const launcher = document.querySelector('.di-launch');
    if (launcher) launcher.click();
  }));
})();
