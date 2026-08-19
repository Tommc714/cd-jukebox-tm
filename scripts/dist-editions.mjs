import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const edition = {
  version: '2.1.2',
  appId: 'com.cdjukebox.touchmaster',
  name: 'cd-jukebox-tm',
  productName: 'CD Jukebox TM',
  icon: 'build/icon.ico',
};

function flag(key, value) {
  return `--${key}=${value}`;
}

const builderCli = path.join(root, 'node_modules', 'electron-builder', 'cli.js');
console.log(`Building ${edition.productName} ${edition.version}...`);
const result = spawnSync(process.execPath, [
  builderCli,
  '--win',
  flag('config.appId', edition.appId),
  flag('config.productName', edition.productName),
  flag('config.executableName', edition.productName),
  flag('config.extraMetadata.name', edition.name),
  flag('config.extraMetadata.version', edition.version),
  flag('config.extraMetadata.productName', edition.productName),
  flag('config.win.icon', edition.icon),
  flag('config.nsis.installerIcon', edition.icon),
  flag('config.nsis.uninstallerIcon', edition.icon),
  flag('config.nsis.shortcutName', edition.productName),
  flag('config.nsis.uninstallDisplayName', edition.productName),
], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
if (result.status !== 0) process.exit(result.status || 1);
console.log(`\nInstaller: release/${edition.productName} Setup ${edition.version}.exe`);
