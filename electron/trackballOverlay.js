import { BrowserWindow } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { getCabinetBounds } from './displayTarget.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let overlayWindow = null;
let shouldShow = false;

function pinOverlay() {
  if (!shouldShow || !overlayWindow || overlayWindow.isDestroyed()) return;
  overlayWindow.setAlwaysOnTop(true, 'pop-up-menu', 1);
  if (!overlayWindow.isVisible()) {
    overlayWindow.showInactive();
  }
}

export function repositionTrackballOverlay() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const bounds = getCabinetBounds();
  overlayWindow.setBounds(bounds);
}

function createOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) return overlayWindow;

  const bounds = getCabinetBounds();
  overlayWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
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
    webPreferences: {
      preload: path.join(__dirname, 'trackballPreload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  overlayWindow.setFocusable(false);
  overlayWindow.setAlwaysOnTop(true, 'pop-up-menu', 1);
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWindow.setMenuBarVisibility(false);
  overlayWindow.loadFile(path.join(__dirname, 'switcher', 'trackball.html'));
  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });
  return overlayWindow;
}

export function showTrackballOverlay() {
  shouldShow = true;
  createOverlayWindow();
  repositionTrackballOverlay();
  pinOverlay();
  return overlayWindow;
}

export function hideTrackballOverlay() {
  shouldShow = false;
  if (overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isVisible()) {
    overlayWindow.hide();
  }
}

export function closeTrackballOverlay() {
  shouldShow = false;
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.destroy();
  }
  overlayWindow = null;
}

export function raiseTrackballOverlay() {
  if (!shouldShow) return null;
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    showTrackballOverlay();
  } else {
    repositionTrackballOverlay();
    pinOverlay();
  }
  return overlayWindow;
}

export function syncTrackballOverlay(state) {
  const visible = Boolean(
    state?.activeApp === 'mame'
    && state?.arcadeGame === 'goldentee',
  );

  if (visible) {
    showTrackballOverlay();
  } else {
    hideTrackballOverlay();
  }
}
