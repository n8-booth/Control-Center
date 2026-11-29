// Loads after the page's own script. Swaps the demo behaviour for real Windows actions when running inside Electron.
(() => {
  if (!window.sys) return;
  const st = document.createElement('style');
  st.textContent = 'html,body{background:transparent!important}#wall,#night,#dim{display:none!important}';
  document.head.appendChild(st);

  // Click-through: only the panel, dock, popups and toasts catch the mouse.
  let ig = null;
  const setIg = v => { if (v !== ig) { ig = v; sys.ignoreMouse(v); } };
  setIg(true);
  document.addEventListener('mousemove', e => setIg(!e.target.closest('#island,#dock,.pop,#toast')));
  document.documentElement.addEventListener('mouseleave', () => { setIg(true); if (!S.lock) setTimeout(() => closeP(), 250); });
  sys.onToggle(() => document.body.classList.contains('open') ? closeP() : openP());

  // Volume and brightness: push page state to Windows.
  applyBr = () => {};
  let lv = S.vol, lm = S.mute, lb = S.br;
  sys.getVolume().then(v => { lv = S.vol = v.vol; lm = S.mute = v.muted ? 1 : 0; });
  sys.stats().then(s => { S.laptop = s.hasBattery ? 1 : 0; });
  setInterval(() => {
    if (S.vol !== lv || S.mute !== lm) { lv = S.vol; lm = S.mute; sys.setVolume(lv, !!lm); }
    if (S.br !== lb) { lb = S.br; sys.setBrightness(lb); }
  }, 200);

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

  // Real stats.
  const _St = R.Stats;
  R.Stats = v => {
    _St(v);
    clearInterval(R.Stats.t);
    const T = n => n == null ? 'n/a' : S.f ? Math.round(n * 1.8 + 32) + '\u00b0F' : Math.round(n) + '\u00b0C';
    const f = x => x == null ? 0 : Math.round(x);
    const card = c => `<div class="card"><div class="row" style="justify-content:space-between"><b style="font-size:13px">${c[0]}</b><span class="big">${c[1]}</span></div><div class="bar"><i style="width:${c[2]}%"></i></div><small>${c[3]}</small></div>`;
    const tick = async () => {
      const sg = $('#sg'); if (S.tab !== 'Stats' || !sg) return;
      const s = await sys.stats();
      const rows = [['CPU', f(s.cpu) + '%', f(s.cpu), T(s.cpuT)],
        ['GPU', s.gpu == null ? 'n/a' : f(s.gpu) + '%', f(s.gpu), T(s.gpuT)],
        ['Memory', s.ramUsed.toFixed(1) + ' GB', s.ramUsed / s.ramTotal * 100, 'of ' + s.ramTotal.toFixed(0) + ' GB in use'],
        ['Disk', f(s.disk) + '%', f(s.disk), 'System drive'],
        ['Network', '\u2193 ' + f(s.dl) + ' Mbps', Math.min(100, s.dl), 'Upload ' + s.ul.toFixed(1) + ' Mbps']];
      if (s.hasBattery) rows.push(['Battery', f(s.batt) + '%', f(s.batt), s.charging ? 'Charging' : s.ac ? 'Plugged in' : 'On battery']);
      if (sg.children.length !== rows.length) sg.innerHTML = rows.map(card).join('');
      else rows.forEach((c, i) => { const e = sg.children[i]; e.querySelector('.big').textContent = c[1]; e.querySelector('i').style.width = c[2] + '%'; e.querySelector('small').textContent = c[3]; });
    };
    tick(); R.Stats.t = setInterval(tick, 1500);
    $('#un').onclick = () => { S.f ^= 1; $('#un').textContent = S.f ? '\u00b0F' : '\u00b0C'; tick(); };
    $('#tm').onclick = () => sys.launch('Task Manager');
  };

  // Running apps on the Controls taskbar.
  const pal = ['#ff8f5e', '#f2a93b', '#a9d3ff', '#c9e07a', '#9ee0c9', '#f4a6c0', '#b9a6f4'];
  async function pollApps() {
    const a = await sys.apps();
    const run = a.slice(0, 8).map(x => [x.name, x.name[0].toUpperCase(), pal[x.pid % pal.length], x.pid, x.icon]);
    if (JSON.stringify(run) !== JSON.stringify(S.run)) {
      S.run = run; S.act = -1;
      if (S.tab === 'Controls' && document.body.classList.contains('open')) R.Controls($('#view'));
    }
  }
  setInterval(pollApps, 4000); pollApps();
  const _C = R.Controls;
  R.Controls = v => { _C(v); v.querySelectorAll('.ta').forEach((b, i) => b.addEventListener('click', () => S.run[i] && sys.focusApp(S.run[i][3]))); };

  // Real now-playing info. With nothing playing, the hover popup shows time, date and weather.
  async function pollMedia() {
    const m = await sys.nowPlaying();
    if (!m || !/Playing|Paused/.test(m.status)) { S.np = false; S.mt = 'Nothing playing'; S.ma = 'Play something to control it here'; S.play = 0; S.pos = 0; }
    else { S.np = true; S.mt = m.title || 'Unknown title'; S.ma = m.artist || ''; S.play = m.status === 'Playing' ? 1 : 0; S.pos = Math.floor(m.pos || 0); S.dur = Math.max(1, Math.floor(m.dur || 0)); }
    syncMini();
    if (S.tab === 'Controls' && document.body.classList.contains('open')) {
      const h = document.querySelector('.media h4'), p = document.querySelector('.media p'), pp = $('#pp'), mb = $('#mb');
      if (h) h.textContent = S.mt; if (p) p.textContent = S.ma;
      if (pp) pp.textContent = S.play ? '\u23f8' : '\u25b6';
      if (mb) mb.style.width = Math.min(100, S.pos / S.dur * 100) + '%';
    }
  }
  setInterval(pollMedia, 3000); pollMedia();
  document.addEventListener('click', e => { if (e.target.closest('#pp,#mpp,#prev,#mprev,#next,#mnext')) setTimeout(pollMedia, 700); }, true);

  // Close quickly when the mouse leaves the panel.
  let farT = 0;
  document.addEventListener('mousemove', e => {
    if (S.lock || !document.body.classList.contains('open') || document.activeElement.tagName === 'INPUT') return;
    const r = $('#island').getBoundingClientRect();
    const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
    if (Math.hypot(dx, dy) > 40) { if (!farT) farT = setTimeout(() => { farT = 0; closeP(); }, 250); }
    else { clearTimeout(farT); farT = 0; }
  });
})();
