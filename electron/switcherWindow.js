import { BrowserWindow, screen } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { ARCADE_GOLDENTEE, ARCADE_TOUCHMASTER, enabledArcadeGames } from './arcadeConfig.js';
import { getCabinetWorkArea } from './displayTarget.js';
import { isGoldenTeeEdition } from './edition.js';
import { getSwapState } from './mameSession.js';
import { loadSettings, updateSettings } from './settings.js';
import { closeTrackballOverlay, raiseTrackballOverlay } from './trackballOverlay.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const windows = {
  [ARCADE_TOUCHMASTER]: null,
  [ARCADE_GOLDENTEE]: null,
};
let controlsWindow = null;
let gearWindow = null;
let swingGuideWindow = null;
let strokeAssistWindow = null;
let strokeOpacityWindow = null;
let coinWindow = null;
let controlsShouldShow = false;
let swingGuideWanted = false;
let strokeAssistWanted = false;
let strokeAssistOpacity = null;
let opacitySaveTimer = null;
let anchorWindow = null;
let pinTimer = null;

export function setSwitcherAnchor(win) {
  anchorWindow = win && !win.isDestroyed() ? win : null;
}

function overlaySize() {
  return Math.max(56, Number(loadSettings().switcherSize) || 72);
}

function getAnchorBounds() {
  if (anchorWindow && !anchorWindow.isDestroyed() && anchorWindow.isVisible()) {
    const bounds = anchorWindow.getBounds();
    if (bounds.x > -10000 && bounds.y > -10000) {
      return bounds;
    }
  }
  return getCabinetWorkArea();
}

function cornerPosition(corner, size, margin, bounds) {
  const { x, y, width, height } = bounds;
  switch (corner) {
    case 'top-left':
      return { x: x + margin, y: y + margin };
    case 'top-right':
      return { x: x + width - size - margin, y: y + margin };
    case 'bottom-left':
      return { x: x + margin, y: y + height - size - margin };
    case 'bottom-right':
    default:
      return { x: x + width - size - margin, y: y + height - size - margin };
  }
}

function stackedCornerPosition(corner, index, size, margin, gap, bounds) {
  const base = cornerPosition(corner, size, margin, bounds);
  const step = size + gap;
  switch (corner) {
    case 'top-left':
    case 'top-right':
      return { x: base.x, y: base.y + index * step };
    case 'bottom-left':
    case 'bottom-right':
    default:
      return { x: base.x, y: base.y - index * step };
  }
}

function visibleArcadeButtons(settings = loadSettings(), state = getSwapState()) {
  const enabled = enabledArcadeGames(settings);
  if (state.activeApp === 'mame' && state.arcadeGame) {
    return enabled.filter((game) => game === state.arcadeGame);
  }
  return enabled;
}

function controlsBounds(bounds, corner, size) {
  const height = 200;
  const width = Math.min(760, Math.max(520, bounds.width - size * 2 - 48));
  const y = bounds.y + bounds.height - height - 8;
  const jukeClear = size + 28;
  const leftPad = String(corner).endsWith('left') ? jukeClear : 16;
  const rightPad = String(corner).endsWith('right') ? jukeClear : 16;
  let x = bounds.x + Math.round((bounds.width - width) / 2);
  x = Math.max(bounds.x + leftPad, Math.min(x, bounds.x + bounds.width - width - rightPad));
  return { x, y, width, height };
}

function coinCorner(corner) {
  if (corner === 'bottom-right') return 'bottom-left';
  if (corner === 'bottom-left') return 'bottom-right';
  if (corner === 'top-right') return 'top-left';
  return 'top-right';
}

function coinBounds(bounds, corner) {
  const width = 96;
  const height = 58;
  const pos = cornerPosition(coinCorner(corner), width, 16, bounds);
  return { x: pos.x, y: pos.y, width, height };
}

function gearBounds(bounds, corner, switcherSize) {
  const size = 48;
  const gap = 8;
  const margin = 16;
  const jukeClear = switcherSize + 24;
  const leftPad = corner === 'bottom-left' ? jukeClear : margin;
  return {
    x: bounds.x + leftPad,
    y: bounds.y + bounds.height - size - margin,
    width: size * 4 + gap * 3,
    height: size,
  };
}

function swingGuideBounds(bounds) {
  const width = Math.min(1040, Math.max(720, bounds.width - 48));
  const height = Math.max(78, Math.round(width * (92 / 1028)));
  return {
    x: bounds.x + Math.round((bounds.width - width) / 2),
    y: bounds.y + 12,
    width,
    height,
  };
}

function strokeAssistBounds(bounds) {
  const width = 8;
  const guide = swingGuideBounds(bounds);
  const top = guide.y + guide.height + 8;
  const bottom = bounds.y + Math.round(bounds.height * 0.76);
  const height = Math.max(80, bottom - top);
  return {
    x: bounds.x + Math.round((bounds.width - width) / 2),
    y: top,
    width,
    height,
  };
}

function strokeOpacityBounds(bounds, corner, switcherSize) {
  const width = 36;
  const gear = gearBounds(bounds, corner, switcherSize);
  const guide = swingGuideBounds(bounds);
  const top = guide.y + guide.height + 8;
  const bottom = gear.y - 10;
  const height = Math.max(120, bottom - top);
  const leftPad = String(corner).endsWith('left') ? switcherSize + 24 : 16;
  return {
    x: bounds.x + leftPad,
    y: top,
    width,
    height,
  };
}

function overlayPrefs() {
  return {
    preload: path.join(__dirname, 'switcherPreload.js'),
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: false,
  };
}

export function repositionSwitcherWindow() {
  const settings = loadSettings();
  const state = getSwapState();
  const bounds = getAnchorBounds();
  const size = overlaySize();
  const visible = visibleArcadeButtons(settings, state);
  const corner = settings.switcherCorner || 'bottom-right';

  for (const game of [ARCADE_TOUCHMASTER, ARCADE_GOLDENTEE]) {
    const win = windows[game];
    if (!win || win.isDestroyed()) continue;
    if (!visible.includes(game)) {
      win.setAlwaysOnTop(false);
      if (win.isVisible()) win.hide();
      continue;
    }
    const index = visible.indexOf(game);
    const pos = stackedCornerPosition(corner, index, size, 20, 12, bounds);
    win.setBounds({ x: pos.x, y: pos.y, width: size, height: size });
    if (!win.isVisible()) win.showInactive();
  }

  if (controlsWindow && !controlsWindow.isDestroyed()) {
    controlsWindow.setBounds(controlsBounds(bounds, corner, size));
  }
  if (gearWindow && !gearWindow.isDestroyed()) {
    gearWindow.setBounds(gearBounds(bounds, corner, size));
  }
  if (swingGuideWindow && !swingGuideWindow.isDestroyed()) {
    swingGuideWindow.setBounds(swingGuideBounds(bounds));
  }
  if (strokeAssistWindow && !strokeAssistWindow.isDestroyed()) {
    strokeAssistWindow.setBounds(strokeAssistBounds(bounds));
  }
  if (strokeOpacityWindow && !strokeOpacityWindow.isDestroyed()) {
    strokeOpacityWindow.setBounds(strokeOpacityBounds(bounds, corner, size));
  }
  if (coinWindow && !coinWindow.isDestroyed()) {
    coinWindow.setBounds(coinBounds(bounds, corner));
  }
}

function pinWindow(win, { showIfHidden = true } = {}) {
  if (!win || win.isDestroyed()) return;
  win.setAlwaysOnTop(true, 'screen-saver', 1);
  if (showIfHidden && !win.isVisible()) {
    win.showInactive();
  }
  win.moveTop();
}

function eachVisibleGameWindow(fn) {
  const visible = visibleArcadeButtons();
  for (const game of visible) {
    const win = windows[game];
    if (win && !win.isDestroyed()) fn(win, game);
  }
}

export function raiseSwitcherWindow() {
  const settings = loadSettings();
  if (!settings.switcherEnabled) {
    closeSwitcherWindow();
    return null;
  }

  createSwitcherWindow();
  repositionSwitcherWindow();
  raiseTrackballOverlay();
  if (controlsShouldShow) {
    raiseControlsWindow();
  }
  eachVisibleGameWindow((win) => pinWindow(win));
  return windows[ARCADE_TOUCHMASTER] || windows[ARCADE_GOLDENTEE];
}

export function raiseControlsWindow() {
  if (!controlsShouldShow) return null;
  if (isGoldenTeeEdition()) {
    if (!controlsWindow || controlsWindow.isDestroyed()) {
      createControlsWindow();
    }
    if (!controlsWindow || controlsWindow.isDestroyed()) return null;
    repositionSwitcherWindow();
    pinWindow(controlsWindow, { showIfHidden: true });
    raiseGearWindow();
    syncSwingGuide();
    syncStrokeAssist();
    return controlsWindow;
  }

  if (!coinWindow || coinWindow.isDestroyed()) {
    createCoinWindow();
  }
  if (!coinWindow || coinWindow.isDestroyed()) return null;
  repositionSwitcherWindow();
  pinWindow(coinWindow, { showIfHidden: true });
  return coinWindow;
}

export function raiseCoinWindow() {
  return raiseControlsWindow();
}

export function setCoinButtonVisible(visible) {
  controlsShouldShow = Boolean(visible);
  if (!controlsShouldShow) {
    hideControlsWindow();
    return;
  }
  raiseControlsWindow();
}

function hideControlsWindow() {
  if (controlsWindow && !controlsWindow.isDestroyed() && controlsWindow.isVisible()) {
    controlsWindow.hide();
  }
  hideGearWindow();
  hideSwingGuide();
  hideStrokeAssist();
  hideCoinWindow();
}

function hasAnySwitcher() {
  return [ARCADE_TOUCHMASTER, ARCADE_GOLDENTEE].some((game) => (
    windows[game] && !windows[game].isDestroyed()
  ));
}

function startPin() {
  stopPin();
  pinTimer = setInterval(() => {
    if (!hasAnySwitcher()) {
      stopPin();
      return;
    }
    try {
      raiseTrackballOverlay();
      if (controlsShouldShow && controlsWindow && !controlsWindow.isDestroyed()) {
        pinWindow(controlsWindow);
      }
      if (controlsShouldShow && gearWindow && !gearWindow.isDestroyed()) {
        pinWindow(gearWindow);
      }
      if (controlsShouldShow && swingGuideWanted && swingGuideWindow && !swingGuideWindow.isDestroyed()) {
        pinWindow(swingGuideWindow);
      }
      if (controlsShouldShow && strokeAssistWanted && strokeAssistWindow && !strokeAssistWindow.isDestroyed()) {
        pinWindow(strokeAssistWindow);
      }
      if (controlsShouldShow && strokeAssistWanted && strokeOpacityWindow && !strokeOpacityWindow.isDestroyed()) {
        pinWindow(strokeOpacityWindow);
      }
      if (controlsShouldShow && coinWindow && !coinWindow.isDestroyed()) {
        pinWindow(coinWindow);
      }
      eachVisibleGameWindow((win) => pinWindow(win));
    } catch {
      // window may be mid-destroy
    }
  }, 1500);
}

function stopPin() {
  if (pinTimer) {
    clearInterval(pinTimer);
    pinTimer = null;
  }
}

function closeControlsWindow() {
  controlsShouldShow = false;
  if (controlsWindow && !controlsWindow.isDestroyed()) {
    controlsWindow.destroy();
  }
  controlsWindow = null;
  closeGearWindow();
  closeSwingGuideWindow();
  closeStrokeAssistWindow();
  closeCoinWindow();
}

function destroyGameWindow(game) {
  const win = windows[game];
  if (win && !win.isDestroyed()) win.destroy();
  windows[game] = null;
}

export function closeSwitcherWindow() {
  stopPin();
  screen.removeListener('display-metrics-changed', repositionSwitcherWindow);
  closeControlsWindow();
  closeTrackballOverlay();
  destroyGameWindow(ARCADE_TOUCHMASTER);
  destroyGameWindow(ARCADE_GOLDENTEE);
}

function createControlsWindow() {
  if (!isGoldenTeeEdition()) return null;
  if (controlsWindow && !controlsWindow.isDestroyed()) {
    return controlsWindow;
  }

  const bounds = getAnchorBounds();
  const size = overlaySize();
  const box = controlsBounds(bounds, loadSettings().switcherCorner || 'bottom-right', size);

  controlsWindow = overlayButtonWindow(box);
  controlsWindow.loadFile(path.join(__dirname, 'switcher', 'controls.html'));
  controlsWindow.on('closed', () => {
    controlsWindow = null;
  });
  return controlsWindow;
}

function overlayButtonWindow(box) {
  const win = new BrowserWindow({
    x: box.x,
    y: box.y,
    width: box.width,
    height: box.height,
    frame: false,
    transparent: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    closable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    fullscreenable: false,
    focusable: false,
    show: false,
    backgroundColor: '#00000000',
    roundedCorners: false,
    webPreferences: overlayPrefs(),
  });
  win.setFocusable(false);
  win.setAlwaysOnTop(true, 'screen-saver', 1);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setMenuBarVisibility(false);
  return win;
}

function createGearWindow() {
  if (!isGoldenTeeEdition()) return null;
  if (gearWindow && !gearWindow.isDestroyed()) {
    return gearWindow;
  }

  const bounds = getAnchorBounds();
  const size = overlaySize();
  const box = gearBounds(bounds, loadSettings().switcherCorner || 'bottom-right', size);

  gearWindow = overlayButtonWindow(box);
  gearWindow.loadFile(path.join(__dirname, 'switcher', 'gear.html'));
  gearWindow.on('closed', () => {
    gearWindow = null;
  });
  return gearWindow;
}

function raiseGearWindow() {
  if (!controlsShouldShow) return null;
  if (!gearWindow || gearWindow.isDestroyed()) {
    createGearWindow();
  }
  if (!gearWindow || gearWindow.isDestroyed()) return null;
  pinWindow(gearWindow, { showIfHidden: true });
  return gearWindow;
}

function hideGearWindow() {
  if (gearWindow && !gearWindow.isDestroyed() && gearWindow.isVisible()) {
    gearWindow.hide();
  }
}

function closeGearWindow() {
  if (gearWindow && !gearWindow.isDestroyed()) {
    gearWindow.destroy();
  }
  gearWindow = null;
}

function createSwingGuideWindow() {
  if (!isGoldenTeeEdition()) return null;
  if (swingGuideWindow && !swingGuideWindow.isDestroyed()) {
    return swingGuideWindow;
  }

  const box = swingGuideBounds(getAnchorBounds());
  swingGuideWindow = overlayButtonWindow(box);
  swingGuideWindow.setIgnoreMouseEvents(true);
  swingGuideWindow.loadFile(path.join(__dirname, 'switcher', 'swing-guide.html'));
  swingGuideWindow.on('closed', () => {
    swingGuideWindow = null;
  });
  return swingGuideWindow;
}

function raiseSwingGuide() {
  if (!controlsShouldShow || !swingGuideWanted || !isGoldenTeeEdition()) return null;
  if (!swingGuideWindow || swingGuideWindow.isDestroyed()) {
    createSwingGuideWindow();
  }
  if (!swingGuideWindow || swingGuideWindow.isDestroyed()) return null;
  repositionSwitcherWindow();
  pinWindow(swingGuideWindow, { showIfHidden: true });
  return swingGuideWindow;
}

function hideSwingGuide() {
  if (swingGuideWindow && !swingGuideWindow.isDestroyed() && swingGuideWindow.isVisible()) {
    swingGuideWindow.hide();
  }
}

function closeSwingGuideWindow() {
  swingGuideWanted = false;
  if (swingGuideWindow && !swingGuideWindow.isDestroyed()) {
    swingGuideWindow.destroy();
  }
  swingGuideWindow = null;
}

function broadcastSwingGuide() {
  const on = Boolean(controlsShouldShow && swingGuideWanted);
  if (gearWindow && !gearWindow.isDestroyed()) {
    gearWindow.webContents.send('swing-guide', on);
  }
}

function syncSwingGuide() {
  if (controlsShouldShow && swingGuideWanted && isGoldenTeeEdition()) {
    raiseSwingGuide();
  } else {
    hideSwingGuide();
  }
  broadcastSwingGuide();
  return Boolean(controlsShouldShow && swingGuideWanted);
}

export function toggleSwingGuide() {
  if (!controlsShouldShow || !isGoldenTeeEdition()) {
    return false;
  }
  swingGuideWanted = !swingGuideWanted;
  return syncSwingGuide();
}

export function isSwingGuideVisible() {
  return Boolean(controlsShouldShow && swingGuideWanted);
}

function createStrokeAssistWindow() {
  if (!isGoldenTeeEdition()) return null;
  if (strokeAssistWindow && !strokeAssistWindow.isDestroyed()) {
    return strokeAssistWindow;
  }

  const box = strokeAssistBounds(getAnchorBounds());
  strokeAssistWindow = overlayButtonWindow(box);
  strokeAssistWindow.setIgnoreMouseEvents(true);
  strokeAssistWindow.loadFile(path.join(__dirname, 'switcher', 'stroke-assist.html'));
  strokeAssistWindow.webContents.on('did-finish-load', () => {
    broadcastStrokeAssistOpacity();
  });
  strokeAssistWindow.on('closed', () => {
    strokeAssistWindow = null;
  });
  return strokeAssistWindow;
}

function createStrokeOpacityWindow() {
  if (!isGoldenTeeEdition()) return null;
  if (strokeOpacityWindow && !strokeOpacityWindow.isDestroyed()) {
    return strokeOpacityWindow;
  }

  const bounds = getAnchorBounds();
  const size = overlaySize();
  const box = strokeOpacityBounds(bounds, loadSettings().switcherCorner || 'bottom-right', size);
  strokeOpacityWindow = overlayButtonWindow(box);
  strokeOpacityWindow.loadFile(path.join(__dirname, 'switcher', 'stroke-opacity.html'));
  strokeOpacityWindow.webContents.on('did-finish-load', () => {
    broadcastStrokeAssistOpacity();
  });
  strokeOpacityWindow.on('closed', () => {
    strokeOpacityWindow = null;
  });
  return strokeOpacityWindow;
}

function raiseStrokeAssist() {
  if (!controlsShouldShow || !strokeAssistWanted || !isGoldenTeeEdition()) return null;
  if (!strokeAssistWindow || strokeAssistWindow.isDestroyed()) {
    createStrokeAssistWindow();
  }
  if (!strokeOpacityWindow || strokeOpacityWindow.isDestroyed()) {
    createStrokeOpacityWindow();
  }
  if (!strokeAssistWindow || strokeAssistWindow.isDestroyed()) return null;
  repositionSwitcherWindow();
  pinWindow(strokeAssistWindow, { showIfHidden: true });
  if (strokeOpacityWindow && !strokeOpacityWindow.isDestroyed()) {
    pinWindow(strokeOpacityWindow, { showIfHidden: true });
  }
  broadcastStrokeAssistOpacity();
  return strokeAssistWindow;
}

function hideStrokeAssist() {
  if (strokeAssistWindow && !strokeAssistWindow.isDestroyed() && strokeAssistWindow.isVisible()) {
    strokeAssistWindow.hide();
  }
  if (strokeOpacityWindow && !strokeOpacityWindow.isDestroyed() && strokeOpacityWindow.isVisible()) {
    strokeOpacityWindow.hide();
  }
}

function closeStrokeAssistWindow() {
  strokeAssistWanted = false;
  if (strokeAssistWindow && !strokeAssistWindow.isDestroyed()) {
    strokeAssistWindow.destroy();
  }
  if (strokeOpacityWindow && !strokeOpacityWindow.isDestroyed()) {
    strokeOpacityWindow.destroy();
  }
  strokeAssistWindow = null;
  strokeOpacityWindow = null;
}

function currentStrokeAssistOpacity() {
  if (strokeAssistOpacity == null) {
    strokeAssistOpacity = loadSettings().strokeAssistOpacity;
  }
  return strokeAssistOpacity;
}

function broadcastStrokeAssistOpacity() {
  const pct = currentStrokeAssistOpacity();
  for (const win of [strokeAssistWindow, strokeOpacityWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('stroke-assist-opacity', pct);
    }
  }
}

export function setStrokeAssistOpacity(value) {
  const next = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
  strokeAssistOpacity = next;
  broadcastStrokeAssistOpacity();
  if (opacitySaveTimer) clearTimeout(opacitySaveTimer);
  opacitySaveTimer = setTimeout(() => {
    opacitySaveTimer = null;
    updateSettings({ strokeAssistOpacity: next });
  }, 400);
  return next;
}

export function getStrokeAssistOpacity() {
  return currentStrokeAssistOpacity();
}

function broadcastStrokeAssist() {
  const on = Boolean(controlsShouldShow && strokeAssistWanted);
  if (gearWindow && !gearWindow.isDestroyed()) {
    gearWindow.webContents.send('stroke-assist', on);
  }
}

function syncStrokeAssist() {
  if (controlsShouldShow && strokeAssistWanted && isGoldenTeeEdition()) {
    raiseStrokeAssist();
  } else {
    hideStrokeAssist();
  }
  broadcastStrokeAssist();
  return Boolean(controlsShouldShow && strokeAssistWanted);
}

export function toggleStrokeAssist() {
  if (!controlsShouldShow || !isGoldenTeeEdition()) {
    return false;
  }
  strokeAssistWanted = !strokeAssistWanted;
  return syncStrokeAssist();
}

export function isStrokeAssistVisible() {
  return Boolean(controlsShouldShow && strokeAssistWanted);
}

function createCoinWindow() {
  if (isGoldenTeeEdition()) return null;
  if (coinWindow && !coinWindow.isDestroyed()) {
    return coinWindow;
  }

  const bounds = getAnchorBounds();
  const box = coinBounds(bounds, loadSettings().switcherCorner || 'bottom-right');
  coinWindow = overlayButtonWindow(box);
  coinWindow.loadFile(path.join(__dirname, 'switcher', 'coin.html'));
  coinWindow.on('closed', () => {
    coinWindow = null;
  });
  return coinWindow;
}

function hideCoinWindow() {
  if (coinWindow && !coinWindow.isDestroyed() && coinWindow.isVisible()) {
    coinWindow.hide();
  }
}

function closeCoinWindow() {
  if (coinWindow && !coinWindow.isDestroyed()) {
    coinWindow.destroy();
  }
  coinWindow = null;
}

function createGameButtonWindow(game) {
  if (windows[game] && !windows[game].isDestroyed()) {
    return windows[game];
  }

  const size = overlaySize();
  const background = '#16351f';
  const win = new BrowserWindow({
    width: size,
    height: size,
    frame: false,
    transparent: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    closable: false,
    skipTaskbar: true,
    hasShadow: true,
    alwaysOnTop: true,
    fullscreenable: false,
    focusable: true,
    show: false,
    backgroundColor: background,
    roundedCorners: true,
    webPreferences: overlayPrefs(),
  });

  win.setAlwaysOnTop(true, 'screen-saver', 1);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'switcher', 'switcher.html'), {
    query: { game },
  });
  win.on('closed', () => {
    windows[game] = null;
    if (!hasAnySwitcher()) stopPin();
  });
  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    repositionSwitcherWindow();
    if (visibleArcadeButtons().includes(game)) {
      pinWindow(win);
    }
  });
  windows[game] = win;
  return win;
}

export function createSwitcherWindow() {
  const settings = loadSettings();
  if (!settings.switcherEnabled) {
    closeSwitcherWindow();
    return null;
  }

  const games = enabledArcadeGames(settings);
  if (!games.includes(ARCADE_TOUCHMASTER)) destroyGameWindow(ARCADE_TOUCHMASTER);
  if (!games.includes(ARCADE_GOLDENTEE)) destroyGameWindow(ARCADE_GOLDENTEE);

  for (const game of games) {
    createGameButtonWindow(game);
  }

  if (!hasAnySwitcher()) {
    closeSwitcherWindow();
    return null;
  }

  createControlsWindow();
  createGearWindow();
  createCoinWindow();
  repositionSwitcherWindow();
  startPin();
  screen.removeListener('display-metrics-changed', repositionSwitcherWindow);
  screen.on('display-metrics-changed', repositionSwitcherWindow);
  return windows[ARCADE_TOUCHMASTER] || windows[ARCADE_GOLDENTEE];
}

export function getSwitcherWindow() {
  const win = windows[ARCADE_TOUCHMASTER] || windows[ARCADE_GOLDENTEE];
  return win && !win.isDestroyed() ? win : null;
}
