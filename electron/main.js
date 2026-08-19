import { app, BrowserWindow, ipcMain, dialog, protocol, net } from 'electron';
import path from 'path';
import fs from 'fs';
import { pathToFileURL, fileURLToPath } from 'url';
import { scanMusicLibrary } from './musicScanner.js';
import { cabinetArcadeId, isArcadeEnabled } from './arcadeConfig.js';
import { getEdition, getEditionIconPath } from './edition.js';
import { loadSettings, updateSettings } from './settings.js';
import { getAlbumArt, getArtistArt } from './albumArt.js';
import { getTrackDuration } from './trackDuration.js';
import { hideWindowsTaskbar, showWindowsTaskbar, showWindowsTaskbarSync } from './windowKiosk.js';
import { runPowerShell } from './asyncUtils.js';
import {
  applyCabinetBounds,
  listCabinetDisplays,
  pickCabinetDisplay,
} from './displayTarget.js';
import {
  getSwapState,
  insertCoin,
  isSwapConfigured,
  launchMameParked,
  onSwapState,
  restageMameOnCabinet,
  sendArcadeKey,
  stopMameSession,
  toggleArcade,
  toggleSwap,
} from './mameSession.js';
import {
  closeSwitcherWindow,
  createSwitcherWindow,
  getStrokeAssistOpacity,
  isStrokeAssistVisible,
  isSwingGuideVisible,
  raiseSwitcherWindow,
  repositionSwitcherWindow,
  setCoinButtonVisible,
  setStrokeAssistOpacity,
  setSwitcherAnchor,
  toggleStrokeAssist,
  toggleSwingGuide,
} from './switcherWindow.js';
import { addTrackballSwipe } from './trackballBridge.js';
import { repositionTrackballOverlay, syncTrackballOverlay } from './trackballOverlay.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = !app.isPackaged;
const edition = getEdition();
if (app.isPackaged) {
  app.setName(edition.userDataName);
}
app.setAppUserModelId(edition.appId);

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow;
let jukeboxFocusHoldTimer = null;
let jukeboxFocusHoldUntil = 0;

function withEdition(settings) {
  const edition = getEdition();
  return {
    ...settings,
    edition: edition.id,
    editionLabel: edition.versionLabel,
    swapName: edition.swapName,
    pauseMusicInArcade: edition.pauseMusicInArcade,
  };
}

function shouldHideTaskbar() {
  return loadSettings().hideWindowsTaskbar === true;
}

async function maybeHideTaskbar() {
  if (shouldHideTaskbar()) {
    await hideWindowsTaskbar();
  }
}

function restoreTaskbar() {
  showWindowsTaskbarSync();
}

function logDevCrash(err) {
  const text = err instanceof Error ? `${err.stack || err.message}` : String(err);
  console.error(text);
  try {
    fs.appendFileSync(
      path.join(__dirname, '..', 'electron-dev.log'),
      `\n[${new Date().toISOString()}]\n${text}\n`,
    );
  } catch {
    // still restore the taskbar
  }
}

function restoreTaskbarOnCrash(err) {
  logDevCrash(err);
  restoreTaskbar();
}

function broadcastSwapState(state = getSwapState()) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('swap-state', state);
    }
  }
}

function isJukeboxParked() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return mainWindow.getBounds().x < -10000;
}

function stopJukeboxFocusHold() {
  if (jukeboxFocusHoldTimer) {
    clearInterval(jukeboxFocusHoldTimer);
    jukeboxFocusHoldTimer = null;
  }
  jukeboxFocusHoldUntil = 0;
  if (mainWindow && !mainWindow.isDestroyed() && !isJukeboxParked()) {
    mainWindow.setAlwaysOnTop(false);
  }
}

function startJukeboxFocusHold(durationMs = 45000) {
  jukeboxFocusHoldUntil = Date.now() + durationMs;
  if (jukeboxFocusHoldTimer) return;

  jukeboxFocusHoldTimer = setInterval(() => {
    const state = getSwapState();
    if (
      !mainWindow
      || mainWindow.isDestroyed()
      || state.activeApp === 'mame'
      || Date.now() > jukeboxFocusHoldUntil
    ) {
      stopJukeboxFocusHold();
      return;
    }

    try {
      mainWindow.setAlwaysOnTop(true, 'pop-up-menu');
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.moveTop();
      mainWindow.focus();
      raiseSwitcherWindow();
    } catch {
      stopJukeboxFocusHold();
    }
  }, 350);
}

function applyJukeboxForeground(state = getSwapState()) {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (state.activeApp === 'mame') {
    stopJukeboxFocusHold();
    mainWindow.setAlwaysOnTop(false);
    const bounds = mainWindow.getBounds();
    if (bounds.x > -10000) {
      mainWindow.setBounds({ x: -20000, y: -20000, width: bounds.width, height: bounds.height });
    }
    setCoinButtonVisible(true);
    syncTrackballOverlay(state);
    raiseSwitcherWindow();
    return;
  }

  setCoinButtonVisible(false);
  syncTrackballOverlay(state);

  if (isJukeboxParked()) {
    layoutJukebox();
  }
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.moveTop();
  mainWindow.focus();
  raiseSwitcherWindow();
  if (state.running || state.launching) {
    startJukeboxFocusHold();
  }
}

function layoutJukebox(settings = loadSettings()) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const swap = isSwapConfigured(settings);
  applyCabinetBounds(mainWindow, {
    exclusiveFullscreen: !swap && settings.fullscreenOnStart,
  });
}

async function syncSwapSession(settings = loadSettings()) {
  layoutJukebox(settings);

  if (!isSwapConfigured(settings)) {
    closeSwitcherWindow();
    await stopMameSession();
    applyJukeboxForeground(getSwapState());
    return;
  }

  createSwitcherWindow();
  applyJukeboxForeground(getSwapState());
  startJukeboxFocusHold();
  setTimeout(() => {
    const settingsNow = loadSettings();
    if (isArcadeEnabled(settingsNow, cabinetArcadeId())) {
      launchMameParked(cabinetArcadeId()).catch((err) => {
        console.error('MAME launch failed', err);
      });
    }
  }, 800);
}

function createWindow() {
  const cabinet = pickCabinetDisplay();

  mainWindow = new BrowserWindow({
    x: cabinet.bounds.x,
    y: cabinet.bounds.y,
    width: cabinet.bounds.width,
    height: cabinet.bounds.height,
    minWidth: 1280,
    minHeight: 720,
    backgroundColor: '#000000',
    icon: getEditionIconPath(),
    frame: false,
    show: false,
    autoHideMenuBar: true,
    fullscreen: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    setSwitcherAnchor(mainWindow);
    layoutJukebox();
    mainWindow.show();
    maybeHideTaskbar();
    syncSwapSession();
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    logDevCrash(`Renderer gone: ${JSON.stringify(details)}`);
    restoreTaskbar();
  });
  mainWindow.webContents.on('did-fail-load', (_event, code, desc, url) => {
    logDevCrash(`Load failed ${code} ${desc} ${url}`);
  });
}

onSwapState((state) => {
  applyJukeboxForeground(state);
  broadcastSwapState(state);
});

function refreshDesktopShortcutIcon() {
  if (!app.isPackaged) return;
  const exe = process.execPath.replace(/'/g, "''");
  runPowerShell(`
$shell = New-Object -ComObject WScript.Shell
$exe = '${exe}'
$dirs = @(
  [Environment]::GetFolderPath('Desktop'),
  [Environment]::GetFolderPath('CommonDesktopDirectory'),
  (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'),
  (Join-Path ([Environment]::GetFolderPath('CommonStartMenu')) 'Programs')
)
foreach ($dir in $dirs) {
  if (-not $dir -or -not (Test-Path $dir)) { continue }
  Get-ChildItem $dir -Filter '*Jukebox*.lnk' -ErrorAction SilentlyContinue | ForEach-Object {
    $lnk = $shell.CreateShortcut($_.FullName)
    $lnk.IconLocation = "$exe,0"
    $lnk.Save()
  }
}
`, 5000).catch(() => {});
}

app.whenReady().then(() => {
  protocol.handle('media', async (request) => {
    const url = new URL(request.url);
    const filePath = url.searchParams.get('path');
    if (!filePath) {
      return new Response('Missing path', { status: 400 });
    }

    const resolved = path.normalize(filePath);
    if (!fs.existsSync(resolved)) {
      return new Response('Not found', { status: 404 });
    }

    const response = await net.fetch(pathToFileURL(resolved).href);
    const headers = new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin', '*');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  });

  createWindow();
  refreshDesktopShortcutIcon();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

let mameShutdownDone = false;
let mameQuitStarted = false;

async function shutdownMameForQuit() {
  if (mameShutdownDone) return;
  try {
    await stopMameSession();
  } finally {
    mameShutdownDone = true;
  }
}

app.on('window-all-closed', () => {
  restoreTaskbar();
  if (process.platform !== 'darwin') app.quit();
});

function uncoverCabinetForTaskbar() {
  stopJukeboxFocusHold();
  closeSwitcherWindow();
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
      mainWindow.hide();
    } catch {
      // still restore the taskbar
    }
  }
}

app.on('before-quit', (event) => {
  if (mameShutdownDone) return;
  event.preventDefault();
  if (mameQuitStarted) return;
  mameQuitStarted = true;
  stopJukeboxFocusHold();
  closeSwitcherWindow();
  shutdownMameForQuit()
    .catch((err) => console.error('[mame] shutdown failed', err))
    .finally(() => {
      uncoverCabinetForTaskbar();
      restoreTaskbar();
      app.quit();
    });
});

app.on('will-quit', () => {
  uncoverCabinetForTaskbar();
  restoreTaskbar();
});

process.on('exit', () => {
  showWindowsTaskbarSync();
});

process.on('uncaughtException', restoreTaskbarOnCrash);
process.on('unhandledRejection', restoreTaskbarOnCrash);
process.on('SIGINT', () => {
  restoreTaskbar();
  app.quit();
});
process.on('SIGTERM', () => {
  restoreTaskbar();
  app.quit();
});

ipcMain.handle('get-settings', () => withEdition(loadSettings()));

ipcMain.handle('get-displays', () => listCabinetDisplays());

ipcMain.handle('get-swap-state', () => getSwapState());

ipcMain.handle('swap-apps', async () => toggleSwap());

ipcMain.handle('toggle-arcade', async (_event, game) => toggleArcade(game));

ipcMain.handle('insert-coin', async () => insertCoin());

ipcMain.handle('toggle-swing-guide', () => toggleSwingGuide());

ipcMain.handle('get-swing-guide', () => isSwingGuideVisible());

ipcMain.handle('toggle-stroke-assist', () => toggleStrokeAssist());

ipcMain.handle('get-stroke-assist', () => isStrokeAssistVisible());

ipcMain.handle('set-stroke-assist-opacity', (_event, value) => setStrokeAssistOpacity(value));

ipcMain.handle('get-stroke-assist-opacity', () => getStrokeAssistOpacity());

ipcMain.on('arcade-key', (_event, key, phase) => {
  sendArcadeKey(String(key || ''), String(phase || 'tap'));
});

ipcMain.on('trackball-swipe', (_event, dx, dy) => {
  const state = getSwapState();
  if (state.activeApp !== 'mame' || state.arcadeGame !== 'goldentee') return;
  const x = Math.max(-240, Math.min(240, Number(dx) || 0));
  const y = Math.max(-240, Math.min(240, Number(dy) || 0));
  addTrackballSwipe(x, y);
});

ipcMain.handle('launch-mame', async (_event, game) => {
  createSwitcherWindow();
  await launchMameParked(game || cabinetArcadeId());
  raiseSwitcherWindow();
  return getSwapState();
});

ipcMain.handle('update-settings', async (_event, partial) => {
  const updated = updateSettings(partial);
  if (partial.cabinetDisplayId !== undefined && mainWindow && !mainWindow.isDestroyed()) {
    layoutJukebox(updated);
    repositionSwitcherWindow();
    repositionTrackballOverlay();
    await restageMameOnCabinet();
  }

  if (partial.switcherCorner !== undefined || partial.switcherSize !== undefined) {
    repositionSwitcherWindow();
  }

  if (partial.hideWindowsTaskbar === false) {
    restoreTaskbar();
  } else if (partial.hideWindowsTaskbar === true) {
    await maybeHideTaskbar();
  }

  if (
    partial.switcherEnabled !== undefined
    || partial.mamePath !== undefined
    || partial.goldenteeArgs !== undefined
    || partial.goldenteeEnabled !== undefined
    || partial.touchmasterArgs !== undefined
    || partial.touchmasterEnabled !== undefined
    || partial.fullscreenOnStart !== undefined
  ) {
    const needsMameRestart = partial.mamePath !== undefined
      || partial.goldenteeArgs !== undefined
      || partial.goldenteeEnabled !== undefined
      || partial.touchmasterArgs !== undefined
      || partial.touchmasterEnabled !== undefined;
    if (needsMameRestart && getSwapState().running) {
      await stopMameSession();
    }
    await syncSwapSession(updated);
  }

  if (partial.trackballSensitivity !== undefined || partial.trackballInvertY !== undefined) {
    syncTrackballOverlay(getSwapState());
    raiseSwitcherWindow();
  }

  return withEdition(updated);
});

ipcMain.handle('pick-music-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Music Library Folder',
    properties: ['openDirectory'],
    defaultPath: loadSettings().musicPath,
  });

  if (result.canceled || result.filePaths.length === 0) {
    return withEdition(loadSettings());
  }

  return withEdition(updateSettings({ musicPath: result.filePaths[0] }));
});

ipcMain.handle('pick-mame-path', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select mame.exe',
    properties: ['openFile'],
    filters: [{ name: 'MAME', extensions: ['exe'] }],
    defaultPath: loadSettings().mamePath || 'C:\\MAME\\mame.exe',
  });

  if (result.canceled || result.filePaths.length === 0) {
    return withEdition(loadSettings());
  }

  const updated = updateSettings({ mamePath: result.filePaths[0] });
  await syncSwapSession(updated);
  return withEdition(updated);
});

ipcMain.handle('scan-library', () => {
  const settings = loadSettings();
  try {
    return scanMusicLibrary(settings.musicPath);
  } catch (err) {
    console.error('scan-library failed:', err);
    return { musicRoot: settings.musicPath || '', artists: [], allTracks: [] };
  }
});

ipcMain.handle('to-file-url', (_event, filePath) => {
  return `media://local/?path=${encodeURIComponent(filePath)}`;
});

ipcMain.handle('get-album-art', async (_event, { artist, album, albumPath }) => {
  const settings = loadSettings();
  return getAlbumArt(artist, album, albumPath, settings.fetchAlbumArt);
});

ipcMain.handle('get-artist-art', async (_event, { artistName, albums }) => {
  const settings = loadSettings();
  return getArtistArt(artistName, albums, settings.fetchAlbumArt);
});

ipcMain.handle('get-track-duration', async (_event, filePath) => {
  return getTrackDuration(filePath);
});

ipcMain.handle('is-fullscreen', () => {
  return mainWindow?.isFullScreen() ?? false;
});

ipcMain.handle('set-fullscreen', async (_event, enabled) => {
  if (mainWindow) {
    if (isSwapConfigured()) {
      applyCabinetBounds(mainWindow, { exclusiveFullscreen: false });
    } else {
      mainWindow.setFullScreen(Boolean(enabled));
    }
  }

  if (!enabled) {
    restoreTaskbar();
    await showWindowsTaskbar();
  }

  return mainWindow?.isFullScreen() ?? false;
});

ipcMain.handle('quit-app', async () => {
  stopJukeboxFocusHold();
  closeSwitcherWindow();
  await shutdownMameForQuit();
  uncoverCabinetForTaskbar();
  restoreTaskbar();
  await showWindowsTaskbar();
  app.quit();
});

ipcMain.handle('restore-taskbar', async () => {
  restoreTaskbar();
  await showWindowsTaskbar();
  return true;
});
