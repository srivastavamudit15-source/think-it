import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = process.cwd();
const source = path.join(root, 'assets', 'think-it-writer.ico');
// The original supplied logo is stored as PNG data. Keep it as the visual
// source of truth and generate a real multi-resolution Windows ICO at build time.
const generatedPng = path.join(root, 'assets', '.think-it-writer-256.png');
const output = path.join(root, 'assets', 'think-it-writer.ico');

const metadata = await sharp(source).metadata();
if (!metadata.width || !metadata.height) {
  throw new Error('The Think@IT logo asset could not be decoded as an image.');
}
await sharp(source)
  .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(generatedPng);

const ico = await pngToIco(generatedPng);
if (ico.readUInt16LE(0) !== 0 || ico.readUInt16LE(2) !== 1) {
  throw new Error('Icon conversion did not produce a valid Windows ICO file.');
}
await fs.writeFile(output, ico);
await fs.unlink(generatedPng);
console.log(`Prepared Windows icon from supplied logo (${metadata.width}x${metadata.height}) -> 256px ICO.`);
