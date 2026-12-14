'use strict';
// This is the entire desktop host. Game state stays in the renderer's normal
// localStorage, with the same profile and origin after upgrades or moves.
const {app, BrowserWindow, Menu, net, protocol, session} = require('electron');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const root = path.join(__dirname, 'game');
const home = 'sofianights://city/index.html';

protocol.registerSchemesAsPrivileged([{
  scheme: 'sofianights', privileges: {standard:true, secure:true, supportFetchAPI:true, stream:true}
}]);

async function localResource(request) {
  const url = new URL(request.url);
  if (url.host !== 'city' || request.method !== 'GET') return new Response(null,{status:403});
  let name;
  try { name = decodeURIComponent(url.pathname.slice(1)); }
  catch { return new Response(null,{status:400}); }
  if (!name || name.split('/').some(s=>!s || s==='.' || s==='..' || /[\\:\0]/.test(s)))
    return new Response(null,{status:403});
  const file = pathToFileURL(path.join(root,name)).href;
  const range = request.headers.get('range');
  const response = await net.fetch(file,{headers:range ? {Range:range} : {}});
  if (name!=='index.html') return response;
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', [
    "default-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:",
    "connect-src 'self' https://api.open-meteo.com https://gtfs.sofiatraffic.bg",
    "object-src 'none'", "frame-src 'none'", "base-uri 'none'", "form-action 'none'"
  ].join('; '));
  return new Response(response.body,{headers,status:response.status});
}

let win;
function openGame() {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
    return;
  }
  win = new BrowserWindow({
    title:'SofiaNights', width:1280, height:800, minWidth:640, minHeight:480,
    icon:path.join(__dirname,'icon.png'), backgroundColor:'#1a1220',
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}
  });
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(e,url)=>{if(url!==home)e.preventDefault();});
  win.webContents.on('before-input-event',(e,key)=>{
    if (key.type==='keyDown' && key.key==='F11' && !key.isAutoRepeat) {
      e.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });
  win.on('closed',()=>{win=null;});
  win.loadURL(home);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',()=>{if(app.isReady())openGame();});
  app.on('window-all-closed',()=>app.quit());
  app.whenReady().then(()=>{
    protocol.handle('sofianights',localResource);
    session.defaultSession.setPermissionCheckHandler(()=>false);
    session.defaultSession.setPermissionRequestHandler((_contents,_permission,done)=>done(false));
    if (process.platform!=='darwin') Menu.setApplicationMenu(null);
    openGame();
  });
}
