import { useCallback, useEffect, useRef, useState } from 'react';
import { pickRandomExitAnimation } from '../constants/queueExitAnimations.js';
import { useEqualizer } from './useEqualizer.js';

function pickRandomTrack(allTracks, excludeId) {
  if (!allTracks.length) return null;
  const pool = excludeId ? allTracks.filter((t) => t.id !== excludeId) : allTracks;
  const choices = pool.length ? pool : allTracks;
  return choices[Math.floor(Math.random() * choices.length)];
}

export function usePlayer(allTracks, volume = 80, queueExitAnimation = 'none', equalizer) {
  const audioRef = useRef(null);
  const stateRef = useRef({ queue: [], currentIndex: -1, currentSrc: '', progress: 0 });
  const queueExitAnimationRef = useRef(queueExitAnimation);
  const allTracksRef = useRef(allTracks);
  const endlessRandomRef = useRef(false);
  const exitingIndexRef = useRef(null);
  const playGenRef = useRef(0);
  const ignoreEndedRef = useRef(false);
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [exitingIndex, setExitingIndex] = useState(null);
  const [activeExitAnimation, setActiveExitAnimation] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentSrc, setCurrentSrc] = useState('');
  const [endlessRandom, setEndlessRandom] = useState(false);

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] : null;

  const syncStateRef = useCallback((patch) => {
    stateRef.current = { ...stateRef.current, ...patch };
  }, []);

  useEffect(() => {
    queueExitAnimationRef.current = queueExitAnimation;
  }, [queueExitAnimation]);

  useEffect(() => {
    allTracksRef.current = allTracks;
  }, [allTracks]);

  useEffect(() => {
    stateRef.current = { queue, currentIndex, currentSrc, progress };
  }, [queue, currentIndex, currentSrc, progress]);

  useEqualizer(audioRef, volume, equalizer);

  const pauseAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    ignoreEndedRef.current = true;
    audio.pause();
    audio.removeAttribute('src');
    window.setTimeout(() => {
      ignoreEndedRef.current = false;
    }, 0);
  }, []);

  const stopPlayback = useCallback(() => {
    playGenRef.current += 1;
    pauseAudio();
    setCurrentIndex(-1);
    setCurrentSrc('');
    setIsPlaying(false);
    setProgress(0);
    setDuration(0);
    syncStateRef({ currentIndex: -1, currentSrc: '', progress: 0 });
  }, [pauseAudio, syncStateRef]);

  const playTrackAt = useCallback(async (index, trackList) => {
    const list = trackList ?? stateRef.current.queue;
    const track = list[index];
    if (!track || !window.jukebox) return;

    const gen = playGenRef.current + 1;
    playGenRef.current = gen;

    pauseAudio();
    setIsPlaying(false);
    setProgress(0);
    setCurrentIndex(index);
    setCurrentSrc('');
    syncStateRef({ currentIndex: index, currentSrc: '', progress: 0 });

    const url = await window.jukebox.toFileUrl(track.filePath);
    if (gen !== playGenRef.current) return;
    const fileDuration = await window.jukebox.getTrackDuration(track.filePath);
    if (gen !== playGenRef.current) return;

    setCurrentSrc(url);
    setDuration(fileDuration > 0 ? fileDuration : 0);
    syncStateRef({ currentSrc: url });
  }, [pauseAudio, syncStateRef]);

  const applyRemoveAtIndex = useCallback((idx) => {
    const prev = stateRef.current.queue;
    if (idx < 0 || idx >= prev.length) return;

    const playingIndex = stateRef.current.currentIndex;
    let next = prev.filter((_, i) => i !== idx);

    if (idx === playingIndex) {
      if ((next.length === 0 || idx >= next.length) && endlessRandomRef.current) {
        const track = pickRandomTrack(allTracksRef.current, prev[idx]?.id);
        if (track) next = [...next, track];
      }

      setQueue(next);
      syncStateRef({ queue: next });

      if (next.length === 0 || idx >= next.length) {
        stopPlayback();
      } else {
        playTrackAt(idx, next);
      }
      return;
    }

    setQueue(next);
    syncStateRef({ queue: next });

    if (idx < playingIndex) {
      const nextIndex = playingIndex - 1;
      setCurrentIndex(nextIndex);
      syncStateRef({ currentIndex: nextIndex });
    }
  }, [playTrackAt, stopPlayback, syncStateRef]);

  const beginTrackExit = useCallback((idx) => {
    if (idx < 0 || exitingIndexRef.current !== null) return;
    if (idx >= stateRef.current.queue.length) return;

    const setting = queueExitAnimationRef.current;
    const isCurrent = idx === stateRef.current.currentIndex;

    if (setting === 'none') {
      applyRemoveAtIndex(idx);
      return;
    }

    exitingIndexRef.current = idx;
    if (isCurrent) {
      pauseAudio();
      setIsPlaying(false);
    }

    const animation = setting === 'random' ? pickRandomExitAnimation() : setting;
    setActiveExitAnimation(animation);
    setExitingIndex(idx);
  }, [applyRemoveAtIndex, pauseAudio]);

  const completeExitAnimation = useCallback(() => {
    const idx = exitingIndexRef.current;
    exitingIndexRef.current = null;
    setExitingIndex(null);
    setActiveExitAnimation(null);
    if (idx !== null) {
      applyRemoveAtIndex(idx);
    }
  }, [applyRemoveAtIndex]);

  const addTracks = useCallback((tracks) => {
    if (!tracks.length) return;
    const prev = stateRef.current.queue;
    const next = [...prev, ...tracks];
    setQueue(next);
    syncStateRef({ queue: next });
    if (stateRef.current.currentIndex === -1) {
      playTrackAt(prev.length, next);
    }
  }, [playTrackAt, syncStateRef]);

  const addSong = useCallback((track) => addTracks([track]), [addTracks]);

  const addAlbum = useCallback((album) => addTracks(album.tracks), [addTracks]);

  const playRandom = useCallback(() => {
    if (endlessRandomRef.current) {
      endlessRandomRef.current = false;
      setEndlessRandom(false);
      return;
    }

    if (!allTracksRef.current.length) return;

    endlessRandomRef.current = true;
    setEndlessRandom(true);

    const { queue: prev, currentIndex: idx } = stateRef.current;
    if (idx >= 0) return;

    if (prev.length > 0) {
      playTrackAt(0, prev);
      return;
    }

    const track = pickRandomTrack(allTracksRef.current);
    if (!track) return;

    const next = [track];
    setQueue(next);
    syncStateRef({ queue: next });
    playTrackAt(0, next);
  }, [playTrackAt, syncStateRef]);

  const playPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !stateRef.current.currentSrc) return;

    if (audio.paused) {
      audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, []);

  const wasPlayingBeforeBackgroundRef = useRef(false);

  const pauseForBackground = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !stateRef.current.currentSrc) {
      wasPlayingBeforeBackgroundRef.current = false;
      return;
    }
    wasPlayingBeforeBackgroundRef.current = !audio.paused;
    if (!audio.paused) {
      audio.pause();
    }
  }, []);

  const resumeFromBackground = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !stateRef.current.currentSrc || !wasPlayingBeforeBackgroundRef.current) {
      wasPlayingBeforeBackgroundRef.current = false;
      return;
    }
    wasPlayingBeforeBackgroundRef.current = false;
    audio.play().catch(() => setIsPlaying(false));
  }, []);

  const playNext = useCallback(() => {
    if (exitingIndexRef.current !== null) return;
    const { queue: q, currentIndex: idx } = stateRef.current;
    if (idx < q.length - 1) {
      playTrackAt(idx + 1, q);
      return;
    }

    if (endlessRandomRef.current) {
      const track = pickRandomTrack(allTracksRef.current, q[idx]?.id);
      if (track) {
        const next = [...q, track];
        setQueue(next);
        syncStateRef({ queue: next });
        playTrackAt(next.length - 1, next);
        return;
      }
    }

    setIsPlaying(false);
  }, [playTrackAt, syncStateRef]);

  const onTrackEnded = useCallback(() => {
    if (exitingIndexRef.current !== null) return;

    const idx = stateRef.current.currentIndex;
    if (idx < 0 || idx >= stateRef.current.queue.length) return;

    beginTrackExit(idx);
  }, [beginTrackExit]);

  const playPrev = useCallback(() => {
    if (exitingIndexRef.current !== null) return;

    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const idx = stateRef.current.currentIndex;
    if (idx > 0) {
      playTrackAt(idx - 1, stateRef.current.queue);
    }
  }, [playTrackAt]);

  const clearQueue = useCallback(() => {
    endlessRandomRef.current = false;
    setEndlessRandom(false);
    exitingIndexRef.current = null;
    playGenRef.current += 1;
    pauseAudio();
    setExitingIndex(null);
    setActiveExitAnimation(null);
    setQueue([]);
    setCurrentIndex(-1);
    setCurrentSrc('');
    setIsPlaying(false);
    setProgress(0);
    setDuration(0);
    syncStateRef({ queue: [], currentIndex: -1, currentSrc: '', progress: 0 });
  }, [pauseAudio, syncStateRef]);

  const removeFromQueue = useCallback((index) => {
    if (exitingIndexRef.current !== null) return;
    if (index < 0 || index >= stateRef.current.queue.length) return;

    beginTrackExit(index);
  }, [beginTrackExit]);

  const reorderQueue = useCallback((fromIndex, toIndex) => {
    if (exitingIndexRef.current !== null) return;
    if (fromIndex === toIndex) return;

    const prev = stateRef.current.queue;
    const current = stateRef.current.currentIndex;
    if (
      fromIndex < 0
      || toIndex < 0
      || fromIndex >= prev.length
      || toIndex >= prev.length
    ) {
      return;
    }

    if (current >= 0 && (fromIndex <= current || toIndex <= current)) {
      return;
    }

    const next = [...prev];
    const [item] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, item);
    setQueue(next);
    syncStateRef({ queue: next, currentIndex: current });
  }, [syncStateRef]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentSrc) {
      ignoreEndedRef.current = true;
      audio.pause();
      audio.removeAttribute('src');
      window.setTimeout(() => {
        ignoreEndedRef.current = false;
      }, 0);
      return undefined;
    }

    audio.src = currentSrc;
    audio.load();
    audio.play().catch(() => setIsPlaying(false));
    return undefined;
  }, [currentSrc]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    const readDuration = () => {
      const d = audio.duration;
      if (Number.isFinite(d) && d > 0) {
        setDuration((prev) => (prev > 0 ? prev : d));
      }
    };

    const onTimeUpdate = () => {
      setProgress(audio.currentTime);
      readDuration();
    };
    const onEnded = () => {
      if (ignoreEndedRef.current || exitingIndexRef.current !== null) return;
      onTrackEnded();
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', readDuration);
    audio.addEventListener('durationchange', readDuration);
    audio.addEventListener('loadeddata', readDuration);
    audio.addEventListener('canplay', readDuration);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', readDuration);
      audio.removeEventListener('durationchange', readDuration);
      audio.removeEventListener('loadeddata', readDuration);
      audio.removeEventListener('canplay', readDuration);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, [onTrackEnded]);

  return {
    audioRef,
    queue,
    currentTrack,
    currentIndex,
    exitingIndex,
    exitAnimation: activeExitAnimation ?? 'none',
    isPlaying,
    progress,
    duration,
    endlessRandom,
    addSong,
    addAlbum,
    playRandom,
    playPause,
    pauseForBackground,
    resumeFromBackground,
    playNext,
    playPrev,
    skipSong: onTrackEnded,
    completeExitAnimation,
    clearQueue,
    removeFromQueue,
    reorderQueue,
  };
}
