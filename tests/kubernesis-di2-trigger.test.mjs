// TASK-0372: the Command Center's DI² orb presses the existing DI² companion launcher. Test only, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const html = read('kubernesis/index.html'), companion = read('di-companion.js'), worker = read('src/shamar-worker.js');
const src = html.match(/^function engage\(el\)\{.*$/m)?.[0];
const run = launcher => {
  const calls = [], status = { textContent: 'old' };
  const engage = new Function('document', '$', src + ';return engage;')({ querySelector: s => { calls.push('find ' + s); return launcher && { click: () => calls.push('click') }; } }, id => { assert.equal(id, 'di2Status'); return status; });
  engage({ focus: () => calls.push('focus') });
  return { calls, status: status.textContent };
};
test('E1: the orb focuses itself, then presses the existing launcher once', () => {
  const r = run(true); assert.deepEqual(r.calls, ['find .di-launch', 'focus', 'click']); assert.equal(r.status, '');
});
test('E2: a missing panel is announced as unavailable, never silent', () => {
  const r = run(false); assert.deepEqual(r.calls, ['find .di-launch']); assert.match(r.status, /DI² is unavailable/); assert.match(html, /id="di2Status"[^>]*role="status"/);
});
test('E3: the trigger itself sends and stores nothing', () => assert.doesNotMatch(src, /fetch|rpc|XMLHttp|sendBeacon|Storage|import\(/));
test('E4: the sample box is gone and there is no second panel', () => {
  assert.doesNotMatch(html, /Ask DI²|review copy has no live AI|CONSEQ|route\(\)/); assert.doesNotMatch(html, /class="di-(panel|launch)|<script[^>]+di-companion/);
});
test('E5: the orb is a named button and says it can read live records and write', () => {
  assert.match(html, /<button class="orb" type="button" aria-label="DI²: [^"]+" aria-haspopup="dialog" aria-describedby="di2Note" onclick="engage\(this\)">/);
  assert.match(html, /id="di2Note">[^<]*live DIMS records, on the test site too[^<]*Save buttons can write/);
});
test('E6: the launcher the orb relies on is still made by the companion and added by the Worker', () => {
  assert.match(companion, /button\.className='di-launch'/); assert.match(companion, /button\.addEventListener\('click',open\)/); assert.match(worker, /<script src="\/di-companion\.js" defer>/);
});
test('E7: the six sections are unchanged', () => assert.match(html, /tabs=\['Executive Decisions','Governance & Policy','Executive Oversight','Authorizations','Risk & Compliance','Executive Records'\]/));
test('E8: this page\'s dark form style does not hide text typed in the DI² panel', () => assert.match(html.slice(0, html.indexOf('</style>')), /\.di-panel textarea\{color:#101a35;background:#fff\}/));
test('E9: on this page only, the DI² panel starts below the 52px DOME bar', () => {
  assert.match(read('dome-global-nav.js'), /\.dome-global-bar\{position:sticky;top:0;[^}]*height:52px/);
  assert.match(html, /body \.di-panel\{top:52px;height:calc\(100vh - 52px\);height:calc\(100dvh - 52px\)\}/); assert.doesNotMatch(read('di-companion.css'), /top:52px/);
});
test('E10: test-site wording covers Oversight only and never suggests DI² cannot write', () => {
  const panel = read('kubernesis/check-in-panel.js');
  assert.doesNotMatch(html + panel, /No production writes<|no DIMS data is read here|It reads no DIMS data/);
  assert.match(panel, /Oversight and check-ins do not read or write DIMS here/); assert.match(panel, /DI² panel is separate:<\/b> after sign-in it may access live systems\. Do not use its Ask, Save, Apply corrections, Replace original or Acknowledge/);
  assert.match(html, /⚠ The DI² panel is separate: after sign-in it can read live systems, and its Save, correction and Acknowledge buttons can write/);
});
