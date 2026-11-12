const { app, BrowserWindow, dialog, ipcMain, shell, protocol, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const os = require('node:os');

protocol.registerSchemesAsPrivileged([{
  scheme: 'thinkit',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
}]);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
};

async function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 980, minHeight: 650,
    title: 'Think@IT PDF Edit',
    icon: path.join(__dirname, 'assets', 'app.ico'),
    backgroundColor: '#f3f6fb',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  await win.loadURL('thinkit://app/index.html');
}


function runPdfEngine(args) {
  return new Promise((resolve, reject) => {
    const java = app.isPackaged
      ? path.join(process.resourcesPath, 'runtime', 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
      : path.join(process.env.JAVA_HOME || '', 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    const jar = app.isPackaged
      ? path.join(process.resourcesPath, 'pdf-engine', 'thinkit-pdf-engine.jar')
      : path.join(__dirname, '..', 'pdf-engine', 'target', 'thinkit-pdf-engine-1.0.0.jar');
    const child = spawn(java, ['-jar', jar, ...args], { windowsHide: true });
    let stdout = '', stderr = '';
    child.stdout.on('data', chunk => stdout += chunk.toString());
    child.stderr.on('data', chunk => stderr += chunk.toString());
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve(stdout) : reject(new Error(stderr || 'PDF engine exited with code ' + code)));
  });
}

app.whenReady().then(async () => {
  protocol.handle('thinkit', async request => {
    try {
      const pathname = decodeURIComponent(new URL(request.url).pathname);
      const filePath = path.resolve(__dirname, '.' + pathname);
      if (!filePath.startsWith(path.resolve(__dirname) + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      const ext = path.extname(filePath).toLowerCase();
      const body = await fs.readFile(filePath);
      return new Response(body, {
        status: 200,
        headers: { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' }
      });
    } catch (error) {
      console.error('Local app asset error:', error);
      return new Response('Not found', { status: 404 });
    }
  });

  await createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('pdf:open', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'PDF documents', extensions: ['pdf'] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const filePath = result.filePaths[0];
  const data = await fs.readFile(filePath);
  return { name: path.basename(filePath), path: filePath, data: data.toString('base64') };
});

ipcMain.handle('pdf:save', async (_event, payload) => {
  const result = await dialog.showSaveDialog({
    defaultPath: payload.name || 'document.pdf',
    filters: [{ name: 'PDF documents', extensions: ['pdf'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.writeFile(result.filePath, Buffer.from(payload.data, 'base64'));
  return { canceled: false, path: result.filePath };
});

ipcMain.handle('app:open-external', async (_event, url) => {
  if (typeof url === 'string' && url.startsWith('https://')) await shell.openExternal(url);
  return true;
});

ipcMain.handle('pdf:engine-inspect', async (_event, filePath) => {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath) || path.extname(filePath).toLowerCase() !== '.pdf') throw new Error('Invalid PDF path');
  return runPdfEngine(['inspect', filePath]);
});
