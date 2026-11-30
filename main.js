const { app, BrowserWindow, ipcMain, globalShortcut, screen, shell, Tray, Menu, nativeImage, clipboard } = require('electron');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { execFile, spawn } = require('child_process');
const si = require('systeminformation');
const loudness = require('loudness');

if (!app.requestSingleInstanceLock()) app.quit();

let win, tray;
const W = 920, H = 720;
const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v) || 0));
const ps = cmd => new Promise(res => execFile('powershell.exe',
  ['-NoProfile', '-NonInteractive', '-Command', cmd],
  { windowsHide: true, maxBuffer: 1 << 20 }, (e, out) => res(e ? '' : String(out))));

function place() {
  const d = screen.getPrimaryDisplay().bounds; // full screen, so the panel sits flush on the bottom edge
  win.setBounds({ x: Math.round(d.x + (d.width - W) / 2), y: d.y + d.height - H, width: W, height: H });
}

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: W, height: H, frame: false, transparent: true, resizable: false,
    skipTaskbar: true, hasShadow: false, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  place();
  win.setIgnoreMouseEvents(true, { forward: true }); // transparent areas pass clicks to the desktop
  win.loadFile('index.html');
  win.once('ready-to-show', () => win.show());
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  screen.on('display-metrics-changed', place);

  globalShortcut.register('Control+Alt+Space', () => win.webContents.send('toggle'));
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 16, height: 16 }));
  tray.setToolTip('Control Centre');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Toggle panel (Ctrl+Alt+Space)', click: () => win.webContents.send('toggle') },
    { label: 'Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: i => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]));
});
app.on('will-quit', () => globalShortcut.unregisterAll());

ipcMain.on('ignore', (e, v) => v ? win.setIgnoreMouseEvents(true, { forward: true }) : win.setIgnoreMouseEvents(false));

ipcMain.handle('stats', async () => {
  try {
    const [load, temp, mem, drv, net, bat, gfx] = await Promise.all([
      si.currentLoad(), si.cpuTemperature(), si.mem(), si.fsSize(), si.networkStats('*'), si.battery(), si.graphics()]);
    const g = (gfx.controllers || [])[0] || {};
    const n = [...net].sort((a, b) => ((b.rx_sec || 0) + (b.tx_sec || 0)) - ((a.rx_sec || 0) + (a.tx_sec || 0)))[0] || {};
    return {
      cpu: load.currentLoad, cpuT: temp.main || null,
      gpu: g.utilizationGpu ?? null, gpuT: g.temperatureGpu ?? null, gpuName: g.model || null,
      vramTotal: g.memoryTotal || g.vram || null, vramUsed: g.memoryUsed ?? null,
      ramUsed: mem.active / 1e9, ramTotal: mem.total / 1e9,
      drives: drv.map(d => ({ mount: d.mount || d.fs, fsType: d.type, size: d.size, used: d.used, use: d.use })),
      dl: (n.rx_sec || 0) * 8 / 1e6, ul: (n.tx_sec || 0) * 8 / 1e6, iface: n.iface || null,
      hasBattery: !!bat.hasBattery, batt: bat.percent, charging: !!bat.isCharging, ac: !!bat.acConnected,
      timeLeft: bat.timeRemaining ?? null,
      health: (bat.maxCapacity && bat.designedCapacity) ? bat.maxCapacity / bat.designedCapacity * 100 : null,
      cycles: bat.cycleCount ?? null
    };
  } catch { return { cpu: 0, ramUsed: 0, ramTotal: 1, drives: [], dl: 0, ul: 0, hasBattery: false }; }
});

ipcMain.handle('vol:get', async () => { try { return { vol: await loudness.getVolume(), muted: await loudness.getMuted() }; } catch { return { vol: 50, muted: false }; } });
ipcMain.handle('vol:set', async (e, v, m) => { try { await loudness.setVolume(clamp(v, 0, 100)); await loudness.setMuted(!!m); } catch {} });

const PW = {
  'Lock': ['rundll32.exe', ['user32.dll,LockWorkStation']],
  'Sleep': ['rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']],
  'Hibernate': ['shutdown.exe', ['/h']],
  'Sign out': ['shutdown.exe', ['/l']],
  'Shut down': ['shutdown.exe', ['/s', '/t', '0']],
  'Restart': ['shutdown.exe', ['/r', '/t', '0']]
};
ipcMain.handle('power', (e, n) => {
  if (PW[n]) execFile(...PW[n]);
  else if (n === 'Switch user') execFile('tsdiscon.exe');
  else if (/^Update/.test(n)) shell.openExternal('ms-settings:windowsupdate');
});

// Allowlist only: the page can never ask for an arbitrary command.
const L = {
  'Task Manager': 'taskmgr.exe', 'File Explorer': 'explorer.exe', 'Device Manager': 'devmgmt.msc',
  'Terminal': 'wt.exe', 'Snipping Tool': 'ms-screenclip:', 'Calculator': 'calc.exe',
  'Network': 'ms-settings:network', 'Display': 'ms-settings:display',
  'Cast': 'ms-settings-connectabledevices:devicediscovery'
};
ipcMain.handle('launch', (e, n) => {
  if (/^display:(internal|clone|extend|external)$/.test(n)) return execFile('DisplaySwitch.exe', ['/' + n.slice(8)]);
  let t = L[n];
  if (!t && /^settings:[a-z0-9-]+$/.test(n)) t = 'ms-' + n;
  if (!t) return;
  if (/^ms-[a-z-]+:/.test(t)) shell.openExternal(t);
  else spawn('cmd.exe', ['/c', 'start', '', t], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
});

const VK = { playpause: '0xB3', next: '0xB0', prev: '0xB1' };
ipcMain.handle('media', (e, k) => {
  if (!VK[k]) return;
  return ps(`$s='[DllImport("user32.dll")]public static extern void keybd_event(byte b,byte s,uint f,int e);';Add-Type -MemberDefinition $s -Name K -Namespace W;[W.K]::keybd_event(${VK[k]},0,0,0);[W.K]::keybd_event(${VK[k]},0,2,0)`);
});

const iconCache = new Map();
ipcMain.handle('apps', async () => {
  const out = await ps(`Get-Process | Where-Object {$_.MainWindowTitle -and $_.Id -ne ${process.pid} -and $_.ProcessName -notin 'TextInputHost','ApplicationFrameHost','Control Centre','electron'} | Select-Object -First 14 Id,ProcessName,Path | ConvertTo-Json -Compress`);
  let list = []; try { list = [].concat(JSON.parse(out || '[]')); } catch {}
  const seen = new Set(), res = [];
  for (const p of list) {
    if (seen.has(p.ProcessName)) continue; seen.add(p.ProcessName);
    let icon = null;
    if (p.Path) {
      if (!iconCache.has(p.Path)) { try { iconCache.set(p.Path, (await app.getFileIcon(p.Path, { size: 'large' })).toDataURL()); } catch { iconCache.set(p.Path, null); } }
      icon = iconCache.get(p.Path);
    }
    res.push({ pid: p.Id, name: p.ProcessName, icon });
  }
  return res;
});

ipcMain.handle('nowplaying', async () => {
  try {
    const script = fs.readFileSync(path.join(__dirname, 'media.ps1'), 'utf8');
    const enc = Buffer.from(script, 'utf16le').toString('base64');
    const out = await new Promise(r => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', enc], { windowsHide: true, timeout: 8000 }, (e, o) => r(e ? '' : String(o))));
    return JSON.parse(out.trim() || 'null');
  } catch { return null; }
});
ipcMain.handle('focus', (e, pid) => ps(`Add-Type 'using System;using System.Runtime.InteropServices;public class F{[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);}';$h=(Get-Process -Id ${clamp(pid, 1, 99999999)}).MainWindowHandle;[F]::ShowWindow($h,9);[F]::SetForegroundWindow($h)`));


// ---- Resident PowerShell host: audio devices, per-app volume, microphone, brightness, accessibility ----
function log(s) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'host.log'), new Date().toISOString() + ' ' + s + '\n'); } catch {} }
let host = null, hostBuf = '', nid = 0; const pend = new Map();
function startHost() {
  const f = path.join(app.getPath('temp'), 'cc-host.ps1');
  fs.writeFileSync(f, fs.readFileSync(path.join(__dirname, 'host.ps1'), 'utf8'), 'utf8');
  host = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', f], { windowsHide: true });
  host.stdout.setEncoding('utf8');
  host.stdout.on('data', d => {
    hostBuf += d; let i;
    while ((i = hostBuf.indexOf('\n')) >= 0) {
      const line = hostBuf.slice(0, i).trim(); hostBuf = hostBuf.slice(i + 1); if (!line) continue;
      try { const r = JSON.parse(line); const cb = pend.get(r.id); if (cb) { pend.delete(r.id); cb(r); } } catch { log('bad line: ' + line.slice(0, 200)); }
    }
  });
  host.stderr.on('data', d => log('stderr: ' + d));
  host.on('exit', () => { host = null; for (const cb of pend.values()) cb({ error: 'host exited' }); pend.clear(); });
}
const hostCall = (req, ms = 25000) => new Promise(res => {
  try { if (!host) startHost(); } catch (e) { log('start failed: ' + e); return res({ error: 'start failed' }); }
  const id = ++nid; pend.set(id, r => { if (r && r.error) log('op ' + req.op + ': ' + r.error); res(r); });
  setTimeout(() => { if (pend.delete(id)) res({ error: 'timeout' }); }, ms);
  try { host.stdin.write(JSON.stringify({ ...req, id }) + '\n'); } catch { pend.delete(id); res({ error: 'write failed' }); }
});
const unwrap = r => (r && !r.error) ? r.data : null;
async function iconFor(p) {
  if (!p) return null;
  if (!iconCache.has(p)) { try { iconCache.set(p, (await app.getFileIcon(p, { size: 'large' })).toDataURL()); } catch { iconCache.set(p, null); } }
  return iconCache.get(p);
}
ipcMain.handle('audio:devices', async () => unwrap(await hostCall({ op: 'devices' })));
ipcMain.handle('audio:sessions', async () => { const rows = unwrap(await hostCall({ op: 'sessions' })) || []; for (const r of rows) r.icon = await iconFor(r.path); return rows; });
ipcMain.handle('audio:setSession', (e, pid, vol, mute) => hostCall({ op: 'setSession', pid: +pid, vol: Math.max(0, Math.min(1, +vol / 100)), mute: mute ? 1 : 0 }));
ipcMain.handle('audio:setDefault', (e, id) => hostCall({ op: 'setDefault', id: String(id) }));
ipcMain.handle('mic:get', async () => unwrap(await hostCall({ op: 'micGet' })));
ipcMain.handle('mic:set', (e, vol, mute) => hostCall({ op: 'micSet', vol: vol == null ? -1 : Math.max(0, Math.min(1, +vol / 100)), mute: mute == null ? -1 : (mute ? 1 : 0) }));
ipcMain.handle('br:get', async () => unwrap(await hostCall({ op: 'brGet' })));
ipcMain.handle('br:set', (e, v) => hostCall({ op: 'brSet', value: clamp(v, 0, 100) }));
ipcMain.handle('acc:get', async () => unwrap(await hostCall({ op: 'accGet' })));
ipcMain.handle('acc:set', (e, k, on) => hostCall({ op: 'accSet', key: String(k), on: !!on }));

// ---- App search: every Start menu app, including Store apps ----
let appIndex = [];
const lnkMap = new Map();
function scanLnk(dir, depth = 0) {
  try { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory() && depth < 4) scanLnk(p, depth + 1); else if (/\.lnk$/i.test(e.name)) lnkMap.set(e.name.replace(/\.lnk$/i, '').toLowerCase(), p); } } catch {}
}
const expandEnv = s => String(s || '').replace(/%([^%]+)%/g, (m, v) => process.env[v] || m);
async function appIcon(a) {
  const lnk = lnkMap.get(a.name.toLowerCase());
  if (lnk) {
    try {
      const d = shell.readShortcutLink(lnk);
      for (const src of [expandEnv(d.icon), expandEnv(d.target), lnk]) {
        if (!src || !fs.existsSync(src)) continue;
        const i = await app.getFileIcon(src, { size: 'large' });
        if (!i.isEmpty()) return i.toDataURL();
      }
    } catch {}
  }
  if (a.id.includes('!')) { const r = await hostCall({ op: 'uwpIcon', id: a.id }); if (r && r.data) return r.data; }
  return null;
}
async function warmIcons() { for (const a of appIndex) { if (!a.icon) a.icon = await appIcon(a); } }
async function loadAppIndex() {
  scanLnk(path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs'));
  scanLnk(path.join(app.getPath('appData'), 'Microsoft\\Windows\\Start Menu\\Programs'));
  const out = await ps('Get-StartApps | Sort-Object Name | Select-Object Name,AppID | ConvertTo-Json -Compress');
  const old = new Map(appIndex.map(a => [a.id, a.icon]));
  try { appIndex = [].concat(JSON.parse(out || '[]')).filter(a => a && a.Name && a.AppID).map(a => ({ name: a.Name, id: a.AppID, icon: old.get(a.AppID) || null })); } catch {}
  warmIcons();
}
app.whenReady().then(() => { loadAppIndex(); setInterval(loadAppIndex, 600000); });
ipcMain.handle('apps:search', (e, q) => {
  q = String(q || '').trim().toLowerCase();
  if (!appIndex.length) return null;
  const seen = new Set(), out = [];
  const add = a => { if (!seen.has(a.name)) { seen.add(a.name); out.push({ name: a.name, id: a.id, icon: a.icon }); } };
  if (!q) { appIndex.slice(0, 8).forEach(add); return out; }
  appIndex.filter(a => a.name.toLowerCase().startsWith(q)).forEach(add);
  appIndex.filter(a => a.name.toLowerCase().includes(q)).forEach(add);
  return out.slice(0, 8);
});
ipcMain.handle('apps:launch', (e, id) => {
  if (!appIndex.some(a => a.id === id)) return;
  lstate.recents = [id, ...lstate.recents.filter(x => x !== id)].slice(0, 12); saveState();
  spawn('explorer.exe', ['shell:AppsFolder\\' + id], { detached: true, stdio: 'ignore' }).unref();
});
app.on('will-quit', () => { try { host && host.kill(); } catch {} });


// ---- Launcher state: pinned and recent apps (stored on this PC only) ----
const stateFile = () => path.join(app.getPath('userData'), 'launcher.json');
let lstate = { pins: [], recents: [] };
try { lstate = { ...lstate, ...JSON.parse(fs.readFileSync(stateFile(), 'utf8')) }; } catch {}
const saveState = () => { try { fs.writeFileSync(stateFile(), JSON.stringify(lstate)); } catch {} };
const resolveApps = ids => ids.map(id => appIndex.find(a => a.id === id)).filter(Boolean).map(a => ({ id: a.id, name: a.name, icon: a.icon }));
ipcMain.handle('apps:state', () => ({ pins: resolveApps(lstate.pins), recents: resolveApps(lstate.recents) }));
ipcMain.handle('apps:pin', (e, id, on) => { lstate.pins = lstate.pins.filter(x => x !== id); if (on) lstate.pins.push(id); saveState(); });

// ---- Per-process usage for the Stats hover cards ----
let prevProc = null;
ipcMain.handle('stats:top', async () => {
  const r = await hostCall({ op: 'procs' });
  if (!r || r.error) return null;
  const now = Date.now(), cores = r.cores || 1, cur = {}, out = { cpu: [], mem: [] };
  for (const p of r.data) cur[p.name] = p;
  if (prevProc) {
    const dt = Math.max(0.1, (now - prevProc.t) / 1000);
    out.cpu = r.data.map(p => ({ name: p.name, pct: Math.max(0, (p.cpu - ((prevProc.m[p.name] || p).cpu)) / dt / cores * 100) })).sort((a, b) => b.pct - a.pct).slice(0, 5);
  }
  out.mem = r.data.map(p => ({ name: p.name, mb: p.ws / 1048576 })).sort((a, b) => b.mb - a.mb).slice(0, 5);
  prevProc = { t: now, m: cur };
  return out;
});
ipcMain.handle('sys:reboot', async () => unwrap(await hostCall({ op: 'rebootPending' })));

// ---- Weather: location from your IP (ipwho.is), forecast from Open-Meteo ----
let wCache = null, wAt = 0;
const WC = c => c === 0 ? ['Clear', '\u2600'] : c <= 2 ? ['Partly cloudy', '\u26c5'] : c === 3 ? ['Cloudy', '\u2601'] : c <= 48 ? ['Fog', '\u2601'] : c <= 67 ? ['Rain', '\u2602'] : c <= 77 ? ['Snow', '\u2744'] : c <= 82 ? ['Showers', '\u2602'] : c <= 86 ? ['Snow showers', '\u2744'] : ['Thunderstorms', '\u26a1'];
ipcMain.handle('weather', async () => {
  if (wCache && Date.now() - wAt < 600000) return wCache;
  try {
    const loc = await (await fetch('https://ipwho.is/')).json();
    if (!loc.success) return wCache;
    const f = app.getLocale().toLowerCase().startsWith('en-us') ? 'fahrenheit' : 'celsius', u = f === 'fahrenheit' ? 'F' : 'C';
    const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&temperature_unit=${f}&timezone=auto&forecast_days=5`)).json();
    const days = w.daily.time.map((t, i) => { const [cond, g] = WC(w.daily.weather_code[i]); return [new Date(t + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }), Math.round(w.daily.temperature_2m_max[i]), Math.round(w.daily.temperature_2m_min[i]), w.daily.precipitation_probability_max[i] ?? 0, g, cond]; });
    wCache = { place: [loc.city, loc.region_code || loc.region].filter(Boolean).join(', '), now: Math.round(w.current.temperature_2m) + '\u00b0' + u, cond: WC(w.current.weather_code)[0], days };
    wAt = Date.now(); return wCache;
  } catch { return wCache; }
});

// ---- Shelf: clipboard history (memory only), held files, recent downloads ----
const clips = [], held = [], thumbCache = new Map(), dlItems = new Map();
let lastSig = '', shelfNid = 0;
const fmtSize = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
const tmpPng = id => path.join(app.getPath('temp'), 'cc-' + id + '.png');
function notifyShelf() { if (win && !win.isDestroyed()) win.webContents.send('shelf:update'); }
async function thumbFor(x) {
  if (!x.path) return;
  const key = x.path + (x.mtime || '');
  if (!thumbCache.has(key)) {
    let d = null;
    try { d = (await nativeImage.createThumbnailFromPath(x.path, { width: 240, height: 240 })).toDataURL(); } catch {}
    thumbCache.set(key, d);
  }
  x.thumb = thumbCache.get(key);
  if (!x.thumb) x.icon = await iconFor(x.path);
  notifyShelf();
}
function pollClip() {
  try {
    if (clipboard.availableFormats().some(f => /ExcludeClipboardContentFromMonitorProcessing/i.test(f))) return; // password managers
    let item = null, fp = '';
    try { fp = clipboard.readBuffer('FileNameW').toString('ucs2').replace(/\0/g, ''); } catch {}
    if (fp && fs.existsSync(fp)) item = { kind: 'file', path: fp, sig: 'f:' + fp };
    if (!item) {
      const img = clipboard.readImage();
      if (!img.isEmpty()) { const sz = img.getSize(); const h = crypto.createHash('md5').update(img.resize({ width: 24, height: 24 }).toBitmap()).digest('hex'); item = { kind: 'image', img, sig: 'i:' + sz.width + 'x' + sz.height + ':' + h }; }
    }
    if (!item) { const t = clipboard.readText(); if (t && t.trim()) item = { kind: 'text', text: t.slice(0, 4000), sig: 't:' + t.slice(0, 4000) }; }
    if (!item || item.sig === lastSig) return;
    lastSig = item.sig;
    const i = clips.findIndex(c => c.sig === item.sig); if (i >= 0) clips.splice(i, 1);
    const c = { id: 'c' + (++shelfNid), src: 'clip', kind: item.kind, sig: item.sig, time: Date.now() };
    if (item.kind === 'text') { c.text = item.text; c.title = item.text.trim().split('\n')[0].slice(0, 60); c.sub = item.text.length + ' chars'; }
    else if (item.kind === 'image') { const sz = item.img.getSize(); c.png = item.img.toPNG(); c.thumb = item.img.resize({ width: 240 }).toDataURL(); c.title = 'Image'; c.sub = sz.width + ' x ' + sz.height; }
    else { c.path = item.path; c.title = path.basename(item.path); thumbFor(c); }
    clips.unshift(c); while (clips.length > 30) clips.pop();
    clips.filter(x => x.png).slice(8).forEach(x => { x.png = null; });
    notifyShelf();
  } catch {}
}
app.whenReady().then(() => setInterval(pollClip, 800));
const IGN = /\.(crdownload|part|tmp|download)$|^desktop\.ini$/i;
function listDownloads() {
  const out = [];
  try {
    for (const e of fs.readdirSync(app.getPath('downloads'), { withFileTypes: true })) {
      if (!e.isFile() || IGN.test(e.name) || e.name.startsWith('.')) continue;
      const p = path.join(app.getPath('downloads'), e.name), st = fs.statSync(p), k = p + st.mtimeMs;
      let it = dlItems.get(k);
      if (!it) { it = { id: p, src: 'dl', kind: 'file', path: p, title: e.name, sub: fmtSize(st.size), time: st.mtimeMs, mtime: st.mtimeMs }; dlItems.set(k, it); thumbFor(it); }
      out.push(it);
    }
  } catch {}
  return out.sort((a, b) => b.time - a.time).slice(0, 16);
}
const pub = x => ({ id: x.id, src: x.src, kind: x.kind, title: x.title, sub: x.sub || '', thumb: x.thumb || null, icon: x.icon || null, text: x.kind === 'text' ? x.text : undefined, time: x.time });
const findItem = (src, id) => src === 'clip' ? clips.find(c => c.id === id) : src === 'held' ? held.find(h => h.id === id) : listDownloads().find(d => d.id === id);
ipcMain.handle('shelf:list', () => [...clips, ...held, ...listDownloads()].sort((a, b) => b.time - a.time).map(pub));
ipcMain.handle('shelf:use', (e, src, id) => {
  const x = findItem(src, id); if (!x) return;
  if (x.kind === 'text') clipboard.writeText(x.text);
  else if (x.kind === 'image') { if (x.png) clipboard.writeImage(nativeImage.createFromBuffer(x.png)); }
  else shell.openPath(x.path);
});
ipcMain.handle('shelf:remove', (e, src, id) => {
  const arr = src === 'clip' ? clips : src === 'held' ? held : null; if (!arr) return;
  const i = arr.findIndex(x => x.id === id); if (i >= 0) arr.splice(i, 1); notifyShelf();
});
ipcMain.handle('clip:clear', () => { clips.length = 0; notifyShelf(); });
ipcMain.handle('held:add', (e, paths) => {
  for (const p of paths || []) {
    if (!p || !fs.existsSync(p)) continue;
    const h = { id: 'h' + (++shelfNid), src: 'held', kind: 'file', path: p, title: path.basename(p), time: Date.now() };
    try { h.sub = fmtSize(fs.statSync(p).size); } catch {}
    held.unshift(h); thumbFor(h);
  }
  notifyShelf();
});
ipcMain.handle('held:addText', (e, t) => {
  held.unshift({ id: 'h' + (++shelfNid), src: 'held', kind: 'text', text: String(t).slice(0, 4000), title: String(t).trim().split('\n')[0].slice(0, 60), sub: 'Text', time: Date.now() });
  notifyShelf();
});
ipcMain.on('drag:start', (e, src, id) => {
  const x = findItem(src, id); if (!x) return;
  let file = x.path;
  if (x.kind === 'image') { if (!x.png) return; file = tmpPng(x.id); if (!fs.existsSync(file)) fs.writeFileSync(file, x.png); }
  if (!file) return;
  let icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 48, height: 48 });
  try { if (x.thumb) { const t = nativeImage.createFromDataURL(x.thumb); if (!t.isEmpty()) icon = t.resize({ width: 64 }); } } catch {}
  e.sender.startDrag({ file, icon });
});
