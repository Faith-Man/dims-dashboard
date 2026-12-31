// TASK-0011 revisions (3N1 msgs 44/45, 2026-12-30): evidence-driven delivery status, DST, bounded retry, controls.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deliveryStatus, nyNow } from '../gegraptai/ddbb-delivery-status.js';
import { nyParts, isRunHour, RUN_ATTEMPTS } from '../src/ddbb-scheduled.js';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const run = (date, iso, id = `DDBB-${date.replace(/-/g, '')}-060000`) => ({ run_id: id, run_date: date, generated_at: iso });

test('D1: delivered today -> ok, with the saved time in Eastern Time', () => {
  const s = deliveryStatus(run('2026-12-30', '2026-12-30T11:01:17Z'), new Date('2026-12-30T12:00:00Z'));
  assert.equal(s.state, 'delivered'); assert.equal(s.kind, 'ok'); assert.match(s.text, /6:01:17 AM ET/); assert.match(s.text, /DDBB-20261230-060000/);
});
test('D2: before 6:30 AM today is pending, and yesterday is reported separately as delivered', () => {
  const s = deliveryStatus(run('2026-12-29', '2026-12-29T11:01:17Z'), new Date('2026-12-30T11:20:00Z')); // 6:20 AM ET
  assert.equal(s.state, 'pending'); assert.equal(s.kind, 'prog'); assert.match(s.text, /Due now/); assert.ok(!/2026-12-29/.test(s.text), 'yesterday is not mixed into today’s line');
  assert.equal(s.previous.state, 'delivered'); assert.equal(s.previous.date, '2026-12-29'); assert.match(s.previous.text, /6:01:17 AM ET/);
  assert.match(deliveryStatus(run('2026-12-29', '2026-12-29T11:01:17Z'), new Date('2026-12-30T10:20:00Z')).text, /Not due yet/); // 5:20 AM ET
});
test('D3: no run for today by 6:30 AM ET -> missed (alert), to the minute', () => {
  const s = deliveryStatus(run('2026-12-29', '2026-12-29T11:01:17Z'), new Date('2026-12-30T11:30:00Z')); // 6:30 AM ET
  assert.equal(s.state, 'missed'); assert.equal(s.kind, 'bad'); assert.match(s.text, /last delivered 2026-12-29/); assert.equal(s.previous, null);
  assert.equal(deliveryStatus(run('2026-12-29', '2026-12-29T11:01:17Z'), new Date('2026-12-30T11:29:59Z')).state, 'pending');
});
test('D4: before 6:30 a missed yesterday is reported as yesterday’s, and today is still only pending', () => {
  for (const last of [run('2026-12-27', '2026-12-27T11:01:00Z'), null]) {
    const s = deliveryStatus(last, new Date('2026-12-30T10:00:00Z')); // 5:00 AM ET
    assert.equal(s.state, 'pending'); assert.ok(!/missed|No run saved for today/i.test(s.text));
    assert.equal(s.previous.state, 'missed'); assert.equal(s.previous.kind, 'bad'); assert.match(s.previous.text, /No run saved for 2026-12-29/);
  }
});
test('D5: unreadable record -> unverified (never the old Dec 4 note); no run ever -> missed', () => {
  const u = deliveryStatus(undefined, new Date('2026-12-30T12:00:00Z'));
  assert.equal(u.state, 'unknown'); assert.equal(u.kind, 'unv'); assert.ok(!/Dec 4|blocked/i.test(u.text));
  assert.equal(deliveryStatus(null, new Date('2026-12-30T12:00:00Z')).state, 'missed');
});
test('D6: DST — every day of 2027 exactly one of the two timer firings (10:00 and 11:00 UTC) is 6 AM in New York, on that date', () => {
  const start = Date.UTC(2026, 11, 29), end = Date.UTC(2027, 11, 31);
  for (let t = start; t <= end; t += 864e5) {
    const day = new Date(t).toISOString().slice(0, 10);
    const a = nyParts(new Date(`${day}T10:00:00Z`)), b = nyParts(new Date(`${day}T11:00:00Z`));
    const hits = [a, b].filter(isRunHour);
    assert.equal(hits.length, 1, `${day}: ${a.hour}/${b.hour}`);
    assert.equal(hits[0].date, day, day);
  }
});
test('D7: DST change days — spring forward Mar 14 2027 runs at 10:00 UTC, fall back Nov 7 2027 at 11:00 UTC', () => {
  assert.equal(nyParts(new Date('2027-03-13T11:00:00Z')).hour, 6, 'Mar 13 (EST)');
  assert.equal(nyParts(new Date('2027-03-14T10:00:00Z')).hour, 6, 'Mar 14 (EDT)');
  assert.equal(nyParts(new Date('2027-03-14T11:00:00Z')).hour, 7);
  assert.equal(nyParts(new Date('2027-11-06T10:00:00Z')).hour, 6, 'Nov 6 (EDT)');
  assert.equal(nyParts(new Date('2027-11-07T10:00:00Z')).hour, 5, 'Nov 7 (EST)');
  assert.equal(nyParts(new Date('2027-11-07T11:00:00Z')).hour, 6);
  assert.equal(nyNow(new Date('2027-03-14T10:30:00Z')).minute, 30);
});
test('D8: stale "awaits approval" wording is gone from the test trigger; every outcome is logged', () => {
  const src = read('src/ddbb-scheduled.js');
  assert.equal(RUN_ATTEMPTS, 2);
  for (const ev of ['ddbb_scheduled_attempt_failed', 'ddbb_scheduled_failed', 'ddbb_scheduled_duplicate', 'ddbb_scheduled_conflict_unconfirmed']) assert.ok(src.includes(ev), ev);
  assert.ok(!/await the King’s approval\)/.test(src));
});

// ---- Behavior of the 6:00 AM run (3N1 msg 82, item 2): the real handler, a stubbed database, no network.
async function sixAM(t, { preflight, insert, force = false }) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T11:00:05Z') }); // 6:00:05 AM ET
  const log = [], reads = [], inserts = [], realFetch = globalThis.fetch, realLog = console.log;
  console.log = s => { try { log.push(JSON.parse(s)); } catch { /* not ours */ } };
  const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (u, init = {}) => {
    const url = String(u);
    if (url.includes('ddbb_scheduler_config')) return J([{ token: 'T' }]);
    if (url.includes('ddbb_test_runs')) {
      if (init.method === 'POST') { const row = JSON.parse(init.body); inserts.push(row); return insert(inserts.length, row, J); }
      reads.push(url); return preflight(reads.length, url, J);
    }
    return J([]); // teachings, projects, tasks, watch: empty is a valid snapshot
  };
  const inner = { fetch: async () => J({ error: 'stub' }, 503) };
  try {
    const { handleScheduledDDBB } = await import('../src/ddbb-scheduled.js');
    const res = await handleScheduledDDBB(new Request('https://t.test/api/gegraptai/ddbb-scheduled', { method: 'POST', headers: { 'x-ddbb-token': 'T' }, body: JSON.stringify({ force }) }), { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'k' }, inner);
    return { status: res.status, body: await res.json(), reads, inserts, events: log.map(x => x.event) };
  } finally { globalThis.fetch = realFetch; console.log = realLog; }
}
const saved = (date = '2026-12-31', trigger = 'scheduled-6am') => [{ run_id: 'DDBB-20261231-060001', run_date: date, trigger }];
const okInsert = (n, row, J) => J([row], 201);
test('D15: a failed "already saved?" read is retried, and the day is still delivered', async t => {
  const r = await sixAM(t, { preflight: (n, u, J) => n === 1 ? J({ message: 'down' }, 503) : J([]), insert: okInsert });
  assert.equal(r.status, 200); assert.equal(r.body.ok, true); assert.equal(r.body.attempt, 2); assert.equal(r.inserts.length, 1); assert.equal(r.inserts[0].run_date, '2026-12-31');
  assert.deepEqual(r.events, ['ddbb_scheduled_attempt_failed', 'ddbb_scheduled_run']);
});
test('D16: reads that keep failing stop after the bounded attempts and report failure, saving nothing', async t => {
  const r = await sixAM(t, { preflight: (n, u, J) => J({}, 503), insert: okInsert });
  assert.equal(r.status, 500); assert.equal(r.body.ok, false); assert.equal(r.inserts.length, 0); assert.equal(r.reads.length, RUN_ATTEMPTS); assert.equal(r.events.at(-1), 'ddbb_scheduled_failed');
});
test('D17: a run already saved for today is not built or saved again', async t => {
  const r = await sixAM(t, { preflight: (n, u, J) => J(saved()), insert: okInsert });
  assert.equal(r.body.skipped, true); assert.equal(r.body.run_id, 'DDBB-20261231-060001'); assert.equal(r.inserts.length, 0);
  assert.match(r.reads[0], /run_date=eq\.2026-12-31&trigger=eq\.scheduled-6am/);
});
test('D18: a real duplicate (409 and today’s exact row reads back) counts as done, with no second try', async t => {
  const r = await sixAM(t, { preflight: (n, u, J) => J(n === 1 ? [] : saved()), insert: (n, row, J) => J({ code: '23505' }, 409) });
  assert.equal(r.status, 200); assert.equal(r.body.skipped, true); assert.match(r.body.reason, /confirmed/); assert.equal(r.body.run_id, 'DDBB-20261231-060001'); assert.equal(r.inserts.length, 1);
  assert.deepEqual(r.events, ['ddbb_scheduled_duplicate']);
});
test('D19: a false conflict (409 but no such row) is not treated as done: it retries and saves', async t => {
  const r = await sixAM(t, { preflight: (n, u, J) => J([]), insert: (n, row, J) => n === 1 ? J({ code: '23505' }, 409) : J([row], 201) });
  assert.equal(r.status, 200); assert.equal(r.body.ok, true); assert.equal(r.inserts.length, 2); assert.ok(r.events.includes('ddbb_scheduled_conflict_unconfirmed'));
});
test('D20: a row for another date or trigger does not confirm a duplicate; the run ends as a reported failure', async t => {
  for (const other of [saved('2026-12-30'), saved('2026-12-31', 'manual-test')]) {
    const r = await sixAM(t, { preflight: (n, u, J) => J(other), insert: (n, row, J) => J({}, 409) });
    assert.equal(r.status, 500); assert.match(r.body.detail, /no scheduled-6am row exists for 2026-12-31/); t.mock.timers.reset();
  }
});
test('D21: a 409 whose confirming read fails is not treated as done', async t => {
  const r = await sixAM(t, { preflight: (n, u, J) => n % 2 ? J([]) : J({}, 500), insert: (n, row, J) => J({}, 409) });
  assert.equal(r.status, 500); assert.match(r.body.detail, /could not be read/); assert.equal(r.inserts.length, RUN_ATTEMPTS);
});
test('D9: the page alert and status follow the evidence; the old recorded note is superseded, not hidden blindly', () => {
  const src = read('gegraptai/report-center.js');
  assert.match(src, /ctx\.delivery = deliveryStatus\(last\)/);
  assert.match(src, /if \(ctx\.delivery && \/ddbb\.\?delivery\/i\.test\(k\)\) continue;/);
  assert.match(src, /if \(ctx\.delivery\.state === 'missed'\) add\(\{ id: 'DDBB-DELIVERY'/);
  assert.match(src, /previous\.state === 'missed'\) add\(\{ id: 'DDBB-DELIVERY-PREV'/, 'yesterday has its own alert');
  assert.match(src, /else if \(ALERT_POLICY\.ddbbDelivery && rec &&/, 'production keeps the recorded check');
  assert.ok(!/<strong>not active<\/strong> \(awaiting the Founder’s decision on where it runs\)/.test(src));
});
test('D10: Listen has labelled Stop plus a separate Pause/Resume; Design Review is a collapsed dropdown', () => {
  const src = read('gegraptai/report-center.js');
  assert.match(src, /dataset\.act = 'listenpause'/); assert.match(src, /'Pause reading aloud'/); assert.match(src, /'Resume reading aloud'/);
  assert.match(src, /'Stop reading aloud'/); assert.match(src, /synth\.pause\(\)/); assert.match(src, /synth\.resume\(\)/);
  const pres = read('gegraptai/ddbb-present.js');
  assert.match(pres, /el\('details', 'dp-review no-print'\)/); assert.ok(!/<details[^>]*\bopen\b/.test(pres), 'closed by default');
  assert.match(read('gegraptai/ddbb-present.css'), /\.dp \.dp-review button\{min-height:44px;/);
});
test('D11: proposed per-date uniqueness SQL is a proposal only, additive, with rollback', () => {
  const sql = read('supabase/proposed/TASK-0011_ddbb_one_scheduled_run_per_day.sql');
  assert.match(sql, /PROPOSED, NOT APPLIED/); assert.match(sql, /create unique index if not exists ddbb_test_runs_one_scheduled_per_day/);
  assert.match(sql, /where trigger = 'scheduled-6am'/); assert.match(sql, /Rollback: drop index if exists/);
  assert.ok(!/\b(delete|update|truncate|alter table)\b/i.test(sql.replace(/--.*$/gm, '')));
});

test('D12: Listen, Pause/Resume and the length buttons are at least 44px tall on phones', () => {
  const css = read('gegraptai/ddbb-present.css');
  for (const r of [/\.dp \.wr-mode\{min-height:44px;/, /\.dp \.dp-segbtn\{min-height:44px;/, /\.dp \.dp-tools \.wr-listen\{min-height:44px;/, /\.dp \.dp-tools \.wr-listen\{width:44px;/]) assert.match(css, r);
  assert.ok(!/min-height:(3\d|40)px/.test(css.match(/\.dp \.(wr-mode|dp-segbtn|dp-tools \.wr-listen)\{[^}]*\}/g).join('')));
  assert.match(read('gegraptai/index.html'), /\.wr-mode\{[^}]*min-height:44px\}/);
});

import { canonical, runDigest, checkRun } from '../assets/ddbb-integrity.js';
test('D13: integrity digest ignores key order (jsonb reorders keys) but catches any change', async () => {
  const b = { logos_scripture_ref: 'Matthew 9:37-38 (KJV)', title: 'A Plentiful Harvest Requires Labourers', n: [1, 2.5, { z: 1, a: 2 }] };
  const ctx = { tasks: [{ id: 't1', title: 'x' }], projects: [] };
  const reordered = { n: [1, 2.5, { a: 2, z: 1 }], title: b.title, logos_scripture_ref: b.logos_scripture_ref };
  assert.equal(canonical(b), canonical(reordered));
  const d = await runDigest(b, ctx);
  assert.match(d, /^[0-9a-f]{64}$/);
  assert.equal((await checkRun({ b: reordered, ctx: { projects: [], tasks: [{ title: 'x', id: 't1' }] }, digest: d })).state, 'match');
  assert.equal((await checkRun({ b: { ...b, title: 'Changed' }, ctx, digest: d })).state, 'mismatch');
  assert.equal((await checkRun({ b, ctx })).state, 'none', 'runs saved before digests existed say so');
  assert.equal((await checkRun(null)).state, 'error');
});
test('D14: the server saves the digest; the page checks it on the data as loaded, before rendering', () => {
  assert.match(read('src/ddbb-scheduled.js'), /digest: await runDigest\(b, ctx\)/);
  const rc = read('gegraptai/report-center.js');
  assert.match(rc, /integrity: await checkRun\(r\.meta\)/);
  assert.match(rc, /held\.integrity\.state === 'mismatch'/);
  assert.ok(!/discerns and owns it|awaits your discernment/.test(rc), 'stale draft/own wording is gone from the footer and Listen');
});
