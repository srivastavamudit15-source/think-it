import fs from 'node:fs/promises';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';
const svg = await fs.readFile(new URL('../src/assets/app-logo.svg', import.meta.url));
const png = await sharp(svg, { density: 300 }).resize(256, 256).png().toBuffer();
const ico = await pngToIco(png);
await fs.writeFile(new URL('../src/assets/app.ico', import.meta.url), ico);
console.log('Generated Think@IT PDF Edit Windows icon (256x256).');
