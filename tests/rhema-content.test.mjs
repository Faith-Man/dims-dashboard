// A1 v1.2/v1.3 — exact wording, headings, tabs, About, deep links (T-P2, T-P3, T-P4, T-P5, T-N5, T-L1–T-L6, T-X1, T-X2, T-V1, T-V2, T-WC1).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HEADINGS, MSG, parseKjvRef, refsOverlap, firstPersonDivine, resolveRhemaLink, KJV_BOOKS } from '../assets/rhema-validate.js';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const fx = n => JSON.parse(fs.readFileSync(new URL(`./fixtures/rhema/${n}`, import.meta.url), 'utf8'));
globalThis.fetch = async u => { throw new Error(`T-NM1: real network call blocked: ${u}`); };

test('book list equals the 66 kjv_verses book names in order', () => {
  assert.deepEqual(KJV_BOOKS, fx('kjv-books.json').books);
});
test('T-P2: the six heading strings are exact, and retired strings are gone from new output', () => {
  assert.equal(HEADINGS.logos, 'LOGOS \u2014 The Written Word'); assert.equal(HEADINGS.logosSub, 'It Is Written');
  assert.equal(HEADINGS.rhema, 'RHEMA \u2014 The Spoken Word'); assert.equal(HEADINGS.rhemaSub, 'Thus Saith the Lord');
  const page = read('rhema/index.html');
  assert.ok(page.includes('<h1>RHEMA \u2014 The Spoken Word</h1>')); assert.ok(page.includes('<p class="sub"><b>Thus Saith the Lord</b></p>'));
  const rc = read('gegraptai/report-center.js');
  assert.ok(rc.includes("part('scripture', HEADINGS.logos,") && rc.includes("part('rhema', HEADINGS.rhema,") && rc.includes('HEADINGS.logosSub') && rc.includes('HEADINGS.rhemaSub'));
  for (const retired of ['The Word for Today \u2014 LOGOS', 'Today\u2019s Emphasis \u2014 RHEMA', 'Thus says the Lord</p>']) assert.ok(!rc.includes(retired), retired);
});
test('T-P3: all six tab labels are present exactly, in order', () => {
  const labels = [...read('rhema/index.html').matchAll(/role="tab"[^>]*>([^<]+)</g)].map(m => m[1]);
  assert.deepEqual(labels, ["Today's Word", 'On-Demand Word', 'Explore the Word', 'Hear the Word', 'Apply the Word', 'My Word Library']);
});
test('T-P4: On-Demand shows the exact deferred notice and no controls or requests', () => {
  assert.equal(MSG.onDemandDeferred, "On-Demand Word is not available yet. It is deferred until approval X1 (the AI spending limit and Workers AI ruling). Today's Word, Explore the Word, Hear the Word, Apply the Word and My Word Library are available now.");
  const panel = /<section class="panel" id="p-ondemand"[^>]*>([\s\S]*?)<\/section>/.exec(read('rhema/index.html'))[1];
  assert.ok(!/<(input|textarea|select|button)\b|data-act/.test(panel), panel);
  const app = read('rhema/rhema-app.js');
  assert.ok(!/on_demand|purpose\s*:/.test(app), 'the RHEMA page must never request On-Demand');
});
test('T-P5: About strings equal the preserved original byte for byte', () => {
  const F = fx('foundation-lines.json');
  assert.equal(F.sha256, 'f60eed1d466df84ae6c80ffdc6a7622841b9d5a0609c2a4a9430702029d03093');
  const g = read('gegraptai/index.html'), line53 = F.lines['53'];
  assert.equal(g.split(line53).length - 1, 2, 'GEGRAPTAI About must carry line 53 in both About blocks');
  assert.ok(read('rhema/index.html').includes(F.lines['61'])); assert.ok(read('dome-global-nav.js').includes(F.lines['61'].replace(/'/g, "\\'")));
  assert.equal(F.lines['58'].replace(/\*/g, '').trim(), HEADINGS.rhema); assert.equal(F.lines['59'].replace(/\*/g, '').trim(), HEADINGS.rhemaSub);
});
test('T-N5 / T-WC1: no Own, Draft, Redraft, Save, Favorite, Submit, Publish or Generate-now controls on the RHEMA page or new briefing output', () => {
  const rc = read('gegraptai/report-center.js');
  for (const s of ['Own this word', 'Draft another', 'data-act="own"', 'data-act="redraft"']) assert.ok(!rc.includes(s), s);
  const files = ['rhema/index.html', 'rhema/rhema-app.js'];
  for (const f of files) {
    const buttons = [...read(f).matchAll(/<button\b[^>]*>([^<]*)</g)].map(m => m[1]);
    for (const b of buttons) assert.ok(!/\b(Own|Draft|Redraft|Save|Favorite|Submit|Publish)\b|Generate now/i.test(b), `${f}: ${b}`);
  }
  assert.ok(/SHARED_WRITES_ENABLED\s*\n\s*\? \{ btn: '▶ Generate now'/.test(rc), '"Generate now" appears only behind SHARED_WRITES_ENABLED');
});
test('reference parsing, overlap and first-person checks behave as specified', () => {
  assert.deepEqual(parseKjvRef('Psalm 127:1 (KJV)'), { book: 'Psalms', chapter: 127, start: 1, end: 1 });
  assert.equal(parseKjvRef('Psalms 119:1-40'), null); assert.equal(parseKjvRef('John 1:1-2:3'), null);
  assert.ok(refsOverlap(parseKjvRef('John 1:1-3'), parseKjvRef('John 1:2'))); assert.ok(!refsOverlap(parseKjvRef('John 1:4'), parseKjvRef('John 1:1-3')));
  assert.ok(firstPersonDivine('My beloved, hear this.')); assert.ok(!firstPersonDivine('The psalm says “I will lift up mine eyes” and the believer may do the same.'));
});
const nope = () => { throw new Error('database adapter must not be called for a preview'); };
test('T-L1 / T-L2: briefing missing or date mismatch → briefing missing, row not shown', async () => {
  const row = fx('links-briefing.json').row;
  assert.deepEqual(await resolveRhemaLink({ src: 'briefing', id: 'nope', date: '2026-12-07' }, { signedIn: true, briefing: async () => null }), { kind: 'missing', which: 'briefing', reason: 'not_found' });
  const r = await resolveRhemaLink({ src: 'briefing', id: row.id, date: '2026-12-08' }, { signedIn: true, briefing: async () => row });
  assert.equal(r.which, 'briefing'); assert.equal(r.record, undefined);
  assert.equal(MSG.briefingMissing('Monday, December 7, 2026'), 'The RHEMA record for Monday, December 7, 2026 could not be found. Nothing else is shown in its place.'.replace('RHEMA record', 'RHEMA briefing record'));
});
test('T-L3 / T-L4: edition missing or mismatched → edition missing; no same-date run substituted', async () => {
  const rows = fx('links-editions-same-date.json').rows, byId = id => rows.find(x => x.run_id === id) || null;
  const r = await resolveRhemaLink({ src: 'edition', id: 'DDBB-19990101-000000', date: '2026-12-07' }, { signedIn: true, edition: async id => byId(id) });
  assert.equal(r.which, 'edition');
  const m = await resolveRhemaLink({ src: 'edition', id: rows[0].run_id, date: '2026-12-08' }, { signedIn: true, edition: async id => byId(id) });
  assert.equal(m.reason, 'date_mismatch');
  assert.equal(MSG.editionMissing('DDBB-1', 'D'), 'The briefing edition DDBB-1 for D could not be found. Nothing else is shown in its place.');
});
test('T-L5 / T-V1 / T-V2: preview resolves only from this browser; never from the database', async () => {
  const held = fx('links-preview-held.json').held;
  const ok = await resolveRhemaLink({ src: 'preview', id: held.id, date: held.date }, { signedIn: true, preview: () => held, briefing: nope, edition: nope });
  assert.equal(ok.kind, 'preview');
  for (const h of [null, { ...held, preview: false }, { ...held, id: 'other' }, { ...held, date: '2026-12-19' }]) {
    const r = await resolveRhemaLink({ src: 'preview', id: held.id, date: held.date }, { signedIn: true, preview: () => h, briefing: nope, edition: nope });
    assert.equal(r.which, 'preview');
  }
  assert.equal(MSG.previewMissing, 'This test preview is not held in this browser, so it cannot be shown. Test previews are not saved to DIMS. Nothing else is shown in its place.');
});
test('T-L6: invalid links → invalid wording', async () => {
  for (const c of fx('links-invalid.json').cases) assert.equal((await resolveRhemaLink(c, { signedIn: true, briefing: nope, edition: nope })).which, 'invalid', JSON.stringify(c));
  assert.equal(MSG.invalidLink, 'This RHEMA link is incomplete, so no record is shown.');
});
test('T-X1 / T-X2: several records on one date — each link opens its own record, never the latest', async () => {
  const rows = fx('links-editions-same-date.json').rows, row = fx('links-briefing.json').row;
  for (const x of rows) {
    const r = await resolveRhemaLink({ src: 'edition', id: x.run_id, date: x.run_date }, { signedIn: true, edition: async id => rows.find(y => y.run_id === id) || null, briefing: nope });
    assert.equal(r.record.run_id, x.run_id); assert.equal(r.record.html, x.html);
  }
  const b = await resolveRhemaLink({ src: 'briefing', id: row.id, date: row.briefing_date }, { signedIn: true, briefing: async () => row, edition: nope });
  assert.equal(b.kind, 'briefing');
});
test('signed out: briefing and edition links ask to sign in', async () => {
  assert.equal((await resolveRhemaLink({ src: 'briefing', id: 'x', date: '2026-12-07' }, { signedIn: false, briefing: nope })).which, 'signedout');
  assert.equal(MSG.signedOut, 'Sign in to read the RHEMA records. Nothing is shown until the live records load.');
});
test('T-P2b: preview banner, unverified message and Generate labels are the exact B10 strings', () => {
  assert.equal(MSG.previewBanner, 'Test preview · not saved to DIMS. On the test site, Generate builds today’s briefing in this browser only; no edition is written to the shared database.');
  assert.equal(MSG.unverified, 'Today’s RHEMA could not be verified against the King James Version, so none is shown.');
  const rc = read('gegraptai/report-center.js');
  for (const s of ["btn: '▶ Generate test preview'", "bar: ' Generate preview'", "title: 'Generate test preview'", "aria: 'Generate test preview — builds today’s briefing in this browser only; nothing is saved to DIMS'", 'No briefing run exists yet. Tap ▶ Generate test preview to build today’s briefing in this browser (test site: nothing is saved to DIMS).']) assert.ok(rc.includes(s), s);
});
