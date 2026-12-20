// RHEMA™ shared checks — A1 v1.2 + v1.3 addendum (TASK-0378, approved for test-only execution 2026-12-20).
// Pure functions only: no network, no database, no writes. Used by the Worker, the /rhema/ page and the tests.

// The 66 book names exactly as they appear in the DIMS kjv_verses.book column, in canonical order.
export const KJV_BOOKS = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth', '1 Samuel', '2 Samuel', '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra', 'Nehemiah', 'Esther', 'Job', 'Psalms', 'Proverbs', 'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah', 'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah', 'Haggai', 'Zechariah', 'Malachi', 'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians', '2 Corinthians', 'Galatians', 'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians', '2 Thessalonians', '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews', 'James', '1 Peter', '2 Peter', '1 John', '2 John', '3 John', 'Jude', 'Revelation'];
const BOOK_SET = new Set(KJV_BOOKS);
const BOOK_ALIASES = { Psalm: 'Psalms' }; // the only alias allowed (A1 v1.2 B3A.3)

// Exact heading strings (A1 v1.2 B4). Em dash U+2014 with a space either side.
export const HEADINGS = Object.freeze({
  logos: 'LOGOS — The Written Word',
  logosSub: 'It Is Written',
  rhema: 'RHEMA — The Spoken Word',
  rhemaSub: 'Thus Saith the Lord'
});

// Exact user-facing wording (A1 v1.2 B3.5, B7, B10 and v1.3 A1.3-B).
export const MSG = Object.freeze({
  unverified: 'Today’s RHEMA could not be verified against the King James Version, so none is shown.',
  briefingMissing: d => `The RHEMA briefing record for ${d} could not be found. Nothing else is shown in its place.`,
  editionMissing: (id, d) => `The briefing edition ${id} for ${d} could not be found. Nothing else is shown in its place.`,
  previewMissing: 'This test preview is not held in this browser, so it cannot be shown. Test previews are not saved to DIMS. Nothing else is shown in its place.',
  invalidLink: 'This RHEMA link is incomplete, so no record is shown.',
  signedOut: 'Sign in to read the RHEMA records. Nothing is shown until the live records load.',
  previewBanner: 'Test preview · not saved to DIMS. On the test site, Generate builds today’s briefing in this browser only; no edition is written to the shared database.',
  onDemandDeferred: 'On-Demand Word is not available yet. It is deferred until approval X1 (the AI spending limit and Workers AI ruling). Today\'s Word, Explore the Word, Hear the Word, Apply the Word and My Word Library are available now.'
});

// Parse a KJV reference into { book, chapter, start, end } or return null (A1 v1.2 B3A.3).
// Single chapter only, at most 30 verses, book from the fixed 66-name list. Nothing else is accepted.
export function parseKjvRef(ref) {
  const clean = String(ref ?? '').replace(/\(KJV\)/i, '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 60) return null;
  const m = /^(.+?) (\d{1,3}):(\d{1,3})(?:[-–](\d{1,3}))?$/.exec(clean);
  if (!m) return null;
  const book = BOOK_ALIASES[m[1]] || m[1];
  if (!BOOK_SET.has(book)) return null;
  const chapter = Number(m[2]), start = Number(m[3]), end = m[4] ? Number(m[4]) : start;
  const ok = n => Number.isInteger(n) && n >= 1 && n <= 176;
  if (!ok(chapter) || !ok(start) || !ok(end) || end < start || end - start > 29) return null;
  return { book, chapter, start, end };
}
export const refLabel = p => `${p.book} ${p.chapter}:${p.start}${p.end > p.start ? `-${p.end}` : ''}`;

// Same book and chapter and the verse ranges intersect (A1 v1.2 B3.4). Equal counts as overlapping.
export function refsOverlap(a, b) {
  return !!(a && b && a.book === b.book && a.chapter === b.chapter && a.start <= b.end && b.start <= a.end);
}

// First-person divine wording check (A1 v1.2 B3.7). Applied only to newly generated words, never to history.
export function firstPersonDivine(text) {
  const t = String(text ?? '');
  if (/\b(thus\s+)?(saith|says)\s+the\s+lord\b/i.test(t)) return true; // covers "Thus saith/says the Lord: …"
  if (/the lord is telling you|god is saying to you/i.test(t)) return true;
  const outside = t.replace(/“[^”]*”|"[^"]*"/g, ' '); // quotations are allowed to contain Scripture's own words
  if (/\bI say unto you\b/i.test(outside)) return true;
  return /(^|[.!?]\s+|\n\s*)(I am the|I will|I have|My child|My beloved)\b/i.test(outside.trim());
}

// Deep-link resolver (A1 v1.3 A1.3-B). Reads only from the source the link names; never substitutes.
// adapters: { signedIn: bool, briefing(id) → row|null, edition(id) → row|null, preview() → held run|null }
const realDate = d => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d ?? ''))) return false;
  const x = new Date(d + 'T12:00:00Z');
  return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d;
};
export function hasLinkParams(q) { return ['src', 'id', 'date'].some(k => q.get(k) != null); }
export async function resolveRhemaLink(params, adapters) {
  const src = params.src, id = params.id, date = params.date;
  if (!['briefing', 'edition', 'preview'].includes(src) || !id || !realDate(date)) return { kind: 'missing', which: 'invalid', reason: 'invalid_link' };
  if (src === 'preview') {
    const held = adapters.preview ? adapters.preview() : null; // this browser only — never the database
    if (held && held.preview === true && held.id === id && held.date === date) return { kind: 'preview', record: held };
    return { kind: 'missing', which: 'preview', reason: 'preview_not_held' };
  }
  if (!adapters.signedIn) return { kind: 'missing', which: 'signedout', reason: 'signed_out' };
  try {
    if (src === 'briefing') {
      const row = await adapters.briefing(id);
      return row && row.briefing_date === date ? { kind: 'briefing', record: row } : { kind: 'missing', which: 'briefing', reason: row ? 'date_mismatch' : 'not_found' };
    }
    const row = await adapters.edition(id);
    return row && row.run_date === date ? { kind: 'edition', record: row } : { kind: 'missing', which: 'edition', reason: row ? 'date_mismatch' : 'not_found' };
  } catch {
    return { kind: 'missing', which: src, reason: 'unreadable' };
  }
}
