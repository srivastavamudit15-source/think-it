import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const assets = path.join(process.cwd(), 'assets');
const source = path.join(assets, 'think-it-writer.webp');
const png = path.join(assets, 'think-it-writer.png');
const icoPath = path.join(assets, 'think-it-writer.ico');

const metadata = await sharp(source).metadata();
if (!metadata.width || !metadata.height) throw new Error('Think@IT logo could not be decoded.');

await sharp(source)
  .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(png);

const ico = await pngToIco(png);
if (ico.readUInt16LE(0) !== 0 || ico.readUInt16LE(2) !== 1) {
  throw new Error('Logo conversion did not produce a valid Windows ICO.');
}
await fs.writeFile(icoPath, ico);
console.log(`Prepared supplied Think@IT logo (${metadata.width}x${metadata.height}) for app header and Windows installer.`);
