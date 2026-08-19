import { useEffect, useRef } from 'react';
import { EQ_BANDS, dbToLinear, normalizeEqualizer } from '../constants/equalizer.js';

const graphs = new WeakMap();

function isFlatEqualizer(equalizer) {
  const eq = normalizeEqualizer(equalizer);
  return eq.preamp === 0 && eq.bands.every((gain) => gain === 0);
}

function getGraph(audio) {
  const existing = graphs.get(audio);
  if (existing) return existing;

  const ctx = new AudioContext();
  const source = ctx.createMediaElementSource(audio);
  const filters = EQ_BANDS.map((band) => {
    const filter = ctx.createBiquadFilter();
    filter.type = band.type;
    filter.frequency.value = band.freq;
    filter.Q.value = band.q;
    filter.gain.value = 0;
    return filter;
  });
  const master = ctx.createGain();
  master.gain.value = 1;

  let node = source;
  for (const filter of filters) {
    node.connect(filter);
    node = filter;
  }
  node.connect(master);
  master.connect(ctx.destination);

  const graph = { ctx, source, filters, master };
  graphs.set(audio, graph);
  return graph;
}

function applyGraph(graph, volume, equalizer) {
  const eq = normalizeEqualizer(equalizer);
  graph.master.gain.value = Math.min(1, Math.max(0, volume / 100)) * dbToLinear(eq.preamp);
  eq.bands.forEach((gain, index) => {
    if (graph.filters[index]) {
      graph.filters[index].gain.value = gain;
    }
  });
}

function setElementVolume(audio, volume) {
  audio.volume = Math.min(1, Math.max(0, volume / 100));
}

export function useEqualizer(audioRef, volume = 80, equalizer) {
  const volumeRef = useRef(volume);
  const equalizerRef = useRef(equalizer);
  volumeRef.current = volume;
  equalizerRef.current = equalizer;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    const resume = () => {
      const graph = graphs.get(audio);
      if (graph?.ctx.state === 'suspended') {
        graph.ctx.resume().catch(() => {});
      }
    };

    const sync = () => {
      const graph = graphs.get(audio);
      if (graph) {
        audio.volume = 1;
        applyGraph(graph, volumeRef.current, equalizerRef.current);
        resume();
        return;
      }

      if (isFlatEqualizer(equalizerRef.current)) {
        setElementVolume(audio, volumeRef.current);
        return;
      }

      try {
        audio.crossOrigin = 'anonymous';
        const next = getGraph(audio);
        audio.volume = 1;
        applyGraph(next, volumeRef.current, equalizerRef.current);
        next.ctx.resume().catch(() => {});
      } catch (error) {
        console.error('Equalizer audio graph failed', error);
        setElementVolume(audio, volumeRef.current);
      }
    };

    audio.addEventListener('play', resume);
    sync();

    return () => {
      audio.removeEventListener('play', resume);
    };
  }, [audioRef, volume, equalizer]);
}
