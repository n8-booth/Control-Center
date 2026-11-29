const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sys', {
  ignoreMouse: v => ipcRenderer.send('ignore', !!v),
  stats: () => ipcRenderer.invoke('stats'),
  getVolume: () => ipcRenderer.invoke('vol:get'),
  setVolume: (v, m) => ipcRenderer.invoke('vol:set', v, m),
  setBrightness: v => ipcRenderer.invoke('br:set', v),
  power: n => ipcRenderer.invoke('power', n),
  launch: n => ipcRenderer.invoke('launch', n),
  media: k => ipcRenderer.invoke('media', k),
  apps: () => ipcRenderer.invoke('apps'),
  nowPlaying: () => ipcRenderer.invoke('nowplaying'),
  focusApp: p => ipcRenderer.invoke('focus', p),
  onToggle: f => ipcRenderer.on('toggle', () => f())
});
