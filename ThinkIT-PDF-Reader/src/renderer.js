import * as pdfjsLib from '../node_modules/pdfjs-dist/build/pdf.mjs';
import { PDFDocument, rgb } from '../node_modules/pdf-lib/es/index.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../node_modules/pdfjs-dist/build/pdf.worker.mjs', import.meta.url).toString();
const $ = id => document.getElementById(id);
let pdf = null, pdfBytes = null, fileName = '', zoom = 1, rotation = 0, currentPage = 1, activeTool = 'select', marks = [], pageViews = [];
const colour = hex => ({r:parseInt(hex.slice(1,3),16)/255,g:parseInt(hex.slice(3,5),16)/255,b:parseInt(hex.slice(5,7),16)/255});
const setStatus = s => $('status').textContent = s;
const b64 = bytes => { let out=''; for(let i=0;i<bytes.length;i+=0x8000) out += String.fromCharCode(...bytes.subarray(i,i+0x8000)); return btoa(out); };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function openPdf() {
  try {
    setStatus('Opening PDF…');
    const file = await window.thinkit.openPdf();
    if (!file) { setStatus('Ready'); return; }
    if (!file.data) throw new Error('The selected file could not be read.');
    fileName = file.name; pdfBytes = fromB64(file.data); marks = []; rotation = 0; zoom = 1; currentPage = 1;
    await loadDocument(pdfBytes);
    $('filename').textContent = file.name; $('welcome').style.display = 'none'; setStatus('Opened ' + file.name);
  } catch (error) {
    console.error('PDF open failed:', error);
    setStatus('Could not open PDF: ' + (error?.message || String(error)));
    alert('Think@IT PDF Edit could not open this file.\\n\\n' + (error?.message || String(error)) + '\\n\\nCheck that it is a valid, unencrypted PDF.');
  }
}
async function loadDocument(bytes) {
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
    pageViews.push({page,wrap,canvas,overlay,viewport});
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
function startMark(e,pageNum,overlay){
  if(activeTool!=='highlight')return;const r=overlay.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const mark={page:pageNum,x,y,w:0,h:0,color:$('highlightColor').value};const el=document.createElement('div');el.className='mark';el.style.left=x+'px';el.style.top=y+'px';el.style.background=mark.color;overlay.append(el);
  const move=ev=>{const xx=ev.clientX-r.left,yy=ev.clientY-r.top;mark.x=Math.min(x,xx);mark.y=Math.min(y,yy);mark.w=Math.abs(xx-x);mark.h=Math.abs(yy-y);Object.assign(el.style,{left:mark.x+'px',top:mark.y+'px',width:mark.w+'px',height:mark.h+'px'});};
  const end=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);if(mark.w>3&&mark.h>3){marks.push(mark);setStatus('Highlight added. Save As to embed it in the PDF.');}else el.remove();};window.addEventListener('pointermove',move);window.addEventListener('pointerup',end,{once:true});
}
function updateMarkDisplay(){marks.forEach(m=>{const view=pageViews[m.page-1];if(!view)return;const el=document.createElement('div');el.className='mark';Object.assign(el.style,{left:m.x+'px',top:m.y+'px',width:m.w+'px',height:m.h+'px',background:m.color});view.overlay.append(el);});}
async function savePdf(){
  if(!pdfBytes)return;try{const doc=await PDFDocument.load(pdfBytes);for(const m of marks){const p=doc.getPage(m.page-1),size=p.getSize(),v=pageViews[m.page-1];const sx=size.width/v.viewport.width,sy=size.height/v.viewport.height,c=colour(m.color);p.drawRectangle({x:m.x*sx,y:size.height-(m.y+m.h)*sy,width:m.w*sx,height:m.h*sy,color:rgb(c.r,c.g,c.b),opacity:.35,borderOpacity:0});}
    const out=await doc.save();const result=await window.thinkit.savePdf({name:fileName.replace(/\.pdf$/i,'')+'-edited.pdf',data:b64(out)});if(!result.canceled)setStatus('Saved: '+result.path);
  }catch(e){setStatus('Save failed: '+e.message);}
}
function setPage(n){currentPage=Math.max(1,Math.min(pdf?.numPages||1,n));$('pageInput').value=String(currentPage);const el=document.querySelector('.page-wrap[data-page="'+currentPage+'"]');if(el)el.scrollIntoView({block:'start',behavior:'smooth'});}
async function rerender(){if(pdfBytes)await loadDocument(pdfBytes);}
async function searchPdf(){
  if(!pdf)return;const q=$('searchInput').value.trim().toLowerCase();if(!q)return;
  for(let n=currentPage;n<=pdf.numPages;n++){const page=await pdf.getPage(n);const text=await page.getTextContent();const joined=text.items.map(x=>x.str).join(' ').toLowerCase();if(joined.includes(q)){setPage(n);setStatus('Found “'+$('searchInput').value+'” on page '+n);return;}}
  for(let n=1;n<currentPage;n++){const page=await pdf.getPage(n);const text=await page.getTextContent();const joined=text.items.map(x=>x.str).join(' ').toLowerCase();if(joined.includes(q)){setPage(n);setStatus('Found “'+$('searchInput').value+'” on page '+n);return;}}
  setStatus('No match found for “'+$('searchInput').value+'”.');
}
$('searchBtn').onclick=searchPdf;$('searchInput').addEventListener('keydown',e=>{if(e.key==='Enter')searchPdf();});
$('openBtn').onclick=openPdf;$('welcomeOpen').onclick=openPdf;$('saveBtn').onclick=savePdf;$('removeMetaBtn').onclick=removeMetadata;
$('selectTool').onclick=()=>{activeTool='select';$('selectTool').classList.add('active');$('highlightTool').classList.remove('active');pageViews.forEach(v=>v.overlay.classList.remove('highlighting'));};
$('highlightTool').onclick=()=>{activeTool='highlight';$('highlightTool').classList.add('active');$('selectTool').classList.remove('active');pageViews.forEach(v=>v.overlay.classList.add('highlighting'));};
$('bookmarksBtn').onclick=()=>{$('sidebar').classList.toggle('hidden');$('sideTitle').textContent='Bookmarks';};
$('propertiesBtn').onclick=()=>{$('propertiesPanel').classList.remove('hidden');};
$('closeSidebar').onclick=()=>$('sidebar').classList.add('hidden');$('closeProperties').onclick=()=>$('propertiesPanel').classList.add('hidden');
$('zoomIn').onclick=()=>{zoom=Math.min(2.5,zoom+.15);rerender();};$('zoomOut').onclick=()=>{zoom=Math.max(.4,zoom-.15);rerender();};$('fitBtn').onclick=()=>{const v=pageViews[0];if(v){zoom=Math.max(.4,Math.min(2.2,($('viewer').clientWidth-60)/v.viewport.width*zoom));rerender();}};
$('rotateBtn').onclick=()=>{rotation=(rotation+90)%360;rerender();};$('prevBtn').onclick=()=>setPage(currentPage-1);$('nextBtn').onclick=()=>setPage(currentPage+1);$('pageInput').onchange=()=>setPage(Number($('pageInput').value)||1);
$('aboutBtn').onclick=()=>setStatus('Think@IT PDF Reader · Offline desktop PDF viewer and annotation tool');
