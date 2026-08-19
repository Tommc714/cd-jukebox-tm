import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CommandBar from './components/CommandBar';
import NowPlaying from './components/NowPlaying';
import BrowsePanel from './components/BrowsePanel';
import QueuePanel from './components/QueuePanel';
import SettingsPanel from './components/SettingsPanel';
import EqualizerPanel from './components/EqualizerPanel';
import { DEFAULT_EQUALIZER, normalizeEqualizer } from './constants/equalizer.js';
import { normalizeQueueExitAnimation } from './constants/queueExitAnimations.js';
import { usePlayer } from './hooks/usePlayer';

const DEFAULT_SETTINGS = {
  musicPath: '',
  fetchAlbumArt: true,
  fullscreenOnStart: true,
  confirmClearQueue: true,
  volume: 80,
  queueExitAnimation: 'none',
  equalizer: DEFAULT_EQUALIZER,
  favoriteTrackIds: [],
};

const FAVORITES_ALBUM_ID = 'favorites';

export default function App() {
  const [library, setLibrary] = useState({ artists: [], allTracks: [], musicRoot: '' });
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('artists');
  const [selectedArtist, setSelectedArtist] = useState(null);
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showEqualizer, setShowEqualizer] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [displays, setDisplays] = useState([]);
  const [swapState, setSwapState] = useState({
    enabled: false,
    activeApp: 'jukebox',
    running: false,
    launching: false,
    error: null,
  });

  const player = usePlayer(
    library.allTracks,
    settings.volume,
    normalizeQueueExitAnimation(settings.queueExitAnimation),
    settings.equalizer,
  );

  const equalizerRef = useRef(settings.equalizer);
  const eqSaveTimerRef = useRef(null);
  equalizerRef.current = settings.equalizer;

  const favoriteTrackIds = settings.favoriteTrackIds ?? [];

  const favoritesAlbum = useMemo(() => {
    const byId = new Map(library.allTracks.map((track) => [track.id, track]));
    const tracks = favoriteTrackIds.map((id) => byId.get(id)).filter(Boolean);
    return {
      id: FAVORITES_ALBUM_ID,
      name: 'Favorites',
      artist: 'Favorites',
      path: '',
      tracks,
      isFavorites: true,
    };
  }, [library.allTracks, favoriteTrackIds]);

  useEffect(() => {
    if (!window.jukebox) return undefined;
    window.jukebox.isFullscreen().then(setIsFullscreen);
    window.jukebox.getSwapState?.().then(setSwapState);
    const unsubscribe = window.jukebox.onSwapState?.(setSwapState);
    return typeof unsubscribe === 'function' ? unsubscribe : undefined;
  }, []);

  const loadLibrary = useCallback(async () => {
    if (!window.jukebox) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const loadedSettings = await window.jukebox.getSettings();
      setSettings(loadedSettings);
      const data = await window.jukebox.scanLibrary();
      setLibrary(data);
    } catch (err) {
      console.error('Failed to load music library', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    if (swapState.pauseMusicInArcade && swapState.activeApp === 'mame') {
      player.pauseForBackground();
      return;
    }
    if (swapState.activeApp === 'mame') return;
    player.resumeFromBackground();
  }, [swapState.activeApp, swapState.pauseMusicInArcade, player.pauseForBackground, player.resumeFromBackground]);

  const handleSettingsChange = async (partial) => {
    if (!window.jukebox) return;
    const updated = await window.jukebox.updateSettings(partial);
    setSettings(updated);
  };

  const handleEqualizerChange = (equalizer) => {
    const next = normalizeEqualizer(equalizer);
    equalizerRef.current = next;
    setSettings((current) => ({ ...current, equalizer: next }));
    if (!window.jukebox) return;
    window.clearTimeout(eqSaveTimerRef.current);
    eqSaveTimerRef.current = window.setTimeout(() => {
      window.jukebox.updateSettings({ equalizer: equalizerRef.current }).then(setSettings);
    }, 250);
  };

  const closeEqualizer = () => {
    window.clearTimeout(eqSaveTimerRef.current);
    if (window.jukebox) {
      window.jukebox.updateSettings({ equalizer: equalizerRef.current }).then(setSettings);
    }
    setShowEqualizer(false);
  };

  const handlePickFolder = async () => {
    if (!window.jukebox) return;
    const updated = await window.jukebox.pickMusicFolder();
    setSettings(updated);
    const data = await window.jukebox.scanLibrary();
    setLibrary(data);
    setSelectedArtist(null);
    setSelectedAlbum(null);
    setView('artists');
  };

  const handlePickMame = async () => {
    if (!window.jukebox?.pickMamePath) return;
    const updated = await window.jukebox.pickMamePath();
    setSettings(updated);
  };

  const handleLaunchMame = async (game) => {
    if (!window.jukebox?.launchMame) return;
    setSwapState((current) => ({ ...current, launching: true, error: null }));
    const state = await window.jukebox.launchMame(game);
    setSwapState(state);
  };

  const handleSelectArtist = (artist) => {
    setSelectedArtist(artist);
    setSelectedAlbum(null);
    setView('albums');
  };

  const handleAddAlbum = (album) => {
    if (album?.isFavorites) {
      const shuffled = [...album.tracks];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      player.addAlbum({ ...album, tracks: shuffled });
      return;
    }
    player.addAlbum(album);
  };

  const handleViewAlbumSongs = (album) => {
    setSelectedAlbum(album);
    if (album?.isFavorites) {
      setSelectedArtist(null);
    }
    setView('songs');
  };

  const handleToggleFavorite = (track) => {
    const ids = settings.favoriteTrackIds ?? [];
    const nextIds = ids.includes(track.id)
      ? ids.filter((id) => id !== track.id)
      : [...ids, track.id];
    handleSettingsChange({ favoriteTrackIds: nextIds });
  };

  const handleViewChange = (nextView) => {
    if (nextView === 'songs' || nextView === 'albums') {
      if (nextView === 'songs' && view !== 'songs') {
        setSelectedAlbum(null);
      }
      if (nextView === 'albums') {
        setSelectedAlbum(null);
      }
    }
    if (nextView === 'artists') {
      setSelectedArtist(null);
      setSelectedAlbum(null);
    }
    setView(nextView);
  };

  const handleSelectSong = (track) => {
    player.addSong(track);
  };

  const handleClearQueue = () => {
    if (settings.confirmClearQueue) {
      if (!window.confirm('Clear the entire queue?')) return;
    }
    player.clearQueue();
  };

  const handleBack = () => {
    if (view === 'songs' && selectedAlbum) {
      if (selectedAlbum.isFavorites || !selectedArtist) {
        setSelectedAlbum(null);
        setSelectedArtist(null);
        setView('artists');
        return;
      }
      setSelectedAlbum(null);
      setView('albums');
      return;
    }
    setSelectedArtist(null);
    setSelectedAlbum(null);
    setView('artists');
  };

  const handleToggleFullscreen = async () => {
    if (!window.jukebox) return;
    const next = await window.jukebox.setFullscreen(false);
    setIsFullscreen(next);
    if (!next) {
      await window.jukebox.restoreTaskbar?.();
    }
  };

  const handleRestoreTaskbar = async () => {
    if (!window.jukebox?.restoreTaskbar) return;
    await window.jukebox.restoreTaskbar();
  };

  const handleExit = () => {
    if (!window.confirm('Exit CD Jukebox?')) return;
    window.jukebox?.quitApp();
  };

  return (
    <div className="jukebox">
      <audio ref={player.audioRef} preload="auto" />

      <CommandBar
        isPlaying={player.isPlaying}
        isFullscreen={isFullscreen}
        endlessRandom={player.endlessRandom}
        onPlayPause={player.playPause}
        onSkip={player.skipSong}
        onRandom={player.playRandom}
        onClear={handleClearQueue}
        onOpenSettings={() => setShowSettings(true)}
        onOpenEqualizer={() => setShowEqualizer(true)}
        onToggleFullscreen={handleToggleFullscreen}
        onExit={handleExit}
      />

      <main className="jukebox__main">
        <aside className="jukebox__sidebar">
          <NowPlaying
            track={player.currentTrack}
            isPlaying={player.isPlaying}
            progress={player.progress}
            duration={player.duration}
          />
          <QueuePanel
            queue={player.queue}
            currentIndex={player.currentIndex}
            exitingIndex={player.exitingIndex}
            exitAnimation={player.exitAnimation}
            onRemove={player.removeFromQueue}
            onReorder={player.reorderQueue}
            onExitAnimationComplete={player.completeExitAnimation}
          />
        </aside>

        <BrowsePanel
          artists={library.artists}
          view={view}
          selectedArtist={selectedArtist}
          selectedAlbum={selectedAlbum}
          favoritesAlbum={favoritesAlbum}
          favoriteTrackIds={favoriteTrackIds}
          onViewChange={handleViewChange}
          onSelectArtist={handleSelectArtist}
          onBack={handleBack}
          onAddAlbum={handleAddAlbum}
          onViewAlbumSongs={handleViewAlbumSongs}
          onSelectSong={handleSelectSong}
          onToggleFavorite={handleToggleFavorite}
        />
      </main>

      {showEqualizer && (
        <EqualizerPanel
          equalizer={settings.equalizer}
          onChange={handleEqualizerChange}
          onClose={closeEqualizer}
        />
      )}

      {showSettings && (
        <SettingsPanel
          settings={settings}
          displays={displays}
          swapState={swapState}
          onChange={handleSettingsChange}
          onPickFolder={handlePickFolder}
          onPickMamePath={handlePickMame}
          onLaunchMame={handleLaunchMame}
          onRestoreTaskbar={handleRestoreTaskbar}
          onClose={() => setShowSettings(false)}
        />
      )}

      {loading && (
        <div className="loading-overlay">
          <div className="loading-overlay__card">
            <div className="loading-overlay__spinner" />
            <p>Loading your music library…</p>
          </div>
        </div>
      )}
    </div>
  );
}
