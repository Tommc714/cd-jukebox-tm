import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('jukebox', {
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (partial) => ipcRenderer.invoke('update-settings', partial),
  getDisplays: () => ipcRenderer.invoke('get-displays'),
  pickMusicFolder: () => ipcRenderer.invoke('pick-music-folder'),
  pickMamePath: () => ipcRenderer.invoke('pick-mame-path'),
  scanLibrary: () => ipcRenderer.invoke('scan-library'),
  toFileUrl: (filePath) => ipcRenderer.invoke('to-file-url', filePath),
  getAlbumArt: (artist, album, albumPath) =>
    ipcRenderer.invoke('get-album-art', { artist, album, albumPath }),
  getArtistArt: (artistName, albums) =>
    ipcRenderer.invoke('get-artist-art', { artistName, albums }),
  getTrackDuration: (filePath) => ipcRenderer.invoke('get-track-duration', filePath),
  isFullscreen: () => ipcRenderer.invoke('is-fullscreen'),
  setFullscreen: (enabled) => ipcRenderer.invoke('set-fullscreen', enabled),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  restoreTaskbar: () => ipcRenderer.invoke('restore-taskbar'),
  getSwapState: () => ipcRenderer.invoke('get-swap-state'),
  swapApps: () => ipcRenderer.invoke('swap-apps'),
  toggleArcade: (game) => ipcRenderer.invoke('toggle-arcade', game),
  launchMame: (game) => ipcRenderer.invoke('launch-mame', game),
  onSwapState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('swap-state', listener);
    return () => ipcRenderer.removeListener('swap-state', listener);
  },
});
