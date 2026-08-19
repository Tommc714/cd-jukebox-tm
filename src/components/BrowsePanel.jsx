import AlbumArt from './AlbumArt';
import ArtistArt from './ArtistArt';

function AlbumTile({ album, onAddAlbum, onViewSongs }) {
  return (
    <div className="browse__album-card">
      <AlbumArt
        artist={album.artist}
        album={album.name}
        albumPath={album.path}
        className="browse__tile-art album-art--square"
        fallbackIcon="💿"
      />
      <span className="browse__tile-label">{album.name}</span>
      <span className="browse__tile-sub">{album.tracks.length} tracks</span>
      <div className="browse__album-actions">
        <button
          type="button"
          className="juke-btn juke-btn--small juke-btn--red browse__album-btn"
          onClick={() => onAddAlbum(album)}
        >
          + ADD ALBUM
        </button>
        <button
          type="button"
          className="juke-btn juke-btn--small juke-btn--teal browse__album-btn"
          onClick={() => onViewSongs(album)}
        >
          🎵 SONGS
        </button>
      </div>
    </div>
  );
}

function FavoritesBar({ album, active, onAddAll, onViewSongs }) {
  const count = album?.tracks.length ?? 0;

  return (
    <div className={`browse__favorites ${active ? 'browse__favorites--active' : ''}`}>
      <div className="browse__favorites-art" aria-hidden="true">★</div>
      <div className="browse__favorites-copy">
        <span className="browse__favorites-title">Favorites</span>
        <span className="browse__favorites-count">{count} tracks</span>
      </div>
      <div className="browse__favorites-actions">
        <button
          type="button"
          className="juke-btn juke-btn--small juke-btn--red browse__favorites-btn"
          onClick={() => onAddAll(album)}
        >
          + ADD ALL
        </button>
        <button
          type="button"
          className="juke-btn juke-btn--small juke-btn--teal browse__favorites-btn"
          onClick={() => onViewSongs(album)}
        >
          🎵 SONGS
        </button>
      </div>
    </div>
  );
}

export default function BrowsePanel({
  artists,
  view,
  selectedArtist,
  selectedAlbum,
  favoritesAlbum,
  favoriteTrackIds = [],
  onViewChange,
  onSelectArtist,
  onBack,
  onAddAlbum,
  onViewAlbumSongs,
  onSelectSong,
  onToggleFavorite,
}) {
  const isFavoritesView = Boolean(selectedAlbum?.isFavorites);
  const activeAlbum = isFavoritesView ? favoritesAlbum : selectedAlbum;
  const songsAlbums = activeAlbum
    ? [activeAlbum]
    : selectedArtist?.albums ?? [];
  const favoriteIds = new Set(favoriteTrackIds);
  const canOpenSongs = Boolean(selectedArtist || isFavoritesView);

  const backLabel =
    view === 'songs' && activeAlbum && !isFavoritesView && selectedArtist
      ? '← Back to Albums'
      : '← Back to Musicians';

  const handleSongsTab = () => {
    onViewChange('songs');
  };

  return (
    <section className="browse panel">
      <div className="browse__header">
        <h2 className="panel__title">Browse</h2>
        <FavoritesBar
          album={favoritesAlbum}
          active={isFavoritesView}
          onAddAll={onAddAlbum}
          onViewSongs={onViewAlbumSongs}
        />
        <div className="browse__tabs">
          <button
            type="button"
            className={`browse__tab ${view === 'artists' ? 'browse__tab--active' : ''}`}
            onClick={() => onViewChange('artists')}
          >
            Musicians
          </button>
          <button
            type="button"
            className={`browse__tab ${view === 'albums' ? 'browse__tab--active' : ''}`}
            onClick={() => onViewChange('albums')}
            disabled={!selectedArtist}
          >
            Albums
          </button>
          <button
            type="button"
            className={`browse__tab ${view === 'songs' ? 'browse__tab--active' : ''}`}
            onClick={handleSongsTab}
            disabled={!canOpenSongs}
          >
            Songs
          </button>
        </div>
      </div>

      {view === 'songs' && activeAlbum && (
        <p className="browse__context">{activeAlbum.name}</p>
      )}

      {view !== 'artists' && (selectedArtist || isFavoritesView) && (
        <button type="button" className="browse__back juke-btn juke-btn--small juke-btn--outline" onClick={onBack}>
          {backLabel}
        </button>
      )}

      <div className="browse__grid">
        {view === 'artists' &&
          artists.map((artist) => (
            <button
              key={artist.id}
              type="button"
              className="browse__tile browse__tile--artist"
              onClick={() => onSelectArtist(artist)}
            >
              <ArtistArt artist={artist} className="browse__tile-art" fallbackIcon="♪" />
              <span className="browse__tile-label">{artist.name}</span>
              <span className="browse__tile-sub">{artist.albums.length} albums</span>
            </button>
          ))}

        {view === 'albums' &&
          selectedArtist?.albums.map((album) => (
            <AlbumTile
              key={album.id}
              album={album}
              onAddAlbum={onAddAlbum}
              onViewSongs={onViewAlbumSongs}
            />
          ))}

        {view === 'songs' &&
          (songsAlbums.every((album) => album.tracks.length === 0) ? (
            <p className="browse__empty">
              {isFavoritesView
                ? 'Star songs to add them to Favorites.'
                : 'No songs in this folder.'}
            </p>
          ) : (
            songsAlbums.flatMap((album) =>
              album.tracks.map((track) => {
                const isFavorite = favoriteIds.has(track.id);
                return (
                  <div key={track.id} className="browse__tile browse__tile--song">
                    <button
                      type="button"
                      className="browse__song-main"
                      onClick={() => onSelectSong(track)}
                    >
                      <AlbumArt
                        artist={track.artist}
                        album={track.album}
                        albumPath={album.path || track.albumPath}
                        className="browse__tile-art browse__tile-art--small album-art--square"
                        fallbackIcon="🎵"
                      />
                      <span className="browse__tile-label">{track.title}</span>
                      <span className="browse__tile-sub">
                        {isFavoritesView ? `${track.artist} · ${track.album}` : album.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`browse__star ${isFavorite ? 'browse__star--on' : ''}`}
                      onClick={() => onToggleFavorite(track)}
                      aria-label={
                        isFavorite
                          ? `Remove ${track.title} from favorites`
                          : `Add ${track.title} to favorites`
                      }
                      aria-pressed={isFavorite}
                    >
                      ★
                    </button>
                  </div>
                );
              }),
            )
          ))}
      </div>
    </section>
  );
}
