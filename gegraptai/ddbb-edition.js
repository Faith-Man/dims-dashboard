// TASK-0011 (3N1 msg 82, item 4): proves that what is on the page is the saved edition.
// Compares the LOGOS, the RHEMA and the counts as displayed with the saved snapshot ({ b, ctx }).
// Pure: no DOM, no network, no writes. The page collects the displayed text and passes it in.
const flat = s => String(s ?? '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/[“”"‘’'\s]/g, ''); // spacing is ignored: paragraphs read from the page join without spaces
const ref = s => flat(s).replace(/\(KJV\)/gi, '');
const same = (a, b) => flat(a) === flat(b);
const uniq = rows => new Set((rows || []).map(x => `${x._kind}:${x.number || x.id || x.title}`)).size;

export function savedCounts(ctx) {
  const all = [...(ctx.projects || []), ...(ctx.tasks || [])];
  const high = new Set(all.filter(x => { const n = Number(x.system_rac); return n === 1 || n === 2; }).map(x => `${x._kind}:${x.number || x.id || x.title}`)).size;
  return { 'Open projects': uniq(ctx.projects), 'Open tasks': uniq(ctx.tasks), Overdue: (ctx.overdue || []).length, 'RAC 1–2': high };
}
// Reads each field from its own place in the displayed edition. Every verse in the section is collected, so a second one shows up.
export function readShown(doc) {
  const T = e => (e ? e.textContent : ''), part = id => {
    const sec = doc.querySelector(id); if (!sec) return null;
    const verses = [...sec.querySelectorAll('blockquote')].map(q => { const c = q.querySelector('cite'), k = q.cloneNode(true); k.querySelectorAll('cite').forEach(x => x.remove()); return { ref: T(c), text: T(k) }; });
    return { verses, all: T(sec) };
  };
  const logos = part('#sec-01'), rhema = part('#sec-02');
  if (rhema) {
    const word = doc.querySelector('#sec-02 .rh-word'), got = { Scripture: [], Exposition: [], Application: [] }; let at = null;
    rhema.titles = [...doc.querySelectorAll('#sec-02 .rh-title')].map(T);
    for (const e of word ? word.querySelectorAll('p') : []) {
      if (e.closest('blockquote') || e.matches('.rh-title, .wr-source')) continue;
      if (e.matches('.wr-label')) { at = T(e).trim(); if (!got[at]) got[at] = []; } else (got[at] || (got[at] = [])).push(T(e));
    }
    rhema.parts = got;
  }
  return { logos, rhema };
}
// shown: readShown(doc) plus { counts: { 'Open projects': n, … } }. Each field must equal the saved one exactly (spacing and
// quotation marks aside): an extra verse, title or paragraph is a mismatch, not only a missing one.
// Returns { state: 'match' | 'mismatch' | 'unavailable', text, problems }.
export function checkShown({ b, ctx } = {}, shown) {
  if (!b || !ctx) return { state: 'unavailable', problems: [], text: 'On-page check: unavailable (the saved run data is missing)' };
  if (!shown || !shown.counts || !shown.logos || !shown.rhema) return { state: 'unavailable', problems: [], text: 'On-page check: unavailable (the briefing could not be read from the page)' };
  const bad = [], W = b._rhemaWord, L = shown.logos, R = shown.rhema;
  const verse = (name, got, wantRef, wantText) => {
    if (got.length !== 1) { bad.push(`${name} (1 verse saved, ${got.length} shown)`); return; }
    if (ref(got[0].ref) !== ref(wantRef)) bad.push(`${name} reference`);
    if (!same(got[0].text, wantText)) bad.push(`${name} verse`);
  };
  if (b.logos_scripture_text) verse('LOGOS', L.verses, b.logos_scripture_ref, b.logos_scripture_text);
  else if (L.verses.length || !/couldnotberetrieved/.test(flat(L.all))) bad.push('LOGOS (none was saved)');
  if (W) {
    verse('RHEMA', R.verses, W.supporting_ref, W.supporting_text);
    if (R.titles.length !== (W.title ? 1 : 0) || (W.title && !same(R.titles[0], W.title))) bad.push('RHEMA title');
    const P = R.parts || {};
    if (!same((P.Exposition || []).join(''), W.exposition)) bad.push('RHEMA exposition');
    if (!same((P.Application || []).join(''), W.application)) bad.push('RHEMA application');
    if (Object.entries(P).some(([k, v]) => !['Exposition', 'Application'].includes(k) && v.length)) bad.push('RHEMA (extra text)');
  } else if (R.verses.length || R.titles.length || !/couldnotbeverified/.test(flat(R.all))) bad.push('RHEMA (none was saved)');
  for (const [k, n] of Object.entries(savedCounts(ctx))) if (shown.counts[k] !== n) bad.push(`${k} (saved ${n}, shown ${shown.counts[k] ?? 'nothing'})`);
  return bad.length
    ? { state: 'mismatch', problems: bad, text: `On-page check: DOES NOT match the saved run: ${bad.join('; ')}` }
    : { state: 'match', problems: [], text: 'On-page check: the LOGOS, RHEMA (title included) and counts shown match the saved run' };
}
