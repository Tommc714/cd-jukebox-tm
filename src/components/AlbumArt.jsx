import { useAlbumArt } from '../hooks/useAlbumArt';

export default function AlbumArt({ artist, album, albumPath, className = '', fallbackIcon = '💿' }) {
  const artUrl = useAlbumArt(artist, album, albumPath);

  if (artUrl) {
    return <img src={artUrl} alt={`${album} cover`} className={`album-art ${className}`} />;
  }

  return (
    <div className={`album-art album-art--fallback ${className}`}>
      <span>{fallbackIcon}</span>
    </div>
  );
}
