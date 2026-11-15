const editor=document.getElementById('editor');
const $=id=>document.getElementById(id);
let currentPath=null,dirty=false,zoom=100,modalAction=null,autosaveTimer,proofingLanguage='en-GB';
let lastEditorRange=null;
const pagePresets={normal:{top:96,bottom:96,left:96,right:96},narrow:{top:48,bottom:48,left:48,right:48},moderate:{top:96,bottom:96,left:72,right:96},wide:{top:96,bottom:96,left:192,right:192},mirrored:{top:96,bottom:96,left:120,right:96}};
let pageLayout={paperSize:'A4',orientation:'portrait',marginPreset:'normal',margins:{...pagePresets.normal}};
function rememberEditorSelection(){
  const selection=window.getSelection();
  if(selection&&selection.rangeCount&&editor.contains(selection.anchorNode)&&editor.contains(selection.focusNode)){
    lastEditorRange=selection.getRangeAt(0).cloneRange();
  }
}
function restoreEditorSelection(){
  editor.focus({preventScroll:true});
  const selection=window.getSelection();
  if(lastEditorRange&&editor.contains(lastEditorRange.startContainer)&&editor.contains(lastEditorRange.endContainer)){
    selection.removeAllRanges();
    selection.addRange(lastEditorRange);
  }else{
    const range=document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }
}
document.addEventListener('selectionchange',rememberEditorSelection);
editor.addEventListener('mouseup',rememberEditorSelection);
editor.addEventListener('keyup',rememberEditorSelection);
const setDirty=()=>{dirty=true;$('savedState').textContent='Unsaved changes';clearTimeout(autosaveTimer);autosaveTimer=setTimeout(async()=>{await window.wordforge.saveRecovery(editor.innerHTML);$('savedState').textContent='Recovery saved';},900);updateStats();};
const exec=(cmd,value=null)=>{restoreEditorSelection();document.execCommand(cmd,false,value);setDirty();rememberEditorSelection();};
const fullHtml=()=>`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;line-height:1.45}table{border-collapse:collapse}td,th{border:1px solid #888;padding:6px}</style></head><body>${editor.innerHTML}</body></html>`;
let paginationEngine=null;
function applyPageLayout(){
 const sizes={A4:[794,1122],Letter:[816,1056],Legal:[816,1344]};let dims=sizes[pageLayout.paperSize]||sizes.A4,w=dims[0],h=dims[1];
 if(pageLayout.orientation==='landscape'){const old=w;w=h;h=old;}
 const sheet=$('documentSheet');sheet.style.width=w+'px';sheet.style.minHeight=h+'px';editor.style.width='100%';
 sheet.style.backgroundImage='linear-gradient(to bottom, transparent '+(h-8)+'px, #e7ebf1 '+(h-8)+'px, #e7ebf1 '+h+'px)';sheet.style.backgroundSize='100% '+h+'px';
 editor.style.padding=pageLayout.margins.top+'px '+pageLayout.margins.right+'px '+pageLayout.margins.bottom+'px '+pageLayout.margins.left+'px';
 $('headerPreview').style.paddingLeft=pageLayout.margins.left+'px';$('headerPreview').style.paddingRight=pageLayout.margins.right+'px';
 $('footerPreview').style.paddingLeft=pageLayout.margins.left+'px';$('footerPreview').style.paddingRight=pageLayout.margins.right+'px';
 if(paginationEngine)paginationEngine.setLayout({pageSize:pageLayout.paperSize,orientation:pageLayout.orientation,marginTop:pageLayout.margins.top,marginBottom:pageLayout.margins.bottom});
 setDirty();
}
function setMarginPreset(name){
 if(name==='custom'){const m=pageLayout.margins,cm=v=>(v/96*2.54).toFixed(2);
  const form='<p class="ref-help">Enter page margins in centimetres.</p><div class="ref-form-grid"><label>Top (cm)<input id="marginTop" type="number" min="0" max="10" step="0.01" value="'+cm(m.top)+'"></label><label>Bottom (cm)<input id="marginBottom" type="number" min="0" max="10" step="0.01" value="'+cm(m.bottom)+'"></label><label>Left (cm)<input id="marginLeft" type="number" min="0" max="10" step="0.01" value="'+cm(m.left)+'"></label><label>Right (cm)<input id="marginRight" type="number" min="0" max="10" step="0.01" value="'+cm(m.right)+'"></label></div>';
  showModal('Custom Margins',form,()=>{const v=['Top','Bottom','Left','Right'].map(k=>Number($('margin'+k).value));if(v.some(x=>!Number.isFinite(x)||x<0||x>10))throw new Error('Margins must be between 0 and 10 cm.');pageLayout.margins={top:v[0]*96/2.54,bottom:v[1]*96/2.54,left:v[2]*96/2.54,right:v[3]*96/2.54};pageLayout.marginPreset='custom';applyPageLayout();});return;}
 pageLayout.marginPreset=name;pageLayout.margins={...(pagePresets[name]||pagePresets.normal)};applyPageLayout();
}
function updatePageStatus(metrics){const current=metrics?.currentPage||1;const total=metrics?.pageCount||1;$('pageStatus').textContent=`Page ${current} of ${total}`;document.dispatchEvent(new CustomEvent('thinkit:pagecount',{detail:{pageCount:total,pageHeight:metrics?.pageHeight||1122}}));}
function updateStats(){const text=editor.innerText||'';const words=text.trim()?text.trim().split(/\s+/).length:0;$('wordStatus').textContent=`${words} words`;$('charStatus').textContent=`${text.length} characters`;const metrics=paginationEngine?paginationEngine.measure():{currentPage:1,pageCount:1};updatePageStatus(metrics);}
if(window.thinkitPagination){paginationEngine=window.thinkitPagination.create(editor,updatePageStatus);}
function showModal(title,html,action){$('modalTitle').textContent=title;$('modalBody').innerHTML=html;$('modalApply').style.display='';$('modalApply').textContent='Apply';$('modalCancel').textContent='Cancel';$('modal').classList.remove('hidden');modalAction=action;}
function closeModal(){$('modal').classList.add('hidden');modalAction=null;}
const regionalSpellings = {
  'en-GB': {
    color:'colour', colors:'colours', favorite:'favourite', favorites:'favourites',
    organize:'organise', organizes:'organises', organized:'organised', organizing:'organising',
    organization:'organisation', organizations:'organisations', center:'centre', centers:'centres',
    centered:'centred', centering:'centring', analyze:'analyse', analyzed:'analysed',
    analyzing:'analysing', traveling:'travelling', traveled:'travelled',
    canceled:'cancelled', canceling:'cancelling', defense:'defence', gray:'grey'
  },
  'en-US': {
    colour:'color', colours:'colors', favourite:'favorite', favourites:'favorites',
    organise:'organize', organises:'organizes', organised:'organized', organising:'organizing',
    organisation:'organization', organisations:'organizations', centre:'center', centres:'centers',
    centred:'centered', centring:'centering', analyse:'analyze', analysed:'analyzed',
    analysing:'analyzing', travelling:'traveling', travelled:'traveled',
    cancelled:'canceled', cancelling:'canceling', defence:'defense', grey:'gray'
  }
};
function preserveWordCase(source, replacement) {
  if (source === source.toUpperCase()) return replacement.toUpperCase();
  if (source[0] && source[0] === source[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}
function findGrammarIssues() {
  const issues = [];
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const rules = [
    { pattern: /\balot\b/gi, message: '“Alot” is normally written as two words.', replace: () => 'a lot' },
    { pattern: /\b(could|should|would)\s+of\b/gi, message: 'Use “have” rather than “of” in this verb phrase.', replace: match => preserveWordCase(match[1], 'have') },
    {
      pattern: /\b(he|she|it)\s+(are|were|have|do)\b/gi,
      message: 'Check subject–verb agreement.',
      replace: match => {
        const forms = { are:'is', were:'was', have:'has', do:'does' };
        return preserveWordCase(match[1], match[1]) + ' ' + preserveWordCase(match[2], forms[match[2].toLowerCase()]);
      }
    },
    { pattern: /\b(he|she|it)\s+don't\b/gi, message: 'Use “doesn’t” with he, she or it.', replace: match => preserveWordCase(match[1], match[1]) + ' ' + preserveWordCase(match[0].split(/\s+/)[1], "doesn't") },
    { pattern: /\b(i|you|we|they)\s+doesn't\b/gi, message: 'Use “don’t” with I, you, we or they.', replace: match => preserveWordCase(match[1], match[1]) + ' ' + preserveWordCase(match[0].split(/\s+/)[1], "don't") },
    { pattern: /\b([a-z]+)(\s+)\1\b/gi, message: 'The same word appears twice in succession.', skip: match => ['had','that'].includes(match[1].toLowerCase()), replace: match => match[1] },
    { pattern: /([.!?]\s+)([a-z])/g, message: 'Consider capitalising the first letter of this sentence.', replace: match => match[1] + match[2].toUpperCase() },
    { pattern: / {2,}/g, message: 'There are multiple consecutive spaces.', replace: () => ' ' }
  ];
  const variants = regionalSpellings[proofingLanguage] || regionalSpellings['en-GB'];
  const variantKeys = Object.keys(variants).sort((a,b) => b.length-a.length);
  const variantPattern = new RegExp('\\b(' + variantKeys.join('|') + ')\\b', 'gi');
  rules.push({
    pattern: variantPattern,
    message: proofingLanguage === 'en-GB'
      ? 'This is the US spelling. The selected language is British English.'
      : 'This is the British spelling. The selected language is US English.',
    replace: match => preserveWordCase(match[0], variants[match[0].toLowerCase()])
  });
  for (const node of nodes) {
    const value = node.nodeValue || '';
    for (const rule of rules) {
      const pattern = new RegExp(rule.pattern.source, rule.pattern.flags.includes('g') ? rule.pattern.flags : rule.pattern.flags + 'g');
      let match;
      while ((match = pattern.exec(value)) !== null) {
        if (rule.skip && rule.skip(match)) continue;
        const replacement = rule.replace(match);
        if (!replacement || replacement === match[0]) continue;
        issues.push({ node, index:match.index, length:match[0].length, found:match[0], replacement, message:rule.message });
        if (!match[0].length) pattern.lastIndex++;
      }
    }
  }
  return issues;
}
function showGrammarReview() {
  const issues = findGrammarIssues();
  showModal('Grammar & Style review', '', () => {});
  $('modalApply').style.display = 'none';
  $('modalCancel').textContent = 'Close';
  const body = $('modalBody');
  const note = document.createElement('p');
  note.className = 'proofing-note';
  note.textContent = 'Basic local checks for common wording, agreement, repeated words and British/US spelling. Review each suggestion before applying it.';
  body.appendChild(note);
  const spellNote = document.createElement('p');
  spellNote.className = 'proofing-note';
  spellNote.textContent = 'For spelling suggestions, right-click an underlined word in the document.';
  body.appendChild(spellNote);
  if (!issues.length) {
    const empty = document.createElement('div');
    empty.className = 'grammar-empty';
    empty.textContent = 'No issues were found by the basic grammar and regional spelling checks.';
    body.appendChild(empty);
    return;
  }
  const summary = document.createElement('p');
  summary.textContent = issues.length + ' suggestion(s) found.';
  body.appendChild(summary);
  issues.slice(0, 60).forEach(issue => {
    const row = document.createElement('div');
    row.className = 'grammar-item';
    const copy = document.createElement('div');
    copy.className = 'grammar-item-copy';
    const message = document.createElement('div');
    message.className = 'grammar-item-message';
    message.textContent = issue.message;
    const example = document.createElement('div');
    example.className = 'grammar-item-example';
    example.textContent = issue.found + '  →  ' + issue.replacement;
    copy.append(message, example);
    const fix = document.createElement('button');
    fix.className = 'grammar-fix';
    fix.textContent = 'Fix';
    fix.onclick = () => {
      if (!issue.node.isConnected) { showGrammarReview(); return; }
      const current = issue.node.nodeValue || '';
      if (current.slice(issue.index, issue.index + issue.length) !== issue.found) { showGrammarReview(); return; }
      issue.node.nodeValue = current.slice(0, issue.index) + issue.replacement + current.slice(issue.index + issue.length);
      setDirty();
      showGrammarReview();
    };
    row.append(copy, fix);
    body.appendChild(row);
  });
  if (issues.length > 60) {
    const more = document.createElement('p');
    more.className = 'proofing-note';
    more.textContent = 'Showing the first 60 suggestions. Apply corrections and run the check again to review further items.';
    body.appendChild(more);
  }
}
async function setProofingLanguage(language) {
  proofingLanguage = language === 'en-US' ? 'en-US' : 'en-GB';
  try { localStorage.setItem('thinkit-proofing-language', proofingLanguage); } catch {}
  document.documentElement.lang = proofingLanguage;
  editor.lang = proofingLanguage;
  $('proofingLanguage').value = proofingLanguage;
  $('languageStatus').textContent = proofingLanguage === 'en-GB' ? 'English (UK)' : 'English (US)';
  try {
    const result = await window.wordforge.setProofingLanguage(proofingLanguage);
    $('languageStatus').title = result.dictionaryAvailable
      ? 'Spelling dictionary available'
      : 'The selected spelling dictionary may need to download on first use';
  } catch (error) {
    $('languageStatus').title = 'Could not change the spelling dictionary: ' + error.message;
  }
}

document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===t));document.querySelectorAll('.ribbon-content').forEach(x=>x.classList.add('hidden'));$('ribbon-'+t.dataset.tab).classList.remove('hidden');}));
document.querySelectorAll('[data-cmd]').forEach(b=>b.addEventListener('click',()=>exec(b.dataset.cmd)));
$('fontFamily').onchange=e=>exec('fontName',e.target.value);
$('fontSize').onchange=e=>{restoreEditorSelection();document.execCommand('fontSize',false,'7');editor.querySelectorAll('font[size="7"]').forEach(n=>{n.removeAttribute('size');n.style.fontSize=e.target.value+'pt';});setDirty();};
$('fontColor').oninput=e=>exec('foreColor',e.target.value);
$('highlightColor').oninput=e=>exec('hiliteColor',e.target.value);
$('styleSelect').onchange=e=>exec('formatBlock',e.target.value);
$('undoBtn').onclick=()=>exec('undo');$('redoBtn').onclick=()=>exec('redo');
$('outdentBtn').onclick=()=>exec('outdent');$('indentBtn').onclick=()=>exec('indent');
function selectedParagraphs(){
 const selection=window.getSelection();
 let node=selection&&selection.rangeCount?selection.getRangeAt(0).commonAncestorContainer:editor;
 if(node.nodeType===Node.TEXT_NODE)node=node.parentElement;
 let block=node.closest?.('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div');
 if(!block||!editor.contains(block))block=editor.querySelector('p,h1,h2,h3,li,blockquote,pre,div')||editor;
 const range=selection&&selection.rangeCount?selection.getRangeAt(0):null;
 const blocks=[...editor.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div')];
 if(!range||range.collapsed)return [block];
 const matched=blocks.filter(el=>{try{return range.intersectsNode(el);}catch{return false;}});
 return matched.length?matched:[block];
}
function paragraphStyleValue(element,property){
 const value=parseFloat(getComputedStyle(element)[property])||0;
 return value;
}
function syncParagraphControls(){
 const blocks=selectedParagraphs(),first=blocks[0];if(!first)return;
 const cm=px=>Math.max(0,px/96*2.54),pt=px=>Math.max(0,px*0.75);
 $('indentLeft').value=cm(paragraphStyleValue(first,'marginLeft')).toFixed(2);
 $('indentRight').value=cm(paragraphStyleValue(first,'marginRight')).toFixed(2);
 $('spacingBefore').value=pt(paragraphStyleValue(first,'marginTop')).toFixed(1);
 $('spacingAfter').value=pt(paragraphStyleValue(first,'marginBottom')).toFixed(1);
}
function applyParagraphControl(id,property,unit){
 const input=$(id),value=Number(input.value);
 if(!Number.isFinite(value)||value<0){input.value='0';return;}
 const max=unit==='cm'?20:200,clamped=Math.min(max,value);
 input.value=String(clamped);
 const cssValue=unit==='cm'?(clamped/2.54*96)+'px':clamped+'pt';
 restoreEditorSelection();
 const blocks=selectedParagraphs();
 blocks.forEach(block=>{block.style[property]=cssValue;});
 setDirty();rememberEditorSelection();
}
[['indentLeft','marginLeft','cm'],['indentRight','marginRight','cm'],['spacingBefore','marginTop','pt'],['spacingAfter','marginBottom','pt']].forEach(([id,property,unit])=>{
 $(id).addEventListener('change',()=>applyParagraphControl(id,property,unit));
 $(id).addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();applyParagraphControl(id,property,unit);editor.focus({preventScroll:true});}});
});
document.addEventListener('selectionchange',()=>{if(!document.activeElement?.matches?.('.paragraph-number-control input'))syncParagraphControls();});
editor.addEventListener('mouseup',syncParagraphControls);
editor.addEventListener('keyup',syncParagraphControls);

$('clearFormat').onclick=()=>exec('removeFormat');
$('newBtn').onclick=()=>{if(dirty&&!confirm('Start a new document? Unsaved changes may be lost.'))return;editor.innerHTML='<p><br></p>';currentPath=null;$('documentName').textContent='Untitled document';if(window.thinkitFeatures)window.thinkitFeatures.resetDocument();dirty=false;setDirty();};
$('saveBtn').onclick=async()=>{const result=await window.wordforge.save({html:window.thinkitFeatures?window.thinkitFeatures.getPdfExportHtml():fullHtml(),metadata:{...(window.thinkitFeatures?window.thinkitFeatures.getDocumentMeta():{}),layout:pageLayout},headerHtml:window.thinkitFeatures?window.thinkitFeatures.getHeaderHtml():'',footerHtml:window.thinkitFeatures?window.thinkitFeatures.getFooterHtml():'',showPageNumber:window.thinkitFeatures?window.thinkitFeatures.getShowPageNumber():false,suggestedName:currentPath?currentPath.split(/[\\/]/).pop().replace(/\.[^.]+$/,'')+'.docx':'Document.docx',format:'docx'});if(!result.canceled){currentPath=result.filePath;$('documentName').textContent=result.filePath.split(/[\\/]/).pop();dirty=false;$('savedState').textContent='Saved';}};
$('openBtn').onclick=async()=>{const result=await window.wordforge.open();if(!result.canceled){editor.innerHTML=result.html;renderNavigationBookmarks();currentPath=result.filePath;$('documentName').textContent=result.filePath.split(/[\\/]/).pop();if(window.thinkitFeatures)window.thinkitFeatures.applyDocumentMeta(result.metadata||null);if(result.metadata&&result.metadata.layout){pageLayout={...pageLayout,...result.metadata.layout,margins:{...pageLayout.margins,...result.metadata.layout.margins}};$('marginSelect').value=pageLayout.marginPreset||'normal';$('orientation').value=pageLayout.orientation||'portrait';$('paperSize').value=pageLayout.paperSize||'A4';applyPageLayout();}dirty=false;$('savedState').textContent='Opened';updateStats();}};
$('exportBtn').onclick=async()=>{const result=await window.wordforge.printPdf({html:window.thinkitFeatures?window.thinkitFeatures.getPdfExportHtml():fullHtml(),layout:pageLayout,headerHtml:window.thinkitFeatures?window.thinkitFeatures.getHeaderHtml():'',footerHtml:window.thinkitFeatures?window.thinkitFeatures.getFooterHtml():'',showPageNumber:window.thinkitFeatures?window.thinkitFeatures.getShowPageNumber():false});if(!result.canceled){$('savedState').textContent='PDF exported';}};
$('printBtn').onclick=()=>window.print();
$('tableBtn').onclick=()=>showModal('Insert table','<label>Rows</label><input id="rows" type="number" min="1" max="30" value="3"><label>Columns</label><input id="cols" type="number" min="1" max="12" value="3">',()=>{let r=Math.min(30,Math.max(1,+$('rows').value)),c=Math.min(12,Math.max(1,+$('cols').value));let h='<table><tbody>';for(let i=0;i<r;i++){h+='<tr>';for(let j=0;j<c;j++)h+='<td><br></td>';h+='</tr>';}h+='</tbody></table><p><br></p>';exec('insertHTML',h);});
$('imageBtn').onclick=()=>{const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.onchange=()=>{const f=inp.files[0];if(!f)return;const reader=new FileReader();reader.onload=()=>exec('insertImage',reader.result);reader.readAsDataURL(f);};inp.click();};
$('linkBtn').onclick=()=>showModal('Insert hyperlink','<label>Web address</label><input id="linkUrl" placeholder="https://example.com"><label>Link text (optional)</label><input id="linkText" placeholder="Selected text will be used if blank">',()=>{const url=$('linkUrl').value.trim();if(!url)return;const text=$('linkText').value.trim();if(text)exec('insertHTML',`<a href="${url.replace(/"/g,'&quot;')}">${text.replace(/[<>]/g,'')}</a>`);else exec('createLink',url);});
$('pageBreakBtn').onclick=()=>exec('insertHTML','<div style="break-before:page;page-break-before:always"></div>');
$('headerBtn').onclick=()=>exec('insertHTML','<div style="border-bottom:1px solid #aaa;padding-bottom:6px;margin-bottom:20px;color:#666"><small>Header text</small></div>');
$('footerBtn').onclick=()=>exec('insertHTML','<div style="border-top:1px solid #aaa;padding-top:6px;margin-top:20px;color:#666"><small>Footer text</small></div>');
$('pageNoBtn').onclick=()=>exec('insertHTML','<span class="page-number">Page 1</span>');
$('dateBtn').onclick=()=>exec('insertText',new Date().toLocaleString('en-AU'));
$('hrBtn').onclick=()=>exec('insertHorizontalRule');
$('marginSelect').onchange=e=>setMarginPreset(e.target.value);
$('orientation').onchange=e=>{pageLayout.orientation=e.target.value;applyPageLayout();};
$('paperSize').onchange=e=>{pageLayout.paperSize=e.target.value;applyPageLayout();};
applyPageLayout();
$('columnsBtn').onclick=()=>{editor.style.columnCount='2';editor.style.columnGap='36px';setDirty();};$('oneColumnBtn').onclick=()=>{editor.style.columnCount='1';setDirty();};
$('findBtn').onclick=()=>showModal('Find and replace','<label>Find</label><input id="findText"><label>Replace with</label><input id="replaceText">',()=>{const a=$('findText').value,b=$('replaceText').value;if(!a)return;const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);nodes.forEach(n=>{if(n.nodeValue.includes(a))n.nodeValue=n.nodeValue.split(a).join(b);});setDirty();});
$('spellBtn').onclick=()=>{editor.focus();editor.spellcheck=true;alert('Spelling is enabled for '+(proofingLanguage==='en-GB'?'British English':'US English')+'. Right-click an underlined word to view suggestions or add it to your dictionary.');};
$('grammarBtn').onclick=showGrammarReview;
$('proofingLanguage').onchange=e=>setProofingLanguage(e.target.value);
$('wordCountBtn').onclick=()=>alert(`${(editor.innerText.trim().match(/\S+/g)||[]).length} words
${editor.innerText.length} characters`);
$('commentBtn').onclick=()=>{const note=prompt('Enter comment');if(note)exec('insertHTML',`<span title="Comment: ${note.replace(/"/g,'&quot;')}" style="background:#fff2a8;border-bottom:2px solid #e4ad21">${window.getSelection().toString()||'[comment]'}</span>`);};
$('zoomIn').onclick=()=>setZoom(zoom+10);$('zoomOut').onclick=()=>setZoom(zoom-10);$('zoomRange').oninput=e=>setZoom(+e.target.value);
function setZoom(v){zoom=Math.min(160,Math.max(60,v));editor.style.zoom=zoom/100;$('zoomLabel').textContent=zoom+'%';$('zoomFooter').textContent=zoom+'%';$('zoomRange').value=zoom;}
$('focusBtn').onclick=()=>document.body.classList.toggle('focus-mode');
$('navBtn').onclick=()=>$('navigation').classList.toggle('hidden');$('closeNav').onclick=()=>$('navigation').classList.add('hidden');$('rulerBtn').onclick=()=>$('ruler').classList.toggle('hidden');
function renderNavigationBookmarks() {
 const host=$('navBookmarks');if(!host)return;
 host.innerHTML='';
 const anchors=[...editor.querySelectorAll('.thinkit-bookmark-anchor[data-thinkit-bookmark]')];
 const seen=new Set();
 anchors.forEach(anchor=>{
  const name=anchor.dataset.thinkitBookmark||anchor.id;
  if(!name||seen.has(name))return;seen.add(name);
  const item=document.createElement('button');item.type='button';item.className='nav-result nav-bookmark';item.textContent=name;
  item.title='Go to bookmark '+name;
  item.onclick=()=>{const target=anchor.closest('p,h1,h2,h3,h4,li,td,div')||anchor;target.scrollIntoView({behavior:'smooth',block:'center'});anchor.classList.add('thinkit-bookmark-highlight');setTimeout(()=>anchor.classList.remove('thinkit-bookmark-highlight'),1200);};
  host.appendChild(item);
 });
 if(!seen.size){const empty=document.createElement('div');empty.className='nav-empty';empty.textContent='No bookmarks in this document';host.appendChild(empty);}
}
function renderNavigationSearch(){
 const q=$('navSearch').value.toLowerCase();$('navResults').innerHTML='';
 [...editor.querySelectorAll('h1,h2,h3,p')].filter(n=>q&&n.innerText.toLowerCase().includes(q)).slice(0,30).forEach(n=>{
  const d=document.createElement('div');d.className='nav-result';d.textContent=n.innerText.slice(0,90);
  d.onclick=()=>n.scrollIntoView({behavior:'smooth',block:'center'});$('navResults').appendChild(d);
 });
}
$('navSearch').oninput=renderNavigationSearch;
renderNavigationBookmarks();
$('modalClose').onclick=closeModal;$('modalCancel').onclick=closeModal;$('modalApply').onclick=()=>{const action=modalAction;try{if(action)action();}catch(error){console.error('Dialog action failed:',error);alert('The action could not be completed. Please check the entered details and try again.');}finally{closeModal();}};
editor.addEventListener('input',setDirty);editor.addEventListener('keyup',updateStats);
window.addEventListener('beforeunload',()=>{if(dirty)window.wordforge.saveRecovery(editor.innerHTML);});
(async()=>{let savedLanguage='en-GB';try{savedLanguage=localStorage.getItem('thinkit-proofing-language')||'en-GB';}catch{}await setProofingLanguage(savedLanguage);updateStats();})();
/* Reliable keyboard entry and shortcuts for the document canvas. */
editor.addEventListener('mousedown',()=>{ if(document.activeElement!==editor) editor.focus(); });
editor.addEventListener('focus',()=>{ editor.classList.add('editor-focused'); });
editor.addEventListener('blur',()=>{ editor.classList.remove('editor-focused'); rememberEditorSelection(); });
editor.addEventListener('keydown',event=>{
  if(event.key==='Tab'){
    event.preventDefault();
    document.execCommand('insertText',false,'\u0009');
    setDirty();
    return;
  }
  if(!(event.ctrlKey||event.metaKey)) return;
  const key=event.key.toLowerCase();
  const commands={b:'bold',i:'italic',u:'underline'};
  if(commands[key]){
    event.preventDefault();
    document.execCommand(commands[key],false,null);
    setDirty();
  }else if(key==='s'){
    event.preventDefault();
    $('saveBtn').click();
  }else if(key==='o'){
    event.preventDefault();
    $('openBtn').click();
  }else if(key==='n'){
    event.preventDefault();
    $('newBtn').click();
  }
});
document.addEventListener('keydown',event=>{
  const modalOpen=!$('modal').classList.contains('hidden');
  if(modalOpen) return;
  const active=document.activeElement;
  const editorAreaHasFocus=active===document.body||active===document.documentElement||active===$('editorStage');
  if(!editorAreaHasFocus) return;
  if(event.ctrlKey||event.metaKey||event.altKey) return;
  if(event.key.length===1){
    event.preventDefault();
    restoreEditorSelection();
    document.execCommand('insertText',false,event.key);
    setDirty();
    rememberEditorSelection();
  }else if(event.key==='Enter'){
    event.preventDefault();
    restoreEditorSelection();
    document.execCommand('insertParagraph',false,null);
    setDirty();
    rememberEditorSelection();
  }
});
window.addEventListener('focus',()=>{ if(document.activeElement===document.body) editor.focus({preventScroll:true}); });
window.addEventListener('load',()=>{
  setTimeout(()=>{
    if(document.activeElement===document.body){
      editor.focus();
      const range=document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      const selection=window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      rememberEditorSelection();
    }
  },120);
});
