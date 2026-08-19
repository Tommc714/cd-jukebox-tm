import Clock from './Clock';

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--';
  return formatTime(seconds);
}

export { formatTime, formatDuration };

export default function CommandBar({
  isPlaying,
  isFullscreen,
  endlessRandom = false,
  onPlayPause,
  onSkip,
  onRandom,
  onClear,
  onOpenSettings,
  onOpenEqualizer,
  onToggleFullscreen,
  onExit,
}) {
  return (
    <header className="command-bar">
      <div className="command-bar__brand">
        <Clock />
        <div className="command-bar__logo">★ CD JUKEBOX ★</div>
      </div>
      <div className="command-bar__controls">
        <button type="button" className="juke-btn juke-btn--red juke-btn--large" onClick={onPlayPause}>
          {isPlaying ? '❚❚ PAUSE' : '▶ PLAY'}
        </button>
        <button type="button" className="juke-btn juke-btn--cream" onClick={onSkip}>
          SKIP ▶▶
        </button>
        <button
          type="button"
          className={`juke-btn juke-btn--teal ${endlessRandom ? 'juke-btn--on' : ''}`}
          onClick={onRandom}
          aria-pressed={endlessRandom}
          title={endlessRandom ? 'Stop endless random' : 'Play random songs continuously'}
        >
          {endlessRandom ? '🎲 ENDLESS ON' : '🎲 ENDLESS'}
        </button>
        <button type="button" className="juke-btn juke-btn--outline" onClick={onClear}>
          ✕ CLEAR QUEUE
        </button>
        <button
          type="button"
          className="juke-btn juke-btn--teal juke-btn--large"
          onClick={onOpenEqualizer}
          title="Open equalizer"
        >
          EQ
        </button>
      </div>
      <div className="command-bar__meta">
        {isFullscreen && (
          <button
            type="button"
            className="juke-btn juke-btn--small juke-btn--outline"
            onClick={onToggleFullscreen}
            title="Leave fullscreen"
          >
            ⛶ WINDOW
          </button>
        )}
        <button type="button" className="juke-btn juke-btn--small juke-btn--outline" onClick={onOpenSettings}>
          ⚙ SETTINGS
        </button>
        <button type="button" className="juke-btn juke-btn--small juke-btn--exit" onClick={onExit}>
          ✕ EXIT
        </button>
      </div>
    </header>
  );
}
