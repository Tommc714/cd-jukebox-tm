import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { DEFAULT_EQUALIZER, normalizeEqualizer } from './equalizer.js';
import {
  DEFAULT_GOLDENTEE_ARGS,
  DEFAULT_TOUCHMASTER_ARGS,
  migrateLegacyMameArgs,
  normalizeTrackballSensitivity,
} from './arcadeConfig.js';

const VALID_EXIT_ANIMATIONS = new Set([
  'none',
  'random',
  'bounce',
  'spin',
  'rocket',
  'sparkle',
  'swoosh',
  'fold',
  'wiggle',
  'confetti',
]);

const LEGACY_EXIT_ANIMATIONS = {
  slide: 'swoosh',
  blast: 'rocket',
};

const VALID_SWITCHER_CORNERS = new Set([
  'bottom-right',
  'bottom-left',
  'top-right',
  'top-left',
]);

function normalizeQueueExitAnimation(value) {
  if (!value || value === 'none') return 'none';
  if (value === 'random') return 'random';
  if (LEGACY_EXIT_ANIMATIONS[value]) return LEGACY_EXIT_ANIMATIONS[value];
  return VALID_EXIT_ANIMATIONS.has(value) ? value : 'none';
}

export const DEFAULT_SETTINGS = {
  musicPath: path.join(app.getPath('home'), 'Music'),
  fetchAlbumArt: true,
  fullscreenOnStart: true,
  confirmClearQueue: true,
  volume: 80,
  queueExitAnimation: 'none',
  equalizer: DEFAULT_EQUALIZER,
  hideWindowsTaskbar: false,
  favoriteTrackIds: [],
  cabinetDisplayId: 'auto',
  mamePath: 'C:\\MAME\\mame.exe',
  switcherEnabled: true,
  switcherCorner: 'bottom-right',
  switcherSize: 104,
  goldenteeEnabled: true,
  goldenteeArgs: DEFAULT_GOLDENTEE_ARGS,
  touchmasterEnabled: true,
  touchmasterArgs: DEFAULT_TOUCHMASTER_ARGS,
  trackballSensitivity: 120,
  trackballInvertY: true,
  strokeAssistOpacity: 28,
};

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function normalizeArcadeSettings(merged, parsed = {}) {
  const migrated = migrateLegacyMameArgs(parsed);
  merged.goldenteeEnabled = merged.goldenteeEnabled !== false;
  merged.goldenteeArgs = typeof merged.goldenteeArgs === 'string' && merged.goldenteeArgs.trim()
    ? merged.goldenteeArgs
    : migrated.goldenteeArgs;
  merged.touchmasterEnabled = merged.touchmasterEnabled !== false;
  merged.touchmasterArgs = typeof merged.touchmasterArgs === 'string' && merged.touchmasterArgs.trim()
    ? merged.touchmasterArgs
    : migrated.touchmasterArgs;
  merged.trackballSensitivity = normalizeTrackballSensitivity(merged.trackballSensitivity);
  merged.trackballInvertY = merged.trackballInvertY !== false;
  merged.strokeAssistOpacity = Math.min(100, Math.max(0, Math.round(Number(merged.strokeAssistOpacity) || 0)));
  delete merged.edition;
  delete merged.editionLabel;
  return merged;
}

export function loadSettings() {
  try {
    const raw = fs.readFileSync(getSettingsPath(), 'utf-8');
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    merged.queueExitAnimation = normalizeQueueExitAnimation(merged.queueExitAnimation);
    merged.equalizer = normalizeEqualizer(merged.equalizer);
    merged.favoriteTrackIds = Array.isArray(merged.favoriteTrackIds)
      ? merged.favoriteTrackIds.filter((id) => typeof id === 'string')
      : [];
    if (!VALID_SWITCHER_CORNERS.has(merged.switcherCorner)) {
      merged.switcherCorner = 'bottom-right';
    }
    merged.switcherSize = Math.min(160, Math.max(56, Number(merged.switcherSize) || 104));
    merged.switcherEnabled = merged.switcherEnabled !== false;
    merged.mamePath = typeof merged.mamePath === 'string' ? merged.mamePath : DEFAULT_SETTINGS.mamePath;
    return normalizeArcadeSettings(merged, parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2));
}

export function updateSettings(partial) {
  const current = loadSettings();
  const next = { ...current, ...partial };
  if (partial.queueExitAnimation !== undefined) {
    next.queueExitAnimation = normalizeQueueExitAnimation(partial.queueExitAnimation);
  }
  next.equalizer = normalizeEqualizer(
    partial.equalizer !== undefined ? partial.equalizer : next.equalizer,
  );
  if (!VALID_SWITCHER_CORNERS.has(next.switcherCorner)) {
    next.switcherCorner = 'bottom-right';
  }
  next.switcherSize = Math.min(160, Math.max(56, Number(next.switcherSize) || 104));
  const normalized = normalizeArcadeSettings(next, next);
  saveSettings(normalized);
  return normalized;
}
