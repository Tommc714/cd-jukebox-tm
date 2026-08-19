import { screen } from 'electron';
import { loadSettings } from './settings.js';
import { runPowerShellCapture } from './asyncUtils.js';

function orderedDisplays() {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const rest = displays
    .filter((display) => display.id !== primary.id)
    .sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
  return [primary, ...rest];
}

export function listCabinetDisplays() {
  return orderedDisplays().map((display, index) => {
    const bits = [`Screen ${index + 1}`, `${display.size.width}×${display.size.height}`];
    if (display.internal) bits.push('laptop');
    else if (index > 0) bits.push('external / touch');
    if (index === 0) bits.push('Windows primary');
    return {
      id: String(display.id),
      label: bits.join(' — '),
    };
  });
}

export function pickCabinetDisplay() {
  const displays = orderedDisplays();
  const settings = loadSettings();
  const selectedId = settings.cabinetDisplayId;

  if (selectedId && selectedId !== 'auto') {
    const found = displays.find((display) => String(display.id) === String(selectedId));
    if (found) return found;
  }

  if (displays.length > 1) {
    const external = displays.filter((display) => display.internal === false);
    if (external.length) {
      return external.find((display) => display.id !== displays[0].id) || external[0];
    }
    return displays[1];
  }

  return displays[0] || screen.getPrimaryDisplay();
}

export function getCabinetBounds() {
  return pickCabinetDisplay().bounds;
}

export function getCabinetWorkArea() {
  const display = pickCabinetDisplay();
  return display.workArea || display.bounds;
}

export async function getCabinetScreenDevice() {
  const { x, y } = getCabinetBounds();
  try {
    const device = await runPowerShellCapture(`
Add-Type -AssemblyName System.Windows.Forms
$screens = [System.Windows.Forms.Screen]::AllScreens
foreach ($s in $screens) {
  if ($s.Bounds.X -eq ${x | 0} -and $s.Bounds.Y -eq ${y | 0}) {
    Write-Output $s.DeviceName
    break
  }
}
`, 2000);
    return device || null;
  } catch {
    return null;
  }
}

export function applyCabinetBounds(win, { exclusiveFullscreen = false } = {}) {
  if (!win || win.isDestroyed()) return pickCabinetDisplay();

  const display = pickCabinetDisplay();
  if (win.isFullScreen()) {
    win.setFullScreen(false);
  }

  win.setBounds({
    x: display.bounds.x,
    y: display.bounds.y,
    width: display.bounds.width,
    height: display.bounds.height,
  });
  win.setPosition(display.bounds.x, display.bounds.y);

  if (exclusiveFullscreen) {
    win.setFullScreen(true);
  }

  return display;
}

export function moveWindowToCabinetDisplay(win, { exclusiveFullscreen } = {}) {
  const settings = loadSettings();
  const useExclusive = exclusiveFullscreen ?? settings.fullscreenOnStart;
  return applyCabinetBounds(win, { exclusiveFullscreen: useExclusive });
}
