import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('switcher', {
  toggle: (game) => ipcRenderer.invoke('toggle-arcade', game),
  insertCoin: () => ipcRenderer.invoke('insert-coin'),
  sendKey: (key, phase) => ipcRenderer.send('arcade-key', key, phase),
  toggleSwingGuide: () => ipcRenderer.invoke('toggle-swing-guide'),
  getSwingGuide: () => ipcRenderer.invoke('get-swing-guide'),
  toggleStrokeAssist: () => ipcRenderer.invoke('toggle-stroke-assist'),
  getStrokeAssist: () => ipcRenderer.invoke('get-stroke-assist'),
  setStrokeAssistOpacity: (value) => ipcRenderer.invoke('set-stroke-assist-opacity', value),
  getStrokeAssistOpacity: () => ipcRenderer.invoke('get-stroke-assist-opacity'),
  getState: () => ipcRenderer.invoke('get-swap-state'),
  onState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('swap-state', listener);
    return () => ipcRenderer.removeListener('swap-state', listener);
  },
  onSwingGuide: (callback) => {
    const listener = (_event, visible) => callback(visible);
    ipcRenderer.on('swing-guide', listener);
    return () => ipcRenderer.removeListener('swing-guide', listener);
  },
  onStrokeAssist: (callback) => {
    const listener = (_event, visible) => callback(visible);
    ipcRenderer.on('stroke-assist', listener);
    return () => ipcRenderer.removeListener('stroke-assist', listener);
  },
  onStrokeAssistOpacity: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('stroke-assist-opacity', listener);
    return () => ipcRenderer.removeListener('stroke-assist-opacity', listener);
  },
});
