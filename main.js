const { app, BrowserWindow, ipcMain, globalShortcut, screen, shell, Tray, Menu, nativeImage, clipboard } = require('electron');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { execFile, spawn } = require('child_process');
const os = require('os');

if (!app.requestSingleInstanceLock()) app.quit();

let win, tray;
const W = 920, H = 720;
const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v) || 0));
const ps = cmd => new Promise(res => execFile('powershell.exe',
  ['-NoProfile', '-NonInteractive', '-Command', cmd],
  { windowsHide: true, maxBuffer: 1 << 20 }, (e, out) => res(e ? '' : String(out))));

let pos = { edge: 'bottom', al: 'center', disp: 'primary' };
function targetDisplay() {
  const all = screen.getAllDisplays();
  return (pos.disp && pos.disp !== 'primary' && all.find(x => String(x.id) === String(pos.disp))) || screen.getPrimaryDisplay();
}
function place() {
  if (!win || win.isDestroyed()) return;
  const d = targetDisplay().bounds, w = Math.min(W, d.width), h = Math.min(H, d.height);
  const hx = pos.al === 'start' ? d.x : pos.al === 'end' ? d.x + d.width - w : d.x + (d.width - w) / 2;
  const vy = pos.al === 'start' ? d.y : pos.al === 'end' ? d.y + d.height - h : d.y + (d.height - h) / 2;
  let x = hx, y = vy;
  if (pos.edge === 'bottom') y = d.y + d.height - h; else if (pos.edge === 'top') y = d.y;
  else if (pos.edge === 'left') x = d.x; else x = d.x + d.width - w;
  win.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h });
}
ipcMain.on('pos', (e, edge, al, disp) => {
  if (!['top', 'bottom', 'left', 'right'].includes(edge) || !['start', 'center', 'end'].includes(al)) return;
  pos = { edge, al, disp: disp ? String(disp).slice(0, 40) : 'primary' }; if (win) place();
});
ipcMain.handle('displays', () => {
  const pid = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({ id: String(d.id), label: d.label || ('Display ' + (i + 1)), primary: d.id === pid, w: d.size.width, h: d.size.height }));
});

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: W, height: H, frame: false, transparent: true, resizable: false,
    skipTaskbar: true, hasShadow: false, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  place();
  win.setIgnoreMouseEvents(true); // fully click-through until the page shapes the window to just the tab
  win.loadFile('index.html');
  win.once('ready-to-show', () => win.show());
  win.webContents.on('will-navigate', e => e.preventDefault());
  let crashes = 0;
  win.webContents.on('render-process-gone', (e, d) => { log('panel crashed: ' + (d && d.reason)); if (++crashes <= 5) setTimeout(() => { try { win.reload(); } catch {} }, 1000); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  screen.on('display-metrics-changed', place); screen.on('display-added', place); screen.on('display-removed', place);

  globalShortcut.register('Control+Alt+Space', () => { if (!win.isVisible()) win.showInactive(); win.webContents.send('toggle'); });
  // Escape hatches: these keep working even if the panel misbehaves.
  try { globalShortcut.register('Control+Alt+Shift+E', openExplorer); } catch {}
  try { globalShortcut.register('Control+Alt+Shift+R', relaunch); } catch {}
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 16, height: 16 }));
  tray.setToolTip('Control Centre');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Toggle panel (Ctrl+Alt+Space)', click: () => win.webContents.send('toggle') },
    { label: 'Show desktop', click: () => hostCall({ op: 'showDesktop', pid: process.pid }) },
    { label: 'File Explorer (Ctrl+Alt+Shift+E)', click: openExplorer },
    { label: 'Task Manager', click: () => spawn('taskmgr.exe', [], { detached: true, stdio: 'ignore' }).unref() },
    { type: 'separator' },
    { label: 'Restart Control Centre (Ctrl+Alt+Shift+R)', click: relaunch },
    { label: 'Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: i => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]));
});
app.on('will-quit', () => globalShortcut.unregisterAll());

ipcMain.on('ignore', (e, v) => v ? win.setIgnoreMouseEvents(true, { forward: true }) : win.setIgnoreMouseEvents(false));
function openExplorer() { const c = spawn('explorer.exe', [], { detached: true, stdio: 'ignore' }); c.on('error', er => log('explorer: ' + er.message)); c.unref(); }
function relaunch() { log('restarting'); try { host && host.kill(); } catch {} app.relaunch(); app.exit(0); }
process.on('uncaughtException', er => log('uncaught: ' + ((er && er.stack) || er)));
ipcMain.handle('app:relaunch', () => relaunch());
ipcMain.handle('desk:toggle', () => hostCall({ op: 'showDesktop', pid: process.pid }));
// Window shape: while the panel is closed only the tab takes the mouse, so no system-wide mouse hook is needed.
ipcMain.handle('shape', (e, rects) => {
  if (!win) return false;
  try {
    const ok = Array.isArray(rects) ? rects.filter(r => r && [r.x, r.y, r.width, r.height].every(Number.isFinite)).slice(0, 8).map(r => ({ x: Math.max(0, Math.round(r.x)), y: Math.max(0, Math.round(r.y)), width: Math.max(1, Math.round(r.width)), height: Math.max(1, Math.round(r.height)) })) : [];
    win.setShape(ok); return true;
  } catch (err) { log('setShape failed: ' + err); return false; }
});

let lastStats = null, cpuPrev = null, drvCache = { t: 0, v: [] };
const cpuSnap = () => { let idle = 0, total = 0; for (const c of os.cpus()) { const t = c.times; idle += t.idle; total += t.user + t.nice + t.sys + t.idle + t.irq; } return { idle, total }; };
cpuPrev = cpuSnap();
const cpuPct = () => { const n = cpuSnap(), d = n.total - cpuPrev.total, i = n.idle - cpuPrev.idle; cpuPrev = n; return d > 0 ? (1 - i / d) * 100 : 0; };
// Drives: every letter A-Z is checked in the background. A slow drive (a sleeping hard disk, a network share)
// never blocks the others; it simply appears as soon as it answers.
const drvState = new Map(), drvBusy = new Set(); let drvAt = 0, drvMeta = {}, drvMetaAt = 0;
function refreshDrives() {
  drvAt = Date.now();
  for (let c = 65; c <= 90; c++) {
    const mnt = String.fromCharCode(c) + ':'; if (drvBusy.has(mnt)) continue; drvBusy.add(mnt);
    fs.promises.statfs(mnt + '\\').then(s => { const size = s.blocks * s.bsize; if (size > 0) drvState.set(mnt, { mount: mnt, size, used: size - s.bavail * s.bsize }); else drvState.delete(mnt); })
      .catch(() => drvState.delete(mnt)).finally(() => drvBusy.delete(mnt));
  }
  if (Date.now() - drvMetaAt > 60000) { drvMetaAt = Date.now(); hostCall({ op: 'drvInfo' }, 20000).then(r => { if (r && !r.error && r.data) { const o = {}; for (const x of [].concat(r.data)) if (x && x.id) o[x.id.toUpperCase()] = x; drvMeta = o; } }); }
}
async function getDrives() {
  if (Date.now() - drvAt > 4000) refreshDrives();
  if (!drvState.size) await new Promise(r => setTimeout(r, 500));
  return [...drvState.values()].sort((a, b) => a.mount.localeCompare(b.mount)).map(d => { const x = drvMeta[d.mount] || {}; return { mount: d.mount, label: x.label || '', kind: x.kind || '', fsType: x.fs || '', size: d.size, used: d.used, use: d.used / d.size * 100 }; });
}
ipcMain.handle('stats', async (e, full) => {
  const total = os.totalmem();
  const base = { cpu: cpuPct(), ramUsed: (total - os.freemem()) / 1e9, ramTotal: total / 1e9, drives: await getDrives() };
  const hw = unwrap(await hostCall({ op: 'hw', full: !!full })) || {};
  const b = hw.bat, n = hw.net || {};
  const out = { ...base, cpuT: hw.temp ?? null, gpu: hw.gpu ?? null, gpuT: null, gpuName: hw.gpuName || null, vramTotal: null, vramUsed: null,
    dl: n.rx || 0, ul: n.tx || 0, iface: n.iface || null,
    hasBattery: !!b, batt: b ? b.pct : 0, charging: !!(b && b.charging), ac: !!(b && b.ac),
    timeLeft: b ? (b.run ?? null) : null, health: b ? (b.health ?? null) : null, cycles: b ? (b.cycles ?? null) : null };
  if (full) lastStats = out;
  return out;
});
ipcMain.handle('stats:last', () => lastStats);

ipcMain.handle('vol:get', async () => unwrap(await hostCall({ op: 'volGet' })) || { vol: 50, muted: false });
ipcMain.handle('vol:set', (e, v, mute) => hostCall({ op: 'volSet', vol: clamp(v, 0, 100) / 100, mute: mute ? 1 : 0 }));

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

const VK = { playpause: 179, next: 176, prev: 177 };
ipcMain.handle('media', (e, k) => VK[k] ? hostCall({ op: 'mediaKey', key: VK[k] }) : null);

const iconCache = new Map();
let knownH = new Set(), lastGroups = new Map();
ipcMain.handle('apps', async () => {
  const r = await hostCall({ op: 'wins', self: process.pid });
  const list = (r && !r.error && r.data) || [], fg = r && r.fg, by = new Map();
  for (const w of [].concat(list)) {
    let g = by.get(w.name);
    if (!g) { g = { pid: w.id, name: w.name, desc: w.desc || '', path: w.path, st: w.st || 0, wins: [] }; by.set(w.name, g); }
    g.wins.push({ h: w.h, t: w.t || '', m: !!w.m, p: w.id });
  }
  lastGroups = by;
  const pins = lstate.tb || [], out = [];
  for (const pin of pins) { const g = by.get(pin.name); out.push(g ? { ...g, pinned: true } : { pid: 0, name: pin.name, desc: pin.desc || '', path: pin.path, st: 0, wins: [], pinned: true }); }
  for (const g of [...by.values()].sort((a, b) => a.st - b.st)) if (!pins.some(pn => pn.name === g.name)) out.push(g);
  const ord = lstate.tbOrder || [], rank = n => { const i = ord.indexOf(n); return i < 0 ? 1e6 : i; };
  out.forEach((g, i) => { g._i = i; });
  out.sort((a, b) => (rank(a.name) - rank(b.name)) || (a._i - b._i));
  const res = out.slice(0, 20);
  knownH = new Set(res.flatMap(g => g.wins.map(w => w.h)));
  for (const g of res) g.icon = await iconFor(g.path);
  return res.map(g => ({ pid: g.pid, name: g.name, desc: g.desc, icon: g.icon, wins: g.wins.map(w => ({ h: w.h, t: w.t, m: w.m })), active: !!fg && g.wins.some(w => w.h === fg), pinned: !!g.pinned }));
});

ipcMain.handle('nowplaying', async (e, have) => unwrap(await hostCall({ op: 'media', have: String(have || '') })));
ipcMain.handle('focus', (e, pid) => hostCall({ op: 'focus', pid: clamp(pid, 1, 99999999) }));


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
      try { const r = JSON.parse(line); if (r.event) { hostEvent(r.event, r); continue; } const cb = pend.get(r.id); if (cb) { pend.delete(r.id); cb(r); } } catch { log('bad line: ' + line.slice(0, 200)); }
    }
  });
  host.stderr.on('data', d => log('stderr: ' + d));
  host.on('exit', () => { host = null; for (const cb of pend.values()) cb({ error: 'host exited' }); pend.clear(); if (winKeyOn) setTimeout(() => { if (!host) hostCall({ op: 'ping' }); }, 3000); });
  setImmediate(initEvents);
}
const hostCall = (req, ms = 25000) => new Promise(res => {
  try { if (!host) startHost(); } catch (e) { log('start failed: ' + e); return res({ error: 'start failed' }); }
  const id = ++nid; let to = 0;
  pend.set(id, r => { clearTimeout(to); if (r && r.error) log('op ' + req.op + ': ' + r.error); res(r); });
  to = setTimeout(() => { if (pend.delete(id)) res({ error: 'timeout' }); }, ms);
  try { host.stdin.write(JSON.stringify({ ...req, id }) + '\n'); } catch { pend.delete(id); res({ error: 'write failed' }); }
});
const unwrap = r => (r && !r.error) ? r.data : null;
async function iconFor(p) {
  if (!p) return null;
  if (!iconCache.has(p) && /\\(WindowsApps|SystemApps)\\/i.test(p)) { try { const d = await appxIconForExe(p); if (d) iconCache.set(p, d); } catch {} }
  if (!iconCache.has(p)) { try { iconCache.set(p, (await app.getFileIcon(p, { size: 'large' })).toDataURL()); } catch { iconCache.set(p, null); } }
  return iconCache.get(p);
}
ipcMain.handle('audio:devices', async () => unwrap(await hostCall({ op: 'devices' })));
ipcMain.handle('audio:sessions', async () => { const rows = unwrap(await hostCall({ op: 'sessions' })) || []; for (const r of rows) r.icon = await iconFor(r.path); return rows; });
ipcMain.handle('audio:setSession', (e, key, vol, mute) => hostCall({ op: 'setSession', key: String(key), vol: Math.max(0, Math.min(1, +vol / 100)), mute: mute ? 1 : 0 }));
ipcMain.handle('audio:setDefault', (e, id) => hostCall({ op: 'setDefault', id: String(id) }));
ipcMain.handle('mic:get', async () => unwrap(await hostCall({ op: 'micGet' })));
ipcMain.handle('mic:set', (e, vol, mute) => hostCall({ op: 'micSet', vol: vol == null ? -1 : Math.max(0, Math.min(1, +vol / 100)), mute: mute == null ? -1 : (mute ? 1 : 0) }));
ipcMain.handle('br:get', async () => unwrap(await hostCall({ op: 'brGet' })));
ipcMain.handle('br:set', (e, v) => hostCall({ op: 'brSet', value: clamp(v, 0, 100) }));
ipcMain.handle('acc:get', async () => unwrap(await hostCall({ op: 'accGet' })));
ipcMain.handle('acc:set', (e, k, on) => hostCall({ op: 'accSet', key: String(k), on: !!on }));

// ---- App search: every Start menu app, including Store apps ----
let appIndex = [];
const iconFile = () => path.join(app.getPath('userData'), 'icons.json');
let iconDisk = {}; try { iconDisk = JSON.parse(fs.readFileSync(iconFile(), 'utf8')); } catch {}
let iconSaveT = 0;
const saveIcons = () => { clearTimeout(iconSaveT); iconSaveT = setTimeout(() => { try { const o = {}; for (const a of appIndex) { if (a.icon) o[a.id] = a.icon; } fs.writeFileSync(iconFile(), JSON.stringify(o)); } catch {} }, 4000); };
let idxAt = 0;
const lnkMap = new Map();
function scanLnk(dir, depth = 0) {
  try { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory() && depth < 4) scanLnk(p, depth + 1); else if (/\.lnk$/i.test(e.name)) lnkMap.set(e.name.replace(/\.lnk$/i, '').toLowerCase(), p); } } catch {}
}
const expandEnv = s => String(s || '').replace(/%([^%]+)%/g, (m, v) => process.env[v] || m);
// ---- Store / packaged app icons, read straight from the app's package (no PowerShell needed) ----
let pkgRoots = [], pkgAt = 0;
function loadPkgRoots() {
  return new Promise(res => {
    execFile('reg.exe', ['query', 'HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages', '/s', '/v', 'PackageRootFolder'], { windowsHide: true, maxBuffer: 16 << 20 }, (e, out) => {
      const list = []; let key = null;
      for (const line of String(out || '').split(/\r?\n/)) {
        if (/^HKEY_/i.test(line)) key = line.trim().split('\\').pop();
        else { const mm = line.match(/^\s+PackageRootFolder\s+REG_\w+\s+(.+?)\s*$/); if (mm && key) list.push({ full: key, root: mm[1] }); }
      }
      if (list.length) { pkgRoots = list; pkgAt = Date.now(); }
      res(pkgRoots);
    });
  });
}
async function ensurePkgRoots() { if (!pkgRoots.length || Date.now() - pkgAt > 600000) await loadPkgRoots(); return pkgRoots; }
const manCache = new Map();
function readManifest(root) {
  if (manCache.has(root)) return manCache.get(root);
  let x = null; try { x = fs.readFileSync(path.join(root, 'AppxManifest.xml'), 'utf8'); } catch {}
  manCache.set(root, x); return x;
}
function appBlocks(man) {
  const out = [], re = /<Application\b([^>]*)>([\s\S]*?)<\/Application>/g; let mm;
  while ((mm = re.exec(man))) { const id = (mm[1].match(/\bId="([^"]+)"/) || [])[1] || '', exe = (mm[1].match(/\bExecutable="([^"]+)"/) || [])[1] || ''; out.push({ id, exe, body: mm[2] }); }
  return out;
}
function bestLogo(root, rel) {
  if (!rel) return null;
  const full = path.join(root, rel.replace(/\//g, '\\')), dir = path.dirname(full), ext = path.extname(full), stem = path.basename(full, ext).toLowerCase();
  let names = []; try { names = fs.readdirSync(dir); } catch { return null; }
  let best = null, bs = -1e9;
  for (const n of names) {
    const l = n.toLowerCase();
    if (!l.startsWith(stem) || !/\.png$/.test(l)) continue;
    const q = l.slice(stem.length);
    if (q !== '.png' && !q.startsWith('.')) continue;
    if (/contrast-|lightunplated/.test(q)) continue;
    let s = q === '.png' ? 5 : 0;
    if (/altform-unplated/.test(q)) s += 60;
    const ts = q.match(/targetsize-(\d+)/); if (ts) s += 40 - Math.abs(+ts[1] - 48) / 2;
    const sc = q.match(/scale-(\d+)/); if (sc) s += 20 - Math.abs(+sc[1] - 200) / 20;
    if (s > bs) { bs = s; best = n; }
  }
  if (!best) return null;
  try { return 'data:image/png;base64,' + fs.readFileSync(path.join(dir, best)).toString('base64'); } catch { return null; }
}
function logoFor(root, blk, man) {
  const pick = re => (blk.body.match(re) || [])[1];
  return bestLogo(root, pick(/Square44x44Logo="([^"]+)"/)) || bestLogo(root, pick(/Square150x150Logo="([^"]+)"/)) || bestLogo(root, (man.match(/<Logo>([^<]+)<\/Logo>/) || [])[1]);
}
async function appxIcon(aumid) {
  const bang = aumid.indexOf('!'); if (bang < 0) return null;
  const fam = aumid.slice(0, bang), appId = aumid.slice(bang + 1).toLowerCase(), us = fam.lastIndexOf('_'); if (us < 0) return null;
  const name = fam.slice(0, us).toLowerCase(), pub = fam.slice(us + 1).toLowerCase();
  const cands = (await ensurePkgRoots()).filter(p => { const f = p.full.toLowerCase(); return f.startsWith(name + '_') && f.endsWith('_' + pub); }).sort((a, b) => (b.full.includes('__') ? 1 : 0) - (a.full.includes('__') ? 1 : 0));
  for (const c of cands) {
    const man = readManifest(c.root); if (!man) continue;
    const blk = appBlocks(man).find(x => x.id.toLowerCase() === appId); if (!blk) continue;
    const d = logoFor(c.root, blk, man); if (d) return d;
  }
  return null;
}
async function appxIconForExe(p) {
  if (!p) return null;
  const lp = p.toLowerCase();
  const c = (await ensurePkgRoots()).filter(x => lp.startsWith(x.root.toLowerCase() + '\\')).sort((a, b) => b.root.length - a.root.length)[0];
  if (!c) return null;
  const man = readManifest(c.root); if (!man) return null;
  const rel = lp.slice(c.root.length + 1), blocks = appBlocks(man);
  const blk = blocks.find(x => x.exe.toLowerCase().replace(/\//g, '\\') === rel) || blocks[0];
  return blk ? logoFor(c.root, blk, man) : null;
}
const KF = { '{6D809377-6AF0-444B-8957-A3773F02200E}': process.env.ProgramW6432 || process.env.ProgramFiles, '{905E63B6-C1BF-494E-B29C-65B732D3D21A}': process.env.ProgramFiles, '{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}': process.env['ProgramFiles(x86)'], '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}': path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'), '{D65231B0-B2F1-4857-A4CE-A8E7C6EA7D27}': path.join(process.env.SystemRoot || 'C:\\Windows', 'SysWOW64'), '{F38BF404-1D43-42F2-9305-67DE0B28FC23}': process.env.SystemRoot || 'C:\\Windows', '{F1B32785-6FBA-4FCF-9D55-7B8E7F157091}': process.env.LOCALAPPDATA, '{3EB685DB-65F9-4CF6-A03A-E3EF65729F3D}': process.env.APPDATA, '{62AB5D82-FDC1-4DC3-A9DD-070D1D495D97}': process.env.ProgramData };
function aumidPath(id) {
  const mm = id.match(/^(\{[0-9A-Fa-f-]+\})\\(.+)$/);
  if (mm) { const base = KF[mm[1].toUpperCase()]; return base ? path.join(base, mm[2]) : null; }
  return /^[a-z]:\\/i.test(id) ? id : null;
}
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
  try { const d = await appxIcon(a.id); if (d) return d; } catch (e) { log('appx icon ' + a.id + ': ' + e); }
  const fp = aumidPath(a.id);
  if (fp && fs.existsSync(fp)) { try { const i = await app.getFileIcon(fp, { size: 'large' }); if (!i.isEmpty()) return i.toDataURL(); } catch {} }
  { const r = await hostCall({ op: 'shellIcon', id: a.id }, 10000); if (r && r.data) return r.data; }
  if (a.id.includes('!')) { const r = await hostCall({ op: 'uwpIcon', id: a.id }, 10000); if (r && r.data) return r.data; }
  log('no icon found for ' + a.name + ' (' + a.id + ')');
  return null;
}
async function ensureIcons(list) {
  const todo = list.filter(a => a && !a.icon && !a.noIcon);
  if (!todo.length) return;
  const work = Promise.all(todo.map(async a => { try { a.icon = await appIcon(a); if (!a.icon) a.noIcon = true; } catch {} })).then(saveIcons);
  await Promise.race([work, new Promise(r => setTimeout(r, 4000))]);
}
async function warmIcons() { let n = 0; for (const a of appIndex) { if (!a.icon && !a.noIcon) { a.icon = await appIcon(a); if (!a.icon) a.noIcon = true; if (++n % 10 === 0) await new Promise(r => setTimeout(r, 200)); } } if (n) saveIcons(); }
async function loadAppIndex() {
  idxAt = Date.now(); loadPkgRoots(); manCache.clear();
  scanLnk(path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs'));
  scanLnk(path.join(app.getPath('appData'), 'Microsoft\\Windows\\Start Menu\\Programs'));
  const r0 = await hostCall({ op: 'startapps' }); const out = r0 && !r0.error ? JSON.stringify(r0.data || []) : '[]';
  const old = new Map(appIndex.map(a => [a.id, a.icon]));
  try { appIndex = [].concat(JSON.parse(out || '[]')).filter(a => a && a.Name && a.AppID).map(a => ({ name: a.Name, id: a.AppID, icon: old.get(a.AppID) || iconDisk[a.AppID] || null, noIcon: false })); } catch {}
  for (const a of appIndex) {
    const lnk = lnkMap.get(a.name.toLowerCase());
    if (lnk && !a.exe) { try { a.exe = path.basename(expandEnv(shell.readShortcutLink(lnk).target)).toLowerCase(); } catch {} }
  }
  setTimeout(warmIcons, 20000);
}
app.whenReady().then(() => { setTimeout(loadAppIndex, 5000); });
const freshenIndex = () => { if (idxAt && Date.now() - idxAt > 1200000) loadAppIndex(); };
ipcMain.handle('apps:search', async (e, q) => {
  q = String(q || '').trim().toLowerCase();
  if (!appIndex.length) return null;
  const seen = new Set(), out = [];
  const add = a => { if (!seen.has(a.name)) { seen.add(a.name); out.push({ name: a.name, id: a.id, icon: a.icon }); } };
  if (!q) { appIndex.slice(0, 8).forEach(add); await ensureIcons(out.map(t => appIndex.find(a => a.id === t.id))); return out.map(t => ({ ...t, icon: (appIndex.find(a => a.id === t.id) || {}).icon || null })); }
  appIndex.filter(a => a.name.toLowerCase().startsWith(q)).forEach(add);
  appIndex.filter(a => a.name.toLowerCase().includes(q)).forEach(add);
  const top = out.slice(0, 8);
  await ensureIcons(top.map(t => appIndex.find(a => a.id === t.id)));
  return top.map(t => ({ ...t, icon: (appIndex.find(a => a.id === t.id) || {}).icon || t.icon }));
});
ipcMain.handle('apps:launch', (e, id) => {
  if (!appIndex.some(a => a.id === id)) return;
  lstate.recents = [id, ...lstate.recents.filter(x => x !== id)].slice(0, 12); lstate.rt = { ...(lstate.rt || {}), [id]: Date.now() }; saveState();
  spawn('explorer.exe', ['shell:AppsFolder\\' + id], { detached: true, stdio: 'ignore' }).unref();
});
app.on('will-quit', () => { try { host && host.kill(); } catch {} });


// ---- Launcher state: pinned and recent apps (stored on this PC only) ----
const stateFile = () => path.join(app.getPath('userData'), 'launcher.json');
let lstate = { pins: [], recents: [] };
try { lstate = { ...lstate, ...JSON.parse(fs.readFileSync(stateFile(), 'utf8')) }; } catch {}
const saveState = () => { try { fs.writeFileSync(stateFile(), JSON.stringify(lstate)); } catch {} };
const resolveApps = ids => ids.map(id => appIndex.find(a => a.id === id)).filter(Boolean).map(a => ({ id: a.id, name: a.name, icon: a.icon }));
let sysRecent = { t: 0, list: [] };
async function refreshRecent() {
  const r = await hostCall({ op: 'recent' }, 6000);
  if (r && !r.error && r.data) sysRecent = { t: Date.now(), list: [].concat(r.data) };
}
function recentIds() {
  const score = new Map();
  lstate.recents.forEach((id, i) => score.set(id, (lstate.rt && lstate.rt[id]) || (1 - i)));
  for (const x of sysRecent.list) {
    let id = null;
    const n = String(x.n || '');
    if (n.includes('!')) { const a = appIndex.find(a => a.id.toLowerCase() === n.toLowerCase()); if (a) id = a.id; }
    else {
      const exe = n.split(/[\\/]/).pop().toLowerCase();
      if (/\.exe$/.test(exe)) { const a = appIndex.find(a => a.exe === exe); if (a) id = a.id; }
    }
    if (id && !(score.has(id) && score.get(id) >= x.t)) score.set(id, x.t);
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]).slice(0, 12);
}
ipcMain.handle('apps:state', async () => {
  freshenIndex();
  if (!sysRecent.t) await refreshRecent(); else if (Date.now() - sysRecent.t > 30000) refreshRecent();
  const pi = lstate.pins.map(id => appIndex.find(a => a.id === id)).filter(Boolean), ri = recentIds().map(id => appIndex.find(a => a.id === id)).filter(Boolean);
  await ensureIcons([...pi, ...ri]);
  return { pins: resolveApps(lstate.pins), recents: resolveApps(recentIds()) };
});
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
let imgAt = 0;
function pollClip() {
  try {
    const fm = clipboard.availableFormats();
    if (fm.some(f => /ExcludeClipboardContentFromMonitorProcessing/i.test(f))) return; // password managers
    let item = null, fp = '';
    try { fp = clipboard.readBuffer('FileNameW').toString('ucs2').replace(/\0/g, ''); } catch {}
    if (fp && fs.existsSync(fp)) item = { kind: 'file', path: fp, sig: 'f:' + fp };
    if (!item && fm.some(f => f.startsWith('image/'))) {
      const img = clipboard.readImage();
      if (!img.isEmpty()) { const sz = img.getSize(); const hh = crypto.createHash('md5').update(img.resize({ width: 24, height: 24 }).toBitmap()).digest('hex'); item = { kind: 'image', img, sig: 'i:' + sz.width + 'x' + sz.height + ':' + hh }; }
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
// Clipboard is event-driven: the host tells us when it changes (falls back to slow polling if that fails).
let clipT = 0, clipFallback = null;
app.whenReady().then(() => setTimeout(pollClip, 1500));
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


// ---- Controls tiles, night light restore on quit, and host pre-warm ----
let nightOn = false;
ipcMain.handle('tile:get', async () => unwrap(await hostCall({ op: 'tiles' })));
ipcMain.handle('tile:set', async (e, k, on) => { const r = await hostCall({ op: 'tileSet', key: String(k), on: !!on }); if (k === 'night' && r && !r.error) nightOn = !!on; return r; });
app.on('before-quit', e => { if (nightOn && host) { nightOn = false; e.preventDefault(); hostCall({ op: 'tileSet', key: 'night', on: false }, 1500).finally(() => app.quit()); } });
app.whenReady().then(() => setTimeout(() => hostCall({ op: 'hw', full: true }), 2500));


// ---- Host events: clipboard changes and the Windows key ----
let winKeyOn = null;
function selfHwnd() { try { const b = win.getNativeWindowHandle(); return Number(b.length >= 8 ? b.readBigUInt64LE(0) : b.readUInt32LE(0)); } catch { return 0; } }
async function initEvents() {
  const r = await hostCall({ op: 'events', self: win ? selfHwnd() : 0, pid: process.pid }, 8000);
  if (r && !r.error) { clearInterval(clipFallback); clipFallback = null; }
  else if (!clipFallback) clipFallback = setInterval(pollClip, 2000);
  if (winKeyOn !== null) hostCall({ op: 'winkey', on: winKeyOn });
}
let gameMode = true, inFs = false;
function applyFs() {
  if (!win || win.isDestroyed()) return;
  const hide = gameMode && inFs;
  if (hide && win.isVisible()) { win.webContents.send('fs', true); win.setIgnoreMouseEvents(true); win.hide(); }
  else if (!hide && !win.isVisible()) { win.showInactive(); win.webContents.send('fs', false); }
}
ipcMain.handle('game:set', (e, on) => { gameMode = !!on; applyFs(); });
ipcMain.on('panel:closed', () => { if (gameMode && inFs && win && win.isVisible()) { win.setIgnoreMouseEvents(true); win.hide(); } });
const flashing = new Set();
function pushFlash() { if (win && !win.isDestroyed()) win.webContents.send('flash', [...flashing]); }
function hostEvent(ev, r) {
  if (ev === 'clip') { clearTimeout(clipT); clipT = setTimeout(pollClip, 120); }
  else if (ev === 'winkey' && win && !win.isDestroyed()) { log('winkey'); win.webContents.send('winkey'); }
  else if (ev === 'fs1' || ev === 'fs0') { inFs = ev === 'fs1'; log(inFs ? 'full-screen app: hiding' : 'full-screen app closed: showing'); applyFs(); }
  else if (ev === 'flash') { if (!flashing.has(+r.h)) { flashing.add(+r.h); pushFlash(); } }
  else if (ev === 'activated' || ev === 'destroyed') { if (flashing.delete(+r.h)) pushFlash(); }
}
ipcMain.on('ui:log', (e, s) => log('ui: ' + String(s).slice(0, 300)));
ipcMain.handle('winkey:set', (e, on) => { winKeyOn = !!on; return hostCall({ op: 'winkey', on: winKeyOn }); });
ipcMain.handle('focus:self', async () => { if (!win) return; const r = await hostCall({ op: 'focusHwnd', h: selfHwnd() }, 3000); win.focus(); win.webContents.focus(); return !!(r && r.data); });
ipcMain.handle('focus:restore', () => hostCall({ op: 'restoreFg' }));

// ---- Taskbar windows: activate, focus, close and live previews ----
const okH = h => knownH.has(+h);
ipcMain.handle('win:activate', (e, hs) => { const l = [].concat(hs || []).map(Number).filter(okH).slice(0, 32); return l.length ? hostCall({ op: 'activate', hs: l }) : null; });
ipcMain.handle('win:focus', (e, h) => okH(h) ? hostCall({ op: 'focusHwnd', h: +h }) : null);
ipcMain.handle('win:close', (e, h) => okH(h) ? hostCall({ op: 'closeWin', h: +h }) : null);
const thumbC = new Map();
ipcMain.handle('win:thumbs', async (e, hs) => {
  const now = Date.now(), all = [].concat(hs || []).map(Number).filter(okH).slice(0, 12);
  const need = all.filter(h => { const c = thumbC.get(h); return !c || now - c.t > 2500; });
  if (need.length) { const r = await hostCall({ op: 'thumbs', hs: need }, 8000); for (const x of [].concat((r && !r.error && r.data) || [])) thumbC.set(+x.h, { t: now, img: x.img }); }
  for (const [k, v] of thumbC) if (now - v.t > 60000) thumbC.delete(k);
  return all.map(h => ({ h, img: (thumbC.get(h) || {}).img || null }));
});


// ---- Taskbar right-click menu: open a new window, pin, end task, close windows ----
async function aumidForExe(p) {
  const lp = String(p || '').toLowerCase();
  const c = (await ensurePkgRoots()).filter(x => lp.startsWith(x.root.toLowerCase() + '\\')).sort((a, b) => b.root.length - a.root.length)[0];
  if (!c) return null;
  const man = readManifest(c.root); if (!man) return null;
  const rel = lp.slice(c.root.length + 1), blocks = appBlocks(man);
  const blk = blocks.find(x => x.exe.toLowerCase().replace(/\//g, '\\') === rel) || blocks[0]; if (!blk) return null;
  const parts = c.full.split('_'); if (parts.length < 2) return null;
  return parts[0] + '_' + parts[parts.length - 1] + '!' + blk.id;
}
async function launchTarget(exe, aumid) {
  if (!aumid && exe && /\\(WindowsApps|SystemApps)\\/i.test(exe)) aumid = await aumidForExe(exe);
  if (aumid) { spawn('explorer.exe', ['shell:AppsFolder\\' + aumid], { detached: true, stdio: 'ignore' }).unref(); return true; }
  if (exe && fs.existsSync(exe)) { const err = await shell.openPath(exe); if (err) log('launch ' + exe + ': ' + err); return !err; }
  return false;
}
ipcMain.handle('tb:launch', async (e, name) => {
  const g = lastGroups.get(name), pin = (lstate.tb || []).find(p => p.name === name);
  return launchTarget((g && g.path) || (pin && pin.path), pin && pin.aumid);
});
ipcMain.handle('tb:pin', async (e, name, on) => {
  lstate.tb = (lstate.tb || []).filter(p => p.name !== name);
  if (on) {
    const g = lastGroups.get(name); if (!g || !g.path) { saveState(); return false; }
    const aumid = /\\(WindowsApps|SystemApps)\\/i.test(g.path) ? await aumidForExe(g.path) : null;
    lstate.tb.push({ name, path: g.path, desc: g.desc || '', aumid });
  }
  saveState(); return true;
});
ipcMain.handle('tb:closeAll', async (e, name) => { const g = lastGroups.get(name); if (!g) return; for (const w of g.wins) await hostCall({ op: 'closeWin', h: w.h }); });
ipcMain.handle('tb:end', async (e, name) => {
  const g = lastGroups.get(name); if (!g) return;
  if (/^explorer$/i.test(name)) { for (const w of g.wins) await hostCall({ op: 'closeWin', h: w.h }); return; } // never kill the Windows shell
  const pids = [...new Set(g.wins.map(w => w.p))].filter(p => p && p !== process.pid);
  for (const p of pids) execFile('taskkill.exe', ['/PID', String(p), '/T', '/F'], { windowsHide: true }, err => { if (err) log('end task ' + name + ': ' + err.message); });
});


// ---- Taskbar order (drag to rearrange) ----
ipcMain.handle('tb:order', (e, names) => {
  const now = [...new Set([].concat(names || []).map(String))].slice(0, 60);
  lstate.tbOrder = [...now, ...(lstate.tbOrder || []).filter(n => !now.includes(n))].slice(0, 80);
  saveState(); return true;
});

// ---- Search: open a path or website, or run a command (like the Run box) ----
ipcMain.handle('run:open', async (e, kind, q) => {
  q = String(q || '').trim(); if (!q || q.length > 2000) return false;
  try {
    if (kind === 'url') { const u = /^https?:\/\//i.test(q) ? q : 'https://' + q; if (!/^https?:\/\/\S+$/i.test(u)) return false; await shell.openExternal(u); return true; }
    if (kind === 'open') { const pth = expandEnv(q).replace(/^~(?=$|[\\/])/, os.homedir()); const err = await shell.openPath(pth); if (err) { log('open ' + pth + ': ' + err); return false; } return true; }
    if (kind === 'run') { const c = spawn('cmd.exe', ['/d', '/s', '/c', 'start "" ' + expandEnv(q)], { windowsVerbatimArguments: true, detached: true, stdio: 'ignore', windowsHide: true }); c.on('error', er => log('run: ' + er.message)); c.unref(); return true; }
  } catch (er) { log('run:open ' + er); }
  return false;
});
