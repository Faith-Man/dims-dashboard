import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../yaratheke/live-library.js', import.meta.url), 'utf8');
const start = source.indexOf('const SPEECH_BOOKS =');
const end = source.indexOf('function fillVoices()', start);
assert.ok(start >= 0 && end > start, 'Reader narration source is present');
const speak = vm.runInNewContext(source.slice(start, end) + '\nspeechText;');
const spoken = content_md => speak({content_md});

test('New Year citations read naturally with no spoken dash or translation label', () => {
  assert.equal(spoken('**— Romans 8:18–19 (KJV)**'), 'Romans chapter 8, verses 18 and 19');
  assert.equal(spoken('**— Matthew 19:26 (KJV)**'), 'Matthew chapter 19, verse 26');
});
test('supports common reference forms, numbered books, and Scripture links', () => {
  assert.equal(spoken('Genesis 1:26-28 (KJV)'), 'Genesis chapter 1, verses 26 through 28');
  assert.equal(spoken('John 3:16–4:2'), 'John chapter 3, verse 16 through chapter 4, verse 2');
  assert.equal(spoken('1 John 5:8 KJV'), 'First John chapter 5, verse 8');
  assert.equal(spoken('[Psalm 90:12](https://www.biblegateway.com/passage/?search=Psalm%2090%3A12&version=KJV)'), 'Psalm chapter 90, verse 12');
});
test('preserves ordinary words, prose references to KJV, and original manuscript', () => {
  const t={title:'Family',content_md:'The KJV is our translation.\n\n**— Matthew 19:26 (KJV)**\n\nKeep moving forward.'};
  const before=JSON.stringify(t);
  const actual=speak(t);
  assert.match(actual,/The KJV is our translation\./);
  assert.match(actual,/Matthew chapter 19, verse 26/);
  assert.doesNotMatch(actual,/\(KJV\)|—/);
  assert.equal(JSON.stringify(t),before);
  assert.equal(spoken('God-given purpose — keep moving.'),'God-given purpose, keep moving.');
  assert.equal(spoken('Meeting 8:18'),'Meeting 8:18');
});
