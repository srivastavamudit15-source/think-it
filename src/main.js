const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session } = require('electron');
const fs = require('fs/promises');
const path = require('path');
const JSZip = require('jszip');
const { getFonts } = require('font-list');

app.setName('Think@IT Writer');

let win;
let splash;
function createWindow() {
  splash = new BrowserWindow({
    width: 460, height: 300, frame: false, resizable: false,
    movable: false, center: true, show: true, alwaysOnTop: true,
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, '..', 'assets', 'think-it-writer.ico'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  splash.loadFile(path.join(__dirname, 'splash.html'));

  win = new BrowserWindow({
    width: 1440, height: 940, minWidth: 1050, minHeight: 700, show: false,
    title: 'Think@IT Writer',
    backgroundColor: '#f3f5f8',
    icon: path.join(__dirname, '..', 'assets', 'think-it-writer.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  win.once('ready-to-show', () => {
    if (splash && !splash.isDestroyed()) splash.close();
    splash = null;
    if (win && !win.isDestroyed()) win.show();
  });
  win.webContents.on('did-fail-load', (_event, code, description) => {
    console.error('Think@IT Writer failed to load:', code, description);
    if (splash && !splash.isDestroyed()) splash.close();
    splash = null;
    if (win && !win.isDestroyed()) win.show();
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('context-menu', (_event, params) => {
    const template = [];
    const flags = params.editFlags || {};
    if (params.misspelledWord) {
      const suggestions = (params.dictionarySuggestions || []).slice(0, 6);
      if (suggestions.length) {
        for (const suggestion of suggestions) {
          template.push({ label: suggestion, click: () => win.webContents.replaceMisspelling(suggestion) });
        }
      } else {
        template.push({ label: 'No spelling suggestions', enabled: false });
      }
      template.push({ type: 'separator' });
      template.push({
        label: 'Add to dictionary',
        click: () => win.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord)
      });
    }
    if (flags.canUndo) template.push({ role: 'undo' });
    if (flags.canRedo) template.push({ role: 'redo' });
    if (flags.canCut || flags.canCopy || flags.canPaste) {
      if (template.length) template.push({ type: 'separator' });
      if (flags.canCut) template.push({ role: 'cut' });
      if (flags.canCopy) template.push({ role: 'copy' });
      if (flags.canPaste) template.push({ role: 'paste' });
    }
    if (flags.canSelectAll) {
      if (template.length) template.push({ type: 'separator' });
      template.push({ role: 'selectAll' });
    }
    if (template.length) Menu.buildFromTemplate(template).popup({ window: win });
  });
}
app.whenReady().then(() => {
  session.defaultSession.setSpellCheckerEnabled(true);
  session.defaultSession.setSpellCheckerLanguages(['en-GB']);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });


function xmlEscape(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function fieldRuns(instruction, shownText) {
  return '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>' +
    '<w:r><w:instrText xml:space="preserve"> ' + xmlEscape(instruction) + ' </w:instrText></w:r>' +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
    '<w:r><w:t>' + xmlEscape(shownText) + '</w:t></w:r>' +
    '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
}
function patchWordFields(xml) {
  const fields = {
    toc: 'TOC \\o "1-3" \\h \\z \\u',
    tables: 'TOC \\h \\z \\c "Table"',
    figures: 'TOC \\h \\z \\c "Figure"',
    charts: 'TOC \\h \\z \\c "Chart"'
  };
  for (const [key, instruction] of Object.entries(fields)) {
    const token = '[[THINKIT_FIELD_' + key + ']]';
    const safeToken = token.replace(/\[/g, '\\[').replace(/\]/g, '\\]');
    const expression = new RegExp('<w:p[^>]*>[\\s\\S]*?' + safeToken + '[\\s\\S]*?<\\/w:p>');
    const paragraph = '<w:p>' + fieldRuns(instruction, 'In Word, select this field and choose Update Field to build the list.') + '</w:p>';
    xml = xml.replace(expression, paragraph);
  }
  const sequenceExpression = /<w:r[^>]*>[\s\S]*?<w:t[^>]*>\[\[THINKIT_SEQ_(Table|Figure|Chart)_(\d+)\]\]<\/w:t>[\s\S]*?<\/w:r>/g;
  xml = xml.replace(sequenceExpression, (_match, type, number) => fieldRuns('SEQ ' + type + ' \\* ARABIC', number));
  return xml;
}

function restoreWordFieldMarkers(xml) {
  const expression = /<w:p\b[^>]*>[\s\S]*?<w:instrText[^>]*>[\s\S]*?TOC[\s\S]*?<\/w:instrText>[\s\S]*?<\/w:p>/g;
  return xml.replace(expression, paragraph => {
    const instruction = paragraph.match(/<w:instrText[^>]*>([\s\S]*?)<\/w:instrText>/)?.[1] || '';
    let type = '';
    if (/\\c\s+"Table"/i.test(instruction)) type = 'tables';
    else if (/\\c\s+"Figure"/i.test(instruction)) type = 'figures';
    else if (/\\c\s+"Chart"/i.test(instruction)) type = 'charts';
    else if (/\bTOC\b/i.test(instruction)) type = 'toc';
    return type ? '<w:p><w:r><w:t>[[THINKIT_FIELD_' + type + ']]</w:t></w:r></w:p>' : paragraph;
  });
}

function stripWordTocResultParagraphs(xml) {
  // When a Word TOC field is converted into Think@IT's live TOC, remove
  // the cached TOC1-TOC9 result paragraphs so the list is not printed twice.
  if (!/\[\[THINKIT_FIELD_toc\]\]/.test(xml)) return xml;
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, paragraph =>
    /<w:pStyle\b[^>]*w:val=["']TOC[1-9]["']/.test(paragraph) ? '' : paragraph
  );
}

function stripWordTocHyperlinks(xml) {
  if (!xml) return xml;
  // Remove hyperlink wrappers only from Word TOC paragraphs, preserving text.
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, paragraph => {
    const isToc = /<w:pStyle\b[^>]*w:val=["']TOC[1-9]["']/.test(paragraph);
    if (!isToc) return paragraph;
    return paragraph
      .replace(/<w:hyperlink\b[^>]*>/g, '')
      .replace(/<\/w:hyperlink>/g, '')
      .replace(/<w:rStyle\b[^>]*w:val=["']Hyperlink["'][^>]*\/>/g, '');
  });
}

function xmlDecode(value) {
  return String(value || '').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
function extractWordPartHtml(xml) {
  if (!xml) return '';
  const paragraphs = String(xml).match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
  const decode = value => xmlDecode(String(value || '').replace(/<[^>]+>/g, ''));
  return paragraphs.map(paragraph => {
    const runs = [...paragraph.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map(match => decode(match[1])).join('');
    return runs.trim() ? '<p>' + runs.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>' : '';
  }).filter(Boolean).join('');
}
function extractWordPageLayout(xml) {
  const section = String(xml || '').match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/)?.[0] || String(xml || '');
  const size = section.match(/<w:pgSz\b([^>]*)\/?\s*>/);
  const margins = section.match(/<w:pgMar\b([^>]*)\/?\s*>/);
  const attr = (source, name) => {
    const match = source?.match(new RegExp("\\bw:" + name + "=(?:\"([^\"]+)\"|'([^']+)')"));
    return match?.[1] ?? match?.[2];
  };
  const widthTwips = Number(attr(size?.[1], 'w'));
  const heightTwips = Number(attr(size?.[1], 'h'));
  const toPx = value => Math.round(Number(value) * 96 / 1440);
  let paperSize = 'A4';
  if (widthTwips && heightTwips) {
    const w = Math.min(widthTwips, heightTwips), h = Math.max(widthTwips, heightTwips);
    if (Math.abs(w - 12240) < 80 && Math.abs(h - 15840) < 80) paperSize = 'Letter';
    else if (Math.abs(w - 12240) < 80 && Math.abs(h - 20160) < 80) paperSize = 'Legal';
  }
  const width = widthTwips || 11906, height = heightTwips || 16838;
  return {
    paperSize,
    orientation: width > height ? 'landscape' : 'portrait',
    marginPreset: 'custom',
    margins: {
      top: toPx(attr(margins?.[1], 'top') || 1440),
      right: toPx(attr(margins?.[1], 'right') || 1440),
      bottom: toPx(attr(margins?.[1], 'bottom') || 1440),
      left: toPx(attr(margins?.[1], 'left') || 1440)
    }
  };
}
function extractWordBookmarks(xml) {
  const bookmarks = [];
  const expression = /<w:bookmarkStart\b([^>]*)\/?>/g;
  let match;
  while ((match = expression.exec(xml || ''))) {
    const id = match[1].match(/\bw:id=["']([^"']+)["']/)?.[1];
    const name = match[1].match(/\bw:name=["']([^"']+)["']/)?.[1];
    if (id !== undefined && name && !name.startsWith('_')) {
      bookmarks.push({ id: String(id), name: xmlDecode(name) });
    }
  }
  return bookmarks;
}
function ensureWordBookmarkNames(xml) {
  if (!xml) return xml;
  // Word requires unique bookmark names; retain existing names and identifiers.
  const seen = new Set();
  return xml.replace(/<w:bookmarkStart\b([^>]*)\/?>/g, (tag, attrs) => {
    const match = attrs.match(/\bw:name=["']([^"']+)["']/);
    if (!match) return tag;
    const name = xmlDecode(match[1]);
    if (!seen.has(name)) { seen.add(name); return tag; }
    let suffix = 2, candidate = name + '_' + suffix;
    while (seen.has(candidate)) candidate = name + '_' + (++suffix);
    seen.add(candidate);
    return tag.replace(match[0], 'w:name="' + xmlEscape(candidate) + '"');
  });
}

function injectBookmarkImportMarkers(xml) {
  let sequence = 0;
  return String(xml || '').replace(/<w:bookmarkStart\b([^>]*)\/?\s*>/g, (tag, attrs) => {
    const id = attrs.match(/\bw:id=[\"']([^\"']+)[\"']/)?.[1];
    const name = attrs.match(/\bw:name=[\"']([^\"']+)[\"']/)?.[1];
    if (id == null || !name || name.startsWith('_')) return tag;
    const safe = xmlDecode(name).replace(/[^A-Za-z0-9_]/g, '_');
    const marker = 'THINKITBOOKMARK' + (++sequence) + 'X' + safe;
    return tag + '<w:r><w:t>' + marker + '</w:t></w:r>';
  });
}
function injectWordRenderedPageBreakMarkers(xml) {
  let sequence = 0;
  // Preserve both deliberate page breaks and Word's cached layout breaks.
  // The cached breaks help reproduce the pagination of the source DOCX.
  return String(xml || '').replace(
    new RegExp("<w:lastRenderedPageBreak\\b[^>]*\\/?\\s*>|<w:br\\b(?=[^>]*w:type=[\"']page[\"'])[^>]*\\/?\\s*>", "g"),
    () => '<w:t>THINKIT_PAGE_BREAK_' + (++sequence) + '</w:t>'
  );
}
function restoreWordRenderedPageBreakMarkers(html) {
  return String(html || '').replace(/THINKIT_PAGE_BREAK_\d+/g,
    '<span class="thinkit-page-break-marker" aria-hidden="true"></span>');
}
function restoreBookmarkImportMarkers(html) {
  return String(html || '').replace(/THINKITBOOKMARK\d+X([A-Za-z0-9_]+)/g, (_m, name) =>
    '<span class=\"thinkit-bookmark-anchor\" id=\"' + name + '\" data-thinkit-bookmark=\"' + name + '\"></span>');
}

function enableWordFieldUpdates(xml) {
  if (!xml) return xml;
  if (xml.includes('<w:updateFields')) return xml.replace(/<w:updateFields[^>]*\/>/, '<w:updateFields w:val="true"/>');
  return xml.replace('</w:settings>', '<w:updateFields w:val="true"/></w:settings>');
}

ipcMain.handle('document:save', async (_e, payload) => {
  const { html, suggestedName, format, metadata = {}, headerHtml = '', footerHtml = '', showPageNumber = false } = payload;
  const layout=metadata.layout||{};const m=layout.margins||{top:96,bottom:96,left:96,right:96};
  const ext = format === 'html' ? 'html' : 'docx';
  const result = await dialog.showSaveDialog(win, {
    title: 'Save document',
    defaultPath: suggestedName || ('Document.' + ext),
    filters: format === 'html'
      ? [{ name: 'Web document', extensions: ['html'] }]
      : [{ name: 'Word document', extensions: ['docx'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  if (format === 'html') {
    await fs.writeFile(result.filePath, html, 'utf8');
  } else {
    const htmlToDocx = require('html-to-docx');
    const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || html;
    const hasHeader = !!(headerHtml && headerHtml.replace(/<[^>]+>/g, '').trim());
    const hasFooter = !!((footerHtml && footerHtml.replace(/<[^>]+>/g, '').trim()) || showPageNumber);
    const options = {
      pageSize: (layout.paperSize==='Letter'?{width:8.5*1440,height:11*1440}:layout.paperSize==='Legal'?{width:8.5*1440,height:14*1440}:{width:8.27*1440,height:11.69*1440}),
      margins: { top: Math.round((m.top||0)*15), right: Math.round((m.right||0)*15), bottom: Math.round((m.bottom||0)*15), left: Math.round((m.left||0)*15), header: 720, footer: 720 },
      header: hasHeader, footer: hasFooter, pageNumber: !!showPageNumber,
      headerType: 'default', footerType: 'default',
      font: 'Calibri', fontSize: 24, lang: 'en-GB'
    };
    const buffer = await htmlToDocx(body, hasHeader ? headerHtml : null, options, hasFooter ? (footerHtml || '<p></p>') : null);
    const zip = await JSZip.loadAsync(buffer);
    let documentXml = await zip.file('word/document.xml').async('string');
    documentXml = patchWordFields(documentXml);
    documentXml = ensureWordBookmarkNames(documentXml);
    const documentMetadata = {
      references: Array.isArray(metadata.references) ? metadata.references : [],
      citationStyle: metadata.citationStyle || 'apa7',
      bookmarks: extractWordBookmarks(documentXml),
      headerHtml: headerHtml || '',
      footerHtml: footerHtml || '',
      showPageNumber: !!showPageNumber,
      layout
    };
    const encodedMetadata = Buffer.from(JSON.stringify(documentMetadata), 'utf8').toString('base64');
    const hiddenMetadataParagraph = '<w:p><w:r><w:rPr><w:vanish/><w:sz w:val="2"/></w:rPr><w:t>THINKIT_META:' + encodedMetadata + '</w:t></w:r></w:p>';
    if (/<w:sectPr\b/.test(documentXml)) documentXml = documentXml.replace(/<w:sectPr\b/, hiddenMetadataParagraph + '<w:sectPr');
    else documentXml = documentXml.replace('</w:body>', hiddenMetadataParagraph + '</w:body>');
    zip.file('word/document.xml', documentXml);
    const settingsFile = zip.file('word/settings.xml');
    if (settingsFile) zip.file('word/settings.xml', enableWordFieldUpdates(await settingsFile.async('string')));
    const finalBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    await fs.writeFile(result.filePath, finalBuffer);
  }
  return { canceled: false, filePath: result.filePath };
});


ipcMain.handle('document:open', async () => {
  const result = await dialog.showOpenDialog(win, {
    title: 'Open document',
    properties: ['openFile'],
    filters: [{ name: 'Documents', extensions: ['docx', 'html', 'htm', 'txt'] }]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();
  const buffer = await fs.readFile(filePath);
  let html;
  let metadata = null;
  if (ext === '.docx') {
    let docxBuffer = buffer;
    const zip = await JSZip.loadAsync(buffer);
    const documentFile = zip.file('word/document.xml');
    if (documentFile) {
      let documentXml = await documentFile.async('string');
      const originalDocumentXml = documentXml;
      const importedBookmarks = extractWordBookmarks(originalDocumentXml);
      documentXml = injectBookmarkImportMarkers(documentXml);
      documentXml = injectWordRenderedPageBreakMarkers(documentXml);
      documentXml = restoreWordFieldMarkers(documentXml);
      documentXml = stripWordTocResultParagraphs(documentXml);
      documentXml = stripWordTocHyperlinks(documentXml);
      const metaMatch = documentXml.match(/THINKIT_META:([A-Za-z0-9+/=]+)/);
      if (metaMatch) {
        try { metadata = JSON.parse(Buffer.from(metaMatch[1], 'base64').toString('utf8')); } catch {}
        documentXml = documentXml.replace(/<w:p\b[^>]*>[\s\S]*?THINKIT_META:[A-Za-z0-9+/=]+[\s\S]*?<\/w:p>/g, '');
      }
      const importedHeader = zip.file(/word\/header[0-9]+\.xml/)[0];
      const importedFooter = zip.file(/word\/footer[0-9]+\.xml/)[0];
      const headerHtml = importedHeader ? extractWordPartHtml(await importedHeader.async('string')) : '';
      const footerHtml = importedFooter ? extractWordPartHtml(await importedFooter.async('string')) : '';
      metadata = { ...(metadata || {}), headerHtml: metadata?.headerHtml || headerHtml, footerHtml: metadata?.footerHtml || footerHtml, layout: { ...extractWordPageLayout(originalDocumentXml), ...(metadata?.layout || {}) }, bookmarks: importedBookmarks };
      // Always pass the sanitised XML to Mammoth, even when no Think@IT metadata exists.
      zip.file('word/document.xml', documentXml);
      docxBuffer = await zip.generateAsync({ type: 'nodebuffer' });
    }
    const mammoth = require('mammoth');
    const converted = await mammoth.convertToHtml({ buffer: docxBuffer });
    html = restoreWordRenderedPageBreakMarkers(restoreBookmarkImportMarkers(converted.value));
  } else if (ext === '.txt') {
    html = '<p>' + buffer.toString('utf8').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/\r?\n/g, '<br>') + '</p>';
  } else {
    const source = buffer.toString('utf8');
    html = source.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || source;
  }
  return { canceled: false, html, filePath, metadata };
});

ipcMain.handle('recovery:save', async (_e, html) => {
  const recoveryPath = path.join(app.getPath('userData'), 'recovery.html');
  await fs.writeFile(recoveryPath, html, 'utf8');
  return true;
});
ipcMain.handle('recovery:load', async () => {
  try { return await fs.readFile(path.join(app.getPath('userData'), 'recovery.html'), 'utf8'); }
  catch { return null; }
});

ipcMain.handle('system:list-fonts', async () => {
  try {
    const fonts = await getFonts({ disableQuoting: true });
    return [...new Set(fonts.map(font => String(font).replace(/^["']|["']$/g, '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  } catch (error) {
    return { error: error.message, fonts: ['Arial', 'Calibri', 'Cambria', 'Courier New', 'Georgia', 'Times New Roman', 'Verdana'] };
  }
});
ipcMain.handle('proofing:set-language', async (_e, language) => {
  if (!['en-GB', 'en-US'].includes(language)) throw new Error('Unsupported proofing language');
  session.defaultSession.setSpellCheckerLanguages([language]);
  return {
    language,
    dictionaryAvailable: session.defaultSession.availableSpellCheckerLanguages.includes(language)
  };
});
ipcMain.handle('document:print-pdf', async (_e, payload = {}) => {
  const { html = '', layout = {}, headerHtml = '', footerHtml = '', showPageNumber = false } = payload;
  const printWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  const temp = path.join(app.getPath('temp'), 'thinkit-print-' + Date.now() + '.html');
  const pageSize = ['A4', 'Letter', 'Legal'].includes(layout.paperSize) ? layout.paperSize : 'A4';
  const margins = layout.margins || { top: 96, bottom: 96, left: 96, right: 96 };
  const inches = value => Math.max(0, Number(value) || 0) / 96;
  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || html;
  const existingHead = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
  const printCss = '<meta charset="utf-8"><style>' +
    '*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#222}' +
    'body{font-family:Calibri,Arial,sans-serif;font-size:12pt;line-height:1.45;overflow-wrap:anywhere}' +
    'p{margin:0 0 10px;orphans:3;widows:3}h1{font-size:24pt;margin:0 0 18px;break-after:avoid-page;page-break-after:avoid}h2{font-size:18pt;margin:14px 0 10px;break-after:avoid-page;page-break-after:avoid}h3{font-size:14pt;margin:12px 0 8px;break-after:avoid-page;page-break-after:avoid}h4{break-after:avoid-page;page-break-after:avoid}' +
    'img{max-width:100%;height:auto;break-inside:avoid}table{border-collapse:collapse;width:100%;max-width:100%;break-inside:auto;page-break-inside:auto;margin:10px 0}' +
    'tr{break-inside:avoid;page-break-inside:avoid}td,th{border:1px solid #888;padding:6px}' +
    '.thinkit-generated-field{break-inside:auto}.thinkit-page-break{break-before:page;page-break-before:always;height:0}.thinkit-page-break-marker{display:block;height:0;break-before:page;page-break-before:always}.thinkit-toc-link{display:flex;gap:6px;width:100%;color:inherit;text-decoration:none}.thinkit-toc-leader{border-bottom:1px dotted #777;flex:1}' +
    '@page{size:' + pageSize + ' ' + (layout.orientation === 'landscape' ? 'landscape' : 'portrait') + '}' +
    '@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style>';
  const documentHtml = '<!doctype html><html><head>' + existingHead + printCss + '</head><body>' + body + '</body></html>';
  await fs.writeFile(temp, documentHtml, 'utf8');
  try {
    await printWin.loadFile(temp);
    const hasHeader = !!String(headerHtml).replace(/<[^>]+>/g, '').trim();
    const hasFooter = !!String(footerHtml).replace(/<[^>]+>/g, '').trim();
    const displayHeaderFooter = hasHeader || hasFooter || !!showPageNumber;
    const headerTemplate = hasHeader
      ? '<div style="width:100%;padding:0 0.2in;font:9pt Calibri,Arial,sans-serif;color:#555;">' + headerHtml + '</div>'
      : '<div></div>';
    const pageCounter = showPageNumber ? '<span class="pageNumber"></span> / <span class="totalPages"></span>' : '';
    const footerTemplate = displayHeaderFooter
      ? '<div style="width:100%;padding:0 0.2in;font:9pt Calibri,Arial,sans-serif;color:#555;display:flex;justify-content:space-between;"><span>' + (footerHtml || '') + '</span><span>' + pageCounter + '</span></div>'
      : '<div></div>';
    const data = await printWin.webContents.printToPDF({
      printBackground: true, pageSize, landscape: layout.orientation === 'landscape',
      preferCSSPageSize: false, displayHeaderFooter, headerTemplate, footerTemplate,
      margins: { top: inches(margins.top), bottom: inches(margins.bottom), left: inches(margins.left), right: inches(margins.right) }
    });
    const result = await dialog.showSaveDialog(win, { defaultPath: 'Document.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (!result.canceled && result.filePath) await fs.writeFile(result.filePath, data);
    return { canceled: result.canceled, filePath: result.filePath };
  } finally {
    if (!printWin.isDestroyed()) printWin.close();
    try { await fs.unlink(temp); } catch {}
  }
});
ipcMain.handle('app:show-file', async (_e, filePath) => shell.showItemInFolder(filePath));