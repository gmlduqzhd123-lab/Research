import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Build first with `npm run build:portable`, which keeps the exporter in the main bundle.
const dist = fileURLToPath(new URL('../dist-portable/', import.meta.url));
const target = process.argv[2];
if (!target) throw new Error('Specify the destination HTML file.');
let html = await readFile(resolve(dist, 'index.html'), 'utf8');
const javascript = /<script\b[^>]*\bsrc="(\.\/assets\/[^"\s]+\.js)"[^>]*><\/script>/;
const stylesheet = /<link\b[^>]*\brel="stylesheet"[^>]*\bhref="(\.\/assets\/[^"\s]+\.css)"[^>]*>/;
const script = html.match(javascript);
const style = html.match(stylesheet);
if (!script || !style) throw new Error('A built JavaScript bundle and stylesheet are required.');
const code = (await readFile(resolve(dist, script[1]), 'utf8')).replace(/<\/script/gi, '<\\/script');
const css = await readFile(resolve(dist, style[1]), 'utf8');
html = html.replace(script[0], () => `<script type="module">${code}</script>`);
// Site helpers (install, QR) and the web app manifest point at files beside the site; a file opened
// from a disk has none of them, so they are left out instead of failing to load.
html = html.replace(/\s*<script\b[^>]*\bsrc="\.\/ys-[^"]+\.js"[^>]*><\/script>/g, '');
html = html.replace(/\s*<link\b[^>]*\brel="manifest"[^>]*>/g, '');
html = html.replace(style[0], () => `<style>${css}</style>`);
await writeFile(resolve(target), html, 'utf8');
