import { useRef } from 'react';
import {
  EQ_BANDS,
  EQ_GAIN_MAX,
  EQ_GAIN_MIN,
  EQ_PRESETS,
  equalizerFromPreset,
  matchPreset,
  normalizeEqualizer,
} from '../constants/equalizer.js';

function VerticalFader({ label, value, onChange, accent = false }) {
  const trackRef = useRef(null);
  const span = EQ_GAIN_MAX - EQ_GAIN_MIN;
  const ratio = (value - EQ_GAIN_MIN) / span;

  const setFromClientY = (clientY) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const nextRatio = 1 - (clientY - rect.top) / rect.height;
    const raw = EQ_GAIN_MIN + nextRatio * span;
    const next = Math.round(Math.min(EQ_GAIN_MAX, Math.max(EQ_GAIN_MIN, raw)));
    if (next !== value) onChange(next);
  };

  const handlePointerDown = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setFromClientY(event.clientY);
  };

  const handlePointerMove = (event) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    setFromClientY(event.clientY);
  };

  return (
    <div className={`eq-fader ${accent ? 'eq-fader--accent' : ''}`}>
      <button
        type="button"
        className="eq-fader__nudge"
        onClick={() => onChange(Math.min(EQ_GAIN_MAX, value + 1))}
        aria-label={`Increase ${label}`}
      >
        +
      </button>
      <div
        ref={trackRef}
        className="eq-fader__track"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        role="slider"
        aria-label={label}
        aria-valuemin={EQ_GAIN_MIN}
        aria-valuemax={EQ_GAIN_MAX}
        aria-valuenow={value}
        tabIndex={0}
      >
        <span className="eq-fader__zero" />
        <span className="eq-fader__fill" style={{ height: `${ratio * 100}%` }} />
        <span className="eq-fader__thumb" style={{ bottom: `${ratio * 100}%` }} />
      </div>
      <button
        type="button"
        className="eq-fader__nudge"
        onClick={() => onChange(Math.max(EQ_GAIN_MIN, value - 1))}
        aria-label={`Decrease ${label}`}
      >
        −
      </button>
      <span className="eq-fader__value">{value > 0 ? `+${value}` : value}</span>
      <span className="eq-fader__label">{label}</span>
    </div>
  );
}

export default function EqualizerPanel({ equalizer, onChange, onClose }) {
  const eq = normalizeEqualizer(equalizer);
  const activePreset = matchPreset(eq);

  const update = (patch) => {
    const next = normalizeEqualizer({ ...eq, ...patch });
    next.preset = matchPreset(next);
    onChange(next);
  };

  return (
    <div
      className="settings-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="eq-panel panel" onClick={(event) => event.stopPropagation()}>
        <div className="settings-panel__header">
          <h2 className="panel__title">Equalizer</h2>
          <button type="button" className="settings-panel__close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="eq-presets">
          {Object.entries(EQ_PRESETS).map(([id, preset]) => (
            <button
              key={id}
              type="button"
              className={`settings-choice ${activePreset === id ? 'settings-choice--on' : ''}`}
              onClick={() => onChange(equalizerFromPreset(id))}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="eq-board">
          <VerticalFader
            label="Pre"
            value={eq.preamp}
            accent
            onChange={(preamp) => update({ preamp })}
          />
          {EQ_BANDS.map((band, index) => (
            <VerticalFader
              key={band.id}
              label={band.label}
              value={eq.bands[index]}
              onChange={(gain) => {
                const bands = eq.bands.slice();
                bands[index] = gain;
                update({ bands });
              }}
            />
          ))}
        </div>

        <p className="settings-hint">
          Drag a fader or tap + / −. Changes apply while music is playing. Flat is the factory mix.
        </p>

        <div className="settings-panel__footer">
          <button
            type="button"
            className="juke-btn juke-btn--outline"
            onClick={() => onChange(equalizerFromPreset('flat'))}
          >
            Reset
          </button>
          <button type="button" className="juke-btn juke-btn--red" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
