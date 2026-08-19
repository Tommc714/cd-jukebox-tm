import { parseFile } from 'music-metadata';

export async function getTrackDuration(filePath) {
  try {
    const metadata = await parseFile(filePath, { duration: true });
    const duration = metadata.format.duration;
    return Number.isFinite(duration) && duration > 0 ? duration : 0;
  } catch {
    return 0;
  }
}
