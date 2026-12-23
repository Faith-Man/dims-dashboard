// Living Emblem share metadata (Dominion1st approved 2026-12-23, TEST SITE ONLY).
// Link previews (iMessage, Facebook, etc.) do not run JavaScript, so the Worker adds the
// teaching's title and the 1200x630 share card to the page's <head>. Read-only lookup.
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
// Teachings that have a rendered share card (scripts/make-emblem-og.py); others use default.png.
export const OG_RENDERED = new Set(['DIMS-TEACH-0092']);

const escAttr = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function buildEmblemMeta({ origin, id, title, series }) {
  const t = title ? `${title} — Living Emblem` : 'Living Emblem — YARATHĒKĒ™';
  const desc = (series && String(series).toLowerCase() !== 'standalone' ? series + ' · ' : '') + 'A Dominion1st™ teaching by H. Michael Daniels, with the Living Emblem.';
  const img = `${origin}/yaratheke/emblem/og/${OG_RENDERED.has(id) ? id : 'default'}.png`;
  const url = `${origin}/yaratheke/emblem/${id ? '?t=' + encodeURIComponent(id) : ''}`;
  const m = [
    ['property', 'og:type', 'website'], ['property', 'og:site_name', 'Dominion1st™ YARATHĒKĒ™'],
    ['property', 'og:title', t], ['property', 'og:description', desc], ['property', 'og:url', url],
    ['property', 'og:image', img], ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', (title || 'Living Emblem') + ' — Dominion1st emblem'],
    ['name', 'twitter:card', 'summary_large_image'], ['name', 'twitter:title', t],
    ['name', 'twitter:description', desc], ['name', 'twitter:image', img], ['name', 'description', desc]
  ];
  return m.map(([k, n, v]) => `<meta ${k}="${n}" content="${escAttr(v)}">`).join('\n');
}

export async function lookupTeaching(env, id, fetchImpl = fetch) {
  if (!ID_RE.test(id || '') || !env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return null;
  const q = new URLSearchParams({ select: 'id,title,series', id: `eq.${id}`, limit: '1' });
  try {
    const r = await fetchImpl(`${env.SUPABASE_URL}/rest/v1/teachings?${q}`, { method: 'GET', headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}`, accept: 'application/json' } });
    if (!r.ok) return null;
    const rows = await r.json();
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch (e) { return null; }
}

export async function withEmblemMeta(response, request, env, { fetchImpl = fetch } = {}) {
  if (!(response.headers.get('content-type') || '').includes('text/html') || typeof HTMLRewriter === 'undefined') return response;
  const url = new URL(request.url);
  const id = url.searchParams.get('t') || '';
  const t = await lookupTeaching(env, id, fetchImpl);
  const meta = buildEmblemMeta({ origin: url.origin, id: t ? t.id : '', title: t && t.title, series: t && t.series });
  return new HTMLRewriter()
    .on('title', { element(el) { if (t && t.title) el.setInnerContent(`${t.title} — Living Emblem`); } })
    .on('head', { element(el) { el.append(meta, { html: true }); } })
    .transform(response);
}
