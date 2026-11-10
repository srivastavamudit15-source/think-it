const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session } = require('electron');
const fs = require('fs/promises');
const path = require('path');

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 940, minWidth: 1050, minHeight: 700,
    backgroundColor: '#f3f5f8',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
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

ipcMain.handle('document:save', async (_e, { html, suggestedName, format }) => {
  const ext = format === 'html' ? 'html' : 'docx';
  const result = await dialog.showSaveDialog(win, {
    title: 'Save document',
    defaultPath: suggestedName || `Document.${ext}`,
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
    const buffer = await htmlToDocx(body, null, {
      pageSize: { width: 8.5 * 1440, height: 11 * 1440 },
      margins: { top: 1440, right: 1440, bottom: 1440, left: 1440 }
    });
    await fs.writeFile(result.filePath, buffer);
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
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const converted = await mammoth.convertToHtml({ buffer });
    html = converted.value;
  } else if (ext === '.txt') {
    html = `<p>${buffer.toString('utf8').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/\r?\n/g, '<br>')}</p>`;
  } else {
    const source = buffer.toString('utf8');
    html = source.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] || source;
  }
  return { canceled: false, html, filePath };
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
ipcMain.handle('proofing:set-language', async (_e, language) => {
  if (!['en-GB', 'en-US'].includes(language)) throw new Error('Unsupported proofing language');
  session.defaultSession.setSpellCheckerLanguages([language]);
  return {
    language,
    dictionaryAvailable: session.defaultSession.availableSpellCheckerLanguages.includes(language)
  };
});
ipcMain.handle('document:print-pdf', async (_e, html) => {
  const { BrowserWindow } = require('electron');
  const printWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  const temp = path.join(app.getPath('temp'), `wordforge-print-${Date.now()}.html`);
  await fs.writeFile(temp, html, 'utf8');
  await printWin.loadFile(temp);
  const data = await printWin.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { top: 0.6, bottom: 0.6, left: 0.7, right: 0.7 } });
  const result = await dialog.showSaveDialog(win, { defaultPath: 'Document.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (!result.canceled && result.filePath) await fs.writeFile(result.filePath, data);
  await printWin.close();
  try { await fs.unlink(temp); } catch {}
  return { canceled: result.canceled, filePath: result.filePath };
});
ipcMain.handle('app:show-file', async (_e, filePath) => shell.showItemInFolder(filePath));