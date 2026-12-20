// A1 v1.2 B5 / v1.3 A1.3-A — history is never changed by A1 (automated part of T-H1–T-H3).
// The SHA-256 before/after comparison itself runs as read-only SQL (evidence in the A1 report);
// this file checks that the code cannot change history and that the recorded labels are exact.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('T-H2 (code): stored owned words are labeled exactly and rendered from stored text only', () => {
  const app = read('rhema/rhema-app.js'), rc = read('gegraptai/report-center.js');
  assert.ok(app.includes("' · owned under the Dec 5, 2026 practice.'") && app.includes('Recorded ${esc(longDate(e.date))}'));
  assert.ok(rc.includes("' · owned under the Dec 5, 2026 practice.'"));
  const owned = JSON.parse(fs.readFileSync(new URL('./fixtures/rhema/owned-history.json', import.meta.url), 'utf8')).rows;
  assert.deepEqual(owned.map(r => r.briefing_date), ['2026-12-07', '2026-12-08']);
  for (const r of owned) { assert.equal(r.status, 'owned'); assert.ok(r.rhema_revelation.length > 0); }
});
test('T-H1 / T-H3 (code): no A1 file contains SQL or REST that could alter history', () => {
  for (const f of ['rhema/rhema-app.js', 'rhema/index.html', 'assets/rhema-validate.js', 'assets/dome-write-guard.js']) {
    const s = read(f);
    assert.ok(!/\.(insert|update|upsert|delete|rpc)\(\s*\{|\bINSERT\b|\bUPDATE\s+\w+\s+SET\b|\bDELETE\s+FROM\b/i.test(s), f);
  }
});
