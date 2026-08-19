import { useArtistArt } from '../hooks/useArtistArt';

export default function ArtistArt({ artist, className = '', fallbackIcon = '♪' }) {
  const artUrl = useArtistArt(artist.name, artist.albums);

  if (artUrl) {
    return (
      <img
        src={artUrl}
        alt={`${artist.name} artwork`}
        className={`album-art album-art--square ${className}`}
      />
    );
  }

  return (
    <div className={`album-art album-art--fallback album-art--square ${className}`}>
      <span>{fallbackIcon}</span>
    </div>
  );
}
