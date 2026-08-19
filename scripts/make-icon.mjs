import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stem = (process.argv[2] || 'icon').replace(/\.png$/i, '');
const pngPath = path.join(root, 'build', `${stem}.png`);
const icoPath = path.join(root, 'build', `${stem}.ico`);
const sizes = [16, 24, 32, 48, 64, 128, 256];

if (!fs.existsSync(pngPath)) {
  console.error('Missing', pngPath);
  process.exit(1);
}

const tmpDir = path.join(root, 'build', '.icon-sizes');
fs.mkdirSync(tmpDir, { recursive: true });

const ps = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${pngPath.replace(/'/g, "''")}')
$sizes = @(${sizes.join(',')})
foreach ($size in $sizes) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.DrawImage($src, 0, 0, $size, $size)
  $g.Dispose()
  $out = Join-Path '${tmpDir.replace(/'/g, "''")}' ("icon-" + $size + ".png")
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
$src.Dispose()
`;

const resized = spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
if (resized.status !== 0) {
  console.error(resized.stderr || resized.stdout);
  process.exit(1);
}

const images = sizes.map((size) => ({
  size,
  buffer: fs.readFileSync(path.join(tmpDir, `icon-${size}.png`)),
}));

const headerSize = 6 + 16 * images.length;
let offset = headerSize;
const dirs = images.map((img) => {
  const entry = { size: img.size, bytes: img.buffer.length, offset };
  offset += img.buffer.length;
  return entry;
});

const ico = Buffer.alloc(offset);
ico.writeUInt16LE(0, 0);
ico.writeUInt16LE(1, 2);
ico.writeUInt16LE(images.length, 4);

let cursor = 6;
for (const dir of dirs) {
  ico.writeUInt8(dir.size >= 256 ? 0 : dir.size, cursor);
  ico.writeUInt8(dir.size >= 256 ? 0 : dir.size, cursor + 1);
  ico.writeUInt8(0, cursor + 2);
  ico.writeUInt8(0, cursor + 3);
  ico.writeUInt16LE(1, cursor + 4);
  ico.writeUInt16LE(32, cursor + 6);
  ico.writeUInt32LE(dir.bytes, cursor + 8);
  ico.writeUInt32LE(dir.offset, cursor + 12);
  cursor += 16;
}

for (let i = 0; i < images.length; i += 1) {
  images[i].buffer.copy(ico, dirs[i].offset);
}

fs.writeFileSync(icoPath, ico);
console.log('Wrote', icoPath, `(${ico.length} bytes, ${sizes.join('/')})`);
