import { useEffect, useState } from 'react';

export function useArtistArt(artistName, albums) {
  const [artUrl, setArtUrl] = useState(null);
  const albumKey = albums?.map((a) => a.id).join('|') ?? '';

  useEffect(() => {
    if (!artistName || !window.jukebox) {
      setArtUrl(null);
      return;
    }

    let cancelled = false;

    (async () => {
      const filePath = await window.jukebox.getArtistArt(artistName, albums);
      if (cancelled) return;
      if (filePath) {
        const url = await window.jukebox.toFileUrl(filePath);
        if (!cancelled) setArtUrl(url);
      } else {
        setArtUrl(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [artistName, albumKey]);

  return artUrl;
}
