/* global console, process */
// Copie les icônes utilisées du pack Raven Fantasy Icons (Clockwork Raven) :
// `node tools/ui/copy-raven.mjs <dossier du pack décompressé>`.
// Une icône par arme, mutation, passif, enchantement et super mutation, nommée par son id
// (raven-icons.mjs). Écrit aussi les icônes repeintes (RECOLORS) et les icônes maison
// (custom-icons.mjs). Licence : fichiers à ne pas redistribuer, version gratuite = jeu gratuit
// seulement (Premium obligatoire pour vendre le jeu). Le dossier de sortie est ignoré par git.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOM_ICONS, customIconImage } from './custom-icons.mjs';
import { readPng, writePng } from './png.mjs';
import { ICONS, RECOLORS } from './raven-icons.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'public', 'assets', 'ui', 'raven');

const packDir = process.argv[2];
const source = packDir && join(packDir, 'Separated Files', '16x16');
if (!source || !existsSync(source)) {
  console.error('Usage : node tools/ui/copy-raven.mjs <dossier « Free - Raven Fantasy Icons »>');
  process.exit(1);
}

/** Donne la teinte `hue` (degrés) à chaque pixel coloré, saturation et luminosité gardées. */
function recolor(image, hue) {
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i] / 255;
    const g = d[i + 1] / 255;
    const b = d[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) continue; // gris : rien à repeindre
    const s = l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const h = hue / 360;
    const channel = (t) => {
      const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
      if (u < 1 / 6) return p + (q - p) * 6 * u;
      if (u < 1 / 2) return q;
      if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
      return p;
    };
    d[i] = Math.round(channel(h + 1 / 3) * 255);
    d[i + 1] = Math.round(channel(h) * 255);
    d[i + 2] = Math.round(channel(h - 1 / 3) * 255);
  }
  return image;
}

mkdirSync(OUT, { recursive: true });
for (const [id, n] of Object.entries(ICONS)) {
  const from = join(source, `fa${n}.png`);
  const to = join(OUT, `${id}.png`);
  const re = RECOLORS[id];
  if (re) writePng(to, recolor(readPng(from), re.hue));
  else copyFileSync(from, to);
}
for (const [id, art] of Object.entries(CUSTOM_ICONS)) {
  writePng(join(OUT, `${id}.png`), customIconImage(art));
}
console.log(
  `${Object.keys(ICONS).length} icônes copiées et ${Object.keys(CUSTOM_ICONS).length} icônes maison dans ${OUT}`,
);
