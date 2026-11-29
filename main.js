const { app, BrowserWindow, ipcMain, globalShortcut, screen, shell, Tray, Menu, nativeImage } = require('electron');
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
    const [load, temp, mem, fs, net, bat, gfx] = await Promise.all([
      si.currentLoad(), si.cpuTemperature(), si.mem(), si.fsSize(), si.networkStats(), si.battery(), si.graphics()]);
    const g = (gfx.controllers || [])[0] || {};
    return {
      cpu: load.currentLoad, cpuT: temp.main || null,
      gpu: g.utilizationGpu ?? null, gpuT: g.temperatureGpu ?? null,
      ramUsed: mem.active / 1e9, ramTotal: mem.total / 1e9,
      disk: (fs[0] || {}).use ?? 0,
      dl: ((net[0] || {}).rx_sec || 0) * 8 / 1e6, ul: ((net[0] || {}).tx_sec || 0) * 8 / 1e6,
      hasBattery: !!bat.hasBattery, batt: bat.percent, charging: !!bat.isCharging, ac: !!bat.acConnected
    };
  } catch { return { cpu: 0, ramUsed: 0, ramTotal: 1, disk: 0, dl: 0, ul: 0, hasBattery: false }; }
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
async function loadAppIndex() {
  const out = await ps('Get-StartApps | Sort-Object Name | Select-Object Name,AppID | ConvertTo-Json -Compress');
  try { appIndex = [].concat(JSON.parse(out || '[]')).filter(a => a && a.Name && a.AppID).map(a => ({ name: a.Name, id: a.AppID })); } catch {}
}
app.whenReady().then(() => { loadAppIndex(); setInterval(loadAppIndex, 600000); });
ipcMain.handle('apps:search', (e, q) => {
  q = String(q || '').trim().toLowerCase();
  if (!appIndex.length) return null;
  const seen = new Set(), out = [];
  const add = a => { if (!seen.has(a.name)) { seen.add(a.name); out.push({ name: a.name, id: a.id }); } };
  if (!q) { appIndex.slice(0, 8).forEach(add); return out; }
  appIndex.filter(a => a.name.toLowerCase().startsWith(q)).forEach(add);
  appIndex.filter(a => a.name.toLowerCase().includes(q)).forEach(add);
  return out.slice(0, 8);
});
ipcMain.handle('apps:launch', (e, id) => {
  if (!appIndex.some(a => a.id === id)) return;
  spawn('explorer.exe', ['shell:AppsFolder\\' + id], { detached: true, stdio: 'ignore' }).unref();
});
app.on('will-quit', () => { try { host && host.kill(); } catch {} });
