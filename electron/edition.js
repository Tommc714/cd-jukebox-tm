import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const edition = {
  id: 'touchmaster',
  arcadeId: 'touchmaster',
  version: '2.1.2',
  versionLabel: '2.1',
  swapMark: 'GAME',
  swapName: 'Touchmaster',
  pauseMusicInArcade: false,
  appId: 'com.cdjukebox.touchmaster',
  userDataName: 'cd-jukebox-touchmaster',
  productName: 'CD Jukebox TM',
  icon: 'icon.ico',
  iconPng: 'icon.png',
};

export function getEdition() {
  return edition;
}

export function getEditionIconPath() {
  const dir = path.join(__dirname, '..', 'build');
  const png = path.join(dir, edition.iconPng);
  if (fs.existsSync(png)) return png;
  const ico = path.join(dir, edition.icon);
  if (fs.existsSync(ico)) return ico;
  return path.join(dir, 'icon.png');
}

export function isTouchmasterEdition() {
  return true;
}

export function isGoldenTeeEdition() {
  return false;
}
