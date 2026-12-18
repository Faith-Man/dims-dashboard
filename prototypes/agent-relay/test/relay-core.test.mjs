import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUtterance, resolveOrder, buildPrompt, transcriptMarkdown } from '../src/relay-core.js';

test('a bare control word is a control, never a question', () => {
  for (const [said, ctl] of [['Stop.', 'stop'], ['hold on', 'hold'], ['Next!', 'next'], ['wrap it up', 'wrap'], ['Over.', 'over'], ['resume', 'resume']])
    assert.deepEqual(parseUtterance(said), { question: '', control: ctl }, said);
});
test('a question that merely contains a control word stays a question', () => {
  const p = parseUtterance('Should we stop the DDBB email next week?');
  assert.equal(p.control, undefined);
  assert.equal(p.question, 'Should we stop the DDBB email next week?');
});
test('speaking order prefixes are honoured and removed from the question', () => {
  const p = parseUtterance('ChatGPT first, where should media production live?');
  assert.deepEqual(p.order, ['chatgpt', 'claude']);
  assert.equal(p.question, 'where should media production live?');
  assert.equal(parseUtterance('only Claude what is TASK-0077').only, 'claude');
  assert.deepEqual(parseUtterance('Claude then ChatGPT, compare these').order, ['claude', 'chatgpt']);
});
test('mode prefix', () => {
  const p = parseUtterance('Discussion mode, how should we name this?');
  assert.equal(p.mode, 'discussion');
  assert.equal(p.question, 'how should we name this?');
});
test('order resolution: only his choice; nobody answers when he picks nothing', () => {
  assert.deepEqual(resolveOrder({}, ['claude', 'chatgpt']), []);
  assert.deepEqual(resolveOrder({ order: ['chatgpt', 'claude'] }, ['claude', 'chatgpt']), ['chatgpt', 'claude']);
  assert.deepEqual(resolveOrder({ only: 'chatgpt' }, ['claude', 'chatgpt']), ['chatgpt']);
  assert.deepEqual(resolveOrder({}, ['chatgpt']), []);
  assert.deepEqual(resolveOrder({ only: 'claude' }, ['chatgpt']), []);
});
test('independent mode never shows other answers; discussion mode does', () => {
  const prior = [{ agent: 'claude', text: 'Claude said X' }];
  assert.doesNotMatch(buildPrompt({ agent: 'chatgpt', question: 'Q', mode: 'independent', prior }).user, /Claude said X/);
  assert.match(buildPrompt({ agent: 'chatgpt', question: 'Q', mode: 'discussion', prior }).user, /Claude said X/);
});
test('prompt states agents cannot act and includes governed records', () => {
  const p = buildPrompt({ agent: 'claude', question: 'Q', mode: 'independent', records: [{ ref: 'DIMS-ART-0002', title: 'Architecture v2.1', source: 'Asset registry', status: 'active' }] });
  assert.match(p.system, /cannot take actions/);
  assert.match(p.system, /DIMS-ART-0002/);
});
test('transcript records mode, order, answers and controls', () => {
  const md = transcriptMarkdown({ startedAt: 'Dec 17', rounds: [{ at: 'Dec 17 8:30 PM ET', mode: 'discussion', order: ['chatgpt', 'claude'], question: 'Q?', answers: [{ agent: 'chatgpt', text: 'A', status: 'done' }, { agent: 'claude', text: '', status: 'stopped' }], controls: ['stop'] }] });
  assert.match(md, /mode: discussion · order: ChatGPT, Claude/);
  assert.match(md, /Claude \(stopped\)/);
  assert.match(md, /Controls used: stop/);
});

// TASK-0375 safeguards: speaking protocol
import { ensureOver, BRIEF as BRIEF2 } from '../src/relay-core.js';
test('every agent turn ends with exactly one "Over."', () => {
  assert.equal(ensureOver('Here is my view.'), 'Here is my view. Over.');
  assert.equal(ensureOver('Here is my view. Over.'), 'Here is my view. Over.');
  assert.equal(ensureOver('Here is my view. over'), 'Here is my view. Over.');
  assert.equal(ensureOver('Done. Over and out.'), 'Done. Over.');
  assert.equal(ensureOver('The meeting is over.'), 'The meeting is over. Over.');
  assert.equal(ensureOver(''), 'Over.');
});
test('brief tells each agent it speaks only when called and ends with "Over."', () => {
  assert.match(BRIEF2, /called on you/);
  assert.match(BRIEF2, /"Over\."/);
});
test('his own spoken "Over." is the Over control (agent text is never parsed; see worker-smoke)', () => {
  assert.equal(parseUtterance('Over.').control, 'over');
});
