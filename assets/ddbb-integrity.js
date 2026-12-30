// TASK-0011 saved-render integrity (3N1 msgs 44/45): the DIMS server stores a SHA-256 digest of the run's data
// ({ b, ctx }) when it saves; the page recomputes it over exactly what it loaded before writing the briefing.
// Canonical form = keys sorted at every level, so Postgres jsonb key reordering does not change the digest.
// Works in Cloudflare Workers, browsers and Node 20+ (Web Crypto). Pure: no network, no writes.
export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}
export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export const runDigest = (b, ctx) => sha256Hex(canonical({ b, ctx }));
// state: 'match' | 'mismatch' | 'none' (saved before digests existed) | 'error'
export async function checkRun(meta) {
  if (!meta || !meta.b || !meta.ctx) return { state: 'error', text: 'Saved-run check: run data missing' };
  if (!meta.digest) return { state: 'none', text: 'Saved-run check: not available for this run (saved before this check was added on Dec 30, 2026; the next 6:00 AM run carries it)' };
  try {
    const d = await runDigest(meta.b, meta.ctx);
    return d === meta.digest
      ? { state: 'match', digest: d, text: `Saved-run check: matches the saved run (SHA-256 ${d.slice(0, 12)})` }
      : { state: 'mismatch', digest: d, text: `Saved-run check: DOES NOT match the saved run (saved ${String(meta.digest).slice(0, 12)}, shown ${d.slice(0, 12)})` };
  } catch { return { state: 'error', text: 'Saved-run check: could not be computed in this browser' }; }
}
