import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('trackball', {
  swipe: (dx, dy) => ipcRenderer.send('trackball-swipe', dx, dy),
});
