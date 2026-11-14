(() => {
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const makeId = () => 'ref-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,7);
  let references=[], citationStyle='apa7', headerHtml='', footerHtml='', showPageNumber=false;

  function loadLibrary() {
    try { const saved=JSON.parse(localStorage.getItem('thinkit-reference-library')||'[]'); if(Array.isArray(saved)) references=saved; } catch { references=[]; }
  }
  function saveLibrary() { try { localStorage.setItem('thinkit-reference-library',JSON.stringify(references)); } catch {} }
  function parseAuthors(raw) {
    return String(raw||'').split(/[;\n|]+/).map(s=>s.trim()).filter(Boolean).map(name=>{
      if(name.includes(',')){const p=name.split(',').map(x=>x.trim());return {surname:p.shift()||'',given:p.join(' ')};}
      const p=name.split(/\s+/);return {surname:p.pop()||name,given:p.join(' ')};
    });
  }
  function authorInitials(given) { return String(given||'').split(/[\s-]+/).filter(Boolean).map(x=>x[0].toUpperCase()+'.').join(' '); }
  function surname(ref) { return parseAuthors(ref.authors)[0]?.surname||ref.organisation||'Unknown author'; }
  function year(ref) { return ref.year||'n.d.'; }
  function authorsAPA(raw) {
    const a=parseAuthors(raw).map(x=>x.surname+(x.given?', '+authorInitials(x.given):''));
    if(a.length<=1)return a.join('');
    if(a.length===2)return a[0]+', & '+a[1];
    if(a.length<=20)return a.slice(0,-1).join(', ')+', & '+a[a.length-1];
    return a.slice(0,19).join(', ')+', … '+a[a.length-1];
  }
  function authorsHarvard(raw) {
    const a=parseAuthors(raw).map(x=>x.surname+(x.given?', '+x.given:''));
    if(a.length<=1)return a.join('');
    if(a.length===2)return a[0]+' and '+a[1];
    return a.slice(0,-1).join(', ')+' and '+a[a.length-1];
  }
  function formatReference(ref) {
    const apa=citationStyle==='apa7';
    const author=esc((apa?authorsAPA(ref.authors):authorsHarvard(ref.authors))||ref.organisation||'Unknown author');
    const y=year(ref), t=esc(ref.title||'Untitled');
    const link=ref.doi?'https://doi.org/'+String(ref.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i,''):(ref.url||'');
    let result='';
    if(apa) {
      const dateLabel=(ref.year||'n.d.')+((ref.month||ref.day)&&['web','newspaper'].includes(ref.type)?(ref.month?', '+ref.month:'')+(ref.day?' '+ref.day:''):'');
      const start=author+' ('+dateLabel+'). ';
      switch(ref.type) {
        case 'book': result=start+'<em>'+t+'</em>'+(ref.edition?' ('+esc(ref.edition)+' ed.)':'')+'. '+esc(ref.publisher)+'.'; break;
        case 'journal': result=start+t+'. <em>'+esc(ref.container)+'</em>'+(ref.volume?', <em>'+esc(ref.volume)+'</em>':'')+(ref.issue?'('+esc(ref.issue)+')':'')+(ref.pages?', '+esc(ref.pages):'')+'.'; break;
        case 'chapter': result=start+t+'. In '+esc(ref.editors)+(ref.editors?' (Eds.), ':'')+'<em>'+esc(ref.container)+'</em>'+(ref.pages?' (pp. '+esc(ref.pages)+')':'')+'. '+esc(ref.publisher)+'.'; break;
        case 'newspaper': result=start+t+'. <em>'+esc(ref.container)+'</em>'+(ref.pages?', '+esc(ref.pages):'')+'.'; break;
        case 'thesis': result=start+'<em>'+t+'</em> [Thesis, '+esc(ref.publisher||ref.organisation)+'].'; break;
        case 'report': result=start+'<em>'+t+'</em>'+(ref.reportNumber?' (Report No. '+esc(ref.reportNumber)+')':'')+'. '+esc(ref.publisher||ref.organisation)+'.'; break;
        default: result=start+'<em>'+t+'</em>. '+esc(ref.siteName||ref.container)+'.';
      }
      if(link)result+=' '+esc(link);
      if(ref.accessed&&ref.type==='web')result+=' (Accessed '+esc(ref.accessed)+').';
    } else {
      const start=author+' ('+y+') ';
      switch(ref.type) {
        case 'book': result=start+'<em>'+t+'</em>. '+esc(ref.edition)+'. '+esc(ref.publisher)+'.'; break;
        case 'journal': result=start+"'"+t+"', <em>"+esc(ref.container)+'</em>, '+esc(ref.volume)+(ref.issue?'('+esc(ref.issue)+')':'')+(ref.pages?', pp. '+esc(ref.pages):'')+'.'; break;
        case 'chapter': result=start+"'"+t+"', in "+esc(ref.editors)+' (ed.), <em>'+esc(ref.container)+'</em>. '+esc(ref.publisher)+(ref.pages?', pp. '+esc(ref.pages):'')+'.'; break;
        case 'newspaper': result=start+"'"+t+"', <em>"+esc(ref.container)+'</em>'+(ref.pages?', p. '+esc(ref.pages):'')+'.'; break;
        case 'report': case 'thesis': result=start+'<em>'+t+'</em>. '+esc(ref.publisher||ref.organisation)+'.'; break;
        default: result=start+"'"+t+"', "+esc(ref.siteName||ref.container)+'.';
      }
      if(link)result+=' '+esc(link);
      if(ref.accessed)result+=' (Accessed: '+esc(ref.accessed)+').';
    }
    return result.replace(/\s+/g,' ').replace(/>\s+</g,'><').trim();
  }
  function sourceForm(ref={}) {
    const types=[['book','Book'],['journal','Journal article'],['web','Web page'],['report','Report'],['chapter','Book chapter'],['newspaper','Newspaper article'],['thesis','Thesis']];
    const fields=[
      ['authors','Authors','full','Separate multiple authors with semicolons; use Surname, Given name.'],
      ['organisation','Organisation / corporate author','full','Use when the author is an organisation.'],
      ['year','Year','','2024 or n.d.'],['month','Publication month','','For web pages and newspaper items where available.'],['day','Publication day','','1–31, where available.'],['title','Title','full',''],
      ['container','Journal / book / newspaper title','full',''],
      ['siteName','Website / site name','',''],['publisher','Publisher / university','',''],
      ['editors','Editors (chapter)','',''],['volume','Volume','',''],['issue','Issue','',''],
      ['pages','Page range','',''],['edition','Edition','',''],['reportNumber','Report number','',''],
      ['doi','DOI','full','DOI or DOI URL'],['url','URL','full',''],['accessed','Accessed date','','']
    ];
    const inputs=fields.map(([key,label,span,hint])=>'<label class="'+(span==='full'?'full':'')+'">'+label+
      '<input id="ref_'+key+'" value="'+esc(ref[key]||'')+'" placeholder="'+esc(hint)+'"></label>').join('');
    return '<p class="ref-help">Enter the source details once. Think@IT will format the citation and reference entry. Leave fields that do not apply blank.</p>'+
      '<div class="ref-form-grid"><label>Source type<select id="ref_type">'+types.map(([v,l])=>'<option value="'+v+'" '+((ref.type||'book')===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><div></div>'+inputs+'</div>'+
      '<div class="ref-form-actions"><button id="refBackBtn" type="button">Back</button><button class="primary" id="refSaveBtn" type="button">Save source</button></div>';
  }
  function renderManager() {
    byId('modalTitle').textContent='Reference sources';
    byId('modalApply').style.display='none'; byId('modalCancel').textContent='Close';
    if(!references.length) {
      byId('modalBody').innerHTML='<div class="ref-toolbar"><span class="ref-help">No sources have been added yet.</span><button class="primary" id="refAddBtn">Add source</button></div>';
    } else {
      byId('modalBody').innerHTML='<div class="ref-toolbar"><span class="ref-help">'+references.length+' source(s) saved in this app.</span><button class="primary" id="refAddBtn">Add source</button></div><div class="ref-list" id="refList"></div>';
      const list=byId('refList');
      references.forEach(ref=>{
        const row=document.createElement('div');row.className='ref-card';
        const info=document.createElement('div');
        info.innerHTML='<div class="ref-card-title">'+esc(ref.title||'Untitled')+'</div><div class="ref-card-meta">'+esc(ref.type)+' · '+esc(ref.authors||ref.organisation||'No author')+' · '+esc(year(ref))+'</div>';
        const actions=document.createElement('div');actions.className='ref-card-actions';
        const edit=document.createElement('button');edit.textContent='Edit';edit.onclick=()=>editReference(ref.id);
        const remove=document.createElement('button');remove.textContent='Remove';remove.onclick=()=>{
          if(!confirm('Remove this source from the reference library?'))return;
          references=references.filter(x=>x.id!==ref.id);saveLibrary();renderManager();
        };
        actions.append(edit,remove);row.append(info,actions);list.appendChild(row);
      });
    }
    byId('refAddBtn').onclick=()=>editReference(null);
  }
  function editReference(id) {
    const old=references.find(x=>x.id===id)||{type:'book'};
    byId('modalTitle').textContent=id?'Edit reference source':'Add reference source';
    byId('modalBody').innerHTML=sourceForm(old);
    byId('modalApply').style.display='none';byId('modalCancel').textContent='Close';
    byId('refBackBtn').onclick=renderManager;
    byId('refSaveBtn').onclick=()=>{
      const v=k=>byId('ref_'+k).value.trim();
      const item={id:old.id||makeId(),type:v('type'),authors:v('authors'),organisation:v('organisation'),year:v('year'),title:v('title'),
        container:v('container'),siteName:v('siteName'),publisher:v('publisher'),editors:v('editors'),volume:v('volume'),
        issue:v('issue'),pages:v('pages'),edition:v('edition'),reportNumber:v('reportNumber'),doi:v('doi'),url:v('url'),accessed:v('accessed')};
      if(!item.title){alert('Please enter the source title.');return;}
      if(!item.authors&&!item.organisation){alert('Please enter an author or organisation.');return;}
      const i=references.findIndex(x=>x.id===item.id);if(i>=0)references[i]=item;else references.push(item);
      saveLibrary();renderManager();
    };
  }
  function openManager(){showModal('Reference sources','',()=>{});renderManager();}
  function inText(ref) {
    const people=parseAuthors(ref.authors),y=year(ref);
    const author=people.length?people.map(x=>x.surname):[ref.organisation||'Unknown author'];
    if(citationStyle==='apa7') {
      const label=author.length>2?author[0]+' et al.':author.length===2?author[0]+' & '+author[1]:author[0];
      return '('+label+', '+y+')';
    }
    const label=author.length>2?author[0]+' et al.':author.length===2?author[0]+' and '+author[1]:author[0];
    return '('+label+' '+y+')';
  }
  function chooseSource(title,callback) {
    if(!references.length){alert('Add at least one source first.');return;}
    showModal(title,'<div class="ref-list" id="refPicker"></div>',()=>{});
    byId('modalApply').style.display='none';byId('modalCancel').textContent='Close';
    references.forEach(ref=>{
      const b=document.createElement('button');b.className='ref-card';b.style.width='100%';b.style.textAlign='left';
      b.innerHTML='<span><strong>'+esc(ref.title)+'</strong><br><small>'+esc(surname(ref))+' · '+esc(year(ref))+'</small></span><span>Insert ›</span>';
      b.onclick=()=>{closeModal();callback(ref);};byId('refPicker').appendChild(b);
    });
  }
  function sortedReferences(){return references.slice().sort((a,b)=>surname(a).toLowerCase().localeCompare(surname(b).toLowerCase()));}
  function insertBibliography() {
    const title=citationStyle==='apa7'?'References':'Reference list';
    const entries=sortedReferences().map(ref=>'<p class="thinkit-bibliography-entry">'+formatReference(ref)+'</p>').join('');
    exec('insertHTML','<div class="thinkit-generated-field" data-thinkit-generated-field="bibliography" contenteditable="false"><h2 class="thinkit-field-title">'+title+'</h2>'+(entries||'<p>No sources have been added.</p>')+'</div><p><br></p>');
  }
  function headingNodes() { return Array.from(editor.querySelectorAll('h1,h2,h3')).filter(node=>!node.closest('.thinkit-generated-field')); }
  function assignHeadingIds() {
    let i=0;headingNodes().forEach(node=>{if(!node.id)node.id='thinkit-heading-'+(++i);});
  }
  function generatedField(type) {
    assignHeadingIds();
    let title='', entries=[];
    if(type==='toc') {
      title='Table of Contents';
      assignHeadingIds();
      entries=headingNodes().map(node=>{
        const level=Number(node.tagName.slice(1));
        const pageHeight=Number(window.thinkitPagination?.pageHeights?.A4)||1122;
        const editorTop=editor.getBoundingClientRect().top;
        const page=Math.max(1,Math.floor(Math.max(0,node.getBoundingClientRect().top-editorTop)/pageHeight)+1);
        return '<p class="thinkit-toc-entry level-'+level+'"><a class="thinkit-toc-link" href="#'+esc(node.id)+'"><span class="thinkit-toc-label">'+esc(node.innerText.trim())+'</span><span class="thinkit-toc-leader"></span><span class="thinkit-toc-page">'+page+'</span></a></p>';
      });
    } else {
      const label={tables:'Table',figures:'Figure',charts:'Chart'}[type];
      title={tables:'List of Tables',figures:'List of Figures',charts:'List of Charts'}[type];
      entries=Array.from(document.querySelectorAll('#editor .thinkit-caption[data-caption-type="'+label+'"]')).map(node=>
        '<p class="thinkit-list-entry"><a href="#'+esc(node.id)+'">'+esc(node.innerText.trim())+'</a></p>');
    }
    return '<div class="thinkit-generated-field" data-thinkit-generated-field="'+type+'" contenteditable="false"><h2 class="thinkit-field-title">'+title+'</h2>'+
      (entries.length?entries.join(''):'<p class="ref-help">No matching headings or captions yet. Add them, then select Update Fields.</p>')+'</div>';
  }
  function refreshGeneratedFields(markDirty=true) {
    document.querySelectorAll('#editor .thinkit-generated-field').forEach(node=>{
      const type=node.dataset.thinkitGeneratedField;
      if(['toc','tables','figures','charts'].includes(type))node.outerHTML=generatedField(type);
      else if(type==='bibliography') {
        const title=citationStyle==='apa7'?'References':'Reference list';
        node.innerHTML='<h2 class="thinkit-field-title">'+title+'</h2>'+sortedReferences().map(ref=>'<p class="thinkit-bibliography-entry">'+formatReference(ref)+'</p>').join('');
      }
    });
    if(markDirty&&typeof setDirty==='function')setDirty();
  }
  function addField(type){exec('insertHTML',generatedField(type));}
  function addCaption() {
    let selectedTarget=window.getSelection()?.rangeCount?window.getSelection().getRangeAt(0).commonAncestorContainer:null;
    if(selectedTarget&&selectedTarget.nodeType===Node.TEXT_NODE)selectedTarget=selectedTarget.parentElement;
    const selectedTable=selectedTarget?.closest?.('#editor table')||null;
    const selectedImage=selectedTarget?.closest?.('#editor img')||null;
    showModal('Insert caption','<label>Caption type<select id="captionType"><option>Table</option><option>Figure</option><option>Chart</option></select></label><label>Caption text<input id="captionText" placeholder="Describe the table, figure or chart"></label><p class="ref-help">Select a table or image first to position the caption beside it.</p>',()=>{
      const type=byId('captionType').value,text=byId('captionText').value.trim();if(!text)return;
      const n=document.querySelectorAll('#editor .thinkit-caption[data-caption-type="'+type+'"]').length+1;
      const id='thinkit-caption-'+type.toLowerCase()+'-'+n+'-'+Date.now().toString(36);
      const markup='<p class="thinkit-caption" id="'+id+'" data-caption-type="'+type+'"><span class="thinkit-caption-label">'+type+' </span><span data-thinkit-sequence="'+type+'" data-thinkit-number="'+n+'">'+n+'</span>. '+esc(text)+'</p>';
      if(selectedTable)selectedTable.insertAdjacentHTML('beforebegin',markup);
      else if(selectedImage)selectedImage.insertAdjacentHTML('afterend',markup);
      else exec('insertHTML',markup+'<p><br></p>');
      setDirty();refreshGeneratedFields(false);
    });
  }
  let previewPageCount=1,previewPageHeight=1122;
  function renderRepeatingPageBands(){
    const host=byId('repeatingPageBands');if(!host)return;
    host.innerHTML='';
    const headerContent=headerHtml||'';
    const footerContent=(footerHtml||'')+(showPageNumber?'<div class="page-number-preview">Page <span class="preview-page-number"></span></div>':'');
    for(let page=2;page<=previewPageCount;page++){
      if(headerContent){
        const header=document.createElement('div');header.className='repeated-page-header';header.style.top=((page-1)*previewPageHeight)+'px';header.innerHTML=headerContent;host.appendChild(header);
      }
      if(footerContent){
        const footer=document.createElement('div');footer.className='repeated-page-footer';footer.style.top=(page*previewPageHeight-64)+'px';footer.innerHTML=footerContent;const number=footer.querySelector('.preview-page-number');if(number)number.textContent=String(page);host.appendChild(footer);
      }
    }
  }
  document.addEventListener('thinkit:pagecount',event=>{
    previewPageCount=Math.max(1,event.detail?.pageCount||1);
    previewPageHeight=event.detail?.pageHeight||1122;
    renderRepeatingPageBands();
  });
  function updateHeaderFooterPreview() {
    const header=byId('headerPreview'),footer=byId('footerPreview');
    if(header)header.innerHTML=headerHtml||'';
    if(footer)footer.innerHTML=(footerHtml||'')+(showPageNumber?'<div class="page-number-preview">Page 1</div>':'');
    renderRepeatingPageBands();
  }
  function editHeaderFooter(kind) {
    const isHeader=kind==='header',label=isHeader?'Header':'Footer',current=isHeader?headerHtml:footerHtml;
    const markup='<p class="hf-note">This is the document’s default '+label.toLowerCase()+' and will repeat on every page in the exported Word document.</p>'+
      '<div class="hf-toolbar"><button type="button" data-hf-cmd="bold"><b>B</b></button><button type="button" data-hf-cmd="italic"><i>I</i></button><button type="button" data-hf-cmd="underline"><u>U</u></button><button type="button" data-hf-cmd="justifyLeft">Align left</button><button type="button" data-hf-cmd="justifyCenter">Centre</button><button type="button" data-hf-cmd="justifyRight">Align right</button></div>'+
      '<div id="hfEditor" class="hf-editor" contenteditable="true">'+(current||'<p><br></p>')+'</div>'+
      '<p class="hf-note">Use Insert &gt; Page Number to add automatic numbering to the PDF and Word footers.</p>';
    showModal('Edit '+label,markup,()=>{
      const value=byId('hfEditor').innerHTML.trim();
      if(isHeader)headerHtml=value;else footerHtml=value;
      updateHeaderFooterPreview();setDirty();
    });
    byId('modal').classList.add('modal-wide');
    document.querySelectorAll('[data-hf-cmd]').forEach(b=>b.onclick=()=>{byId('hfEditor').focus();document.execCommand(b.dataset.hfCmd,false,null);});
    byId('modalClose').onclick=()=>{byId('modal').classList.remove('modal-wide');closeModal();};
    byId('modalCancel').onclick=()=>{byId('modal').classList.remove('modal-wide');closeModal();};
    byId('modalApply').onclick=()=>{const action=modalAction;try{if(action)action();}catch(error){console.error('Header/footer update failed:',error);alert('The header or footer could not be updated. Please try again.');}finally{byId('modal').classList.remove('modal-wide');closeModal();}};
  }
  async function populateFonts() {
    const select=byId('fontFamily');if(!select)return;
    const old=select.value;
    try {
      const result=await window.wordforge.getInstalledFonts();
      const fonts=Array.isArray(result)?result:(Array.isArray(result?.fonts)?result.fonts:[]);
      const items=[...new Set(fonts.map(x=>String(x).trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
      if(items.length) {
        select.innerHTML='';
        items.forEach(font=>{const opt=document.createElement('option');opt.value=font;opt.textContent=font;opt.style.fontFamily='"'+font.replace(/"/g,'')+'"';select.appendChild(opt);});
      }
      if([...select.options].some(o=>o.value===old))select.value=old;
      else if([...select.options].some(o=>o.value==='Calibri'))select.value='Calibri';
    } catch { select.title='Could not load all installed fonts; showing the standard list.'; }
  }
  function getExportHtml() {
    const clone=editor.cloneNode(true);
    clone.querySelectorAll('.thinkit-generated-field').forEach(node=>{
      const type=node.dataset.thinkitGeneratedField;
      if(['toc','tables','figures','charts'].includes(type))node.outerHTML='<p>[[THINKIT_FIELD_'+type+']]</p>';
    });
    clone.querySelectorAll('[data-thinkit-sequence]').forEach(node=>{
      node.textContent='[[THINKIT_SEQ_'+node.dataset.thinkitSequence+'_'+node.dataset.thinkitNumber+']]';
    });
    return '<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;line-height:1.45}table{border-collapse:collapse}td,th{border:1px solid #888;padding:6px}p.thinkit-caption{text-align:center}h1{mso-outline-level:1}h2{mso-outline-level:2}h3{mso-outline-level:3}</style></head><body>'+clone.innerHTML+'</body></html>';
  }
  function getPdfExportHtml() {
    const clone=editor.cloneNode(true);
    clone.querySelectorAll('[data-thinkit-sequence]').forEach(node=>{
      node.textContent=node.dataset.thinkitNumber||node.textContent;
    });
    clone.querySelectorAll('.thinkit-bookmark-anchor').forEach(node=>{
      node.removeAttribute('contenteditable');
    });
    const styles='body{font-family:Calibri,Arial,sans-serif;font-size:12pt;line-height:1.45;color:#222}p{margin:0 0 10px;orphans:3;widows:3}h1{font-size:24pt;margin:0 0 18px;break-after:avoid-page}h2{font-size:18pt;margin:14px 0 10px;break-after:avoid-page}h3{font-size:14pt;margin:12px 0 8px;break-after:avoid-page}h4{break-after:avoid-page}table{border-collapse:collapse;width:100%;margin:10px 0;max-width:100%}td,th{border:1px solid #888;padding:6px}tr{break-inside:avoid}img{max-width:100%;height:auto;break-inside:avoid}.thinkit-page-break{break-before:page;page-break-before:always;height:0}.thinkit-page-break-marker{display:block;height:0;break-before:page;page-break-before:always}.thinkit-generated-field{break-inside:auto}.thinkit-toc-entry{display:flex;gap:6px;align-items:baseline}.thinkit-toc-link{display:flex;gap:6px;align-items:baseline;width:100%;color:inherit;text-decoration:none}.thinkit-toc-leader{border-bottom:1px dotted #777;flex:1;min-width:12px}.thinkit-toc-page{white-space:nowrap}.thinkit-toc-entry.level-2{padding-left:18px}.thinkit-toc-entry.level-3{padding-left:36px}.thinkit-toc-entry.level-4{padding-left:54px}';
    return '<!doctype html><html><head><meta charset="utf-8"><style>'+styles+'</style></head><body>'+clone.innerHTML+'</body></html>';
  }
  function getDocumentMeta(){return {references,citationStyle,headerHtml,footerHtml,showPageNumber};}
  function restoreImportedMarkup() {
    Array.from(editor.querySelectorAll('p')).forEach(node=>{
      const text=node.innerText.trim();
      const field=text.match(/^\[\[THINKIT_FIELD_(toc|tables|figures|charts)\]\]$/);
      if(field){node.outerHTML=generatedField(field[1]);return;}
      const caption=text.match(/^(Table|Figure|Chart)\s+(\d+)\.\s*(.*)$/);
      if(caption){
        const type=caption[1],number=caption[2],description=caption[3];
        node.classList.add('thinkit-caption');
        node.dataset.captionType=type;
        if(!node.id)node.id='thinkit-caption-'+type.toLowerCase()+'-'+number+'-'+Date.now().toString(36);
        node.innerHTML='<span class="thinkit-caption-label">'+type+' </span><span data-thinkit-sequence="'+type+'" data-thinkit-number="'+number+'">'+number+'</span>. '+esc(description);
      }
    });
  }
  function resetDocument() {
    headerHtml='';footerHtml='';showPageNumber=false;citationStyle='apa7';
    byId('citationStyle').value='apa7';
    byId('pageNoBtn').classList.remove('primary');updateHeaderFooterPreview();
  }
  function applyDocumentMeta(meta) {
    if(meta) {
      if(Array.isArray(meta.references)){references=meta.references;saveLibrary();}
      citationStyle=meta.citationStyle==='harvard'?'harvard':'apa7';
      headerHtml=meta.headerHtml||'';footerHtml=meta.footerHtml||'';showPageNumber=!!meta.showPageNumber;
    } else {
      resetDocument();
    }
    byId('citationStyle').value=citationStyle;
    byId('pageNoBtn').classList.toggle('primary',showPageNumber);
    restoreImportedMarkup();updateHeaderFooterPreview();
    refreshGeneratedFields(false);
  }
  function initialise() {
    loadLibrary();
    byId('citationStyle').onchange=e=>{citationStyle=e.target.value;refreshGeneratedFields();};
    byId('manageSourcesBtn').onclick=openManager;
    byId('insertCitationBtn').onclick=()=>chooseSource('Insert citation',ref=>exec('insertText',inText(ref)));
    byId('insertBibliographyBtn').onclick=insertBibliography;
    byId('insertTocBtn').onclick=()=>addField('toc');
    byId('insertCaptionBtn').onclick=addCaption;
    byId('insertListTablesBtn').onclick=()=>addField('tables');
    byId('insertListFiguresBtn').onclick=()=>addField('figures');
    byId('insertListChartsBtn').onclick=()=>addField('charts');
    byId('updateFieldsBtn').onclick=()=>refreshGeneratedFields();
    byId('headerBtn').onclick=()=>editHeaderFooter('header');
    byId('footerBtn').onclick=()=>editHeaderFooter('footer');
    byId('headerPreview').ondblclick=()=>editHeaderFooter('header');
    byId('footerPreview').ondblclick=()=>editHeaderFooter('footer');
    byId('pageNoBtn').onclick=()=>{
      showPageNumber=!showPageNumber;byId('pageNoBtn').classList.toggle('primary',showPageNumber);
      updateHeaderFooterPreview();setDirty();alert(showPageNumber?'Automatic page numbering will be added to the PDF and Word footers.':'Automatic page numbering is disabled.');
    };
    populateFonts();
  }
  window.thinkitFeatures={
    getExportHtml,getPdfExportHtml,getDocumentMeta,applyDocumentMeta,resetDocument,
    getHeaderHtml:()=>headerHtml,getFooterHtml:()=>footerHtml,getShowPageNumber:()=>showPageNumber
  };
  initialise();
})();