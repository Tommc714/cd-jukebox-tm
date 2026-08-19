import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { app } from 'electron';
import { loadSettings } from './settings.js';
import { normalizeTrackballSensitivity } from './arcadeConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PLUGIN_FILES = ['plugin.json', 'init.lua'];

let seq = 0;
let totalX = 0;
let totalY = 0;
let pendingX = 0;
let pendingY = 0;
let fracX = 0;
let fracY = 0;
let writeTimer = null;

export function trackballStatePath() {
  return path.join(os.tmpdir(), 'cd-jukebox-trackball.txt');
}

function pluginSourceDir() {
  return path.join(__dirname, 'mame', 'juke_touchtrack');
}

export function installTouchTrackPlugin(mamePath) {
  const srcDir = pluginSourceDir();
  const destDirs = [];
  if (mamePath) {
    destDirs.push(path.join(path.dirname(mamePath), 'plugins', 'juke_touchtrack'));
  }
  destDirs.push(path.join(app.getPath('userData'), 'mame-plugins', 'juke_touchtrack'));

  let installed = false;
  for (const destDir of destDirs) {
    try {
      fs.mkdirSync(destDir, { recursive: true });
      for (const name of PLUGIN_FILES) {
        fs.writeFileSync(path.join(destDir, name), fs.readFileSync(path.join(srcDir, name)));
      }
      installed = true;
    } catch (err) {
      console.error('[trackball] plugin install failed', destDir, err);
    }
  }

  const pluginPaths = [];
  if (mamePath) pluginPaths.push(path.join(path.dirname(mamePath), 'plugins'));
  pluginPaths.push(path.join(app.getPath('userData'), 'mame-plugins'));
  return installed ? pluginPaths.join(';') : '';
}

function flushPending() {
  writeTimer = null;
  if (!pendingX && !pendingY) return;
  totalX += pendingX;
  totalY += pendingY;
  pendingX = 0;
  pendingY = 0;
  seq += 1;
  try {
    fs.writeFileSync(trackballStatePath(), `${seq} ${totalX} ${totalY}\n`);
  } catch (err) {
    console.error('[trackball] write failed', err);
  }
}

export function addTrackballSwipe(dx, dy) {
  const settings = loadSettings();
  const scale = normalizeTrackballSensitivity(settings.trackballSensitivity) / 100;
  const invertY = settings.trackballInvertY !== false;
  const x = Number(dx) || 0;
  const y = (Number(dy) || 0) * (invertY ? -1 : 1);

  fracX += x * scale;
  fracY += y * scale;
  const sx = Math.trunc(fracX);
  const sy = Math.trunc(fracY);
  fracX -= sx;
  fracY -= sy;
  if (!sx && !sy) return;

  pendingX += sx;
  pendingY += sy;
  if (!writeTimer) {
    writeTimer = setTimeout(flushPending, 8);
  }
}

export function resetTrackballBridge() {
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  pendingX = 0;
  pendingY = 0;
  fracX = 0;
  fracY = 0;
}
