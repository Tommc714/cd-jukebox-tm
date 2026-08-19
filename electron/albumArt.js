import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { app } from 'electron';

const LOCAL_NAMES = [
  'folder.jpg', 'cover.jpg', 'album.jpg', 'front.jpg',
  'Folder.jpg', 'Cover.jpg', 'Album.jpg', 'Front.jpg',
  'folder.png', 'cover.png',
];

const ITUNES_HEADERS = {
  'User-Agent': 'CDJukebox/1.0',
  Accept: 'application/json',
};

const MAX_CONCURRENT_FETCHES = 2;
let activeFetches = 0;
const fetchWaiters = [];

function albumCacheKey(artist, album) {
  return crypto.createHash('md5').update(`${artist}::${album}`).digest('hex');
}

function artistCacheKey(artist) {
  return crypto.createHash('md5').update(`artist::${artist}`).digest('hex');
}

function getCacheDir() {
  const dir = path.join(app.getPath('userData'), 'album-art');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function isUsableCache(filePath) {
  try {
    return fs.existsSync(filePath) && fs.statSync(filePath).size > 100;
  } catch {
    return false;
  }
}

function findLocalArt(albumPath) {
  if (!albumPath || !fs.existsSync(albumPath)) return null;
  for (const name of LOCAL_NAMES) {
    const candidate = path.join(albumPath, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function upscaleArtUrl(url) {
  return url
    ?.replace('100x100bb', '600x600bb')
    .replace('100x100', '600x600')
    .replace('60x60bb', '600x600bb') || null;
}

function cleanSearchName(name) {
  if (!name) return '';
  return String(name)
    .replace(/[._]+/g, ' ')
    .replace(/\s*[\(\[{][^\)\]}]*[\)\]}]/g, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/\b(flac|alac|wav|mp3|aac|m4a|ogg|wma|320|256|192|kbps|cd\s*\d*|disc\s*\d*|disk\s*\d*|vinyl|remaster(?:ed)?|deluxe|expanded|anniversary|edition|ost|soundtrack)\b/gi, ' ')
    .replace(/\s*[-–—]+\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueNames(names) {
  const seen = new Set();
  const result = [];
  for (const name of names) {
    const trimmed = name?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

async function withFetchSlot(fn) {
  if (activeFetches >= MAX_CONCURRENT_FETCHES) {
    await new Promise((resolve) => fetchWaiters.push(resolve));
  }
  activeFetches += 1;
  try {
    return await fn();
  } finally {
    activeFetches -= 1;
    fetchWaiters.shift()?.();
  }
}

async function itunesSearch(term, extraParams = '') {
  const cleaned = cleanSearchName(term) || term;
  if (!cleaned) return [];

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleaned)}&media=music&entity=album&limit=12${extraParams}`;
  const res = await fetch(url, { headers: ITUNES_HEADERS });
  if (!res.ok) return [];

  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}

function pickArtwork(results, { artist, album } = {}) {
  if (!results.length) return null;

  const artistLower = cleanSearchName(artist).toLowerCase();
  const albumLower = cleanSearchName(album).toLowerCase();

  const scored = results.map((result) => {
    const resultArtist = (result.artistName || '').toLowerCase();
    const resultAlbum = (result.collectionName || '').toLowerCase();
    let score = 0;
    if (albumLower && resultAlbum === albumLower) score += 8;
    else if (albumLower && resultAlbum.includes(albumLower)) score += 4;
    else if (albumLower && albumLower.includes(resultAlbum)) score += 3;
    if (artistLower && resultArtist === artistLower) score += 6;
    else if (artistLower && resultArtist.includes(artistLower)) score += 3;
    else if (artistLower && artistLower.includes(resultArtist)) score += 2;
    return { result, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0].score > 0 ? scored[0].result : results[0];
  return upscaleArtUrl(best.artworkUrl100);
}

async function fetchItunesAlbumArt(artist, album) {
  const queries = uniqueNames([
    `${artist} ${album}`,
    `${cleanSearchName(artist)} ${cleanSearchName(album)}`,
    album,
    artist,
  ]);

  for (const query of queries) {
    const results = await itunesSearch(query);
    const artUrl = pickArtwork(results, { artist, album });
    if (artUrl) return artUrl;
  }

  return null;
}

async function fetchItunesArtistArt(artistName, albums = []) {
  const firstAlbum = albums[0]?.name;
  const queries = uniqueNames([
    artistName,
    cleanSearchName(artistName),
    firstAlbum ? `${artistName} ${firstAlbum}` : '',
    firstAlbum || '',
  ]);

  for (const query of queries) {
    const results = await itunesSearch(query);
    const artUrl = pickArtwork(results, { artist: artistName, album: firstAlbum });
    if (artUrl) return artUrl;
  }

  return null;
}

async function downloadArt(url, destPath) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'CDJukebox/1.0',
      Accept: 'image/*',
    },
  });
  if (!res.ok) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 100) return false;
  fs.writeFileSync(destPath, buf);
  return true;
}

export async function getAlbumArt(artist, album, albumPath, fetchOnline = true) {
  const key = albumCacheKey(artist, album);
  const cachePath = path.join(getCacheDir(), `${key}.jpg`);

  if (isUsableCache(cachePath)) {
    return cachePath;
  }

  const local = findLocalArt(albumPath);
  if (local) {
    fs.copyFileSync(local, cachePath);
    return cachePath;
  }

  if (!fetchOnline) return null;

  return withFetchSlot(async () => {
    try {
      const artUrl = await fetchItunesAlbumArt(artist, album);
      if (!artUrl) return null;
      const ok = await downloadArt(artUrl, cachePath);
      return ok ? cachePath : null;
    } catch {
      return null;
    }
  });
}

export async function getArtistArt(artistName, albums = [], fetchOnline = true) {
  const key = artistCacheKey(artistName);
  const cachePath = path.join(getCacheDir(), `${key}.jpg`);

  if (isUsableCache(cachePath)) {
    return cachePath;
  }

  for (const album of albums) {
    const local = findLocalArt(album.path);
    if (local) {
      fs.copyFileSync(local, cachePath);
      return cachePath;
    }
  }

  for (const album of albums) {
    const albumCached = path.join(getCacheDir(), `${albumCacheKey(artistName, album.name)}.jpg`);
    if (isUsableCache(albumCached)) {
      fs.copyFileSync(albumCached, cachePath);
      return cachePath;
    }
  }

  if (!fetchOnline) return null;

  return withFetchSlot(async () => {
    try {
      const artUrl = await fetchItunesArtistArt(artistName, albums);
      if (!artUrl) return null;
      const ok = await downloadArt(artUrl, cachePath);
      return ok ? cachePath : null;
    } catch {
      return null;
    }
  });
}
