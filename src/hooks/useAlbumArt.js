import { useEffect, useState } from 'react';

export function useAlbumArt(artist, album, albumPath) {
  const [artUrl, setArtUrl] = useState(null);

  useEffect(() => {
    if (!artist || !album || !window.jukebox) {
      setArtUrl(null);
      return;
    }

    let cancelled = false;

    (async () => {
      const filePath = await window.jukebox.getAlbumArt(artist, album, albumPath);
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
  }, [artist, album, albumPath]);

  return artUrl;
}
