import { formatTime, formatDuration } from './CommandBar';
import AlbumArt from './AlbumArt';

function albumPathFromTrack(track) {
  if (!track?.filePath) return null;
  const parts = track.filePath.replace(/\\/g, '/').split('/');
  parts.pop();
  return parts.join('\\');
}

export default function NowPlaying({ track, isPlaying, progress, duration }) {
  const pct = duration > 0 ? (progress / duration) * 100 : 0;
  const albumPath = track ? (track.albumPath ?? albumPathFromTrack(track)) : null;

  return (
    <section className="now-playing panel">
      <h2 className="panel__title">Now Playing</h2>
      <div className={`now-playing__art-wrap ${isPlaying ? 'now-playing__art-wrap--spinning' : ''}`}>
        {track ? (
          <AlbumArt
            artist={track.artist}
            album={track.album}
            albumPath={albumPath}
            className="now-playing__art"
            fallbackIcon="45"
          />
        ) : (
          <div className="vinyl">
            <div className="vinyl__label">
              <span className="vinyl__text">45</span>
            </div>
          </div>
        )}
      </div>
      {track ? (
        <>
          <p className="now-playing__title">{track.title}</p>
          <p className="now-playing__artist">{track.artist}</p>
          <p className="now-playing__album">{track.album}</p>
          <div className="progress-bar-wrap">
            <div className="progress-bar-row">
              <span className="progress-bar__edge progress-bar__edge--start">0:00</span>
              <div className="progress-bar">
                <div className="progress-bar__track">
                  <div className="progress-bar__fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
              <span className="progress-bar__edge progress-bar__edge--end">{formatDuration(duration)}</span>
            </div>
            <p className="progress-bar__current">
              <span className="progress-bar__current-label">Elapsed</span>
              {formatTime(progress)}
            </p>
          </div>
        </>
      ) : (
        <p className="now-playing__empty">Select a song or album to start the party!</p>
      )}
    </section>
  );
}
