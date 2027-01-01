// TASK-0011 (3N1 msg 82, item 4): the saved edition is written only from its snapshot, and live checks stay outside it.
// The rendered tests run the real page in jsdom, in its own process, with stubbed data: no network, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { checkShown, savedCounts } from '../gegraptai/ddbb-edition.js';
import { runDigest } from '../assets/ddbb-integrity.js';

const RUN_DATE = '2026-12-30';
const snapshot = () => {
  const p = (n, rac, due) => ({ id: `p${n}`, number: `PROJ-${n}`, project_number: `PROJ-${n}`, title: `Saved project ${n}`, system_rac: rac, status: 'open', next_action: 'Do the saved step', target_date: due || null, _kind: 'project' });
  const t = (n, rac, due) => ({ number: `TASK-${n}`, task_number: `TASK-${n}`, title: `Saved task ${n}`, system_rac: rac, status: 'open', target_date: due || null, _kind: 'task' });
  const projects = [p(1, 2, '2026-12-20'), p(2, 3)], tasks = [t(1, 2, '2026-12-20'), t(2, 4), t(3, 5)];
  return {
    b: { _live: true, briefing_date: RUN_DATE, sections: {}, _runId: 'DDBB-20261230-060000', _runAt: '6:00:00 AM', _composeTried: true, _composeInfo: '3 s',
      logos_scripture_ref: 'Matthew 9:37-38 (KJV)', logos_scripture_text: 'Then saith he unto his disciples, The harvest truly is plenteous, but the labourers are few;', logos_revelation: 'Saved revelation.', _logos: { selected_by: 'DI²', source: 'King James Version' },
      _rhemaWord: { title: 'Saved Title', supporting_ref: 'Psalms 127:1', supporting_text: 'Except the LORD build the house, they labour in vain that build it:', exposition: 'Saved exposition.\n\nSecond part.', application: 'Saved application.' },
      _composed: { bridge: ['Saved bridge.'], personal: ['Saved personal.'], directives: ['Saved directive.'], confession: ['Saved confession.'], bridge_revelation: 'R.', personal_revelation: 'R.', world_revelation: 'R.' } },
    ctx: { signedIn: true, server: true, stamp: 'Dec 30, 2026, 6:00 AM', hour: 6, teachings: [{ title: 'Saved teaching', published_date: '2026-12-01' }], draft: null, tcount: { draft: 1, approved: 0, activeProgress: 0, activePublishing: 0, published: 2, archived: 0, institutionalized: 0 },
      peace: { brief_date: RUN_DATE, watchpoints: [{ title: 'Saved concern', priority: 'high' }] }, projects, tasks, awaiting: [t(9, 3)], overdue: [tasks[0]], high: [projects[0], tasks[0]] }
  };
};

async function harness(spec) {
  const path = await import('node:path'), os = await import('node:os'); const { pathToFileURL } = await import('node:url'); const { createRequire } = await import('node:module');
  const repo = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
  let js; try { js = createRequire(path.join(repo, 'tests', 'x.js')).resolve('jsdom'); } catch { js = process.env.DIMS_JSDOM; }
  if (!js) { console.log(JSON.stringify({ error: 'jsdom not installed: run npm i --no-save jsdom, or set DIMS_JSDOM' })); process.exit(2); }
  const { JSDOM } = await import(pathToFileURL(js).href);
  const { mock } = await import('node:test'); mock.timers.enable({ apis: ['Date'], now: new Date(spec.now) });
  const meta = snapshot(); meta.digest = await runDigest(meta.b, meta.ctx);
  if (spec.noDigest) delete meta.digest;
  if (spec.tamper) meta.b._rhemaWord.exposition = 'Changed after saving.';
  const sched = { run_id: 'DDBB-20261230-060000', run_date: RUN_DATE, generated_at: '2026-12-30T11:01:17Z', trigger: 'scheduled-6am', sub: 'Scheduled delivery', meta: JSON.parse(JSON.stringify(meta)) };
  globalThis.__D = { reads: [], fail: spec.fail || [], DATA: {
    ddbb_test_runs: [sched], ddbb_runs: [], teaching_sync_heartbeat: spec.heartbeat || [],
    // Live records differ from the snapshot on purpose: none of this may appear in the edition.
    ddbb_briefings: [{ id: 'x', briefing_date: '2026-12-04', status: 'published', dominion_status: { ddbb_delivery: 'BLOCKED live note' } }],
    projects: [{ id: 'live', project_number: 'PROJ-LIVE', title: 'LIVE project', status: 'open', system_rac: 1 }], tasks: [], teachings: [{ title: 'LIVE teaching', status: 'published' }], peace_safety_briefs: [] } };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ed-'));
  fs.writeFileSync(path.join(tmp, 'sb.mjs'), `export function createClient(){const S=globalThis.__D;const q=t=>{S.reads.push(t);const rows=(S.DATA[t]||[]);const bad=S.fail.includes(t);const a={then:(r,j)=>Promise.resolve(bad?{data:null,error:{message:'x'}}:{data:rows,error:null}).then(r,j)};for(const k of ['select','order','limit','eq','neq','lte','gte','not','in','is','or'])a[k]=()=>a;for(const k of ['insert','update','upsert','delete'])a[k]=()=>{S.reads.push('WRITE '+t);return a};return a};return{from:q,auth:{getSession:async()=>({data:{session:{user:{id:'u'},access_token:'t'}}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}}}}}`);
  const src = path.join(repo, 'gegraptai/report-center.js'), out = path.join(tmp, 'rc.mjs');
  fs.writeFileSync(out, fs.readFileSync(src, 'utf8').replace(/from\s+'([^']+)'/g, (m, s) => s.startsWith('https://esm.sh/') ? `from '${pathToFileURL(path.join(tmp, 'sb.mjs')).href}'` : `from '${pathToFileURL(s.startsWith('/') ? path.join(repo, s.split('?')[0]) : path.join(repo, 'gegraptai', s.split('?')[0])).href}'`));
  const w = new JSDOM(fs.readFileSync(path.join(repo, 'gegraptai/index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'https://raqia.test/gegraptai/', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.scrollTo = () => {}; w.speechSynthesis = { speak() {}, cancel() {}, getVoices: () => [] };
  for (const k of Object.getOwnPropertyNames(w)) if (!(k in globalThis)) { try { globalThis[k] = w[k]; } catch { /* read-only */ } }
  Object.assign(globalThis, { window: w, document: w.document, localStorage: w.localStorage, location: w.location, MutationObserver: w.MutationObserver });
  const calls = []; globalThis.fetch = w.fetch = async u => { calls.push(String(u)); return new Response('{"verses":[]}', { headers: { 'content-type': 'application/json' } }); };
  await import(pathToFileURL(out).href);
  const $ = s => w.document.querySelector(s);
  for (let i = 0; i < 200 && !($('.ddbb-live') && !/Reading the delivery record/.test($('.ddbb-live').textContent)); i++) await new Promise(r => setTimeout(r, 20));
  const live = $('.ddbb-live'), doc = $('.wr-doc'), T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : null;
  console.log(JSON.stringify({ live: T(live), liveLines: live ? [...live.querySelectorAll('li')].map(li => [li.className, T(li)]) : [], inside: !!doc.querySelector('.ddbb-live'), above: live && live.nextElementSibling === doc, doc: T(doc), html: doc.innerHTML, calls, reads: globalThis.__D.reads }));
  setTimeout(() => process.exit(0), 20);
}
if (process.env.ED_HARNESS) { await harness(JSON.parse(process.env.ED_HARNESS)); await new Promise(() => {}); }
const render = spec => JSON.parse(execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, ED_HARNESS: JSON.stringify(spec) }, encoding: 'utf8', timeout: 60000 }).trim().split('\n').pop());

const good = s => { const W = s.b._rhemaWord; return { logos: { verses: [{ ref: s.b.logos_scripture_ref, text: `“${s.b.logos_scripture_text}”` }], all: '' }, counts: savedCounts(s.ctx),
  rhema: { verses: [{ ref: `${W.supporting_ref} (KJV)`, text: `“${W.supporting_text}”` }], titles: [W.title], all: '', parts: { Scripture: [], Exposition: W.exposition.split('\n\n'), Application: [W.application] } } }; };
test('E1: on-page check compares each field exactly: changed, missing AND extra text are all mismatches', () => {
  const s = snapshot(), m = f => { const x = structuredClone(good(s)); f(x); return checkShown(s, x).problems; };
  assert.deepEqual(savedCounts(s.ctx), { 'Open projects': 2, 'Open tasks': 3, Overdue: 1, 'RAC 1–2': 2 });
  assert.equal(checkShown(s, good(s)).state, 'match');
  assert.deepEqual(m(x => { x.logos.verses[0].text = 'Another verse'; }), ['LOGOS verse']);
  assert.deepEqual(m(x => { x.logos.verses[0].text += ' and more'; }), ['LOGOS verse'], 'saved verse plus extra words');
  assert.deepEqual(m(x => { x.logos.verses[0].ref = 'Matthew 9:37'; }), ['LOGOS reference']);
  assert.deepEqual(m(x => { x.logos.verses.push({ ref: 'John 1:1', text: 'x' }); }), ['LOGOS (1 verse saved, 2 shown)']);
  assert.deepEqual(m(x => { x.rhema.titles = ['Another title']; }), ['RHEMA title']); assert.deepEqual(m(x => { x.rhema.titles = []; }), ['RHEMA title']);
  assert.deepEqual(m(x => { x.rhema.verses[0].ref = 'Psalms 127:2'; }), ['RHEMA reference']);
  assert.deepEqual(m(x => { x.rhema.parts.Exposition.push('A conflicting paragraph.'); }), ['RHEMA exposition']); assert.deepEqual(m(x => { x.rhema.parts.Exposition.pop(); }), ['RHEMA exposition']);
  assert.deepEqual(m(x => { x.rhema.parts.Application = ['Changed.']; }), ['RHEMA application']); assert.deepEqual(m(x => { x.rhema.parts.Other = ['Stray text']; }), ['RHEMA (extra text)']);
  assert.match(checkShown(s, { ...good(s), counts: { ...savedCounts(s.ctx), 'Open tasks': 4 } }).text, /DOES NOT match.*Open tasks \(saved 3, shown 4\)/);
  assert.equal(checkShown(s, null).state, 'unavailable'); assert.equal(checkShown({}, good(s)).state, 'unavailable'); assert.equal(checkShown(s, { ...good(s), rhema: null }).state, 'unavailable');
});
test('E2: with no verified RHEMA saved, a RHEMA on the page is a mismatch (fails closed)', () => {
  const s = snapshot(), g = good(s); s.b._rhemaWord = null; const none = { verses: [], titles: [], parts: {}, all: 'Today’s RHEMA could not be verified against the King James Version, so none is shown.' };
  assert.equal(checkShown(s, { ...g, rhema: none }).state, 'match');
  assert.equal(checkShown(s, g).state, 'mismatch'); assert.equal(checkShown(s, { ...g, rhema: { ...none, titles: ['A title'] } }).state, 'mismatch'); assert.equal(checkShown(s, { ...g, rhema: { ...none, all: 'Some word' } }).state, 'mismatch');
});
test('E3 (rendered): the edition is identical on another day and with other live records; nothing live enters it', () => {
  const a = render({ now: '2026-12-30T12:00:00Z' }), c = render({ now: '2027-01-04T10:00:00Z', heartbeat: [{ label: 'LIVE heartbeat', expected_interval: '00:30:00', last_run_at: '2026-12-01T00:00:00Z', last_status: 'ok' }] });
  assert.equal(a.html, c.html, 'same bytes on both days');
  assert.ok(!/LIVE|BLOCKED live note|Scheduled 6:00 AM delivery/.test(a.doc)); assert.match(a.doc, /Saved exposition/); assert.match(a.doc, /10\s*days overdue/);
  for (const r of [a, c]) { assert.ok(!r.calls.some(u => /compose|logos|rhema/.test(u)), 'no new composition or retrieval'); assert.ok(!r.reads.some(t => /^WRITE|^projects$|^tasks$/.test(t)), r.reads.join()); }
});
test('E4 (rendered): live checks sit above the edition, outside it, with saved-run and on-page results', () => {
  const r = render({ now: '2026-12-30T12:00:00Z' });
  assert.equal(r.inside, false); assert.equal(r.above, true); assert.match(r.live, /Not part of the saved edition/);
  assert.match(r.liveLines[0].join(' '), /lv-ok .*matches the saved run/); assert.match(r.liveLines[1].join(' '), /lv-ok .*LOGOS, RHEMA \(title included\) and counts shown match/); assert.match(r.live, /Delivered today at 6:01:17 AM ET/);
});
test('E5 (rendered): at 5 AM next day, today is pending and yesterday is delivered, on separate lines', () => {
  const r = render({ now: '2026-12-31T10:00:00Z' }).liveLines.map(x => x.join(' '));
  assert.ok(r.some(x => /lv-prog .*delivery \(test\): Not due yet/.test(x))); assert.ok(r.some(x => /lv-ok .*yesterday \(test\): Delivered 2026-12-30/.test(x))); assert.ok(!r.some(x => /No run saved/.test(x)));
});
test('E6 (rendered): a changed saved run, a run without a digest and an unreadable record are each stated plainly', () => {
  assert.match(render({ now: '2026-12-30T12:00:00Z', tamper: true }).liveLines[0].join(' '), /lv-bad .*DOES NOT match the saved run/);
  assert.match(render({ now: '2026-12-30T12:00:00Z', noDigest: true }).liveLines[0].join(' '), /lv-unv .*not available for this run/);
  assert.match(render({ now: '2026-12-30T12:00:00Z', fail: ['teaching_sync_heartbeat'] }).live, /Teaching sync heartbeat: Unverified/);
});
