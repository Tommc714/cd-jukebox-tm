export const EQ_GAIN_MIN = -12;
export const EQ_GAIN_MAX = 12;
export const EQ_BAND_COUNT = 7;

export const EQ_BANDS = [
  { id: '60', label: '60', freq: 60, type: 'lowshelf', q: 0.7 },
  { id: '150', label: '150', freq: 150, type: 'peaking', q: 1.0 },
  { id: '400', label: '400', freq: 400, type: 'peaking', q: 1.0 },
  { id: '1k', label: '1K', freq: 1000, type: 'peaking', q: 1.0 },
  { id: '2k', label: '2.4K', freq: 2400, type: 'peaking', q: 1.0 },
  { id: '6k', label: '6K', freq: 6000, type: 'peaking', q: 1.0 },
  { id: '15k', label: '15K', freq: 15000, type: 'highshelf', q: 0.7 },
];

export const EQ_PRESETS = {
  flat: {
    label: 'Flat',
    preamp: 0,
    bands: [0, 0, 0, 0, 0, 0, 0],
  },
  bass: {
    label: 'Bass',
    preamp: 0,
    bands: [8, 5, 2, 0, -1, 0, 0],
  },
  voice: {
    label: 'Voice',
    preamp: 0,
    bands: [-3, -1, 2, 5, 4, 1, 0],
  },
  rock: {
    label: 'Rock',
    preamp: 0,
    bands: [5, 3, -1, 1, 2, 3, 4],
  },
  bright: {
    label: 'Bright',
    preamp: 0,
    bands: [0, 0, 0, 1, 3, 6, 7],
  },
  night: {
    label: 'Night',
    preamp: -2,
    bands: [2, 1, 0, -1, -2, -4, -6],
  },
};

export const DEFAULT_EQUALIZER = {
  preset: 'flat',
  preamp: 0,
  bands: EQ_PRESETS.flat.bands.slice(),
};

function clampGain(value) {
  const next = Number(value);
  if (!Number.isFinite(next)) return 0;
  return Math.min(EQ_GAIN_MAX, Math.max(EQ_GAIN_MIN, Math.round(next)));
}

export function matchPreset({ preamp, bands }) {
  return Object.keys(EQ_PRESETS).find((id) => {
    const preset = EQ_PRESETS[id];
    return preset.preamp === preamp && preset.bands.every((gain, index) => gain === bands[index]);
  }) ?? 'custom';
}

export function normalizeEqualizer(value) {
  const bands = Array.isArray(value?.bands) ? value.bands.slice(0, EQ_BAND_COUNT).map(clampGain) : [];
  while (bands.length < EQ_BAND_COUNT) bands.push(0);

  const preamp = clampGain(value?.preamp);

  return {
    preamp,
    bands,
    preset: matchPreset({ preamp, bands }),
  };
}

export function equalizerFromPreset(presetId) {
  const preset = EQ_PRESETS[presetId] ?? EQ_PRESETS.flat;
  return {
    preset: EQ_PRESETS[presetId] ? presetId : 'flat',
    preamp: preset.preamp,
    bands: preset.bands.slice(),
  };
}

export function dbToLinear(db) {
  return 10 ** (db / 20);
}
