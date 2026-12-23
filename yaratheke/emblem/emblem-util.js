// Pure helpers for the Living Emblem page (testable in Node).
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export function teachingIdFrom(search) { const id = new URLSearchParams(search).get('t') || ''; return ID_RE.test(id) ? id : ''; }
export function fmt(s) { if (!isFinite(s) || s < 0) s = 0; const m = Math.floor(s / 60), x = Math.floor(s % 60); return m + ':' + String(x).padStart(2, '0'); }
