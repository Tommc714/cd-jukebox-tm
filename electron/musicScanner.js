import fs from 'fs';
import path from 'path';

const AUDIO_EXTENSIONS = new Set(['.mp3', '.flac', '.wav', '.m4a', '.ogg', '.wma']);

function cleanTrackTitle(filename) {
  const base = path.parse(filename).name;
  return base.replace(/^\d+[\s._-]+/, '').trim() || base;
}

function isAudioFile(entry) {
  return entry.isFile() && AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase());
}

// CD1, Disc 2, Disk 01, DVD1, Side A — not regular album folders like "Bang"
const DISC_DIR_PATTERN =
  /^(?:cd|disc|disk|dvd|side|vinyl|digital\s*media)[\s._-]*[0-9a-z]+$/i;

function isDiscDirectory(name) {
  return DISC_DIR_PATTERN.test(name.trim());
}

function safeReadDir(dirPath) {
  try {
    return fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return null;
  }
}

function parseArtistAlbum(folderName) {
  const dashIndex = folderName.indexOf(' - ');
  if (dashIndex === -1) {
    return { artist: folderName, album: folderName };
  }

  return {
    artist: folderName.slice(0, dashIndex).trim(),
    album: folderName.slice(dashIndex + 3).trim(),
  };
}

function createTrack({ filePath, fileName, artistName, albumName, albumPath, disc, relativePath }) {
  return {
    id: `${artistName}::${albumName}::${relativePath}`,
    title: cleanTrackTitle(fileName),
    artist: artistName,
    album: albumName,
    albumPath,
    disc: disc || null,
    fileName,
    filePath,
  };
}

function scanDirectTracks(folderPath, artistName, albumName, albumPath) {
  const entries = safeReadDir(folderPath);
  if (!entries) return [];

  const tracks = [];
  for (const entry of entries) {
    if (!isAudioFile(entry)) continue;

    tracks.push(
      createTrack({
        filePath: path.join(folderPath, entry.name),
        fileName: entry.name,
        artistName,
        albumName,
        albumPath,
        relativePath: entry.name,
      }),
    );
  }

  return tracks;
}

function scanAlbum(albumPath, artistName, albumName) {
  const entries = safeReadDir(albumPath);
  if (!entries) return [];

  const tracks = scanDirectTracks(albumPath, artistName, albumName, albumPath);

  // Multi-disc albums: tracks live one level down (e.g. CD1/, Disc 2/)
  if (tracks.length === 0) {
    const discDirs = entries
      .filter((entry) => entry.isDirectory() && isDiscDirectory(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    for (const discDir of discDirs) {
      const discPath = path.join(albumPath, discDir.name);
      const discEntries = safeReadDir(discPath);
      if (!discEntries) continue;

      for (const entry of discEntries) {
        if (!isAudioFile(entry)) continue;

        tracks.push(
          createTrack({
            filePath: path.join(discPath, entry.name),
            fileName: entry.name,
            artistName,
            albumName,
            albumPath,
            disc: discDir.name,
            relativePath: path.join(discDir.name, entry.name),
          }),
        );
      }
    }
  }

  tracks.sort((a, b) => {
    const discCompare = (a.disc || '').localeCompare(b.disc || '', undefined, { numeric: true });
    if (discCompare !== 0) return discCompare;
    return a.fileName.localeCompare(b.fileName, undefined, { numeric: true });
  });

  return tracks;
}

function addAlbum(artistMap, artistName, album) {
  if (!artistMap.has(artistName)) {
    artistMap.set(artistName, { id: artistName, name: artistName, albums: [] });
  }

  const artist = artistMap.get(artistName);
  if (artist.albums.some((existing) => existing.path === album.path)) return;

  artist.albums.push(album);
}

export function scanMusicLibrary(musicRoot) {
  if (!fs.existsSync(musicRoot)) {
    return { musicRoot, artists: [], allTracks: [] };
  }

  const artistMap = new Map();
  const allTracks = [];

  const artistEntries = safeReadDir(musicRoot);
  if (!artistEntries) {
    return { musicRoot, artists: [], allTracks: [] };
  }

  const sortedArtists = artistEntries
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const artistEntry of sortedArtists) {
    const artistPath = path.join(musicRoot, artistEntry.name);
    const { artist: artistName, album: defaultAlbumName } = parseArtistAlbum(artistEntry.name);
    const albumEntries = safeReadDir(artistPath);
    if (!albumEntries) continue;

    const sortedAlbums = albumEntries
      .filter((entry) => entry.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const albumEntry of sortedAlbums) {
      const albumPath = path.join(artistPath, albumEntry.name);
      const tracks = scanAlbum(albumPath, artistName, albumEntry.name);
      if (tracks.length === 0) continue;

      const album = {
        id: `${artistName}::${albumEntry.name}::${albumPath}`,
        name: albumEntry.name,
        artist: artistName,
        path: albumPath,
        tracks,
      };
      addAlbum(artistMap, artistName, album);
      allTracks.push(...tracks);
    }

    // Loose tracks sitting in the artist folder (not nested album/disc folders)
    const flatTracks = scanDirectTracks(artistPath, artistName, defaultAlbumName, artistPath);
    flatTracks.sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));
    if (flatTracks.length > 0) {
      const album = {
        id: `${artistName}::${defaultAlbumName}::${artistPath}`,
        name: defaultAlbumName,
        artist: artistName,
        path: artistPath,
        tracks: flatTracks,
      };
      addAlbum(artistMap, artistName, album);
      allTracks.push(...flatTracks);
    }
  }

  const artists = [...artistMap.values()]
    .map((artist) => ({
      ...artist,
      albums: artist.albums.sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { musicRoot, artists, allTracks };
}
