import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const root = process.cwd();
await mkdir(path.join(root, 'src', 'assets'), { recursive: true });
await build({ entryPoints: [path.join(root, 'src', 'renderer.js')], bundle: true, platform: 'browser', format: 'iife', target: 'chrome130', outfile: path.join(root, 'src', 'renderer.bundle.js'), sourcemap: false });
await copyFile(path.join(root, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.mjs'), path.join(root, 'src', 'assets', 'pdf.worker.mjs'));
console.log('Bundled renderer and copied local PDF.js worker.');