import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const assets = path.join(process.cwd(), 'assets');
const iconPath = path.join(assets, 'think-it-writer.ico');
const pngPath = path.join(assets, 'think-it-writer.png');

const original = await fs.readFile(iconPath);
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
let sourcePng;

if (original.subarray(0, 8).equals(pngSignature)) {
  sourcePng = original;
} else if (original.length >= 22 && original.readUInt16LE(0) === 0 && original.readUInt16LE(2) === 1) {
  // The supplied .ico contains a PNG image entry. Extract that embedded PNG;
  // sharp does not decode the ICO container itself.
  const imageSize = original.readUInt32LE(14);
  const imageOffset = original.readUInt32LE(18);
  sourcePng = original.subarray(imageOffset, imageOffset + imageSize);
  if (!sourcePng.subarray(0, 8).equals(pngSignature)) {
    throw new Error('The supplied ICO does not contain a PNG image entry.');
  }
} else {
  throw new Error('The supplied Think@IT logo is neither PNG nor a supported PNG-based ICO.');
}

const metadata = await sharp(sourcePng).metadata();
if (!metadata.width || !metadata.height) {
  throw new Error('The extracted Think@IT logo could not be decoded.');
}

await sharp(sourcePng)
  .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(pngPath);

const ico = await pngToIco(pngPath);
if (ico.readUInt16LE(0) !== 0 || ico.readUInt16LE(2) !== 1) {
  throw new Error('Icon conversion did not produce a valid Windows ICO file.');
}
await fs.writeFile(iconPath, ico);
console.log(`Prepared Think@IT logo: ${metadata.width}x${metadata.height} source, PNG header asset and valid 256px Windows ICO.`);
