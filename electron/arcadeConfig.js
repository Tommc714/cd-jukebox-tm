import { isTouchmasterEdition } from './edition.js';

export const ARCADE_TOUCHMASTER = 'touchmaster';
export const ARCADE_GOLDENTEE = 'goldentee';

export const DEFAULT_TOUCHMASTER_ARGS = 'tm8k';
export const DEFAULT_GOLDENTEE_ARGS = 'gtfore06';

const GOLDEN_TEE_GAME = /^(gtfore\d*[a-z]?|gt2k|gt2kh|gt3d|gt3dl|gt97|gt98|gt99|gtclassc|gtroyal|gtgolf)/i;
const TOUCHMASTER_GAME = /^(tm\d*k?|touchmaster)/i;

export function cabinetArcadeId() {
  return isTouchmasterEdition() ? ARCADE_TOUCHMASTER : ARCADE_GOLDENTEE;
}

export function normalizeTrackballSensitivity(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 120;
  return Math.min(250, Math.max(40, Math.round(n)));
}

export function firstMameGame(raw) {
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = re.exec(String(raw || '')))) {
    const token = match[1] ?? match[2] ?? match[3];
    if (token && !token.startsWith('-')) return token;
  }
  return '';
}

export function isGoldenTeeGame(raw) {
  return GOLDEN_TEE_GAME.test(firstMameGame(raw));
}

export function isTouchmasterGame(raw) {
  return TOUCHMASTER_GAME.test(firstMameGame(raw));
}

export function isArcadeId(value) {
  return value === ARCADE_TOUCHMASTER || value === ARCADE_GOLDENTEE;
}

export function isArcadeEnabled(settings, game = cabinetArcadeId()) {
  if (game !== cabinetArcadeId()) return false;
  if (game === ARCADE_TOUCHMASTER) return settings?.touchmasterEnabled !== false;
  return settings?.goldenteeEnabled !== false;
}

export function arcadeArgsFor(settings, game = cabinetArcadeId()) {
  if (game === ARCADE_TOUCHMASTER) {
    return settings?.touchmasterArgs || DEFAULT_TOUCHMASTER_ARGS;
  }
  return settings?.goldenteeArgs || DEFAULT_GOLDENTEE_ARGS;
}

export function enabledArcadeGames(settings) {
  const id = cabinetArcadeId();
  return isArcadeEnabled(settings, id) ? [id] : [];
}

export function migrateLegacyMameArgs(parsed = {}) {
  const legacy = typeof parsed.mameArgs === 'string' ? parsed.mameArgs : '';
  const goldenteeArgs = typeof parsed.goldenteeArgs === 'string' && parsed.goldenteeArgs.trim()
    ? parsed.goldenteeArgs
    : (isGoldenTeeGame(legacy) ? firstMameGame(legacy) || DEFAULT_GOLDENTEE_ARGS : DEFAULT_GOLDENTEE_ARGS);
  const touchmasterArgs = typeof parsed.touchmasterArgs === 'string' && parsed.touchmasterArgs.trim()
    ? parsed.touchmasterArgs
    : (isTouchmasterGame(legacy) ? firstMameGame(legacy) || DEFAULT_TOUCHMASTER_ARGS : DEFAULT_TOUCHMASTER_ARGS);

  return { goldenteeArgs, touchmasterArgs };
}
