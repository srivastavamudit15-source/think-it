const editor=document.getElementById('editor');
const $=id=>document.getElementById(id);
let currentPath=null,dirty=false,zoom=100,modalAction=null,autosaveTimer;
let lastEditorRange=null;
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
function updateStats(){const text=editor.innerText||'';const words=text.trim()?text.trim().split(/\s+/).length:0;$('wordStatus').textContent=`${words} words`;$('charStatus').textContent=`${text.length} characters`;$('pageStatus').textContent=`Page ${Math.max(1,Math.ceil(editor.scrollHeight/1056))} of ${Math.max(1,Math.ceil(editor.scrollHeight/1056))}`;}
function showModal(title,html,action){$('modalTitle').textContent=title;$('modalBody').innerHTML=html;$('modal').classList.remove('hidden');modalAction=action;}
function closeModal(){$('modal').classList.add('hidden');modalAction=null;}
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===t));document.querySelectorAll('.ribbon-content').forEach(x=>x.classList.add('hidden'));$('ribbon-'+t.dataset.tab).classList.remove('hidden');}));
document.querySelectorAll('[data-cmd]').forEach(b=>b.addEventListener('click',()=>exec(b.dataset.cmd)));
$('fontFamily').onchange=e=>exec('fontName',e.target.value);
$('fontSize').onchange=e=>{restoreEditorSelection();document.execCommand('fontSize',false,'7');editor.querySelectorAll('font[size="7"]').forEach(n=>{n.removeAttribute('size');n.style.fontSize=e.target.value+'pt';});setDirty();};
$('fontColor').oninput=e=>exec('foreColor',e.target.value);
$('highlightColor').oninput=e=>exec('hiliteColor',e.target.value);
$('styleSelect').onchange=e=>exec('formatBlock',e.target.value);
$('undoBtn').onclick=()=>exec('undo');$('redoBtn').onclick=()=>exec('redo');
$('outdentBtn').onclick=()=>exec('outdent');$('indentBtn').onclick=()=>exec('indent');
$('clearFormat').onclick=()=>exec('removeFormat');
$('newBtn').onclick=()=>{if(dirty&&!confirm('Start a new document? Unsaved changes may be lost.'))return;editor.innerHTML='<p><br></p>';currentPath=null;$('documentName').textContent='Untitled document';dirty=false;setDirty();};
$('saveBtn').onclick=async()=>{const result=await window.wordforge.save({html:fullHtml(),suggestedName:currentPath?currentPath.split(/[\\/]/).pop().replace(/\.[^.]+$/,'')+'.docx':'Document.docx',format:'docx'});if(!result.canceled){currentPath=result.filePath;$('documentName').textContent=result.filePath.split(/[\\/]/).pop();dirty=false;$('savedState').textContent='Saved';}};
$('openBtn').onclick=async()=>{const result=await window.wordforge.open();if(!result.canceled){editor.innerHTML=result.html;currentPath=result.filePath;$('documentName').textContent=result.filePath.split(/[\\/]/).pop();dirty=false;$('savedState').textContent='Opened';updateStats();}};
$('exportBtn').onclick=async()=>{const result=await window.wordforge.printPdf(fullHtml());if(!result.canceled){$('savedState').textContent='PDF exported';}};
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
$('marginSelect').onchange=e=>{const v={normal:'96px 92px',narrow:'48px 48px',wide:'120px 130px'}[e.target.value];editor.style.padding=v;setDirty();};
$('orientation').onchange=e=>{editor.style.width=e.target.value==='landscape'?'1056px':'816px';setDirty();};
$('paperSize').onchange=e=>{editor.style.width=e.target.value==='Letter'?'816px':'816px';setDirty();};
$('columnsBtn').onclick=()=>{editor.style.columnCount='2';editor.style.columnGap='36px';setDirty();};$('oneColumnBtn').onclick=()=>{editor.style.columnCount='1';setDirty();};
$('findBtn').onclick=()=>showModal('Find and replace','<label>Find</label><input id="findText"><label>Replace with</label><input id="replaceText">',()=>{const a=$('findText').value,b=$('replaceText').value;if(!a)return;const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);nodes.forEach(n=>{if(n.nodeValue.includes(a))n.nodeValue=n.nodeValue.split(a).join(b);});setDirty();});
$('spellBtn').onclick=()=>{editor.focus();editor.spellcheck=true;alert('Spellcheck is enabled. Misspellings are underlined by the system spellchecker where available.');};
$('wordCountBtn').onclick=()=>alert(`${(editor.innerText.trim().match(/\S+/g)||[]).length} words\n${editor.innerText.length} characters`);
$('commentBtn').onclick=()=>{const note=prompt('Enter comment');if(note)exec('insertHTML',`<span title="Comment: ${note.replace(/"/g,'&quot;')}" style="background:#fff2a8;border-bottom:2px solid #e4ad21">${window.getSelection().toString()||'[comment]'}</span>`);};
$('zoomIn').onclick=()=>setZoom(zoom+10);$('zoomOut').onclick=()=>setZoom(zoom-10);$('zoomRange').oninput=e=>setZoom(+e.target.value);
function setZoom(v){zoom=Math.min(160,Math.max(60,v));editor.style.zoom=zoom/100;$('zoomLabel').textContent=zoom+'%';$('zoomFooter').textContent=zoom+'%';$('zoomRange').value=zoom;}
$('focusBtn').onclick=()=>document.body.classList.toggle('focus-mode');
$('navBtn').onclick=()=>$('navigation').classList.toggle('hidden');$('closeNav').onclick=()=>$('navigation').classList.add('hidden');$('rulerBtn').onclick=()=>$('ruler').classList.toggle('hidden');
$('navSearch').oninput=e=>{const q=e.target.value.toLowerCase();$('navResults').innerHTML='';[...editor.querySelectorAll('h1,h2,h3,p')].filter(n=>q&&n.innerText.toLowerCase().includes(q)).slice(0,30).forEach(n=>{const d=document.createElement('div');d.className='nav-result';d.textContent=n.innerText.slice(0,90);d.onclick=()=>{n.scrollIntoView({behavior:'smooth',block:'center'});};$('navResults').appendChild(d);});};
$('modalClose').onclick=closeModal;$('modalCancel').onclick=closeModal;$('modalApply').onclick=()=>{if(modalAction)modalAction();closeModal();};
editor.addEventListener('input',setDirty);editor.addEventListener('keyup',updateStats);
window.addEventListener('beforeunload',()=>{if(dirty)window.wordforge.saveRecovery(editor.innerHTML);});
(async()=>{const recovery=await window.wordforge.loadRecovery();if(recovery&&confirm('A recovery copy is available. Restore it?')){editor.innerHTML=recovery;setDirty();}updateStats();})();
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
