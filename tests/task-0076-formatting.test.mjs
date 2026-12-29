import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';
const modulePath=process.argv[2]||'enterprise/google-apps-script/TeachingRichFormatting.gs';
const cx=vm.createContext({});
vm.runInContext(readFileSync(modulePath,'utf8'),cx);
const fixture={id:'TEST',title:'Format test',content_md:'# Test\n\n**[John 1:1](https://example.org/a?x=1&y=2)**\n> A quote\n\n| A | B |\n|---|---|\n| λόγος \\| ῥῆμα | [Ref](https://example.org/b) |\n\n[FOUNDATION SCRIPTURES] [Ref](https://example.org/a?x=1&y=2)\n\nLast line'};
const clone=x=>JSON.parse(JSON.stringify(x));
const plan=cx.teachingRichPlan_(fixture);
assert.deepEqual(clone(cx.teachingRichSummary_(plan)),{tables:1,cells:4,links:3,scripture:2,paragraphs:11});
const table=plan.find(x=>x.kind==='table');
assert.equal(table.rows[1][0].text,'λόγος | ῥῆμα');
assert.equal(table.rows[1][1].links[0].url,'https://example.org/b');
assert.equal(cx.teachingRichInline_('**[Ref](https://example.org/a)**').text,'Ref');
assert.equal(cx.teachingRichInline_('😀 [Ref](https://example.org/a)').links[0].start,3);
assert.throws(()=>cx.teachingRichPlan_({title:'Broken',content_md:'| A | B |\n|---|---|\n| C |'}),/Ragged table/);
function para(b){
  const elements=[];let cursor=0;
  for(const l of b.links){if(l.start>cursor)elements.push({textRun:{content:b.text.slice(cursor,l.start)}});elements.push({textRun:{content:b.text.slice(l.start,l.end),textStyle:{link:{url:l.url}}}});cursor=l.end;}
  elements.push({textRun:{content:b.text.slice(cursor)+'\n'}});
  return {paragraph:{elements,paragraphStyle:b.kind==='scripture'?cx.teachingRichRoseStyle_():{}}};
}
const doc={body:{content:plan.map(b=>b.kind==='table'?{table:{tableRows:b.rows.map(row=>({tableCells:row.map(c=>({content:[para(c)]}))}))}}:para(b))}};
const guard=cx.teachingRichGuardReverse_(doc,fixture);
assert.equal(guard.safe,true);assert.equal(guard.content_md,fixture.content_md);
const linkDamage=clone(doc);const linkP=linkDamage.body.content.find(c=>c.paragraph?.elements.some(e=>e.textRun.textStyle?.link));linkP.paragraph.elements.find(e=>e.textRun.textStyle?.link).textRun.textStyle.link.url='https://example.org/wrong';
assert.equal(cx.teachingRichGuardReverse_(linkDamage,fixture).safe,false);
const tableDamage=clone(doc);tableDamage.body.content.find(c=>c.table).table.tableRows[1].tableCells.pop();
assert.equal(cx.teachingRichGuardReverse_(tableDamage,fixture).safe,false);
const roseDamage=clone(doc);roseDamage.body.content.find(c=>c.paragraph?.paragraphStyle?.shading).paragraph.paragraphStyle.shading.backgroundColor.color.rgbColor.red=0;
assert.equal(cx.teachingRichGuardReverse_(roseDamage,fixture).safe,false);
const textDamage=clone(doc);textDamage.body.content.at(-1).paragraph.elements[0].textRun.content='Edited\n';
assert.equal(cx.teachingRichGuardReverse_(textDamage,fixture).safe,false);
if(process.argv[3]){
 const f=JSON.parse(readFileSync(process.argv[3],'utf8'));
 const p=cx.teachingRichPlan_(f);
 const source=[...f.content_md.matchAll(/\]\((https?:\/\/[^)]+)\)/g)].map(m=>m[1]);
 const rendered=p.flatMap(b=>b.kind==='table'?b.rows.flatMap(r=>r.flatMap(c=>c.links)):b.links).map(x=>x.url);
 assert.deepEqual(clone(rendered),source);
 assert.deepEqual(clone(cx.teachingRichSummary_(p)),{tables:5,cells:98,links:304,scripture:262,paragraphs:1071});
 console.log('Private full-manuscript regression: PASS',cx.teachingRichSummary_(p));
}
console.log('Synthetic table, link, Unicode, rose, and fail-closed reverse guard: PASS');
