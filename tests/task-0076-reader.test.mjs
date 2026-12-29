import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {marked}=await import(require.resolve('marked'));
const source=readFileSync(process.argv[2]||'yaratheke/live-library.js','utf8');
const css=source.split('style.textContent=\x60')[1].split('\x60;')[0];
const fixture=process.argv[3]?JSON.parse(readFileSync(process.argv[3],'utf8')):{title:'Synthetic',content_md:'> Scripture text [ref](https://example.org/1)\n\n[SCRIPTURE] [ref](https://example.org/2)\n\n| A | B |\n|---|---|\n| one | [ref](https://example.org/3) |'};
const expectedLinks=[...fixture.content_md.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(m=>m[1]);
const tags=source.slice(source.indexOf('const CALLOUT_TAGS='),source.indexOf('const style=document'));
const render=source.slice(source.indexOf('function titleKey('),source.indexOf('async function loadGoverned('));
const escape=source.split('\n').find(l=>l.startsWith('const esc='));
const html=new Function('marked','DOMPurify',escape+'\n'+tags+'\n'+render+'\nreturn renderContent;')(marked,{sanitize:s=>s})(fixture);
// Existing DOMPurify runtime is intentionally unchanged. This offline test
// validates the exact Reader Markdown transform and CSS, not DOMPurify/browser.
const hrefs=[...html.matchAll(/<a\s+href="([^"]+)"/g)].map(m=>m[1].replace(/&amp;/g,'&'));
assert.deepEqual(hrefs,expectedLinks);
assert.equal((html.match(/<table>/g)||[]).length,process.argv[3]?5:1);
assert.ok(html.includes('<blockquote>'));
assert.ok(/\.governed-content blockquote\{[^}]*border-left:5px solid #C74778;background:#FFF1F6;color:#55152D/.test(css));
assert.ok(/\.special-scripture\{[^}]*background:#FFF1F6;border-left:6px solid #C74778;color:#55152D/.test(css));
assert.ok(css.includes('.governed-content blockquote a,.special-scripture a{color:#7B1646;text-decoration:underline}'));
assert.ok(css.split('/* Reader formatting')[1].split('/* Document and Listen')[0].includes('background:#FFF1F6'));
assert.ok(source.includes('print-color-adjust:exact'));
if(!process.argv[3])assert.ok(html.includes('class="special special-scripture"'));
console.log('Reader Markdown transform and export CSS: PASS; tables='+((html.match(/<table>/g)||[]).length)+' links='+hrefs.length+' blockquotes='+((html.match(/<blockquote>/g)||[]).length));
