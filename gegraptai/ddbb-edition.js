// TASK-0011 (3N1 msg 82, item 4): proves that what is on the page is the saved edition.
// Compares the LOGOS, the RHEMA and the counts as displayed with the saved snapshot ({ b, ctx }).
// Pure: no DOM, no network, no writes. The page collects the displayed text and passes it in.
const flat = s => String(s ?? '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/[“”"‘’'\s]/g, ''); // spacing is ignored: paragraphs read from the page join without spaces
const has = (shown, want) => flat(shown).includes(flat(want));
const uniq = rows => new Set((rows || []).map(x => `${x._kind}:${x.number || x.id || x.title}`)).size;

export function savedCounts(ctx) {
  const all = [...(ctx.projects || []), ...(ctx.tasks || [])];
  const high = new Set(all.filter(x => { const n = Number(x.system_rac); return n === 1 || n === 2; }).map(x => `${x._kind}:${x.number || x.id || x.title}`)).size;
  return { 'Open projects': uniq(ctx.projects), 'Open tasks': uniq(ctx.tasks), Overdue: (ctx.overdue || []).length, 'RAC 1–2': high };
}
// shown: { logos, rhema, counts: { 'Open projects': n, … } } — the text and numbers read from the page.
// Returns { state: 'match' | 'mismatch' | 'unavailable', text, problems }.
export function checkShown({ b, ctx } = {}, shown) {
  if (!b || !ctx) return { state: 'unavailable', problems: [], text: 'On-page check: unavailable (the saved run data is missing)' };
  if (!shown || !shown.counts) return { state: 'unavailable', problems: [], text: 'On-page check: unavailable (the briefing could not be read from the page)' };
  const bad = [], W = b._rhemaWord;
  if (b.logos_scripture_text) { if (!has(shown.logos, b.logos_scripture_text) || !has(shown.logos, b.logos_scripture_ref)) bad.push('LOGOS'); }
  else if (!/couldnotberetrieved/.test(flat(shown.logos))) bad.push('LOGOS (none was saved)');
  if (W) { if (![W.supporting_text, W.supporting_ref, W.exposition, W.application].filter(Boolean).every(x => has(shown.rhema, x))) bad.push('RHEMA'); }
  else if (!/couldnotbeverified/.test(flat(shown.rhema))) bad.push('RHEMA (none was saved)');
  for (const [k, n] of Object.entries(savedCounts(ctx))) if (shown.counts[k] !== n) bad.push(`${k} (saved ${n}, shown ${shown.counts[k] ?? 'nothing'})`);
  return bad.length
    ? { state: 'mismatch', problems: bad, text: `On-page check: DOES NOT match the saved run: ${bad.join('; ')}` }
    : { state: 'match', problems: [], text: 'On-page check: the LOGOS, RHEMA and counts shown match the saved run' };
}
