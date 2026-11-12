const { app, BrowserWindow, dialog, ipcMain, protocol } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.ico':'image/x-icon', '.png':'image/png', '.woff2':'font/woff2' };
protocol.registerSchemesAsPrivileged([{ scheme:'thinkit', privileges:{ standard:true, secure:true, supportFetchAPI:true, corsEnabled:true, stream:true } }]);
function createWindow(){
 const win=new BrowserWindow({width:1440,height:920,minWidth:980,minHeight:650,title:'Think@IT PDF Edit',icon:path.join(__dirname,'assets','app.ico'),backgroundColor:'#f3f6fb',webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 win.loadURL('thinkit://app/index.html');
 win.webContents.on('did-fail-load',(_e,code,desc,url)=>console.error('Window load failed',code,desc,url));
 win.webContents.on('render-process-gone',(_e,details)=>console.error('Renderer process exited',details));
}
app.whenReady().then(()=>{
 protocol.handle('thinkit',async request=>{
  try{const url=new URL(request.url);const rel=decodeURIComponent(url.pathname).replace(/^\\/+/, '');const base=path.resolve(__dirname);const target=path.resolve(base,rel);if(target!==base&&!target.startsWith(base+path.sep))return new Response('Forbidden',{status:403});const data=await fs.readFile(target);return new Response(data,{headers:{'Content-Type':MIME[path.extname(target).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store'}});}
  catch(error){console.error('Protocol file error',error);return new Response('Not found',{status:404});}
 });
 createWindow();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow();});
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
ipcMain.handle('pdf:open',async()=>{const result=await dialog.showOpenDialog({properties:['openFile'],filters:[{name:'PDF documents',extensions:['pdf']}]});if(result.canceled||!result.filePaths[0])return null;const filePath=result.filePaths[0];const data=await fs.readFile(filePath);return{name:path.basename(filePath),path:filePath,data:data.toString('base64')};});
ipcMain.handle('pdf:save',async(_event,payload)=>{const result=await dialog.showSaveDialog({defaultPath:payload.name||'document.pdf',filters:[{name:'PDF documents',extensions:['pdf']}]});if(result.canceled||!result.filePath)return{canceled:true};await fs.writeFile(result.filePath,Buffer.from(payload.data,'base64'));return{canceled:false,path:result.filePath};});