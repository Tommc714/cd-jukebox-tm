import { useEffect, useRef, useState } from 'react';
import {
  QUEUE_EXIT_ANIMATION_MS,
  QUEUE_EXIT_ANIMATIONS,
  pickRandomExitAnimation,
} from '../constants/queueExitAnimations.js';

const ANIMATION_CHOICES = [
  { value: 'none', label: 'None', emoji: '⏹' },
  { value: 'random', label: 'Random', emoji: '🎲' },
  ...QUEUE_EXIT_ANIMATIONS,
];

const CORNER_CHOICES = [
  { value: 'top-left', label: 'Top left' },
  { value: 'top-right', label: 'Top right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'bottom-right', label: 'Bottom right' },
];

function ChoiceGrid({ value, options, onChange, className = '' }) {
  return (
    <div className={`settings-choices ${className}`.trim()}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`settings-choice ${value === option.value ? 'settings-choice--on' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.emoji ? <span aria-hidden="true">{option.emoji}</span> : null}
          {option.label}
        </button>
      ))}
    </div>
  );
}

function AnimationPreview({ animation }) {
  const [preview, setPreview] = useState(null);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    if (!animation || animation === 'none') {
      setPreview(null);
      return undefined;
    }

    const next = animation === 'random' ? pickRandomExitAnimation() : animation;
    setPreview(next);
    setRunId((id) => id + 1);

    const timer = window.setTimeout(() => {
      setPreview(null);
    }, QUEUE_EXIT_ANIMATION_MS);

    return () => window.clearTimeout(timer);
  }, [animation]);

  if (!preview) {
    return (
      <p className="settings-hint">
        Tap an animation to preview it here. It also plays in the queue when a song finishes or you
        tap NEXT.
      </p>
    );
  }

  return (
    <div className="settings-anim-preview" aria-hidden="true">
      <div
        key={`${preview}-${runId}`}
        className={`queue__item settings-anim-preview__item queue__item--exiting-${preview}`}
      >
        {preview === 'confetti' && (
          <div className="queue__confetti">
            {['#ff6b9d', '#4cc9f0', '#f5e6c8', '#2a9d8f', '#ffd166', '#c41e3a'].map(
              (color, pieceIndex) => (
                <span
                  key={color}
                  className={`queue__confetti-piece queue__confetti-piece--${pieceIndex + 1}`}
                  style={{ backgroundColor: `var(--confetti-${pieceIndex + 1})` }}
                />
              ),
            )}
          </div>
        )}
        <span className="queue__info">
          <span className="queue__title">Preview</span>
          <span className="queue__meta">Finished song exit</span>
        </span>
      </div>
    </div>
  );
}

export default function SettingsPanel({
  settings,
  displays = [],
  swapState = {},
  onChange,
  onPickFolder,
  onPickMamePath,
  onLaunchMame,
  onRestoreTaskbar,
  onClose,
}) {
  const mamePathRef = useRef(settings.mamePath ?? '');
  const goldenteeArgsRef = useRef(settings.goldenteeArgs ?? 'gtfore06');
  const touchmasterArgsRef = useRef(settings.touchmasterArgs ?? 'tm8k');
  const [preview, setPreview] = useState({ value: null, id: 0 });
  const selectedAnimation = settings.queueExitAnimation ?? 'none';
  const isTouchmaster = settings.edition === 'touchmaster';
  const arcadeName = isTouchmaster ? 'Touchmaster' : 'Golden Tee';
  const arcadeMark = isTouchmaster ? 'GAME' : 'TEE';

  useEffect(() => {
    mamePathRef.current = settings.mamePath ?? '';
    goldenteeArgsRef.current = settings.goldenteeArgs ?? 'gtfore06';
    touchmasterArgsRef.current = settings.touchmasterArgs ?? 'tm8k';
  }, [settings.mamePath, settings.goldenteeArgs, settings.touchmasterArgs]);

  const flushMameFields = () => {
    const patch = {};
    if (mamePathRef.current !== (settings.mamePath ?? '')) {
      patch.mamePath = mamePathRef.current;
    }
    if (goldenteeArgsRef.current !== (settings.goldenteeArgs ?? 'gtfore06')) {
      patch.goldenteeArgs = goldenteeArgsRef.current;
    }
    if (touchmasterArgsRef.current !== (settings.touchmasterArgs ?? 'tm8k')) {
      patch.touchmasterArgs = touchmasterArgsRef.current;
    }
    if (Object.keys(patch).length) onChange(patch);
  };

  const handleClose = () => {
    flushMameFields();
    onClose();
  };

  const pickAnimation = (value) => {
    if (value !== selectedAnimation) {
      onChange({ queueExitAnimation: value });
    }
    setPreview((current) => ({ value, id: current.id + 1 }));
  };

  return (
    <div
      className="settings-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div className="settings-panel panel" onClick={(e) => e.stopPropagation()}>
        <div className="settings-panel__header">
          <h2 className="panel__title">Settings</h2>
          <button type="button" className="settings-panel__close" onClick={handleClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="settings-panel__body">
          <section className="settings-group">
            <h3 className="settings-group__title">Music Library</h3>
            <label className="settings-field">
              <span className="settings-field__label">Folder location</span>
              <div className="settings-field__row">
                <input
                  type="text"
                  className="settings-field__input"
                  value={settings.musicPath}
                  readOnly
                />
                <button type="button" className="juke-btn juke-btn--small juke-btn--teal" onClick={onPickFolder}>
                  Browse…
                </button>
              </div>
            </label>
          </section>

          <section className="settings-group">
            <h3 className="settings-group__title">Playback</h3>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={settings.confirmClearQueue}
                onChange={(e) => onChange({ confirmClearQueue: e.target.checked })}
              />
              <span>Confirm before clearing queue</span>
            </label>
            <label className="settings-field">
              <span className="settings-field__label">Volume ({settings.volume}%)</span>
              <input
                type="range"
                min="0"
                max="100"
                value={settings.volume}
                onChange={(e) => onChange({ volume: Number(e.target.value) })}
                className="settings-field__range"
              />
            </label>
            <div className="settings-field">
              <span className="settings-field__label">Finished song exit animation</span>
              <ChoiceGrid
                value={selectedAnimation}
                options={ANIMATION_CHOICES}
                onChange={pickAnimation}
              />
              <AnimationPreview key={preview.id} animation={preview.value} />
            </div>
          </section>

          <section className="settings-group">
            <h3 className="settings-group__title">Display</h3>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={settings.fetchAlbumArt}
                onChange={(e) => onChange({ fetchAlbumArt: e.target.checked })}
              />
              <span>Automatically fetch album art from the web</span>
            </label>
            <p className="settings-hint">
              Also checks each album folder for cover.jpg, folder.jpg, or album.jpg first.
            </p>
            <div className="settings-field">
              <span className="settings-field__label">Cabinet / touch screen</span>
              <ChoiceGrid
                className="settings-choices--stack"
                value={settings.cabinetDisplayId ?? 'auto'}
                options={[
                  { value: 'auto', label: 'Auto — external touch screen (Screen 2)' },
                  ...(displays ?? []).map((display) => ({
                    value: display.id,
                    label: display.label,
                  })),
                ]}
                onChange={(cabinetDisplayId) => onChange({ cabinetDisplayId })}
              />
            </div>
            <p className="settings-hint">
              The jukebox, MAME, and the corner swap button all use this display. Auto picks the
              non-laptop screen when two monitors are connected.
            </p>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={settings.fullscreenOnStart}
                onChange={(e) => onChange({ fullscreenOnStart: e.target.checked })}
              />
              <span>Fill the cabinet screen</span>
            </label>
            <p className="settings-hint">
              With arcade swap off, this uses Windows exclusive fullscreen. With swap on, the
              jukebox stays a borderless window so the TEE button can sit on top of Golden Tee.
            </p>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={settings.hideWindowsTaskbar}
                onChange={(e) => onChange({ hideWindowsTaskbar: e.target.checked })}
              />
              <span>Hide Windows taskbar in kiosk mode</span>
            </label>
            <div className="settings-field__row">
              <button
                type="button"
                className="juke-btn juke-btn--small juke-btn--outline"
                onClick={onRestoreTaskbar}
              >
                Show taskbar now
              </button>
            </div>
            <p className="settings-hint">
              Turn off kiosk taskbar hiding on this PC while developing. Use &quot;Show taskbar now&quot;
              if the taskbar disappeared after a crash. Exiting the app also restores it.
            </p>
          </section>

          <section className="settings-group">
            <h3 className="settings-group__title">Arcade / MAME</h3>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={settings.switcherEnabled !== false}
                onChange={(e) => onChange({ switcherEnabled: e.target.checked })}
              />
              <span>Show {arcadeMark} / JUKE button</span>
            </label>
            <label className="settings-field">
              <span className="settings-field__label">MAME executable</span>
              <div className="settings-field__row">
                <input
                  type="text"
                  className="settings-field__input"
                  defaultValue={settings.mamePath ?? ''}
                  key={settings.mamePath ?? ''}
                  onChange={(e) => {
                    mamePathRef.current = e.target.value;
                  }}
                  onBlur={(e) => {
                    if (e.target.value !== (settings.mamePath ?? '')) {
                      onChange({ mamePath: e.target.value });
                    }
                  }}
                />
                <button type="button" className="juke-btn juke-btn--small juke-btn--teal" onClick={onPickMamePath}>
                  Browse…
                </button>
              </div>
            </label>

            <h3 className="settings-group__title">{arcadeName}</h3>
            {isTouchmaster ? (
              <>
                <label className="settings-toggle">
                  <input
                    type="checkbox"
                    checked={settings.touchmasterEnabled !== false}
                    onChange={(e) => onChange({ touchmasterEnabled: e.target.checked })}
                  />
                  <span>Enable Touchmaster button</span>
                </label>
                <label className="settings-field">
                  <span className="settings-field__label">Touchmaster arguments</span>
                  <input
                    type="text"
                    className="settings-field__input"
                    defaultValue={settings.touchmasterArgs ?? 'tm8k'}
                    key={settings.touchmasterArgs ?? 'tm8k'}
                    onChange={(e) => {
                      touchmasterArgsRef.current = e.target.value;
                    }}
                    onBlur={(e) => {
                      if (e.target.value !== (settings.touchmasterArgs ?? 'tm8k')) {
                        onChange({ touchmasterArgs: e.target.value });
                      }
                    }}
                  />
                </label>
                <p className="settings-hint">
                  Default <code>tm8k</code> for Touchmaster 8000. The screen stays a normal
                  touchscreen. Music keeps playing while the game is on screen.
                </p>
                <div className="settings-field__row">
                  <button
                    type="button"
                    className="juke-btn juke-btn--small juke-btn--cream"
                    onClick={() => onLaunchMame('touchmaster')}
                    disabled={swapState.launching}
                  >
                    {swapState.launching && swapState.runningGame === 'touchmaster'
                      ? 'Starting…'
                      : 'Start Touchmaster'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="settings-toggle">
                  <input
                    type="checkbox"
                    checked={settings.goldenteeEnabled !== false}
                    onChange={(e) => onChange({ goldenteeEnabled: e.target.checked })}
                  />
                  <span>Enable Golden Tee button</span>
                </label>
                <label className="settings-field">
                  <span className="settings-field__label">Golden Tee arguments</span>
                  <input
                    type="text"
                    className="settings-field__input"
                    defaultValue={settings.goldenteeArgs ?? 'gtfore06'}
                    key={settings.goldenteeArgs ?? 'gtfore06'}
                    onChange={(e) => {
                      goldenteeArgsRef.current = e.target.value;
                    }}
                    onBlur={(e) => {
                      if (e.target.value !== (settings.goldenteeArgs ?? 'gtfore06')) {
                        onChange({ goldenteeArgs: e.target.value });
                      }
                    }}
                  />
                </label>
                <p className="settings-hint">
                  Default <code>gtfore06</code> for Golden Tee Fore! 2006 Complete. Swipe anywhere like a
                  trackball. Taps do nothing. Music keeps playing while the game is on screen.
                </p>
                <label className="settings-field">
                  <span className="settings-field__label">
                    Trackball swipe speed ({settings.trackballSensitivity ?? 120}%)
                  </span>
                  <input
                    type="range"
                    min="40"
                    max="250"
                    value={settings.trackballSensitivity ?? 120}
                    onChange={(e) => onChange({ trackballSensitivity: Number(e.target.value) })}
                    className="settings-field__range"
                  />
                </label>
                <label className="settings-toggle">
                  <input
                    type="checkbox"
                    checked={settings.trackballInvertY !== false}
                    onChange={(e) => onChange({ trackballInvertY: e.target.checked })}
                  />
                  <span>Invert up / down swipe</span>
                </label>
                <div className="settings-field__row">
                  <button
                    type="button"
                    className="juke-btn juke-btn--small juke-btn--cream"
                    onClick={() => onLaunchMame('goldentee')}
                    disabled={swapState.launching}
                  >
                    {swapState.launching && swapState.runningGame === 'goldentee'
                      ? 'Starting…'
                      : 'Start Golden Tee'}
                  </button>
                </div>
              </>
            )}

            <div className="settings-field">
              <span className="settings-field__label">Swap button corner</span>
              <ChoiceGrid
                className="settings-choices--corners"
                value={settings.switcherCorner ?? 'bottom-right'}
                options={CORNER_CHOICES}
                onChange={(switcherCorner) => onChange({ switcherCorner })}
              />
            </div>
            <label className="settings-field">
              <span className="settings-field__label">Swap button size ({settings.switcherSize ?? 104}px)</span>
              <input
                type="range"
                min="56"
                max="160"
                value={settings.switcherSize ?? 104}
                onChange={(e) => onChange({ switcherSize: Number(e.target.value) })}
                className="settings-field__range"
              />
            </label>
            {swapState.launching && (
              <p className="settings-hint settings-hint--status">
                Launching mame.exe…
              </p>
            )}
            {!swapState.launching && swapState.running && !swapState.hasWindow && (
              <p className="settings-hint settings-hint--status">
                MAME is running. Use the {arcadeMark} button in the corner to bring {arcadeName} on
                screen.
              </p>
            )}
            {!swapState.launching && swapState.running && swapState.hasWindow && swapState.activeApp === 'jukebox' && (
              <p className="settings-hint settings-hint--ok">
                {arcadeName} is ready in the background. Tap {arcadeMark} to play.
                Music keeps playing while the game is on screen.
              </p>
            )}
            {!swapState.launching && swapState.activeApp === 'mame' && (
              <p className="settings-hint settings-hint--status">
                {arcadeName} is on screen. Tap JUKE to return to the jukebox.
              </p>
            )}
            {swapState.error && (
              <p className="settings-hint settings-hint--error">{swapState.error}</p>
            )}
          </section>

          <section className="settings-group">
            <h3 className="settings-group__title">Install on another PC</h3>
            <p className="settings-hint">
              Run <code>npm run dist</code> in the project folder to build both Windows installers
              in the <code>release</code> folder: <code>CD Jukebox Setup 2.1.2.exe</code> (Touchmaster)
              and <code>CD Jukebox Setup 3.1.0.exe</code> (Golden Tee). Copy the matching installer
              to that cabinet — no Node.js required on the target machine.
            </p>
          </section>
        </div>

        <div className="settings-panel__footer">
          <span className="settings-version">CD Jukebox {settings.editionLabel || '3.1'}</span>
          <button type="button" className="juke-btn juke-btn--red" onClick={handleClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
