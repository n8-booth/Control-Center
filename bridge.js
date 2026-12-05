// Loads after the page's own script. Swaps the demo behaviour for real Windows actions when running inside Electron.
(() => {
  if (!window.sys) return;
  const st = document.createElement('style');
  st.textContent = 'html,body{background:transparent!important}#wall,#night,#dim{display:none!important}';
  document.head.appendChild(st);
  document.documentElement.classList.add('native');

  // Mouse handling.
  // Closed (most of the time): the window is shaped to just the tab, so the rest of the screen is untouched and
  // no system-wide mouse hook runs. Open: the whole overlay is used, and transparent areas pass clicks through.
  // "Compatibility" mouse handling keeps the old always-forwarding behaviour as a fallback.
  let ig = null, mode = null, shapeOk = false, dockHot = false, shapeT = 0;
  const setIg = v => { if (v !== ig) { ig = v; sys.ignoreMouse(v); } };
  const R2 = (x, y, w, h) => ({ x: Math.floor(x), y: Math.floor(y), width: Math.ceil(w), height: Math.ceil(h) });
  function tabShape() {
    const d = $('#dock'); if (!d) return [];
    const r = d.getBoundingClientRect(), ed = TH.edge || 'bottom', al = TH.al || 'center';
    if (!dockHot) return [R2(r.left - 14, r.top - 14, r.width + 28, r.height + 28)];
    const W = Math.min(400, innerWidth * 0.92), H = 150; let x, y;
    if (ed === 'bottom' || ed === 'top') { x = al === 'start' ? r.left : al === 'end' ? r.right - W : r.left + r.width / 2 - W / 2; y = ed === 'bottom' ? r.bottom - H : r.top; }
    else { y = al === 'start' ? r.top : al === 'end' ? r.bottom - H : r.top + r.height / 2 - H / 2; x = ed === 'left' ? r.left : r.right - W; }
    return [R2(x - 14, y - 14, W + 28, H + 28)];
  }
  async function closedMode() {
    mode = 'closed';
    if (TH.mouse === 'compat') { shapeOk = false; await sys.setShape([]); ig = null; setIg(true); return; }
    shapeOk = await sys.setShape(tabShape());
    if (mode !== 'closed') return;
    if (shapeOk) setIg(false); else { ig = null; setIg(true); }
    sys.panelClosed();
  }
  async function openMode() { mode = 'open'; shapeOk = false; await sys.setShape([]); ig = null; setIg(true); }
  const dockEl = $('#dock');
  dockEl.addEventListener('mouseenter', () => { clearTimeout(shapeT); if (!dockHot) { dockHot = true; if (mode === 'closed' && shapeOk) sys.setShape(tabShape()); } });
  dockEl.addEventListener('mouseleave', () => { clearTimeout(shapeT); shapeT = setTimeout(() => { if (dockEl.matches(':hover')) return; dockHot = false; if (mode === 'closed' && shapeOk) sys.setShape(tabShape()); }, 450); });
  document.addEventListener('mousemove', e => {
    const inside = !!e.target.closest('#island,#dock,.pop,#toast,.cmenu');
    if (inside && S.kb && e.target.closest('#island')) S.kbMouse = true;
    if (mode === 'closed' && shapeOk) return;
    setIg(!inside);
  });
  document.documentElement.addEventListener('mouseleave', () => { if (mode === 'menu') { setIg(true); clearTimeout(window.__dmT); window.__dmT = setTimeout(() => { if (mode === 'menu') hideMenu(); }, 700); return; } if (mode !== 'open' || window.__tbDrag) return; setIg(true); if (!window.__holdOpen()) setTimeout(() => { if (!window.__holdOpen()) closeP(); }, 250); });
  let modeT = 0;
  new MutationObserver(() => {
    const o = document.body.classList.contains('open'); clearTimeout(modeT);
    if (o && mode !== 'open') openMode();
    else if (!o && mode === 'open') modeT = setTimeout(() => { if (!document.body.classList.contains('open')) closedMode(); }, 700);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  requestAnimationFrame(() => setTimeout(closedMode, 50));
  sys.onFs(on => { if (on) { if (document.body.classList.contains('open')) { S.lock = 0; closeP(); } } else { ig = null; closedMode(); } });
  sys.onToggle(() => document.body.classList.contains('open') ? closeP() : openP());

  // Volume and brightness: push page state to Windows.
  applyBr = () => {};
  let lv = S.vol, lm = S.mute, lb = S.br;
  sys.getVolume().then(v => { lv = S.vol = v.vol; lm = S.mute = v.muted ? 1 : 0; });
  sys.stats().then(s => { S.laptop = s.hasBattery ? 1 : 0; });
  const syncSys = () => {
    if (S.vol !== lv || S.mute !== lm) { lv = S.vol; lm = S.mute; sys.setVolume(lv, !!lm); }
    if (S.br !== lb) { lb = S.br; sys.setBrightness(lb).then(r => { if (r && r.error && !window.__brWarned) { window.__brWarned = 1; toast('Brightness control is not supported on this display'); } }); }
  };

  // Send slider changes live while dragging: one request in flight at a time, always ending on the latest value.
  const live = fn => { let busy = false, next = null; const run = async a => { busy = true; try { await fn(...a); } catch {} busy = false; if (next) { const n = next; next = null; run(n); } }; return (...a) => { if (busy) next = a; else run(a); }; };
  const pushVol = live(() => { if (S.vol === lv && S.mute === lm) return; lv = S.vol; lm = S.mute; return sys.setVolume(lv, !!lm); });
  const pushBr = live(() => { if (S.br === lb) return; lb = S.br; return sys.setBrightness(lb); });

  // Media keys.
  document.addEventListener('click', e => {
    const b = e.target.closest('#pp,#mpp,#prev,#mprev,#next,#mnext');
    if (b) sys.media(/pp$/.test(b.id) ? 'playpause' : /prev$/.test(b.id) ? 'prev' : 'next');
  }, true);

  // Quick actions.
  const _qa = qa;
  qa = (n, b) => {
    if (n === 'Accessibility' || n === 'Battery saver') return _qa(n, b);
    if (n === 'Project') return pop('Project', null, [['PC screen only', 'internal'], ['Duplicate', 'clone'], ['Extend', 'extend'], ['Second screen only', 'external']].map(([l, f]) => [l, () => sys.launch('display:' + f)]));
    sys.launch(n);
  };

  // Power view.
  const needsConfirm = ['Sign out', 'Shut down', 'Restart', 'Update and shut down', 'Update and restart'];
  const _P = R.Power;
  R.Power = v => {
    _P(v);
    v.querySelectorAll('.pgrid .tile').forEach(b => {
      const n = b.querySelector('b').textContent, go = () => sys.power(n);
      b.onclick = () => needsConfirm.includes(n) ? pop(n + '?', 'Unsaved work will be lost.', [['Cancel'], [n, go, 1]]) : go();
    });
  };

  // Windows settings categories.
  const MS = { 'System': 'display', 'Bluetooth and devices': 'bluetooth', 'Network and internet': 'network', 'Personalization': 'personalization', 'Apps': 'appsfeatures', 'Accounts': 'yourinfo', 'Time and language': 'dateandtime', 'Gaming': 'gaming-gamebar', 'Privacy and security': 'privacy', 'Windows Update': 'windowsupdate' };
  const _S = R.Settings;
  R.Settings = v => {
    _S(v);
    v.querySelectorAll('.g4 .tile[data-i]').forEach(b => { const n = b.querySelector('b').textContent; if (MS[n]) b.onclick = () => sys.launch('settings:' + MS[n]); });
  };

  // Running apps on the Controls taskbar.
  const pal = ['#ff8f5e', '#f2a93b', '#a9d3ff', '#c9e07a', '#9ee0c9', '#f4a6c0', '#b9a6f4'];
  let appSig = '';
  async function pollApps() {
    const a = await sys.apps(); if (!a || window.__tbDrag) return;
    const run = a.slice(0, 20).map(x => [x.name, ((x.desc || x.name)[0] || '?').toUpperCase(), pal[(x.pid || x.name.length) % pal.length], x.pid, x.icon, x.wins || [], !!x.active, !!x.pinned, x.desc || '']);
    const sig = run.map(r => r[0] + ':' + r[5].map(w => w.h + (w.m ? 'm' : '')).join(',') + (r[6] ? '*' : '') + (r[7] ? 'p' : '') + (r[4] ? 'i' : '')).join('|');
    S.run = run;
    if (sig === appSig) return;
    appSig = sig;
    if ((S.tab === 'Controls' || S.tab === 'Search') && document.body.classList.contains('open')) paintTb();
  }

  // Real now-playing info. With nothing playing, the hover popup shows time, date and weather.
  async function pollMedia() {
    const m = await sys.nowPlaying(S.artKey || '');
    if (!m || !/Playing|Paused/.test(m.status)) { S.np = false; S.mt = 'Nothing playing'; S.ma = 'Play something to control it here'; S.play = 0; S.pos = 0; S.art = ''; S.artKey = ''; }
    else { S.np = true; S.mt = m.title || 'Unknown title'; S.ma = m.artist || ''; S.play = m.status === 'Playing' ? 1 : 0; S.pos = Math.floor(m.pos || 0); S.dur = Math.max(1, Math.floor(m.dur || 0)); const key = (m.title || '') + '|' + (m.artist || ''); if (m.art) { S.art = m.art; S.artKey = key; } else if (S.artKey !== key) { S.art = ''; S.artKey = ''; } }
    syncMini();
    if (S.tab === 'Controls' && document.body.classList.contains('open')) {
      const h = document.querySelector('.media h4'), p = document.querySelector('.media p'), pp = $('#pp'), mb = $('#mb');
      if (h) h.textContent = S.mt; if (p) p.textContent = S.ma;
      if (pp) pp.innerHTML = S.play ? IC.pause : IC.play;
      if (mb) mb.style.width = Math.min(100, S.pos / S.dur * 100) + '%';
    }
  }
  document.addEventListener('click', e => { if (e.target.closest('#pp,#mpp,#prev,#mprev,#next,#mnext')) setTimeout(pollMedia, 700); }, true);

  // Close quickly when the mouse leaves the panel.
  let farT = 0;
  document.addEventListener('mousemove', e => {
    if (e.buttons || window.__holdOpen() || !document.body.classList.contains('open')) return;
    const r = $('#island').getBoundingClientRect();
    const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
    if (Math.hypot(dx, dy) > 40) { if (!farT) farT = setTimeout(() => { farT = 0; closeP(); }, 250); }
    else { clearTimeout(farT); farT = 0; }
  });

  sys.getBrightness().then(x => { if (x != null) { lb = S.br = x; } });

  const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Volume: master, big per-app sliders, output devices and microphone, all real.
  R.Volume = async v => {
    v.innerHTML = '<div class="card"><b style="font-size:13px">Loading audio...</b></div>';
    const [dv, ss, mc0] = await Promise.all([sys.audioDevices(), sys.audioSessions(), sys.micGet()]);
    if (S.tab !== 'Volume') return;
    const outs = (dv || []).filter(d => d.flow === 0), ins = (dv || []).filter(d => d.flow === 1), apps = ss || [], mc = mc0 || { vol: 0, mute: false };
    const dev = (d, i, f) => `<button class="item" data-f="${f}" data-i="${i}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escH(d.name)}</span><small>${d.def ? 'Default' : ''}</small></button>`;
    const appCard = (a, i) => `<div class="card vapp" data-r="${i}" style="opacity:${a.mute ? .5 : 1}"><div class="row" style="justify-content:space-between;gap:8px"><span class="an" style="display:flex;align-items:center;gap:8px;min-width:0;cursor:pointer" title="Click to mute"> ${a.icon ? `<img src="${a.icon}" width="20" height="20" alt="">` : ''}<b style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escH(a.name)}</b></span><b class="vp">${a.vol}%</b></div><div class="slider big" data-i="${i}"><i></i><span></span></div></div>`;
    v.innerHTML = `<div class="stg"><div>
      <div class="card"><div class="row"><b style="font-size:13px;flex:1">Master volume</b><button class="chip" id="mu"></button></div><div class="row" style="margin-top:10px"><button class="btn" id="dn" aria-label="Volume down">\u2212</button><div class="slider big" id="ms" style="flex:1;margin:0"><i></i><span></span></div><button class="btn" id="up" aria-label="Volume up">+</button></div></div>
      <span class="sec" style="margin:14px 0 8px">Apps</span>${apps.length ? `<div class="vgrid">${apps.map(appCard).join('')}</div>` : '<div class="card"><small style="color:var(--dim)">No apps are using audio right now.</small></div>'}
    </div><div>
      <span class="sec">Output device</span><div class="list">${outs.map((d, i) => dev(d, i, 'o')).join('') || '<small style="color:var(--dim)">No output devices found.</small>'}</div>
      <span class="sec" style="margin-top:14px">Microphone</span><div class="list">${ins.map((d, i) => dev(d, i, 'i')).join('')}</div>
      ${ins.length ? `<div class="row" style="margin-top:8px;gap:8px"><div class="slider big" id="mic" style="flex:1;margin:0"><i></i><span></span></div><button class="chip" id="mmu"></button></div>` : '<small style="color:var(--dim)">No microphones found.</small>'}
    </div></div>`;
    const ms = $('#ms'), mu = $('#mu');
    const setM = () => { mu.textContent = S.mute ? 'Unmute' : 'Mute'; mu.classList.toggle('act', !!S.mute); ms.style.opacity = S.mute ? .4 : 1; };
    const bindM = () => slider(ms, () => S.vol, x => { S.vol = x; S.mute = 0; setM(); pushVol(); });
    bindM(); setM();
    mu.onclick = () => { S.mute ^= 1; setM(); };
    $('#dn').onclick = () => { S.vol = Math.max(0, S.vol - 5); S.mute = 0; bindM(); setM(); };
    $('#up').onclick = () => { S.vol = Math.min(100, S.vol + 5); S.mute = 0; bindM(); setM(); };
    const tm = {};
    v.querySelectorAll('.vapp .slider').forEach(s => { const a = apps[s.dataset.i], row = s.closest('.vapp'); slider(s, () => a.vol, x => { a.vol = x; row.querySelector('.vp').textContent = x + '%'; (tm[a.key] || (tm[a.key] = live((k, vv, mm) => sys.setSession(k, vv, mm))))(a.key, a.vol, a.mute ? 1 : 0); }); });
    v.querySelectorAll('.vapp .an').forEach(n => n.onclick = () => { const row = n.closest('.vapp'), a = apps[row.dataset.r]; a.mute = a.mute ? 0 : 1; row.style.opacity = a.mute ? .5 : 1; sys.setSession(a.key, a.vol, a.mute ? 1 : 0); });
    v.querySelectorAll('.item[data-f]').forEach(bt => bt.onclick = async () => { const d = (bt.dataset.f === 'o' ? outs : ins)[bt.dataset.i]; await sys.setDefault(d.id); toast(d.name); R.Volume(v); });
    if (ins.length) {
      const mm = $('#mmu'); const micLive = live((x, mu) => sys.micSet(x, mu));
      const setMic = () => { mm.textContent = mc.mute ? 'Unmute' : 'Mute'; mm.classList.toggle('act', !!mc.mute); };
      slider($('#mic'), () => mc.vol, x => { mc.vol = x; mc.mute = 0; setMic(); micLive(x, 0); });
      setMic();
      mm.onclick = () => { mc.mute = mc.mute ? 0 : 1; setMic(); sys.micSet(null, mc.mute); };
    }
    SZ.Volume = [0, Math.min(580, 60 + Math.max(170 + Math.ceil(Math.max(1, apps.length) / 2) * 92, 160 + 38 * (outs.length + ins.length)))];
    size();
  };

  // Accessibility: Narrator, Magnifier, On-screen keyboard and Live captions are started or stopped for real;
  // High contrast, Sticky keys and Mono audio change the Windows setting.
  R.Access = async v => {
    const L = [['Narrator', 'narrator'], ['Magnifier', 'magnifier'], ['On-screen keyboard', 'osk'], ['High contrast', 'contrast'], ['Live captions', 'captions'], ['Sticky keys', 'sticky'], ['Mono audio', 'mono'], ['Text size', 'text']];
    v.innerHTML = hdr('Accessibility', 'Stats', 'Stats') + '<small style="color:var(--dim)">Reading your settings...</small>';
    wireBack(v);
    const st = (await sys.accGet()) || {};
    if (S.tab !== 'Access') return;
    v.innerHTML = hdr('Accessibility', 'Stats', 'Stats') + `<div class="grid g4">${L.map(([n, k]) => `<button class="tile ${st[k] ? 'on' : ''}" data-k="${k}"><span class="ic">Aa</span><span><b>${n}</b><small>${k === 'text' ? 'Opens settings' : st[k] ? 'On' : 'Off'}</small></span></button>`).join('')}</div>`;
    wireBack(v);
    v.querySelectorAll('.tile[data-k]').forEach(b => b.onclick = async () => {
      const k = b.dataset.k, n = b.querySelector('b').textContent;
      if (k === 'text') return sys.launch('settings:easeofaccess-display');
      const on = !st[k]; st[k] = on;
      b.classList.toggle('on', on); b.querySelector('small').textContent = on ? 'On' : 'Off';
      const r = await sys.accSet(k, on);
      if (r && r.error) { st[k] = !on; b.classList.toggle('on', !on); b.querySelector('small').textContent = !on ? 'On' : 'Off'; toast('Could not change ' + n); }
    });
  };

  // ---- Notifications generated from real conditions ----
  const dis = window.__dis = new Set();
  function setNote(id, src, text, on) {
    const i = S.notes.findIndex(n => n.id === id);
    if (on) { if (i < 0 && !dis.has(id)) S.notes.unshift({ id, src, text, time: Date.now() }); else if (i >= 0) S.notes[i].text = text; }
    else { dis.delete(id); if (i >= 0) S.notes.splice(i, 1); }
  }
  async function checkNotes() {
    const before = JSON.stringify(S.notes.map(n => n.id + n.text));
    const [s, rb] = await Promise.all([sys.stats(), sys.rebootPending()]);
    setNote('upd', 'Windows Update', 'Restart required to finish installing updates', !!rb); S.upd = rb ? 1 : 0;
    setNote('bat', 'Battery', 'Battery is at ' + Math.round(s.batt || 0) + '%. Plug in soon.', !!s.hasBattery && !s.ac && !s.charging && s.batt <= 20);
    (s.drives || []).filter(d => d.size > 0).forEach(d => setNote('drv' + d.mount, 'Storage', 'Drive ' + d.mount + ' is ' + Math.round(d.use) + '% full', d.use >= 90));
    if (before !== JSON.stringify(S.notes.map(n => n.id + n.text))) {
      syncMini();
      document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('has', b.dataset.t === 'Today' && S.notes.length > 0));
      if (S.tab === 'Today' && document.body.classList.contains('open')) R.Today($('#view'));
    }
  }
  setTimeout(checkNotes, 6000); setInterval(checkNotes, 300000);

  // ---- Real weather ----
  async function loadWeather() {
    const w = await sys.weather(); if (!w) return;
    Object.assign(WX, { place: w.place, now: w.now, cond: w.cond, days: w.days });
    syncMini();
    if (S.tab === 'Today' && document.body.classList.contains('open')) R.Today($('#view'));
  }
  setTimeout(loadWeather, 3000); setInterval(loadWeather, 1800000);

  // ---- Stats: real numbers; hover a card to see what is using it ----
  const _St = R.Stats;
  R.Stats = v => {
    _St(v);
    clearInterval(R.Stats.t);
    const sg = $('#sg'); sg.innerHTML = ''; sg.dataset.sig = '';
    const T = n => n == null ? 'n/a' : S.f ? Math.round(n * 1.8 + 32) + '\u00b0F' : Math.round(n) + '\u00b0C';
    const f = x => x == null || isNaN(x) ? 0 : Math.round(x);
    const gb = x => (x / 1e9 >= 100 ? (x / 1e9).toFixed(0) : (x / 1e9).toFixed(1)) + ' GB';
    let top = { cpu: [], mem: [] };
    const tl = (a, fmt) => a.length ? a.map(x => `<div class="tp"><span>${escH(x.name)}</span><b>${fmt(x)}</b></div>`).join('') : '<small>Measuring...</small>';
    const cards = s => {
      const a = [
        ['cpu', 'CPU', f(s.cpu) + '%', f(s.cpu), T(s.cpuT), '<small>Using the most CPU</small>' + tl(top.cpu, x => x.pct.toFixed(1) + '%'), 'xd'],
        ['gpu', 'GPU', s.gpu == null ? 'n/a' : f(s.gpu) + '%', f(s.gpu), escH(s.gpuName || 'Graphics'), `<small>${escH(s.gpuName || 'Graphics adapter')}</small><small>3D engine load: ${s.gpu == null ? 'n/a' : f(s.gpu) + '%'}</small>`, 'xd'],
        ['mem', 'Memory', s.ramUsed.toFixed(1) + ' GB', s.ramTotal ? s.ramUsed / s.ramTotal * 100 : 0, s.ramTotal ? 'of ' + s.ramTotal.toFixed(0) + ' GB in use' : '', '<small>Using the most memory</small>' + tl(top.mem, x => x.mb >= 1024 ? (x.mb / 1024).toFixed(1) + ' GB' : Math.round(x.mb) + ' MB'), 'xd'],
        ['net', 'Network', '\u2193 ' + f(s.dl) + ' Mbps', Math.min(100, s.dl), 'Upload ' + s.ul.toFixed(1) + ' Mbps', `<small>${escH(s.iface || 'Network adapter')}</small><small>Down ${s.dl.toFixed(1)} Mbps, up ${s.ul.toFixed(1)} Mbps</small>`, 'xd']];
      if (s.hasBattery) a.push(['bat', 'Battery', f(s.batt) + '%', f(s.batt), s.charging ? 'Charging' : s.ac ? 'Plugged in' : 'On battery', `<small>${s.timeLeft > 0 ? Math.floor(s.timeLeft / 60) + ' h ' + (s.timeLeft % 60) + ' min left' : 'Time left unknown'}</small><small>Health ${s.health != null ? Math.round(s.health) + '%' : 'n/a'}, charge cycles ${s.cycles ?? 'n/a'}</small>`, 'xu wide']);
      return a;
    };
    const mk = c => `<div class="cell ${c[6]}" data-k="${c[0]}"><div class="card"><div class="row" style="justify-content:space-between"><b style="font-size:13px">${c[1]}</b><span class="big">${c[2]}</span></div><div class="bar"><i style="width:${c[3]}%"></i></div><small class="sub">${c[4]}</small><div class="more">${c[5]}</div></div></div>`;
    const drvRows = ds => ds.map(d => `<div class="drv" title="${escH(d.mount + (d.label ? ' ' + d.label : ''))}"><b>${escH(d.mount)}</b><div class="bar"><i style="width:${f(d.use)}%"></i></div><small>${d.label ? escH(d.label) + ', ' : ''}${gb(d.size - d.used)} free of ${gb(d.size)}</small></div>`).join('');
    const drvMore = ds => ds.map(d => `<small>${escH(d.mount)} ${escH(d.label || '')}${d.kind ? ' (' + escH(d.kind) + ')' : ''}${d.fsType ? ', ' + escH(d.fsType) : ''}: ${f(d.use)}% full, ${gb(d.used)} used</small>`).join('');
    const drvSpan = n => Math.max(2, Math.ceil((48 + n * 27) / 92));
    const drvCell = ds => `<div class="cell xu wide" style="grid-row:span ${drvSpan(ds.length)}" data-k="drv"><div class="card"><div class="row" style="justify-content:space-between"><b style="font-size:13px">Drives</b><small>${ds.length} drive${ds.length === 1 ? '' : 's'}</small></div><div class="drvs"></div><div class="more drmore"></div></div></div>`;
    const paint = s => {
      if (S.tab !== 'Stats' || !$('#sg')) return;
      const a = cards(s), ds = (s.drives || []).filter(d => d.size > 0), sig = a.map(c => c[0]).join() + (ds.length ? ',drv' + ds.length : '');
      if (sg.dataset.sig !== sig) { sg.innerHTML = a.map(mk).join('') + (ds.length ? drvCell(ds) : ''); sg.dataset.sig = sig; }
      else a.forEach(c => { const e = sg.querySelector(`[data-k="${c[0]}"]`); e.querySelector('.big').textContent = c[2]; e.querySelector('i').style.width = Math.min(100, c[3]) + '%'; e.querySelector('.sub').textContent = c[4].replace(/&amp;/g, '&'); e.querySelector('.more').innerHTML = c[5]; });
      if (ds.length) { sg.querySelector('.drvs').innerHTML = drvRows(ds); sg.querySelector('.drmore').innerHTML = drvMore(ds); }
      SZ.Stats = [780, (s.hasBattery ? 540 : 450) + (ds.length ? (drvSpan(ds.length) - 2) * 92 : 0)]; size();
    };
    paint({ cpu: 0, ramUsed: 0, ramTotal: 0, drives: [], dl: 0, ul: 0, hasBattery: !!S.laptop });   // layout appears instantly
    sys.statsLast().then(s => { if (s) paint(s); });                                                // last known values, also instant
    const tick = async () => { if (S.tab === 'Stats') paint(await sys.stats(true)); };
    const topPoll = async () => { if (S.tab === 'Stats') { const t = await sys.statsTop(); if (t) top = t; } };
    let n = 0; tick(); topPoll();
    R.Stats.t = setInterval(() => { tick(); if (++n % 3 === 0) topPoll(); }, 1500);
    $('#un').onclick = () => { S.f ^= 1; $('#un').textContent = S.f ? '\u00b0F' : '\u00b0C'; tick(); };
    $('#tm').onclick = () => sys.launch('Task Manager');
  };

  // ---- Shelf: copied items, downloads and held files as squares you can drag out ----
  let shelfDraw = null, dragging = false;
  const refreshShelf = () => { if (shelfDraw && S.tab === 'Shelf' && !dragging && document.body.classList.contains('open')) shelfDraw(); };
  sys.onShelf(refreshShelf);
  document.addEventListener('dragend', () => { dragging = false; });
  const KL = { clip: 'Copied', dl: 'Download', held: 'Held' };
  ingest = function (dt) {
    const files = [...(dt.files || [])].map(f => sys.pathFor(f)).filter(Boolean);
    const t = dt.getData ? dt.getData('text/plain') : '';
    if (files.length) { sys.heldAdd(files); return true; }
    if (t && t.trim()) { sys.heldAddText(t.trim()); return true; }
    return false;
  };
  R.Shelf = v => {
    const draw = async () => {
      const data = await sys.shelfList(); if (S.tab !== 'Shelf') return;
      const F = S.sf || 'all', top = v.scrollTop, items = data.filter(x => F === 'all' || x.src === F);
      const body = x => x.kind === 'text' ? `<div class="st">${escH(x.text || x.title)}</div>` : (x.thumb || x.icon) ? `<img src="${x.thumb || x.icon}" class="${x.thumb ? 'cover' : 'ico'}" alt="">` : `<div class="st">${escH(x.title)}</div>`;
      v.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">${[['all', 'All'], ['clip', 'Copied'], ['dl', 'Downloads'], ['held', 'Held']].map(([k, l]) => `<button class="chip ${F === k ? 'act' : ''}" data-f="${k}">${l}</button>`).join('')}<button class="chip" id="clr" style="margin-left:auto">Clear copied</button></div><div class="shg"><div class="sq dz" id="dz"><b>Drop files here</b><small>or click to browse</small></div>${items.map((x, i) => `<div class="sq" draggable="true" data-i="${i}">${body(x)}<div class="sl"><b>${escH(x.title)}</b><small>${KL[x.src]}${x.sub ? ', ' + escH(x.sub) : ''}</small></div>${x.src !== 'dl' ? `<i class="rm" data-r="${i}" role="button" aria-label="Remove" title="Remove">\u00d7</i>` : ''}</div>`).join('')}</div><input type="file" id="sf" multiple hidden>`;
      v.scrollTop = top;
      v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { S.sf = b.dataset.f; draw(); });
      $('#clr').onclick = async () => { await sys.clipClear(); toast('Cleared copied items'); };
      v.querySelectorAll('.sq[data-i]').forEach(el => {
        const x = items[el.dataset.i];
        el.addEventListener('dragstart', e => { dragging = true; if (x.kind === 'text') e.dataTransfer.setData('text/plain', x.text || x.title); else { e.preventDefault(); dragging = false; sys.startDrag(x.src, x.id); } });
        el.onclick = () => { sys.shelfUse(x.src, x.id); toast(x.kind === 'file' ? 'Opening ' + x.title : 'Copied'); };
      });
      v.querySelectorAll('.rm[data-r]').forEach(r => r.onclick = async e => { e.stopPropagation(); const x = items[r.dataset.r]; await sys.shelfRemove(x.src, x.id); draw(); });
      const fi = $('#sf'); $('#dz').onclick = () => fi.click();
      fi.onchange = async () => { const p = [...fi.files].map(f => sys.pathFor(f)).filter(Boolean); if (p.length) { await sys.heldAdd(p); toast('Added to shelf'); } };
    };
    shelfDraw = draw; draw();
  };

  // ---- Search and Apps in one place: pinned apps, recent apps, and search ----
  const PIN = '<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/></svg>';
  const SET = [['Display', 'display'], ['Sound', 'sound'], ['Bluetooth and devices', 'bluetooth'], ['Wi-Fi', 'network-wifi'], ['Network and internet', 'network'], ['Power and sleep', 'powersleep'], ['Battery', 'batterysaver'], ['Night light', 'nightlight'], ['Windows Update', 'windowsupdate'], ['Personalization', 'personalization'], ['Installed apps', 'appsfeatures'], ['Default apps', 'defaultapps'], ['Accessibility', 'easeofaccess'], ['Privacy', 'privacy'], ['Storage', 'storagesense'], ['Date and time', 'dateandtime'], ['Taskbar', 'taskbar'], ['Mouse', 'mousetouchpad'], ['Keyboard', 'typing'], ['Notifications', 'notifications']];
  const CMD = ['Task Manager', 'Device Manager'];
  let searchBase = 300;
  const fitSearch = () => { SZ.Search = [0, Math.min(670, searchBase + (S.run.length ? 40 : 0))]; size(); };
  // Safe calculator for the search box (numbers, + - * / % ^ and brackets only).
  function calcExpr(src) {
    let s = String(src).replace(/^=/, '').replace(/\s+/g, '').replace(/[x\u00d7]/gi, '*').replace(/\u00f7/g, '/');
    if (!/^[\d.+\-*/%^()]+$/.test(s) || !/\d/.test(s) || !/[+\-*/%^]/.test(s.replace(/^[-+]/, ''))) return null;
    let i = 0;
    const num = () => { const mm = s.slice(i).match(/^(\d+\.?\d*|\.\d+)/); if (!mm) throw 0; i += mm[0].length; return parseFloat(mm[0]); };
    const prim = () => { if (s[i] === '(') { i++; const v = expr(); if (s[i] !== ')') throw 0; i++; return v; } return num(); };
    const un = () => { if (s[i] === '-') { i++; return -un(); } if (s[i] === '+') { i++; return un(); } return prim(); };
    const pw = () => { const bse = un(); if (s[i] === '^') { i++; return Math.pow(bse, pw()); } return bse; };
    const term = () => { let v = pw(); while ('*/%'.includes(s[i]) && s[i]) { const o = s[i++], r = pw(); v = o === '*' ? v * r : o === '/' ? v / r : v % r; } return v; };
    const expr = () => { let v = term(); while ((s[i] === '+' || s[i] === '-')) { const o = s[i++], r = term(); v = o === '+' ? v + r : v - r; } return v; };
    try { const v = expr(); if (i !== s.length || !isFinite(v)) return null; return +v.toPrecision(12); } catch { return null; }
  }
  window.__calc = calcExpr;
  R.Search = v => {
    v.innerHTML = '<input id="q" placeholder="Search apps, settings and the web" autocomplete="off"><div id="res" style="margin-top:14px"></div>';
    const qi = $('#q'), res = $('#res'); qi.value = S.q; let list = [], seq = 0, sel = -1, kbUsed = false; const byId = {};
    const els = () => [...res.querySelectorAll(res.className === 'list' ? '[data-i]' : '.at')];
    const mark = () => { const all = els(); all.forEach((el, i) => el.classList.toggle('kbsel', i === sel)); if (all[sel]) all[sel].scrollIntoView({ block: 'nearest' }); };
    const launch = a => { sys.launchApp(a.id); S.kb = false; if (!S.lock) closeP(); };
    const icon = (a, cls) => a.icon ? `<img src="${a.icon}" alt="">` : `<span class="ai">${escH((a.name || '?')[0])}</span>`;
    const tile = (a, pinned) => `<div class="at" data-id="${escH(a.id)}"><button class="atb" title="${escH(a.name)}">${icon(a)}<span class="al">${escH(a.name)}</span></button><i class="pn ${pinned ? 'on' : ''}" role="button" aria-label="${pinned ? 'Unpin' : 'Pin'}" title="${pinned ? 'Unpin' : 'Pin'}">${PIN}</i></div>`;
    const toggle = async a => { const on = !(await sys.appsState()).pins.some(p => p.id === a.id); await sys.appsPin(a.id, on); toast((on ? 'Pinned ' : 'Unpinned ') + a.name); draw(); };
    const go = it => {
      if (it.k === 'Calc') { navigator.clipboard.writeText(it.v).catch(() => {}); toast('Copied ' + it.v); return; }
      if (it.k === 'Open' || it.k === 'Url' || it.k === 'Run') { sys.runOpen(it.k.toLowerCase(), S.q.trim()).then(ok => { if (!ok) toast('Could not open ' + S.q.trim()); }); }
      else if (it.k === 'Setting') sys.launch('settings:' + it.id); else if (it.k === 'Cmd') sys.launch(it.n);
      else if (it.k === 'Web') window.open('https://www.google.com/search?q=' + encodeURIComponent(S.q.trim()), '_blank');
      S.kb = false; if (!S.lock) closeP();
    };
    const draw = async () => {
      const q = S.q.trim(), ql = q.toLowerCase(), my = ++seq, st = await sys.appsState();
      if (my !== seq) return;
      const pinIds = new Set(st.pins.map(p => p.id));
      if (!ql) {
        const rec = st.recents.filter(a => !pinIds.has(a.id)); res.className = '';
        st.pins.concat(rec).forEach(a => byId[a.id] = a);
        res.innerHTML = (st.pins.length ? '<span class="sec">Pinned</span><div class="ag">' + st.pins.map(a => tile(a, true)).join('') + '</div>' : '') + (rec.length ? '<span class="sec" style="margin-top:14px">Recent</span><div class="ag">' + rec.map(a => tile(a, false)).join('') + '</div>' : '') + (!st.pins.length && !rec.length ? '<p class="hint">Type to search every app on your PC. Pin your favorites with the pin icon, and apps you open from here will appear as recents.</p>' : '');
        const rows = n => Math.ceil(n / 6);
        searchBase = Math.min(570, 110 + (st.pins.length ? 30 + rows(st.pins.length) * 92 : 0) + (rec.length ? 44 + rows(rec.length) * 92 : 0) + (!st.pins.length && !rec.length ? 50 : 0)); fitSearch();
        res.querySelectorAll('.at').forEach(el => { const a = byId[el.dataset.id]; el.querySelector('.atb').onclick = () => launch(a); el.oncontextmenu = e => { e.preventDefault(); toggle(a); }; el.querySelector('.pn').onclick = e => { e.stopPropagation(); toggle(a); }; });
        list = [...st.pins, ...rec].map(a => ({ k: 'App', a })); sel = kbUsed ? 0 : -1; mark();
        return;
      }
      const apps = await sys.searchApps(q); if (my !== seq) return;
      list = (apps || []).map(a => ({ k: 'App', a }));
      SET.filter(s => s[0].toLowerCase().includes(ql)).forEach(s => list.push({ k: 'Setting', n: s[0], id: s[1] }));
      CMD.filter(c => c.toLowerCase().includes(ql)).forEach(c => list.push({ k: 'Cmd', n: c }));
      const cv = calcExpr(q); if (cv != null) list.unshift({ k: 'Calc', n: q.replace(/^=/, '') + ' = ' + cv, v: String(cv) });
      if (/^([a-z]:[\\/]|\\\\|%[^%\s]+%|~([\\/]|$))/i.test(q)) list.splice(cv != null ? 1 : 0, 0, { k: 'Open', n: 'Open ' + q });
      else if (!/\s/.test(q) && /^(https?:\/\/\S+|www\.\S+\.\S+|[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|io|dev|gg|tv|co|app|ai|edu|gov|me|us|uk|ca|de|info|xyz)(\/\S*)?)$/i.test(q)) list.splice(cv != null ? 1 : 0, 0, { k: 'Url', n: 'Go to ' + q });
      if (cv == null) list.push({ k: 'Run', n: 'Run \u201c' + q + '\u201d' });
      list.push({ k: 'Web', n: 'Search the web for \u201c' + q + '\u201d' });
      res.className = 'list';
      res.innerHTML = (apps === null ? '<p class="hint" style="margin-bottom:8px">Indexing your apps...</p>' : '') + list.map((c, i) => c.k === 'App'
        ? `<div class="item arow" data-i="${i}"><span style="display:flex;align-items:center;gap:10px;min-width:0">${icon(c.a)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escH(c.a.name)}</span></span><span class="row"><small>App</small><i class="pn ${pinIds.has(c.a.id) ? 'on' : ''}" role="button" aria-label="Pin" title="Pin">${PIN}</i></span></div>`
        : `<button class="item" data-i="${i}"><span>${escH(c.n)}</span><small>${({ Cmd: 'App', Calc: 'Copy', Open: 'Open', Url: 'Website', Run: 'Command' })[c.k] || c.k}</small></button>`).join('');
      searchBase = Math.min(570, 120 + list.length * 46); fitSearch(); sel = 0; mark();
      res.querySelectorAll('[data-i]').forEach(el => { const c = list[el.dataset.i]; el.onclick = () => c.k === 'App' ? launch(c.a) : go(c); const pn = el.querySelector('.pn'); if (pn) pn.onclick = e => { e.stopPropagation(); toggle(c.a); }; });
    };
    qi.oninput = () => { S.q = qi.value; draw(); };
    qi.onkeydown = e => {
      const grid = res.className !== 'list', n = els().length;
      const step = { ArrowDown: grid ? 6 : 1, ArrowUp: grid ? -6 : -1, ArrowRight: grid && !qi.value ? 1 : 0, ArrowLeft: grid && !qi.value ? -1 : 0 }[e.key];
      if (step && n) { e.preventDefault(); kbUsed = true; sel = sel < 0 ? 0 : Math.max(0, Math.min(n - 1, sel + step)); mark(); return; }
      if (e.key === 'Enter') { const c = list[sel < 0 ? 0 : sel]; if (c) c.k === 'App' ? launch(c.a) : go(c); }
    };
    v.insertAdjacentHTML('beforeend', '<div class="tbslot"></div>'); paintTb(); pollApps();
    draw(); setTimeout(() => { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }, 0);
  };

  // ---- Controls tiles: Wi-Fi, Bluetooth, Audio, Night light, Dark mode ----
  let tiles = {};
  const paintTiles = v => {
    const set = (k, on, sub, avail = true) => { const bt = v.querySelector(`.tile[data-k="${k}"]`); if (!bt) return; bt.classList.toggle('on', !!on && avail); bt.style.opacity = avail ? 1 : .5; const s = bt.querySelector('small'); if (s) s.textContent = sub; };
    set('wifi', S.wifi, tiles.wifi === null ? 'Not available' : S.wifi ? (tiles.ssid || 'On') : 'Off', tiles.wifi !== null);
    set('bt', S.bt, tiles.bt === null ? 'Not available' : S.bt ? 'On' : 'Off', tiles.bt !== null);
    set('audio', !S.mute, S.mute ? 'Muted' : (tiles.dev || 'Speakers'));
    set('night', S.night, S.night ? 'Warm' : 'Off');
    set('dark', S.dark, S.dark ? 'Dark' : 'Light', tiles.dark !== null);
  };
  const applyTiles = t => { tiles = t; if (t.wifi != null) S.wifi = t.wifi ? 1 : 0; if (t.bt != null) S.bt = t.bt ? 1 : 0; if (t.dark != null) S.dark = t.dark ? 1 : 0; };
  sys.tileGet().then(t => { if (t) applyTiles(t); });
  const _C2 = R.Controls;
  R.Controls = v => {
    _C2(v);
    paintTiles(v);
    sys.tileGet().then(t => { if (!t || S.tab !== 'Controls') return; applyTiles(t); paintTiles(v); });
    v.querySelectorAll('.tile[data-k]').forEach(bt => bt.onclick = async () => {
      const k = bt.dataset.k, name = bt.querySelector('b').textContent;
      if ((k === 'wifi' && tiles.wifi === null) || (k === 'bt' && tiles.bt === null) || (k === 'dark' && tiles.dark === null)) return toast(name + ' is not available on this PC');
      if (k === 'audio') { S.mute ^= 1; paintTiles(v); return; }
      const on = !S[k]; S[k] = on ? 1 : 0; paintTiles(v);
      const r = await sys.tileSet(k, on);
      if (r && r.error) { S[k] = on ? 0 : 1; paintTiles(v); toast('Could not change ' + name); }
    });
    if (document.body.classList.contains('open')) pollApps();
  };

  // ---- Do background work only while the panel is open ----
  const isOpen = () => document.body.classList.contains('open');
  let tOpen = null, tMed = null, tk = 0, lastOpen = false;
  const refreshVolume = () => sys.getVolume().then(x => { if (S.vol === lv && S.mute === lm) { lv = S.vol = x.vol; lm = S.mute = x.muted ? 1 : 0; } });
  function startPolls() {
    if (tOpen) return;
    refreshVolume(); pollMedia();
    tOpen = setInterval(() => { syncSys(); tk++; if (tk % 7 === 0) pollMedia(); if (tk % 10 === 0 && (S.tab === 'Controls' || S.tab === 'Search')) pollApps(); if (tk % 17 === 0) refreshShelf(); }, 300);
  }
  let clearT = 0;
  function stopPolls() {
    clearInterval(tOpen); tOpen = null; clearInterval(R.Stats.t); hidePrev(); hideMenu();
    S.kbMouse = false; if (S.kb) { S.kb = false; if (document.hasFocus()) sys.restoreFocus(); }
    clearTimeout(clearT); clearT = setTimeout(() => { if (!isOpen()) { const v = $('#view'); if (v) v.innerHTML = ''; } }, 900);
  }
  new MutationObserver(() => { const o = isOpen(); if (o !== lastOpen) { lastOpen = o; o ? startPolls() : stopPolls(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  $('#dock').addEventListener('mouseenter', pollMedia);
  setTimeout(pollMedia, 4000);

  // ---- Taskbar: one icon per app, previews when an app has several windows ----
  let pv = null, pvT = 0, pvHide = 0, pvFor = null, pvBtn = null;
  function hidePrev() { clearTimeout(pvT); clearTimeout(pvHide); pvFor = null; pvBtn = null; if (pv) { const p = pv; pv = null; p.classList.remove('in'); setTimeout(() => p.remove(), 200); } }
  const schedHide = () => { clearTimeout(pvT); clearTimeout(pvHide); pvHide = setTimeout(hidePrev, 300); };
  function placePrev() {
    if (!pv || !pvBtn || !pvBtn.isConnected) return;
    const isl = $('#island'), ir = isl.getBoundingClientRect(), br = pvBtn.getBoundingClientRect(), w = pv.offsetWidth, h = pv.offsetHeight;
    pv.style.left = Math.max(8, Math.min(br.left + br.width / 2 - w / 2 - ir.left, ir.width - w - 8)) + 'px';
    pv.style.top = Math.max(8, br.top - ir.top - h - 10) + 'px';
  }
  const card = (w, a) => `<div class="wp" data-h="${w.h}" title="${escH(w.t || a[0])}"><div class="wpt">${a[4] ? `<img src="${a[4]}" alt="">` : ''}<b>${escH(w.t || a[0])}</b><i class="wx" role="button" aria-label="Close window" title="Close window">×</i></div><div class="wpi"><small>${w.m ? 'Minimized' : 'Loading...'}</small></div></div>`;
  function dropCard(c) {
    if (!c || c.classList.contains('gone')) return;
    const el = pv; c.classList.add('gone');
    setTimeout(() => { c.remove(); if (pv !== el) return; if (!el.querySelector('.wp')) hidePrev(); else placePrev(); }, 180);
  }
  function bindCard(c) {
    const h = +c.dataset.h;
    c.onclick = () => { hidePrev(); sys.focusWin(h).then(() => setTimeout(pollApps, 400)); };
    c.querySelector('.wx').onclick = e => { e.stopPropagation(); dropCard(c); sys.closeWin(h); setTimeout(pollApps, 700); };
  }
  async function loadThumbs(el, wins) {
    const th = await sys.winThumbs(wins.filter(w => !w.m).map(w => w.h));
    if (pv !== el) return;
    for (const t of th || []) { const c = el.querySelector(`.wp[data-h="${t.h}"] .wpi`); if (c) c.innerHTML = t.img ? `<img src="${t.img}" alt="">` : '<small>No preview</small>'; }
  }
  function showPrev(btn, a) {
    hidePrev();
    const wins = a[5] || [], isl = $('#island'); if (!isl || !wins.length) return;
    pvFor = a[0]; pvBtn = btn;
    const el = document.createElement('div'); el.className = 'wprev';
    el.innerHTML = wins.map(w => card(w, a)).join('');
    isl.appendChild(el); pv = el; placePrev();
    requestAnimationFrame(() => el.classList.add('in'));
    el.onmouseenter = () => clearTimeout(pvHide); el.onmouseleave = schedHide;
    el.querySelectorAll('.wp').forEach(bindCard);
    loadThumbs(el, wins);
  }
  // Keep an open preview in step with the window list (a window was closed or opened) instead of closing it.
  function syncPrev() {
    if (!pv || !pvFor) return;
    const i = S.run.findIndex(r => r[0] === pvFor), btn = i >= 0 ? $('#view').querySelector(`.ta[data-i="${i}"]`) : null;
    if (!btn) { hidePrev(); return; }
    const a = S.run[i], hs = new Set(a[5].map(w => String(w.h)));
    pvBtn = btn;
    pv.querySelectorAll('.wp').forEach(c => { if (!hs.has(c.dataset.h)) dropCard(c); });
    const fresh = a[5].filter(w => !pv.querySelector(`.wp[data-h="${w.h}"]`));
    if (fresh.length) { const tmp = document.createElement('div'); tmp.innerHTML = fresh.map(w => card(w, a)).join(''); [...tmp.children].forEach(c => { pv.appendChild(c); bindCard(c); }); loadThumbs(pv, fresh); }
    placePrev();
  }
  let suppressClick = 0;
  function bindTb(v) {
    const tb = v.querySelector('.tb');
    v.querySelectorAll('.ta').forEach(btn => {
      const a = S.run[+btn.dataset.i]; if (!a) return;
      const newWin = () => sys.tbLaunch(a[0]).then(() => { setTimeout(pollApps, 1500); setTimeout(pollApps, 4000); });
      btn.onclick = e => {
        e.stopPropagation(); if (Date.now() < suppressClick) return;
        hidePrev(); hideMenu();
        if (!a[5].length || e.shiftKey) { newWin(); return; }
        sys.activate(a[5].map(w => w.h)).then(() => setTimeout(pollApps, 400));
      };
      btn.onmousedown = e => { if (e.button === 1) e.preventDefault(); };
      btn.onauxclick = e => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); hidePrev(); newWin(); } };
      btn.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); showMenu(btn, a); };
      btn.onmouseenter = () => { if (window.__tbDrag) return; clearTimeout(pvHide); clearTimeout(pvT); if (a[5].length) { if (pvFor !== a[0]) pvT = setTimeout(() => showPrev(btn, a), pv ? 120 : 400); } else if (pv) schedHide(); };
      btn.onmouseleave = () => { clearTimeout(pvT); if (pv) schedHide(); };
      btn.onpointerdown = e => tbDrag(e, btn, tb);
    });
  }
  // Drag an icon sideways to move it; the order is remembered.
  function tbDrag(e, btn, tb) {
    if (e.button !== 0 || !tb || e.pointerType === 'touch') return;
    const x0 = e.clientX, y0 = e.clientY; let on = false, cur = 0, grab = 0;
    const flip = fn => {
      const sibs = [...tb.children].filter(x => x !== btn), before = new Map(sibs.map(s => [s, s.offsetLeft]));
      fn();
      sibs.forEach(s => { const d = before.get(s) - s.offsetLeft; if (!d) return; s.style.transition = 'none'; s.style.transform = `translateX(${d}px)`; requestAnimationFrame(() => requestAnimationFrame(() => { s.style.transition = ''; s.style.transform = ''; })); });
    };
    const move = ev => {
      if (!on) {
        if (Math.abs(ev.clientX - x0) < 6 && Math.abs(ev.clientY - y0) < 6) return;
        on = true; window.__tbDrag = true; hidePrev(); hideMenu(); clearTimeout(pvT);
        grab = x0 - btn.getBoundingClientRect().left; btn.classList.add('dragging');
      }
      const nat = btn.getBoundingClientRect().left - cur, want = ev.clientX - grab;
      const center = btn.offsetLeft + (want - nat) + btn.offsetWidth / 2;
      const sibs = [...tb.children].filter(x => x !== btn), next = sibs.find(s => s.offsetLeft + s.offsetWidth / 2 > center) || null;
      if (btn.nextElementSibling !== next) flip(() => tb.insertBefore(btn, next));
      const nat2 = btn.getBoundingClientRect().left - cur;
      cur = want - nat2; btn.style.transform = `translateX(${cur}px)`;
    };
    const end = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (!on) return;
      suppressClick = Date.now() + 300;
      btn.classList.remove('dragging'); btn.style.transform = '';
      const names = [...tb.querySelectorAll('.ta')].map(x => x.dataset.n);
      const byName = new Map(S.run.map(r => [r[0], r]));
      S.run = names.map(n => byName.get(n)).filter(Boolean).concat(S.run.filter(r => !names.includes(r[0])));
      window.__tbDrag = false; appSig = '';
      sys.tbOrder(names);
      setTimeout(() => { if (!window.__tbDrag) paintTb(); }, 220);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  function paintTb() {
    if (window.__tbDrag) return;
    const v = $('#view'); if (!v || (S.tab !== 'Controls' && S.tab !== 'Search')) return;
    const html = S.run.length ? `<div class="tb">${S.run.map((a, i) => `<button class="ta ${a[6] ? 'on' : ''} ${a[5].length > 1 ? 'multi' : ''} ${isFlash(a) ? 'flash' : ''} ${a[5].length ? '' : 'idle'}" data-i="${i}" data-n="${escH(a[0])}" draggable="false" ${a[5].length ? '' : `title="${escH(a[8] || a[0])}"`} aria-label="${escH(a[0])}"><span style="background:${a[4] ? 'transparent' : a[2]}">${a[4] ? `<img src="${a[4]}" alt="" draggable="false">` : escH(a[1])}</span></button>`).join('')}</div>` : '';
    const old = v.querySelector('.tb');
    if (old) { if (html) old.outerHTML = html; else old.remove(); }
    else if (html) { const slot = v.querySelector('.tbslot'), md = v.querySelector('.media'); if (slot) slot.insertAdjacentHTML('beforeend', html); else if (md) md.insertAdjacentHTML('afterend', html); }
    bindTb(v); if (S.tab === 'Search') fitSearch(); else size();
    if (pv) syncPrev();
  }
  const _C3 = R.Controls;
  R.Controls = v => {
    hidePrev(); _C3(v); paintTb();
    const vs = v.querySelector('#vol'), bs = v.querySelector('#br');
    if (vs) { vs.addEventListener('pointerdown', () => setTimeout(pushVol, 0)); vs.addEventListener('pointermove', e => { if (e.buttons) pushVol(); }); }
    if (bs) { bs.addEventListener('pointerdown', () => setTimeout(pushBr, 0)); bs.addEventListener('pointermove', e => { if (e.buttons) pushBr(); }); }
  };
  const _render = render;
  render = function () { hidePrev(); hideMenu(); return _render.apply(this, arguments); };

  // ---- Right-click menu on taskbar icons (like Windows) ----
  const ICM = {
    end: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    unpin: '<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7M4 4l16 16"/></svg>'
  };
  let cm = null, cmClose = null;
  function hideMenu() {
    if (!cm) return;
    const c = cm, f = cmClose; cm = null; cmClose = null; c.classList.remove('in'); setTimeout(() => c.remove(), 150);
    if (f) setTimeout(f, 60);
  }
  function popMenu(items, ar, host, fixed, onClose) {
    hidePrev(); hideMenu();
    const el = document.createElement('div'); el.className = 'cmenu' + (fixed ? ' dockmenu' : ''); el.setAttribute('role', 'menu');
    el.innerHTML = items.map((it, i) => it === '-' ? '<div class="csep"></div>' : `<button class="cmi ${it.cls || ''}" data-n="${i}" role="menuitem"><span class="ci">${it.ic || ''}</span><span>${escH(it.label)}</span>${it.kb ? `<span class="kb">${escH(it.kb)}</span>` : ''}</button>`).join('');
    host.appendChild(el); cm = el; cmClose = onClose || null;
    const hr = fixed ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : host.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(ar.left + ar.width / 2 - el.offsetWidth / 2 - hr.left, hr.width - el.offsetWidth - 8)) + 'px';
    let top = ar.top - hr.top - el.offsetHeight - 10; if (top < 8) top = Math.min(ar.bottom - hr.top + 10, hr.height - el.offsetHeight - 8);
    el.style.top = Math.max(8, top) + 'px';
    requestAnimationFrame(() => el.classList.add('in'));
    el.onmouseenter = () => clearTimeout(window.__dmT);
    const first = el.querySelector('.cmi'); if (first) first.focus({ preventScroll: true });
    el.querySelectorAll('.cmi').forEach(bt => bt.onclick = e => { e.stopPropagation(); const it = items[+bt.dataset.n]; try { it.fn && it.fn(); } finally { hideMenu(); } });
  }
  function showMenu(btn, a) {
    const isl = $('#island'); if (!isl) return;
    const n = a[5].length, title = a[8] || a[0];
    const items = [
      { ic: a[4] ? `<img src="${a[4]}" alt="">` : `<span class="ai sm">${escH(a[1])}</span>`, label: title, cls: 'first', fn: async () => { await sys.tbLaunch(a[0]); setTimeout(pollApps, 1500); setTimeout(pollApps, 4000); } },
      { ic: a[7] ? ICM.unpin : PIN, label: a[7] ? 'Unpin from taskbar' : 'Pin to taskbar', fn: async () => { const ok = await sys.tbPin(a[0], !a[7]); if (!ok && !a[7]) toast('Could not pin ' + title); pollApps(); } }];
    if (n) items.push({ ic: ICM.end, label: 'End task', fn: async () => { await sys.tbEnd(a[0]); setTimeout(pollApps, 800); } }, { ic: ICM.close, label: n > 1 ? 'Close all windows' : 'Close window', fn: async () => { await sys.tbCloseAll(a[0]); setTimeout(pollApps, 800); } });
    popMenu(items, btn.getBoundingClientRect(), isl, false);
  }
  document.addEventListener('mousedown', e => { if (cm && !e.target.closest('.cmenu')) hideMenu(); }, true);
  document.addEventListener('keydown', e => {
    if (!cm) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); hideMenu(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const its = [...cm.querySelectorAll('.cmi')], i = its.indexOf(document.activeElement); its[(i + (e.key === 'ArrowDown' ? 1 : its.length - 1)) % its.length].focus(); }
  }, true);

  // ---- Windows key: open straight to Search (or close) ----
  let kbAt = 0, lastWk = 0, refocused = false;
  sys.onWinKey(() => {
    const now = Date.now(); if (now - lastWk < 300) { sys.log('winkey ignored (duplicate)'); return; } lastWk = now;
    if (isOpen() && now - kbAt < 700 && S.kb) { sys.log('winkey ignored (just opened)'); return; }
    if (isOpen()) {
      if (!S.lock) { closeP(); return; }
      S.kb = true; S.tab = 'Search'; render(); sys.focusSelf(); return;
    }
    S.kb = true; S.kbMouse = false; S.q = ''; kbAt = now; refocused = false; openP('Search');
    sys.focusSelf().then(() => { const q = $('#q'); if (q) q.focus(); });
  });
  window.addEventListener('focus', () => { if (isOpen() && S.tab === 'Search') { const q = $('#q'); if (q) q.focus(); } });
  window.addEventListener('blur', () => {
    if (!(S.kb && isOpen() && !S.lock)) return;
    const age = Date.now() - kbAt;
    if (age < 900) { sys.log('blur ' + age + 'ms after Windows-key open; refocusing'); if (!refocused) { refocused = true; sys.focusSelf(); } return; }
    setTimeout(() => { if (S.kb && isOpen() && !S.lock && !document.hasFocus()) { S.kb = false; closeP(); } }, 150);
  });

  // ---- Apps asking for attention (the orange taskbar flash) ----
  S.flash = new Set();
  function isFlash(a) { return !!(S.flash && S.flash.size && a[5].some(w => S.flash.has(w.h))); }
  function markFlash() {
    const f = S.run.find(isFlash); S.flashName = f ? f[0] : '';
    document.querySelectorAll('#view .ta').forEach(btn => { const a = S.run[+btn.dataset.i]; btn.classList.toggle('flash', !!a && isFlash(a)); });
    syncMini();
  }
  sys.onFlash(async list => {
    S.flash = new Set((list || []).map(Number));
    markFlash();
    if (S.flash.size) { await pollApps(); markFlash(); }
  });

  // ---- Right-click the closed tab: desktop and system shortcuts ----
  const ICD = {
    desk: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
    folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    tm: '<svg viewBox="0 0 24 24"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
    pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
    redo: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/></svg>'
  };
  dockEl.addEventListener('contextmenu', async e => {
    e.preventDefault(); if (document.body.classList.contains('open')) return;
    mode = 'menu'; shapeOk = false; await sys.setShape([]); ig = null; setIg(false);
    popMenu([
      { ic: ICD.desk, label: 'Show desktop', fn: () => sys.toggleDesktop() },
      { ic: ICD.search, label: 'Search', kb: 'Win', fn: () => openP('Search') },
      { ic: ICD.folder, label: 'File Explorer', fn: () => sys.launch('File Explorer') },
      { ic: ICD.tm, label: 'Task Manager', kb: 'Ctrl+Shift+Esc', fn: () => sys.launch('Task Manager') },
      '-',
      { ic: ICD.pen, label: 'Customize Control Centre', fn: () => openP('Themes') },
      { ic: ICD.redo, label: 'Restart Control Centre', fn: () => sys.relaunch() }
    ], dockEl.getBoundingClientRect(), document.body, true, () => { if (!document.body.classList.contains('open') && mode === 'menu') closedMode(); });
  });
  window.addEventListener('blur', () => { if (mode === 'menu') hideMenu(); });

  // ---- Choose which display the panel lives on (only shown with more than one display) ----
  const _Th = R.Themes;
  R.Themes = async v => {
    _Th(v);
    const ds = await sys.displays(); if (S.tab !== 'Themes' || !ds || ds.length < 2) return;
    const cur = TH.disp || 'primary', pc = v.querySelector('[data-edge]'); if (!pc) return;
    const card = document.createElement('div'); card.className = 'card'; card.style.marginTop = '8px';
    card.innerHTML = `<span class="sec">Display</span><div class="row" style="gap:6px;flex-wrap:wrap"><button class="chip ${cur === 'primary' ? 'act' : ''}" data-ds="primary">Main display</button>${ds.map(d => `<button class="chip ${cur === d.id ? 'act' : ''}" data-ds="${escH(d.id)}" title="${d.w} x ${d.h}">${escH(d.label)}${d.primary ? ' (main)' : ''}</button>`).join('')}</div>`;
    pc.closest('.card').after(card);
    card.querySelectorAll('[data-ds]').forEach(bt => bt.onclick = () => { TH.disp = bt.dataset.ds; applyTheme(); R.Themes(v); });
    SZ.Themes = [720, 640]; size();
  };
})();
