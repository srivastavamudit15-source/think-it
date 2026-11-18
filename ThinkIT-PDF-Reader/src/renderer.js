import * as pdfjsLib from '../node_modules/pdfjs-dist/build/pdf.mjs';
import { PDFDocument, rgb } from '../node_modules/pdf-lib/es/index.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./assets/pdf.worker.mjs', window.location.href).toString();
const $ = id => document.getElementById(id);
let pdf = null, pdfBytes = null, fileName = '', zoom = 1, rotation = 0, currentPage = 1, activeTool = 'select', marks = [], pageViews = [], history = [], redoStack = [], searchMatches = [], searchIndex = -1;
const colour = hex => ({r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255});
const setStatus = s => $('status').textContent = s;
const updateZoomLabel = () => { const label=$('zoomLabel'); if(label) label.textContent=Math.round(zoom*100)+'%'; };
const b64 = bytes => { let out=''; for(let i=0;i<bytes.length;i+=0x8000) out += String.fromCharCode(...bytes.subarray(i,i+0x8000)); return btoa(out); };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function openPdf() {
  try {
    setStatus('Opening PDF…');
    const file = await window.thinkit.openPdf();
    if (!file) { setStatus('Ready'); return; }
    if (!file.data) throw new Error('The selected file could not be read.');
    fileName = file.name; const engineReport = await window.thinkit.inspectPdf(file.path); console.info('PDFBox inspection completed:', engineReport.split('\\n')[0]); pdfBytes = fromB64(file.data); marks = []; history = []; redoStack = []; searchMatches = []; searchIndex = -1; rotation = 0; zoom = 1; currentPage = 1; updateZoomLabel();
    await loadDocument(pdfBytes);
    $('filename').textContent = file.name; $('welcome').style.display = 'none'; setStatus('Opened ' + file.name);
  } catch (error) {
    console.error('PDF open failed:', error);
    setStatus('Could not open PDF: ' + (error?.message || String(error)));
    alert('Think@IT PDF Edit could not open this file.\\n\\n' + (error?.message || String(error)) + '\\n\\nCheck that it is a valid, unencrypted PDF.');
  }
}
async function loadDocument(bytes) {
  updateZoomLabel();
  pdf = await pdfjsLib.getDocument({data:bytes.slice(), isEvalSupported:false, useSystemFonts:true}).promise;
  $('pageCount').textContent = '/ ' + pdf.numPages; $('pageInput').value = '1';
  $('pages').innerHTML = ''; pageViews = [];
  for (let n=1;n<=pdf.numPages;n++) {
    const page = await pdf.getPage(n), viewport = page.getViewport({scale:zoom,rotation});
    const wrap = document.createElement('div'); wrap.className='page-wrap'; wrap.dataset.page=n;
    const canvas = document.createElement('canvas'); canvas.className='page-canvas';
    canvas.width=Math.ceil(viewport.width*devicePixelRatio); canvas.height=Math.ceil(viewport.height*devicePixelRatio);
    canvas.style.width=viewport.width+'px'; canvas.style.height=viewport.height+'px';
    const ctx=canvas.getContext('2d'); ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
    await page.render({canvasContext:ctx,viewport}).promise;
    const overlay=document.createElement('div'); overlay.className='overlay'; overlay.style.width=viewport.width+'px'; overlay.style.height=viewport.height+'px';
    wrap.append(canvas,overlay); $('pages').append(wrap);
    const textContent = await page.getTextContent();
    pageViews.push({page,wrap,canvas,overlay,viewport,textItems:textContent.items||[],textStyles:textContent.styles||{}});
    overlay.addEventListener('pointerdown', e=>startMark(e,n,overlay));
  }
  await loadBookmarks(); await showProperties(); updateMarkDisplay(); setPage(1);
}
async function loadBookmarks(){
  const outline=await pdf.getOutline(); const host=$('bookmarkList'); host.innerHTML='';
  if(!outline?.length){host.innerHTML='<p class="muted">This document has no bookmarks.</p>';return;}
  const add=(items,depth=0)=>items.forEach(item=>{
    const btn=document.createElement('button');btn.className='bookmark'+(depth?' child':'');btn.textContent=item.title||'Untitled bookmark';btn.style.marginLeft=(depth*12)+'px';
    btn.addEventListener('click',async()=>{try{const dest=typeof item.dest==='string'?await pdf.getDestination(item.dest):item.dest;if(dest){const ref=dest[0];const idx=await pdf.getPageIndex(ref);setPage(idx+1);}}catch{}});
    host.append(btn);if(item.items?.length)add(item.items,depth+1);
  });add(outline);
}
async function showProperties(){
  const meta=await pdf.getMetadata(); const info=meta.info||{}; const fields=[['Title',info.Title||''],['Author',info.Author||''],['Subject',info.Subject||''],['Keywords',info.Keywords||''],['Creator',info.Creator||''],['Producer',info.Producer||''],['Created',info.CreationDate||''],['Modified',info.ModDate||''],['Pages',String(pdf.numPages)],['PDF version',meta.contentDispositionFilename||'PDF']];
  $('propertiesContent').innerHTML='';
  fields.forEach(([label,value])=>{const row=document.createElement('div');row.className='prop-row';const l=document.createElement('label');l.textContent=label;const inp=document.createElement('input');inp.value=value;inp.dataset.key=label;inp.readOnly=!['Title','Author','Subject','Keywords'].includes(label);row.append(l,inp);$('propertiesContent').append(row);});
  const actions=document.createElement('div');actions.className='prop-actions';const save=document.createElement('button');save.textContent='Apply metadata';save.onclick=applyMetadata;actions.append(save);$('propertiesContent').append(actions);
}
async function applyMetadata(){
  try{const doc=await PDFDocument.load(pdfBytes);const val=k=>$('propertiesContent').querySelector('[data-key="'+k+'"]').value;
    doc.setTitle(val('Title'));doc.setAuthor(val('Author'));doc.setSubject(val('Subject'));doc.setKeywords(val('Keywords').split(',').map(x=>x.trim()).filter(Boolean));
    pdfBytes=await doc.save();await loadDocument(pdfBytes);setStatus('Document properties updated. Use Save As to keep changes.');}
  catch(e){setStatus('Could not update metadata: '+e.message);}
}
async function removeMetadata(){
  if(!pdfBytes)return;try{const doc=await PDFDocument.load(pdfBytes);doc.setTitle('');doc.setAuthor('');doc.setSubject('');doc.setKeywords([]);doc.setCreator('');doc.setProducer('');doc.setCreationDate(new Date(0));doc.setModificationDate(new Date(0));pdfBytes=await doc.save();await loadDocument(pdfBytes);setStatus('Standard PDF document information cleared. Save As to keep changes.');}
  catch(e){setStatus('Metadata removal failed: '+e.message);}
}
function recordAction(action){history.push(action);redoStack=[];updateHistoryButtons();}
function updateHistoryButtons(){if($('undoBtn'))$('undoBtn').disabled=!history.length;if($('redoBtn'))$('redoBtn').disabled=!redoStack.length;}
function renderMark(m){const view=pageViews[m.page-1];if(!view)return;const el=document.createElement('div');el.className=m.type==='text'?'text-edit-mark':'mark';Object.assign(el.style,{left:m.x+'px',top:m.y+'px',width:m.w+'px',height:m.h+'px',background:m.type==='text'?'#fff':m.color,opacity:m.type==='text'?'1':'.38',border:m.type==='text'?'1px solid #2475bd':'0'});if(m.type==='text'){el.textContent=m.text;el.style.color=m.textColor||'#17243b';el.style.fontSize=(m.fontSize||14)+'px';el.style.whiteSpace='pre-wrap';}view.overlay.append(el);}
function textBoxesForSelection(view,rect){
  const boxes=[];
  for(const item of view.textItems||[]){
    if(!item.str?.trim())continue;
    const tx=item.transform;
    const p1=view.viewport.convertToViewportPoint(tx[4],tx[5]);
    const p2=view.viewport.convertToViewportPoint(tx[4]+item.width,tx[5]);
    const height=Math.max(8,Math.hypot(tx[2],tx[3])*view.viewport.scale);
    const box={x:Math.min(p1[0],p2[0]),y:Math.min(p1[1],p2[1])-height,w:Math.max(2,Math.abs(p2[0]-p1[0])),h:height};
    if(box.x<rect.right&&box.x+box.w>rect.left&&box.y<rect.bottom&&box.y+box.h>rect.top)boxes.push(box);
  }
  // Keep PDF text runs separate; merging by line highlights unrelated words.
  return boxes;
}

function showTextDialog(title,placeholder){
  const modal=$('textDialog'),input=$('textDialogInput'),titleEl=$('textDialogTitle');
  if(!modal||!input)return Promise.resolve(null);
  titleEl.textContent=title;input.value='';input.placeholder=placeholder||'';modal.classList.remove('hidden');input.focus();
  return new Promise(resolve=>{
    const finish=value=>{modal.classList.add('hidden');cleanup();resolve(value);};
    const submit=()=>finish(input.value);
    const cancel=()=>finish(null);
    const key=e=>{if(e.key==='Escape'){e.preventDefault();cancel();}else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();submit();}};
    const cleanup=()=>{$('textDialogOk').removeEventListener('click',submit);$('textDialogCancel').removeEventListener('click',cancel);input.removeEventListener('keydown',key);};
    $('textDialogOk').addEventListener('click',submit);$('textDialogCancel').addEventListener('click',cancel);input.addEventListener('keydown',key);
  });
}

function startMark(e,pageNum,overlay){
  if(!['highlight','editText','addText'].includes(activeTool))return;
  const r=overlay.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const ghost=document.createElement('div');ghost.className='selection-ghost';overlay.append(ghost);
  const move=ev=>{const xx=ev.clientX-r.left,yy=ev.clientY-r.top;Object.assign(ghost.style,{left:Math.min(x,xx)+'px',top:Math.min(y,yy)+'px',width:Math.abs(xx-x)+'px',height:Math.abs(yy-y)+'px'});};
  const end=async ev=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);ghost.remove();const xx=ev.clientX-r.left,yy=ev.clientY-r.top;const rect={left:Math.min(x,xx),top:Math.min(y,yy),right:Math.max(x,xx),bottom:Math.max(y,yy)};if(rect.right-rect.left<3||rect.bottom-rect.top<3)return;
    const view=pageViews[pageNum-1];
    const selected=textBoxesForSelection(view,rect);
    if(activeTool==='highlight'){
      const added=selected.length
        ?selected.map(b=>({page:pageNum,x:b.x,y:b.y,w:b.w,h:b.h,color:$('highlightColor').value,type:'highlight'}))
        :[{page:pageNum,x:rect.left,y:rect.top,w:rect.right-rect.left,h:rect.bottom-rect.top,color:$('highlightColor').value,type:'highlight'}];
      marks.push(...added);recordAction({type:'add',items:added});updateMarkDisplay();
      setStatus(selected.length?'Highlighted '+selected.length+' text fragment(s).':'No text layer detected; highlighted the selected area.');
    }else{
      let left=rect.left,top=rect.top,right=rect.right,bottom=rect.bottom;
      if(selected.length){
        left=Math.min(...selected.map(b=>b.x));top=Math.min(...selected.map(b=>b.y));
        right=Math.max(...selected.map(b=>b.x+b.w));bottom=Math.max(...selected.map(b=>b.y+b.h));
      }
      const width=right-left,height=bottom-top;
      const [pdfLeft,pdfBottom]=view.viewport.convertToPdfPoint(left,bottom);
      const [pdfRight,pdfTop]=view.viewport.convertToPdfPoint(right,top);
      const px=Math.min(pdfLeft,pdfRight),py=Math.min(pdfBottom,pdfTop);
      const pw=Math.abs(pdfRight-pdfLeft),ph=Math.abs(pdfTop-pdfBottom);
      const value=await showTextDialog(activeTool==='editText'?'Replace selected text':'Add text',activeTool==='editText'?'Enter replacement text. The selected area will be covered and replaced.':'Enter text to insert in the selected area.');
      if(value===null)return;
      if(!value.trim()){setStatus('No text entered. Nothing changed.');return;}
      const action={type:'text',page:pageNum,x:left,y:top,w:width,h:height,pdfX:px,pdfY:py,pdfW:pw,pdfH:ph,text:value,textColor:'#17243b',fontSize:Math.max(9,Math.min(24,height*.72))};
      marks.push(action);recordAction({type:'add',items:[action]});updateMarkDisplay();
      setStatus(activeTool==='editText'?'Replacement overlay added. Save As to apply it to the PDF.':'Text added. Save As to apply it to the PDF.');
    }
  };
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',end,{once:true});
}
function updateMarkDisplay(){pageViews.forEach(v=>v.overlay.querySelectorAll('.mark,.text-edit-mark').forEach(el=>el.remove()));marks.forEach(renderMark);}
async function savePdf(){
  if(!pdfBytes)return;try{const doc=await PDFDocument.load(pdfBytes);for(const m of marks){const p=doc.getPage(m.page-1),size=p.getSize(),v=pageViews[m.page-1],sx=size.width/v.viewport.width,sy=size.height/v.viewport.height;
    if(m.type==='text'){p.drawRectangle({x:m.pdfX,y:m.pdfY,width:m.pdfW,height:m.pdfH,color:rgb(1,1,1),opacity:1,borderOpacity:0});const fontSize=Math.max(7,Math.min(24,m.fontSize*sx));p.drawText(m.text,{x:m.pdfX+2,y:m.pdfY+Math.max(2,m.pdfH-fontSize-2),size:fontSize,font:await doc.embedFont('Helvetica'),color:rgb(.09,.14,.22),maxWidth:Math.max(10,m.pdfW-4),lineHeight:fontSize*1.2});}
    else {const c=colour(m.color);p.drawRectangle({x:m.x*sx,y:size.height-(m.y+m.h)*sy,width:m.w*sx,height:m.h*sy,color:rgb(c.r,c.g,c.b),opacity:.35,borderOpacity:0});}}
    const out=await doc.save();const result=await window.thinkit.savePdf({name:fileName.replace(/\\.pdf$/i,'')+'-edited.pdf',data:b64(out)});if(!result.canceled)setStatus('Saved: '+result.path);
  }catch(e){setStatus('Save failed: '+e.message);}
}
function undo(){const a=history.pop();if(!a)return; if(a.type==='add')marks=marks.filter(m=>!a.items.includes(m));redoStack.push(a);updateMarkDisplay();updateHistoryButtons();setStatus('Last action undone.');}
function redo(){const a=redoStack.pop();if(!a)return;if(a.type==='add')marks.push(...a.items);history.push(a);updateMarkDisplay();updateHistoryButtons();setStatus('Action restored.');}
function setPage(n){currentPage=Math.max(1,Math.min(pdf?.numPages||1,n));$('pageInput').value=String(currentPage);const el=document.querySelector('.page-wrap[data-page="'+currentPage+'"]');if(el)el.scrollIntoView({block:'start',behavior:'smooth'});}
async function rerender(){if(pdfBytes)await loadDocument(pdfBytes);}
function clearSearchMarks(){pageViews.forEach(v=>v.overlay.querySelectorAll('.search-hit').forEach(e=>e.remove()));}
async function searchPdf(){
  if(!pdf)return;const q=$('searchInput').value.trim().toLowerCase();clearSearchMarks();searchMatches=[];searchIndex=-1;if(!q){setSearchCount('');return;}
  for(let n=1;n<=pdf.numPages;n++){const view=pageViews[n-1];for(const item of view.textItems||[]){const str=(item.str||'').toLowerCase();if(!str.includes(q))continue;const tx=item.transform,p1=view.viewport.convertToViewportPoint(tx[4],tx[5]),p2=view.viewport.convertToViewportPoint(tx[4]+item.width,tx[5]),h=Math.max(8,Math.hypot(tx[2],tx[3])*view.viewport.scale);const hit={page:n,x:Math.min(p1[0],p2[0]),y:Math.min(p1[1],p2[1])-h,w:Math.max(3,Math.abs(p2[0]-p1[0])),h};searchMatches.push(hit);}}
  searchMatches.forEach((m,i)=>{const el=document.createElement('div');el.className='search-hit';Object.assign(el.style,{left:m.x+'px',top:m.y+'px',width:m.w+'px',height:m.h+'px'});pageViews[m.page-1].overlay.append(el);});
  if(searchMatches.length){searchIndex=0;goToSearchMatch();setStatus('Found '+searchMatches.length+' matching text item(s).');}else{setSearchCount('0 matches');setStatus('No matches found for “'+$('searchInput').value+'”.');}
}
function setSearchCount(s){if($('searchCount'))$('searchCount').textContent=s;}
function goToSearchMatch(){if(!searchMatches.length)return;const m=searchMatches[searchIndex];setPage(m.page);setSearchCount((searchIndex+1)+' of '+searchMatches.length);pageViews.forEach(v=>v.overlay.querySelectorAll('.search-hit').forEach(e=>e.classList.remove('current')));const hits=pageViews[m.page-1].overlay.querySelectorAll('.search-hit');let local=0;for(let i=0;i<searchIndex;i++)if(searchMatches[i].page===m.page)local++;hits[local]?.classList.add('current');}
function nextSearch(delta){if(!searchMatches.length)return;searchIndex=(searchIndex+delta+searchMatches.length)%searchMatches.length;goToSearchMatch();}
function openFind(){if(!$('findDialog'))return;$('findDialog').classList.remove('hidden');$('searchInput').focus();$('searchInput').select();}
function closeFind(){$('findDialog')?.classList.add('hidden');}
$('searchBtn').onclick=()=>{if($('findDialog')?.classList.contains('hidden'))openFind();searchPdf();};
$('searchInput').addEventListener('input',searchPdf);$('searchInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();nextSearch(e.shiftKey?-1:1);}});
$('findNext').onclick=()=>nextSearch(1);$('findPrev').onclick=()=>nextSearch(-1);$('findClose').onclick=closeFind;
$('undoBtn').onclick=undo;$('redoBtn').onclick=redo;
$('openBtn').onclick=openPdf;$('welcomeOpen').onclick=openPdf;$('saveBtn').onclick=savePdf;$('removeMetaBtn').onclick=removeMetadata;
$('selectTool').onclick=()=>setTool('select');$('highlightTool').onclick=()=>setTool('highlight');$('editTextTool').onclick=()=>setTool('editText');$('addTextTool').onclick=()=>setTool('addText');
function setTool(tool){activeTool=tool;setStatus(({highlight:'Highlight: drag across the text you want to mark.',editText:'Edit text: drag across the text to cover, then enter replacement text.',addText:'Add text: drag an area, then enter text.',select:'Selection tool active.'})[tool]);['selectTool','highlightTool','editTextTool','addTextTool'].forEach(id=>$(id).classList.toggle('active',id===({select:'selectTool',highlight:'highlightTool',editText:'editTextTool',addText:'addTextTool'}[tool])));pageViews.forEach(v=>v.overlay.classList.toggle('highlighting',tool!=='select'));}

$('bookmarksBtn').onclick=()=>{$('sidebar').classList.toggle('hidden');$('sideTitle').textContent='Bookmarks';};
$('propertiesBtn').onclick=()=>{$('propertiesPanel').classList.remove('hidden');};
$('closeSidebar').onclick=()=>$('sidebar').classList.add('hidden');$('closeProperties').onclick=()=>$('propertiesPanel').classList.add('hidden');
$('zoomIn').onclick=()=>{zoom=Math.min(4,Math.round((zoom+.15)*100)/100);updateZoomLabel();rerender();};$('zoomOut').onclick=()=>{zoom=Math.max(.25,Math.round((zoom-.15)*100)/100);updateZoomLabel();rerender();};$('fitBtn').onclick=()=>{const v=pageViews[0];if(v){zoom=Math.max(.25,Math.min(4,($('viewer').clientWidth-60)/v.viewport.width*zoom));updateZoomLabel();rerender();}};
$('rotateBtn').onclick=()=>{rotation=(rotation+90)%360;rerender();};$('prevBtn').onclick=()=>setPage(currentPage-1);$('nextBtn').onclick=()=>setPage(currentPage+1);$('pageInput').onchange=()=>setPage(Number($('pageInput').value)||1);
$('aboutBtn').onclick=()=>setStatus('Think@IT PDF Reader · Offline desktop PDF viewer and annotation tool');

document.addEventListener('keydown',e=>{const mod=e.ctrlKey||e.metaKey;if(mod&&e.key.toLowerCase()==='f'){e.preventDefault();openFind();}else if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();undo();}else if(mod&&(e.key.toLowerCase()==='y'||(e.shiftKey&&e.key.toLowerCase()==='z'))){e.preventDefault();redo();}else if(e.key==='Escape')closeFind();});
updateHistoryButtons();
