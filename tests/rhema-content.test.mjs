// A1 v1.2/v1.3 — exact wording, headings, tabs, About, deep links (T-P2, T-P3, T-P4, T-P5, T-N5, T-L1–T-L6, T-X1, T-X2, T-V1, T-V2, T-WC1).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HEADINGS, MSG, parseKjvRef, refsOverlap, firstPersonDivine, resolveRhemaLink, KJV_BOOKS } from '../assets/rhema-validate.js';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const fx = n => JSON.parse(fs.readFileSync(new URL(`./fixtures/rhema/${n}`, import.meta.url), 'utf8'));

// ---------- Rendered-control harness (T-WC1, A1 v1.3 C6). Runs each page in its own process with jsdom and
// stubbed data: no network, no database. Invoked by the T-WC1 test below with A1_HARNESS=<page>:<in|out>.
async function runHarness(repo, page, who) {
  const path = await import('node:path'), os = await import('node:os');
  const { pathToFileURL } = await import('node:url'); const { createRequire } = await import('node:module');
  const req = createRequire(path.join(repo, 'tests', 'x.js'));
  let jsdomPath; try { jsdomPath = req.resolve('jsdom'); } catch { jsdomPath = process.env.DIMS_JSDOM; }
  if (!jsdomPath) { console.log(JSON.stringify({ error: 'jsdom not installed: run npm i --no-save jsdom, or set DIMS_JSDOM to jsdom/lib/api.js' })); process.exit(2); }
  const { JSDOM } = await import(pathToFileURL(jsdomPath).href);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'a1-render-'));
  const fx = n => JSON.parse(fs.readFileSync(path.join(repo, 'tests/fixtures/rhema', n), 'utf8'));
  const owned = fx('owned-history.json').rows, ps = fx('kjv-psalms-127-1.json').rows;
  const DATA = {
    ddbb_briefings: owned.map(r => ({ ...r, rhema_scripture_ref: null, rhema_scripture_text: null })),
    ddbb_runs: [], neshamah_records: [],
    // TASK-0011: today's scheduled 6:00 AM run exists (delivered state); no meta, so it is not shown as the briefing itself.
    ddbb_test_runs: (() => { const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()); return [{ run_id: `DDBB-${d.replace(/-/g, '')}-060000`, run_date: d, generated_at: new Date().toISOString(), trigger: 'scheduled-6am' }]; })(),
    kjv_verses: [{ book: 'Psalms', chapter: 127, verse: 1, text: ps[0].text }, { book: 'James', chapter: 1, verse: 22, text: 'But be ye doers of the word, and not hearers only, deceiving your own selves.' }],
    teachings: [{ id: 'T-FIXTURE', title: 'Fixture teaching', status: 'published', scriptures: ['Psalms 127:1'] }]
  };
  globalThis.__A1 = { signedIn: who === 'in', DATA, writes: [] };
  fs.writeFileSync(path.join(tmp, 'sb.mjs'), `
  export function createClient() {
    const S = globalThis.__A1;
    const q = (table) => { let rows = (S.DATA[table] || []).slice(); let single = false;
      const api = { select() { return api; }, order() { return api; }, limit() { return api; }, not() { return api; }, in() { return api; }, neq() { return api; }, is() { return api; }, or() { return api; }, ilike() { return api; }, contains() { return api; }, range() { return api; },
        eq(k, v) { rows = rows.filter(r => !(k in r) || String(r[k]) === String(v)); return api; },
        gte(k, v) { rows = rows.filter(r => !(k in r) || r[k] >= v); return api; }, lte(k, v) { rows = rows.filter(r => !(k in r) || r[k] <= v); return api; },
        gt() { return api; }, lt() { return api; },
        maybeSingle() { single = true; return api; }, single() { single = true; return api; },
        insert(x) { S.writes.push(['insert', table]); return api; }, update(x) { S.writes.push(['update', table]); return api; }, upsert(x) { S.writes.push(['upsert', table]); return api; }, delete() { S.writes.push(['delete', table]); return api; },
        then(res, rej) { return Promise.resolve({ data: single ? (rows[0] || null) : rows, error: null, count: rows.length }).then(res, rej); } };
      return api; };
    return { from: q, rpc() { S.writes.push(['rpc']); return Promise.resolve({ data: null, error: null }); },
      auth: { getSession: async () => ({ data: { session: S.signedIn ? { user: { id: 'u' }, access_token: 't' } : null } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => ({}) } };
  }`);
  const map = (src, file) => src.replace(/from\s+'([^']+)'/g, (m, spec) => {
    if (spec.startsWith('https://esm.sh/@supabase')) return `from '${pathToFileURL(path.join(tmp, 'sb.mjs')).href}'`;
    const clean = spec.split('?')[0];
    const abs = clean.startsWith('/') ? path.join(repo, clean) : path.join(path.dirname(file), clean);
    return `from '${pathToFileURL(abs).href}'`;
  });
  const pageFile = page === 'rhema' ? 'rhema/rhema-app.js' : 'gegraptai/report-center.js';
  const htmlFile = page === 'rhema' ? 'rhema/index.html' : 'gegraptai/index.html';
  const out = path.join(tmp, path.basename(pageFile).replace('.js', '.mjs'));
  fs.writeFileSync(out, map(fs.readFileSync(path.join(repo, pageFile), 'utf8'), path.join(repo, pageFile)));
  const html = fs.readFileSync(path.join(repo, htmlFile), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
  const dom = new JSDOM(html, { url: `https://raqia.test/${page === 'rhema' ? 'rhema' : 'gegraptai'}/`, pretendToBeVisual: true });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => {}; w.print = () => {}; w.scrollTo = () => {};
  w.speechSynthesis = { speak() {}, cancel() {}, getVoices: () => [] }; w.SpeechSynthesisUtterance = function (t) { this.text = t; };
  for (const k of Object.getOwnPropertyNames(w)) { if (!(k in globalThis)) { try { globalThis[k] = w[k]; } catch {} } }
  Object.assign(globalThis, { window: w, document: w.document, localStorage: w.localStorage, location: w.location, DOMParser: w.DOMParser, MutationObserver: w.MutationObserver, SpeechSynthesisUtterance: w.SpeechSynthesisUtterance });
  const calls = [];
  const word = { title: 'Building With the Lord', supporting_ref: 'Psalms 127:1', supporting_text: ps[0].text, exposition: 'The psalm teaches that labour without the LORD is vain.', application: 'Commit the work to Him.', logos_ref: 'John 1:1', purpose: 'daily' };
  globalThis.fetch = w.fetch = async (u, init = {}) => {
    const url = String(u); calls.push([init.method || 'GET', url, init.body ? JSON.parse(init.body).purpose || null : null]);
    const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
    if (url.includes('/api/gegraptai/logos')) return J({ ref: 'John 1:1 (KJV)', text: 'In the beginning was the Word, and the Word was with God, and the Word was God.', revelation: 'Fixture.', selected_by: 'DI²', source: 'King James Version' });
    if (url.includes('/api/gegraptai/rhema')) return J(word);
    if (url.includes('/api/gegraptai/kjv')) return J({ verses: {} });
    return J({ error: 'stub' }, 503);
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(25); } return false; };
  const SEL = 'button,a[href],a[data-act],input,select,textarea,[role=button],[role=tab],summary,[contenteditable=true]';
  const inv = (root, where) => root ? [...root.querySelectorAll(SEL)].filter(e => !e.closest('[hidden]')).map(e => ({ where, tag: e.tagName.toLowerCase(), act: e.dataset.act || e.dataset.h || e.dataset.mode || e.dataset.go || '', text: (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 90), href: (e.getAttribute('href') || '').replace(/^https:\/\/raqia\.test/, '') })) : [];
  const result = { page, signedIn: who === 'in', states: {} };
  try {
    await import(pathToFileURL(out).href);
    const $ = s => w.document.querySelector(s);
    if (page === 'rhema') {
      await until(() => !/Loading/.test($('#p-today').textContent) && !/Loading/.test($('#p-library').textContent));
      for (const t of ['today', 'ondemand', 'explore', 'hear', 'apply', 'library']) {
        $('#t-' + t).click(); await sleep(60);
        result.states[t] = [...inv($('[role=tablist]'), 'tabs'), ...inv($('#p-' + t), t)];
        if (t === 'explore' && $('#exRef')) { $('#exRef').value = 'Psalms 127:1'; $('#exForm').dispatchEvent(new w.Event('submit', { cancelable: true })); await until(() => $('#exOut') && $('#exOut').textContent.length > 10); result.states['explore-result'] = inv($('#p-explore'), 'explore-result'); }
      }
    } else {
      await until(() => $('#rcView') && !$('#rcView').hidden && $('#rcView').textContent.length > 20, 6000);
      result.states.open = inv($('#rcView'), 'open');
      const gen = $('#rcView [data-act=now]') || $('.dp-gen');
      if (gen) { gen.click(); await until(() => $('#rcView .wr-doc'), 8000); await sleep(200); }
      result.states.preview = inv($('#rcView'), 'preview');
      const mb = $('#rcView [data-act=menu]'); if (mb) { mb.click(); await sleep(80); result.states['preview-menu-open'] = inv($('#rcView'), 'preview-menu-open'); mb.click(); await sleep(40); }
      result.previewBanner = !!$('#rcView .rc-preview-banner');
      result.rhemaTag = [...w.document.querySelectorAll('#rcView .k-rhema .tag')].map(x => x.textContent);
      result.rhemaSource = [...w.document.querySelectorAll('#rcView .k-rhema .wr-source')].map(x => x.textContent);
      const pick = $('#rcView [data-act=pick]');
      if (pick) { pick.value = owned[0].briefing_date; pick.dispatchEvent(new w.Event('change')); await until(() => /owned under the Dec 5, 2026 practice/.test($('#rcView').textContent), 6000); await sleep(150); result.states.published = inv($('#rcView'), 'published'); result.publishedRecorded = /Recorded .* owned under the Dec 5, 2026 practice\./.test($('#rcView').textContent); }
    }
  } catch (e) { result.error = String(e && e.stack || e).slice(0, 600); }
  result.calls = calls; result.writes = globalThis.__A1.writes;
  console.log(JSON.stringify(result));
  setTimeout(() => process.exit(0), 50);
}
if (process.env.A1_HARNESS) { const [pg, who] = process.env.A1_HARNESS.split(':'); await runHarness(new URL('..', import.meta.url).pathname.replace(/\/$/, ''), pg, who); await new Promise(() => {}); }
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
test('T-N5 (source): no Own, Draft, Redraft, Save, Favorite, Submit, Publish or Generate-now controls in the RHEMA or briefing source', () => {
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

// T-WC1 (rendered): every interactive element actually rendered on the briefing (open, test preview, menu open, published)
// and on all six /rhema/ tabs (signed in and signed out) must equal the approved inventory, carry no forbidden control,
// make no database write, and never ask for On-Demand.
import { execFileSync } from 'node:child_process';
const norm = x => { let h = String(x.href).replace(/DDBB-\d{8}-\d{6}/g, 'DDBB-<run>'); if (h.includes('src=preview')) h = h.replace(/date=\d{4}-\d{2}-\d{2}/, 'date=<today>'); return `${x.tag}|${x.act}|${String(x.text).slice(0, 60)}|${h}`; };
const FORBIDDEN = /\b(Own|Draft|Redraft|Save|Favorite|Submit|Publish)\b|Generate now/i;
for (const key of ['rhema:in', 'rhema:out', 'briefing:in', 'briefing:out']) {
  test(`T-WC1 (rendered): ${key} controls equal the approved inventory`, () => {
    const outp = execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, A1_HARNESS: key }, encoding: 'utf8', timeout: 90000 });
    const r = JSON.parse(outp.trim().split('\n').pop());
    assert.equal(r.error, undefined, r.error); assert.deepEqual(r.writes, [], 'no database write may be attempted');
    const approved = fx('approved-controls.json')[key];
    assert.deepEqual(Object.keys(r.states), Object.keys(approved));
    for (const [state, items] of Object.entries(r.states)) {
      assert.deepEqual(items.map(norm), approved[state], `${key} · ${state}`);
      for (const it of items) assert.ok(!FORBIDDEN.test(it.text), `${key} · ${state}: forbidden control "${it.text}"`);
    }
    assert.ok(!r.calls.some(c => c[2] && c[2] !== 'daily'), 'no On-Demand request'); 
    assert.ok(r.calls.every(c => c[1].startsWith('/api/gegraptai/')), 'only the existing GEGRAPTAI endpoints are called');
    if (key.startsWith('rhema')) assert.equal(r.calls.length, 0);
    if (key.startsWith('briefing')) { assert.equal(r.previewBanner, true); assert.deepEqual(r.rhemaTag, ['RHEMA / Exposition']); assert.deepEqual(r.rhemaSource, ['Exposition drafted by DI² · Supporting Scripture verified against the King James Version.']); }
    if (key === 'briefing:in') assert.equal(r.publishedRecorded, true);
  });
}
