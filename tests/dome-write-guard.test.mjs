// A1 v1.2 B10 / v1.3 C6–C7 — no shared writes on RAQIA (T-W1–T-W3, T-WC2, T-SC5).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SHARED_WRITES_ENABLED, guardedWrite } from '../assets/dome-write-guard.js';
const read = p => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const WRITE = /\.(insert|update|upsert|delete|rpc)\(/;

test('T-W1: SHARED_WRITES_ENABLED is false and guardedWrite never calls through', async () => {
  assert.equal(SHARED_WRITES_ENABLED, false);
  let n = 0; const r = await guardedWrite(() => { n++; return 1; });
  assert.deepEqual(r, { skipped: true }); assert.equal(n, 0);
});
test('T-W2 / T-WC2: every database write in the briefing page is guarded (exactly 2); RHEMA files have none; Own is gone', () => {
  const rc = read('gegraptai/report-center.js').split('\n').filter(l => /sb\.from\(/.test(l) && WRITE.test(l));
  assert.equal(rc.length, 2, rc.join('\n'));
  for (const l of rc) assert.ok(l.includes('guardedWrite('), l);
  for (const f of ['rhema/rhema-app.js', 'rhema/index.html', 'assets/rhema-validate.js']) assert.ok(!read(f).split('\n').some(l => /sb\.from\(/.test(l) && WRITE.test(l)), f);
  assert.ok(!/function ownRhema/.test(read('gegraptai/report-center.js')));
});
test('T-W3: Worker endpoints called by Generate make no REST writes', () => {
  const src = read('src/shamar-worker.js');
  for (const fn of ['handleLogos', 'handleKjvBatch', 'handleCompose', 'handleRhemaDraft', 'kjvFromTable']) {
    const a = src.indexOf(`async function ${fn}(`); assert.ok(a >= 0, fn);
    const body = src.slice(a, src.indexOf('\n}\n', a));
    assert.ok(!/method:\s*['"](POST|PATCH|PUT|DELETE)['"][^\n]*rest\/v1|rest\/v1[^\n]*method:\s*['"](POST|PATCH|PUT|DELETE)['"]|\/rpc\//.test(body), fn);
  }
});
test('T-SC5: no Worker code path touches ddbb_runs or ddbb_briefings (no scheduled delivery)', () => {
  for (const f of fs.readdirSync(new URL('../src/', import.meta.url))) assert.ok(!/ddbb_runs|ddbb_briefings/.test(read(`src/${f}`)), f);
  assert.ok(/there is no scheduled delivery/.test(read('gegraptai/report-center.js')));
});
