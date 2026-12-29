/**
 * TASK-0076 / TASK-0181 — isolated rich-format renderer candidate.
 * No automatic trigger, production write, or registry access. The caller must
 * use a disposable TEST document until the actual reverse-sync implementation
 * and numeric rose palette are verified. Never replace a live Apps Script file.
 */
var TEACHING_RICH_ROSE = { background: '#FFF1F6', accent: '#C74778', text: '#55152D' };
var TEACHING_RICH_LEGACY_QUOTE = '#9C7A2E';
// Retain the archived v3.1 non-Scripture callout palette unchanged.
var TEACHING_RICH_OTHER_BOXES = {
  principle:{background:'#0D1F78',accent:'#D6B75D',text:'#FFFFFF',label:'#D6B75D'},
  wordstudy:{background:'#F3F0FB',accent:'#7355A6',text:'#2A1F4D',label:'#5B3F9A'},
  application:{background:'#EFFAF2',accent:'#2F7D46',text:'#173D23',label:'#2F7D46'},
  warning:{background:'#FFF2F0',accent:'#A64235',text:'#4D1A14',label:'#A64235'},
  declaration:{background:'#EEF3FF',accent:'#14258F',text:'#0C1A5C',label:'#14258F'}
};
function teachingRichOtherBox_(tag){
  if(/WORD STUDY/i.test(tag))return 'wordstudy';
  if(/PRINCIPLE|REVELATION/i.test(tag))return 'principle';
  if(/WARNING/i.test(tag))return 'warning';
  if(/DECLARATION|PRAYER/i.test(tag))return 'declaration';
  return 'application';
}

function teachingRichInline_(raw) {
  var s = String(raw), out = '', spans = [], links = [], styles = {bold: false, italic: false};
  function append(value) {
    if (!value) return;
    var start = out.length;
    out += value;
    if (styles.bold || styles.italic) spans.push({start: start, end: out.length, bold: styles.bold, italic: styles.italic});
  }
  // Only paired emphasis is removed; escaped punctuation is kept literally.
  for (var i = 0; i < s.length;) {
    if (s[i] === '\\' && i + 1 < s.length && /[\\|*\[\]_`]/.test(s[i+1])) { append(s[i+1]); i+=2; continue; }
    if (s[i] === '[') {
      var m = s.slice(i).match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+(?:\([^\s)]*\)[^\s)]*)?)\)/i);
      if (m) {
        var a = out.length, parsed = teachingRichInline_(m[1]);
        append(parsed.text);
        parsed.spans.forEach(function(c){spans.push({start:a+c.start,end:a+c.end,bold:c.bold,italic:c.italic});});
        links.push({start:a,end:out.length,url:m[2]});i+=m[0].length;continue;
      }
    }
    var marker = s.slice(i,i+2) === '**' ? '**' : s[i] === '*' ? '*' : null;
    if (marker) {
      var k = marker === '**' ? 'bold' : 'italic';
      if (styles[k] || s.indexOf(marker,i+marker.length) !== -1) { styles[k] = !styles[k]; i+=marker.length;continue; }
    }
    append(s[i++]);
  }
  // Coalesce adjacent style runs; keep exact UTF-16 offsets (Docs API).
  var merged=[];
  spans.forEach(function(r){var p=merged[merged.length-1];if(p&&p.end===r.start&&p.bold===r.bold&&p.italic===r.italic)p.end=r.end;else merged.push(r);});
  return {text:out,links:links,spans:merged};
}

function teachingRichTableCells_(line) {
  var s=String(line).trim(), cells=[], cell='', escaped=false;
  if (s[0] !== '|' || s[s.length-1] !== '|') return null;
  s=s.slice(1,-1);
  for(var i=0;i<s.length;i++){
    var c=s[i];
    if(escaped){cell+='\\'+c;escaped=false;}
    else if(c==='\\'){escaped=true;}
    else if(c==='|'){cells.push(cell.trim());cell='';}
    else cell+=c;
  }
  if(escaped)cell+='\\';
  cells.push(cell.trim());return cells;
}

function teachingRichPlan_(teaching) {
  var blocks=[], lines=String(teaching.content_md||'').replace(/\r\n?/g,'\n').replace(/<!--[\s\S]*?-->/g,'').split('\n');
  function paragraph(kind,raw,extra){var p=teachingRichInline_(raw);p.kind=kind;Object.keys(extra||{}).forEach(function(k){p[k]=extra[k];});blocks.push(p);}
  paragraph('title',teaching.title||'Dominion1st Teaching');
  paragraph('meta',[teaching.series?'Series: '+teaching.series:null,teaching.category?'Category: '+teaching.category:null,teaching.id?'Artifact: '+teaching.id:null].filter(Boolean).join('  •  '));
  if(teaching.summary)paragraph('summary',teaching.summary);
  for(var i=0;i<lines.length;i++){
    var raw=lines[i].trim(), header=teachingRichTableCells_(raw), sep=i+1<lines.length?teachingRichTableCells_(lines[i+1]):null;
    if(header&&sep&&sep.length===header.length&&sep.every(function(x){return /^:?-{3,}:?$/.test(x);})){
      var rows=[header.map(teachingRichInline_)];i++;
      while(i+1<lines.length){var cells=teachingRichTableCells_(lines[i+1]);if(!cells)break;
        if(cells.length!==header.length)throw new Error('Ragged table at line '+(i+2)+'; hold rather than lose cells');
        rows.push(cells.map(teachingRichInline_));i++;}
      blocks.push({kind:'table',rows:rows});continue;
    }
    var h=raw.match(/^(#{1,6})\s+(.+)$/);if(h){paragraph('heading',h[2],{level:h[1].length});continue;}
    if(/^>\s*/.test(raw)){paragraph('scripture',raw.replace(/^>\s*/,''),{quote:true});continue;}
    if(/^[-*]\s+/.test(raw)){paragraph('list',raw.replace(/^[-*]\s+/,''));continue;}
    var tag=raw.match(/^\[(SCRIPTURE|FOUNDATION SCRIPTURES?)\]\s*/i);
    if(tag){paragraph('scripture',raw,{quote:false});continue;}
    var other=raw.match(/^\[(DOMINION PRINCIPLE|KEY REVELATION|WORD STUDY|DOMINION APPLICATION|KINGDOM APPLICATION|APPLICATION|REFLECTION|WARNING|DECLARATION|PRAYER|KINGDOM ASSIGNMENT)\]/i);
    if(other){paragraph('callout',raw,{box:teachingRichOtherBox_(other[1]),labelLen:other[0].length});continue;}
    paragraph(raw?'body':'blank',raw);
  }
  return blocks;
}

function teachingRichRgb_(hex){return {red:parseInt(hex.slice(1,3),16)/255,green:parseInt(hex.slice(3,5),16)/255,blue:parseInt(hex.slice(5,7),16)/255};}
function teachingRichColor_(hex){return {color:{rgbColor:teachingRichRgb_(hex)}};}
function teachingRichPt_(n){return {magnitude:n,unit:'PT'};}
function teachingRichRoseStyle_(){return teachingRichBoxStyle_(TEACHING_RICH_ROSE);}
function teachingRichBoxStyle_(palette){
  return {shading:{backgroundColor:teachingRichColor_(palette.background)},borderLeft:{color:teachingRichColor_(palette.accent),width:teachingRichPt_(5),padding:teachingRichPt_(9),dashStyle:'SOLID'},indentStart:teachingRichPt_(14),indentEnd:teachingRichPt_(14),indentFirstLine:teachingRichPt_(14)};
}
function teachingRichPlainText_(p){return (p.elements||[]).map(function(e){return e.textRun?e.textRun.content:'';}).join('').replace(/\n$/,'');}
function teachingRichParagraphLinks_(p){
  var pos=0,result=[];
  (p.elements||[]).forEach(function(e){if(!e.textRun)return;var r=e.textRun, url=r.textStyle&&r.textStyle.link&&r.textStyle.link.url, len=r.content.length;
    if(url){var last=result[result.length-1];if(last&&last.url===url&&last.end===pos)last.end+=len;else result.push({start:pos,end:pos+len,url:url});}pos+=len;});
  return result;
}
function teachingRichExpectedLinks_(links){var merged=[];links.forEach(function(l){var p=merged[merged.length-1];if(p&&p.url===l.url&&p.end===l.start)p.end=l.end;else merged.push({start:l.start,end:l.end,url:l.url});});return merged;}
function teachingRichRequestRange_(a,b){return {startIndex:a,endIndex:b};}
function teachingRichTextRequests_(p, block, header) {
  var req=[], start=p.startIndex, end=start+block.text.length;
  if(end<=start)return req;
  function style(a,b,style,fields){req.push({updateTextStyle:{range:teachingRichRequestRange_(a,b),textStyle:style,fields:fields}});}
  // Preserve old quote fingerprint until reverse sync supports semantic shading.
  var color=block.kind==='scripture'?(block.quote?TEACHING_RICH_LEGACY_QUOTE:TEACHING_RICH_ROSE.text):block.kind==='callout'?TEACHING_RICH_OTHER_BOXES[block.box].text:block.kind==='title'||block.kind==='heading'?'#14258F':'#1A1A1A';
  style(start,end,{bold:!!header||block.kind==='title'||block.kind==='heading',italic:!!block.quote,underline:false,foregroundColor:teachingRichColor_(color)},'bold,italic,underline,foregroundColor');
  block.spans.forEach(function(s){var st={}, fields=[];if(s.bold){st.bold=true;fields.push('bold');}if(s.italic){st.italic=true;fields.push('italic');}if(fields.length)style(start+s.start,start+s.end,st,fields.join(','));});
  if(block.kind==='callout')style(start,start+block.labelLen,{bold:true,foregroundColor:teachingRichColor_(TEACHING_RICH_OTHER_BOXES[block.box].label)},'bold,foregroundColor');
  block.links.forEach(function(l){style(start+l.start,start+l.end,{link:{url:l.url}},'link');});
  return req;
}
function teachingRichSummary_(plan){
  var o={tables:0,cells:0,links:0,scripture:0,paragraphs:0};
  plan.forEach(function(b){if(b.kind==='table'){o.tables++;b.rows.forEach(function(r){r.forEach(function(c){o.cells++;o.links+=c.links.length;});});}else{o.paragraphs++;o.links+=b.links.length;if(b.kind==='scripture')o.scripture++;}});return o;
}
// Build requests for an empty test document. Insert all ordinary paragraphs
// with marker paragraphs for tables, then insert native tables bottom-up.
// A marker is removed only after its table has been populated and verified.
function teachingRichSeed_(plan){
  var markers=[], lines=plan.map(function(b,i){if(b.kind==='table'){var m='⟦TASK0076-TABLE-'+i+'⟧';markers.push({index:i,text:m});return m;}return b.text;});
  return {lines:lines,markers:markers,requests:[{insertText:{location:{index:1},text:lines.join('\n')}}]};
}
function teachingRichTableInsertRequests_(doc,plan){
  var req=[];
  (doc.body.content||[]).forEach(function(c){if(!c.paragraph)return;var m=teachingRichPlainText_(c.paragraph).match(/^⟦TASK0076-TABLE-(\d+)⟧$/);if(!m)return;
    var b=plan[+m[1]];if(!b||b.kind!=='table')throw new Error('Unexpected table marker');
    req.push({insertTable:{rows:b.rows.length,columns:b.rows[0].length,location:{index:c.startIndex}}});
  });
  if(req.length!==teachingRichSummary_(plan).tables)throw new Error('Table marker count mismatch');
  return req.reverse();
}
function teachingRichFillTableRequests_(doc,plan){
  var actual=(doc.body.content||[]).filter(function(c){return c.table;}), expected=plan.filter(function(b){return b.kind==='table';}), req=[];
  if(actual.length!==expected.length)throw new Error('Native table count mismatch');
  actual.forEach(function(c,i){var rows=c.table.tableRows, source=expected[i].rows;
    if(rows.length!==source.length)throw new Error('Native table row mismatch');
    rows.forEach(function(r,j){if(r.tableCells.length!==source[j].length)throw new Error('Native table column mismatch');
      r.tableCells.forEach(function(cell,k){var p=cell.content[0],txt=source[j][k].text;if(txt)req.push({insertText:{location:{index:p.startIndex},text:txt}});});});});
  return req.sort(function(a,b){return b.insertText.location.index-a.insertText.location.index;});
}
// Match by ordered content and native structures, ignoring only structural empty
// paragraphs inserted by Google Docs around tables. Marker removal is separate.
function teachingRichMatch_(doc,plan,withMarkers){
  var actual=(doc.body.content||[]).filter(function(c){return c.paragraph||c.table;}), ai=0, pairs=[];
  plan.forEach(function(b,i){
    if(b.kind==='table'){
      while(actual[ai]&&actual[ai].paragraph&&teachingRichPlainText_(actual[ai].paragraph)==='')ai++;
      var c=actual[ai++];if(!c||!c.table)throw new Error('Missing native table at block '+i);
      pairs.push({block:b,node:c});
      if(withMarkers){while(actual[ai]&&actual[ai].paragraph&&teachingRichPlainText_(actual[ai].paragraph)==='')ai++;
        var marker=actual[ai++];if(!marker||!marker.paragraph||teachingRichPlainText_(marker.paragraph)!=='⟦TASK0076-TABLE-'+i+'⟧')throw new Error('Marker mismatch at block '+i);
        pairs.push({marker:marker});}
    }else{
      var c=actual[ai];while(c&&c.paragraph&&teachingRichPlainText_(c.paragraph)===''&&b.text!==''){ai++;c=actual[ai];}
      if(!c||!c.paragraph||teachingRichPlainText_(c.paragraph)!==b.text)throw new Error('Paragraph mismatch at block '+i);
      ai++;pairs.push({block:b,node:c});
    }
  });
  while(actual[ai]&&actual[ai].paragraph&&teachingRichPlainText_(actual[ai].paragraph)==='')ai++;
  if(ai!==actual.length)throw new Error('Unexpected trailing document content');
  return pairs;
}
function teachingRichStyleRequests_(doc,plan,withMarkers){
  var req=[];
  teachingRichMatch_(doc,plan,withMarkers).forEach(function(pair){
    if(pair.marker)return;
    var b=pair.block,c=pair.node;
    if(b.kind==='table'){
      c.table.tableRows.forEach(function(r,j){r.tableCells.forEach(function(cell,k){req=req.concat(teachingRichTextRequests_(cell.content[0],b.rows[j][k],j===0));});});
    }else{
      if(b.kind==='title'||b.kind==='heading'){
        req.push({updateParagraphStyle:{range:teachingRichRequestRange_(c.startIndex,c.endIndex),paragraphStyle:{namedStyleType:b.kind==='title'?'TITLE':'HEADING_'+Math.min(b.level,6)},fields:'namedStyleType'}});
      }
      if(b.kind==='scripture')req.push({updateParagraphStyle:{range:teachingRichRequestRange_(c.startIndex,c.endIndex),paragraphStyle:teachingRichRoseStyle_(),fields:'shading,borderLeft,indentStart,indentEnd,indentFirstLine'}});
      if(b.kind==='callout')req.push({updateParagraphStyle:{range:teachingRichRequestRange_(c.startIndex,c.endIndex),paragraphStyle:teachingRichBoxStyle_(TEACHING_RICH_OTHER_BOXES[b.box]),fields:'shading,borderLeft,indentStart,indentEnd,indentFirstLine'}});
      req=req.concat(teachingRichTextRequests_(c,b,false));
    }
  });
  return req;
}
function teachingRichListRequests_(doc,plan){
  var groups=[], current=null;
  teachingRichMatch_(doc,plan,false).forEach(function(pair){
    if(pair.block&&pair.block.kind==='list'){
      if(current&&current.endIndex===pair.node.startIndex)current.endIndex=pair.node.endIndex;
      else {current={startIndex:pair.node.startIndex,endIndex:pair.node.endIndex};groups.push(current);}
    }else current=null;
  });
  return groups.reverse().map(function(range){return {createParagraphBullets:{range:range,bulletPreset:'BULLET_DISC_CIRCLE_SQUARE'}};});
}
function teachingRichMarkerDeleteRequests_(doc,plan){
  return teachingRichMatch_(doc,plan,true).filter(function(pair){return pair.marker;}).map(function(pair){return {deleteContentRange:{range:teachingRichRequestRange_(pair.marker.startIndex,pair.marker.endIndex-1)}};}).reverse();
}
function teachingRichAssert_(doc,plan,withMarkers){
  var metrics=teachingRichSummary_(plan);
  function verifyPara(c,b){if(!c.paragraph||teachingRichPlainText_(c.paragraph)!==b.text)throw new Error('Text mismatch');
    if(JSON.stringify(teachingRichParagraphLinks_(c.paragraph))!==JSON.stringify(teachingRichExpectedLinks_(b.links)))throw new Error('Link text/target/offset mismatch');
    if(b.kind==='list'&&!withMarkers&&!c.paragraph.bullet&&!c.paragraph.paragraphStyle?.bullet)throw Error('Native list marker missing');
    if(b.kind==='scripture'||b.kind==='callout'){
      var s=c.paragraph.paragraphStyle||{}, expected=b.kind==='scripture'?teachingRichRoseStyle_():teachingRichBoxStyle_(TEACHING_RICH_OTHER_BOXES[b.box]);
      function same(a,b){return a&&b&&['red','green','blue'].every(function(k){return Math.abs((a[k]||0)-(b[k]||0))<0.002;});}
      if(!same(s.shading&&s.shading.backgroundColor&&s.shading.backgroundColor.color.rgbColor,expected.shading.backgroundColor.color.rgbColor)||
        !same(s.borderLeft&&s.borderLeft.color&&s.borderLeft.color.color.rgbColor,expected.borderLeft.color.color.rgbColor))throw new Error('Scripture rose style mismatch');
    }
  }
  teachingRichMatch_(doc,plan,withMarkers).forEach(function(pair){if(pair.marker)return;var b=pair.block,c=pair.node;if(b.kind==='table'){
    if(c.table.tableRows.length!==b.rows.length)throw new Error('Table rows mismatch');
    c.table.tableRows.forEach(function(row,i){if(row.tableCells.length!==b.rows[i].length)throw new Error('Table columns mismatch');row.tableCells.forEach(function(cell,j){if(cell.content.length!==1)throw new Error('Unexpected cell structure');verifyPara(cell.content[0],b.rows[i][j]);});});
  }else verifyPara(c,b);});
  return metrics;
}

/** A formatting-only synchronization must not regenerate Markdown from plain
 * text. Preserve the exact canonical Markdown on a verified no-op. An edit,
 * missing hyperlink, missing cell, or palette change must be held for review;
 * do not import a lossy reconstruction over the authoritative manuscript.
 * The live two-way extension must invoke this before advancing its baseline
 * or importing a rich Doc. This intentionally does NOT auto-merge Doc edits.
 */
function teachingRichGuardReverse_(doc, teaching) {
  try {
    var metrics=teachingRichAssert_(doc,teachingRichPlan_(teaching),false);
    return {safe:true,action:'converged_no_op',content_md:teaching.content_md,metrics:metrics};
  } catch (err) {
    return {safe:false,action:'rich_format_review_required',reason:String(err.message||err)};
  }
}

/** Run the renderer against an explicitly supplied, empty disposable Doc.
 * No current teaching record, Apps Script trigger, or asset registry is mutated.
 * Requires Advanced Google Docs service, and exact test title prefix.
 */
function teachingRichRenderIsolatedTest_(docId, fixture) {
  var current=Docs.Documents.get(docId);
  if (!/^TEST ONLY — TASK-0076 /.test(current.title || '')) throw Error('Refusing non-test document');
  var original=(current.body.content||[]).filter(function(c){return c.paragraph||c.table;});
  if(original.length!==1||!original[0].paragraph||teachingRichPlainText_(original[0].paragraph)!=='')throw Error('Test document must be empty');
  var plan=teachingRichPlan_(fixture);
  function batch(requests){
    for(var i=0;i<requests.length;i+=300){
      var result=Docs.Documents.batchUpdate({requests:requests.slice(i,i+300),writeControl:{requiredRevisionId:current.revisionId}},docId);
      current.revisionId=result.writeControl.requiredRevisionId;
    }
    current=Docs.Documents.get(docId);
  }
  batch(teachingRichSeed_(plan).requests);
  batch(teachingRichTableInsertRequests_(current,plan));
  batch(teachingRichFillTableRequests_(current,plan));
  batch(teachingRichStyleRequests_(current,plan,true));
  teachingRichAssert_(current,plan,true);
  batch(teachingRichMarkerDeleteRequests_(current,plan));
  batch(teachingRichListRequests_(current,plan));
  return teachingRichGuardReverse_(current,fixture);
}
