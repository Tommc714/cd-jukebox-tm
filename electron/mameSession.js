import { arcadeArgsFor, ARCADE_GOLDENTEE, ARCADE_TOUCHMASTER, cabinetArcadeId, isArcadeEnabled, isArcadeId } from './arcadeConfig.js';
import { getEdition } from './edition.js';
import { installTouchTrackPlugin } from './trackballBridge.js';
import { spawn, execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { delay } from './asyncUtils.js';
import { getCabinetBounds } from './displayTarget.js';
import { loadSettings } from './settings.js';
import { closeWindow, findMainWindowForPid, isWindowHandle, placeWindow } from './win32Windows.js';
import {
  keyDown,
  keyTap,
  keyUp,
  MAME_KEYS,
  releaseAllKeys,
  startKeyInjector,
  stopKeyInjector,
} from './keyInjector.js';

const MAME_WINDOW_WAIT_MS = 120000;
const MAME_WINDOW_POLL_MS = 500;
const MAME_QUIT_WAIT_MS = 15000;
const MAME_FORCE_QUIT_WAIT_MS = 3000;

let mameProcess = null;
let mameHwnd = null;
let mameOutput = '';
let activeApp = 'jukebox';
let arcadeGame = null;
let runningGame = null;
let launching = false;
let stopping = false;
let lastError = null;
let listeners = new Set();

function processNameFromPath(mamePath) {
  return path.basename(mamePath || 'mame', path.extname(mamePath || '.exe')) || 'mame';
}

function tokenizeArgs(raw) {
  const tokens = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = re.exec(String(raw || '')))) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

export function parseMameArgs(raw, {
  trackballPlugin = false,
  pluginPath = '',
  fallbackGame = 'gtfore06',
} = {}) {
  const tokens = tokenizeArgs(raw);
  const filtered = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const lower = token.toLowerCase();
    if (
      lower === '-maximize'
      || lower === '-full'
      || lower === '-fullscreen'
      || lower === '-window'
      || lower === '-nomaximize'
      || lower === '-skip_gameinfo'
      || lower === '-confirm_quit'
      || lower === '-noconfirm_quit'
      || lower === '-confirmquit'
      || lower === '-noconfirmquit'
      || lower === '-nvram_save'
      || lower === '-nonvram_save'
      || lower === '-nvramsave'
      || lower === '-nonvramsave'
      || lower === '-plugins'
      || lower === '-noplugins'
    ) {
      continue;
    }
    if (
      lower === '-resolution'
      || lower === '-screen'
      || lower === '-keyboardprovider'
      || lower === '-plugin'
      || lower === '-pluginspath'
    ) {
      i += 1;
      continue;
    }
    filtered.push(token);
  }

  if (!filtered.length) filtered.push(fallbackGame);

  const args = [
    ...filtered,
    '-skip_gameinfo',
    '-window',
    '-nomaximize',
    '-noconfirm_quit',
    '-nvram_save',
    '-keyboardprovider',
    'dinput',
  ];

  if (trackballPlugin) {
    args.push('-plugins', '-plugin', 'juke_touchtrack');
    if (pluginPath) {
      args.push('-pluginspath', pluginPath);
    }
  }

  return args;
}

export function isSwapConfigured(settings = loadSettings()) {
  return Boolean(
    settings.switcherEnabled
    && settings.mamePath
    && fs.existsSync(settings.mamePath)
    && isArcadeEnabled(settings, cabinetArcadeId()),
  );
}

export function getSwapState() {
  const settings = loadSettings();
  let error = lastError;
  if (settings.switcherEnabled && settings.mamePath && !fs.existsSync(settings.mamePath)) {
    error = error || `MAME not found at ${settings.mamePath}`;
  }
  return {
    enabled: isSwapConfigured(settings),
    activeApp,
    arcadeGame,
    runningGame,
    running: Boolean(mameProcess && mameProcess.exitCode == null),
    launching,
    hasWindow: Boolean(mameHwnd),
    error,
    mamePath: settings.mamePath || '',
    edition: getEdition().id,
    editionLabel: getEdition().versionLabel,
    swapName: getEdition().swapName,
    pauseMusicInArcade: getEdition().pauseMusicInArcade,
    goldenteeEnabled: isArcadeEnabled(settings, ARCADE_GOLDENTEE),
    touchmasterEnabled: isArcadeEnabled(settings, ARCADE_TOUCHMASTER),
  };
}

export function onSwapState(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitSwapState() {
  const state = getSwapState();
  for (const listener of listeners) {
    try {
      listener(state);
    } catch (err) {
      console.error('swap-state listener failed', err);
    }
  }
}

function formatExitError(code) {
  const text = mameOutput.replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 400);
  if (code) return `MAME exited with code ${code}.`;
  return 'MAME closed before a window appeared.';
}

async function resolveMameWindow() {
  if (mameHwnd && await isWindowHandle(mameHwnd)) return mameHwnd;
  const pid = mameProcess?.pid;
  if (!pid) return null;
  const hwnd = await findMainWindowForPid(pid, processNameFromPath(loadSettings().mamePath));
  if (hwnd) mameHwnd = hwnd;
  return hwnd;
}

async function stageMameOnCabinet({ activate }) {
  const hwnd = await resolveMameWindow();
  if (!hwnd) return null;
  await placeWindow(hwnd, getCabinetBounds(), { activate });
  return hwnd;
}

async function waitForMameHwnd(timeoutMs = MAME_WINDOW_WAIT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && mameProcess && mameProcess.exitCode == null) {
    const hwnd = await resolveMameWindow();
    if (hwnd) {
      launching = false;
      emitSwapState();
      return hwnd;
    }
    await delay(MAME_WINDOW_POLL_MS);
  }
  launching = false;
  emitSwapState();
  return null;
}

async function watchForMameWindow() {
  const deadline = Date.now() + MAME_WINDOW_WAIT_MS;
  const restageUntil = Date.now() + 45000;
  let found = false;

  while (Date.now() < deadline && mameProcess && mameProcess.exitCode == null) {
    const hwnd = await resolveMameWindow();
    if (hwnd) {
      launching = false;
      if (activeApp === 'mame') {
        await placeWindow(hwnd, getCabinetBounds(), { activate: true });
        lastError = null;
        emitSwapState();
        return hwnd;
      }

      await placeWindow(hwnd, getCabinetBounds(), { activate: false });
      if (!found) {
        found = true;
        lastError = null;
        emitSwapState();
      }
      if (Date.now() > restageUntil) return hwnd;
    }

    await delay(MAME_WINDOW_POLL_MS);
  }

  if (!found && mameProcess && mameProcess.exitCode == null) {
    lastError = 'MAME is running, but its window was not found.';
    emitSwapState();
  }
  return found ? mameHwnd : null;
}

function waitForChildExit(child, timeoutMs) {
  return new Promise((resolve) => {
    if (!child || child.exitCode != null) {
      resolve(true);
      return;
    }
    const timer = setTimeout(() => resolve(false), timeoutMs);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

function requestTaskKill(args) {
  execFile('taskkill', args, { windowsHide: true }, () => {});
}

function forceKillMame(pid) {
  if (pid) {
    requestTaskKill(['/PID', String(pid), '/T', '/F']);
  }
  requestTaskKill(['/IM', 'mame.exe', '/T', '/F']);
}

async function quitMameProcess() {
  const child = mameProcess;
  if (!child || child.exitCode != null) {
    mameProcess = null;
    mameHwnd = null;
    mameOutput = '';
    runningGame = null;
    return;
  }

  stopping = true;
  const pid = child.pid;
  const hwnd = (mameHwnd && await isWindowHandle(mameHwnd))
    ? mameHwnd
    : await resolveMameWindow();

  console.log('[mame] quitting', 'pid', pid, 'hwnd', hwnd || 0);
  if (hwnd) {
    await closeWindow(hwnd);
  }

  let exited = await waitForChildExit(child, MAME_QUIT_WAIT_MS);
  if (exited) {
    console.log('[mame] process exited after save', pid);
  }
  if (!exited && pid) {
    requestTaskKill(['/PID', String(pid)]);
    exited = await waitForChildExit(child, MAME_QUIT_WAIT_MS);
    if (exited) console.log('[mame] process exited after taskkill', pid);
  }
  if (!exited) {
    console.warn('[mame] graceful quit timed out; forcing exit');
    forceKillMame(pid);
    await waitForChildExit(child, MAME_FORCE_QUIT_WAIT_MS);
    try {
      child.kill();
    } catch {
      // already gone
    }
  }

  mameProcess = null;
  mameHwnd = null;
  mameOutput = '';
  runningGame = null;
}

let stopPromise = null;

export async function stopMameSession() {
  launching = false;
  if (!stopPromise) {
    stopPromise = quitMameProcess().finally(() => {
      stopPromise = null;
    });
  }
  await stopPromise;
  activeApp = 'jukebox';
  arcadeGame = null;
  lastError = null;
  releaseAllKeys();
  stopKeyInjector();
  emitSwapState();
}

export async function launchMameParked(game = cabinetArcadeId()) {
  const settings = loadSettings();
  const requested = isArcadeId(game) ? game : cabinetArcadeId();
  if (!settings.switcherEnabled || !isArcadeEnabled(settings, requested)) {
    lastError = null;
    emitSwapState();
    return false;
  }

  if (!settings.mamePath) {
    lastError = 'Set the path to mame.exe first.';
    emitSwapState();
    return false;
  }

  if (!fs.existsSync(settings.mamePath)) {
    lastError = `MAME not found at ${settings.mamePath}`;
    emitSwapState();
    return false;
  }

  if (mameProcess && mameProcess.exitCode == null) {
    if (runningGame === requested) {
      lastError = null;
      emitSwapState();
      return true;
    }
    await quitMameProcess();
  }

  if (launching) return getSwapState().running;

  launching = true;
  lastError = null;
  mameOutput = '';
  runningGame = requested;
  emitSwapState();

  const mameDir = path.dirname(settings.mamePath);
  const pluginPath = requested === ARCADE_GOLDENTEE ? installTouchTrackPlugin(settings.mamePath) : '';
  const args = parseMameArgs(arcadeArgsFor(settings, requested), {
    trackballPlugin: requested === ARCADE_GOLDENTEE,
    pluginPath,
    fallbackGame: requested === ARCADE_TOUCHMASTER ? 'tm8k' : 'gtfore06',
  });
  console.log('[mame] spawning', requested, settings.mamePath, args.join(' '));

  try {
    mameProcess = spawn(settings.mamePath, args, {
      cwd: mameDir,
      windowsHide: false,
      stdio: ['ignore', 'ignore', 'pipe'],
      detached: process.platform === 'win32',
    });
    if (mameProcess.stderr) {
      mameProcess.stderr.setEncoding('utf8');
      mameProcess.stderr.on('data', (chunk) => {
        mameOutput += chunk;
        const text = String(chunk).trim();
        if (text) console.error('[mame]', text);
      });
    }
  } catch (err) {
    launching = false;
    mameProcess = null;
    runningGame = null;
    lastError = err.message || 'Failed to start MAME.';
    emitSwapState();
    return false;
  }

  const child = mameProcess;

  child.on('error', (err) => {
    if (mameProcess !== child) return;
    lastError = err.message || 'Failed to start MAME.';
    mameProcess = null;
    mameHwnd = null;
    runningGame = null;
    launching = false;
    activeApp = 'jukebox';
    emitSwapState();
  });

  child.on('exit', (code) => {
    if (mameProcess !== child) return;
    const wasForeground = activeApp === 'mame';
    if (!stopping) {
      lastError = formatExitError(code);
    }
    stopping = false;
    mameProcess = null;
    mameHwnd = null;
    runningGame = null;
    launching = false;
    releaseAllKeys();
    if (wasForeground) {
      activeApp = 'jukebox';
      arcadeGame = null;
    }
    emitSwapState();
  });

  launching = false;
  emitSwapState();
  watchForMameWindow().catch((err) => {
    console.error('[mame] window watch failed', err);
  });
  return true;
}

export async function showArcade(game) {
  const settings = loadSettings();
  if (!isSwapConfigured(settings)) return getSwapState();
  const requested = isArcadeId(game) ? game : cabinetArcadeId();
  if (!isArcadeEnabled(settings, requested)) return getSwapState();

  if (mameProcess && mameProcess.exitCode == null && runningGame !== requested) {
    await quitMameProcess();
  }

  arcadeGame = requested;
  lastError = null;

  if (!mameProcess || mameProcess.exitCode != null) {
    const started = await launchMameParked(requested);
    if (!started) return getSwapState();
  }

  const hwnd = await waitForMameHwnd();
  if (!hwnd) {
    lastError = lastError || 'MAME started, but its window was not found.';
    emitSwapState();
    return getSwapState();
  }

  activeApp = 'mame';
  emitSwapState();
  startKeyInjector().catch((err) => console.error('[keys] injector failed', err));

  stageMameOnCabinet({ activate: true }).catch((err) => {
    console.error('[mame] show failed', err);
  });
  return getSwapState();
}

export async function showMame() {
  return showArcade(arcadeGame || runningGame || cabinetArcadeId());
}

export async function parkMame() {
  releaseAllKeys();
  activeApp = 'jukebox';
  emitSwapState();
  stageMameOnCabinet({ activate: false }).catch(() => {});
  return getSwapState();
}

export async function toggleArcade(game) {
  const requested = isArcadeId(game) ? game : cabinetArcadeId();
  console.log('[mame] toggle', requested, 'active', activeApp, arcadeGame, 'pid', mameProcess?.pid);
  if (activeApp === 'mame' && arcadeGame === requested) {
    return parkMame();
  }
  return showArcade(requested);
}

export async function toggleSwap() {
  if (activeApp === 'mame') {
    return parkMame();
  }
  return showArcade(arcadeGame || runningGame || cabinetArcadeId());
}

export async function insertCoin() {
  return sendArcadeKey('coin', 'tap');
}

const VALID_ARCADE_KEYS = new Set(Object.keys(MAME_KEYS));

export function sendArcadeKey(name, phase = 'tap') {
  if (!VALID_ARCADE_KEYS.has(name)) return false;
  if (activeApp !== 'mame') {
    if (phase === 'up') keyUp(name);
    return false;
  }
  startKeyInjector().catch(() => {});
  const hwnd = mameHwnd;
  if (phase === 'down') return keyDown(name, hwnd);
  if (phase === 'up') return keyUp(name);
  return keyTap(name, hwnd);
}

export async function restageMameOnCabinet() {
  if (!mameProcess || mameProcess.exitCode != null) return;
  await stageMameOnCabinet({ activate: activeApp === 'mame' });
}
