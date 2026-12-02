/* global console, process */
// Cadre des cartes de super mutation (variante D2 choisie le 2026-12-02 sur la planche
// tools/ui/super-card-preview.html) : le grand cadre orné du pack Dark Ages UI repeint en rouge,
// chaîne en or, intérieur transparent. `node tools/ui/red-ornate-frame.mjs` (après
// slice-darkages.mjs, qui écrit panel.png).
// Licence du pack : fichiers à ne pas redistribuer. Le résultat reste donc dans
// public/assets/ui/darkages/, ignoré par git ; seul le zip itch l'emporte.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng, writePng } from './png.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = join(ROOT, 'public', 'assets', 'ui', 'darkages');
const SOURCE = join(DIR, 'panel.png');
const OUT = join(DIR, 'panel-red.png');

/**
 * Chaque couleur du cadre (relevées une à une dans panel.png : 13 couleurs en tout) → sa
 * nouvelle couleur. Repeindre couleur par couleur garde le dessin au pixel près ; seules les
 * teintes changent. Les couleurs absentes de la table (noir, ombres) restent telles quelles.
 */
const RECOLOR = {
  // ornements or → rouge, du reflet à l'ombre
  fbd693: 'ff9a7a',
  c99c61: 'e0443a',
  a37e37: 'b52a2e',
  '9b6526': '8f1d24',
  '6c451f': '5e1018',
  '56210c': '3d0810',
  // chaîne bleue → or
  '15202f': '3d2410',
  '406c91': 'ffd54f',
  '454c67': 'c19149',
  '00032d': '2a1806',
};

if (!existsSync(SOURCE)) {
  console.error(`${SOURCE} introuvable : lancer d'abord node tools/ui/slice-darkages.mjs`);
  process.exit(1);
}

const image = readPng(SOURCE);
const { width: w, height: h, data: d } = image;
clearInterior();
for (let i = 0; i < d.length; i += 4) {
  if (d[i + 3] === 0) continue;
  const hex = [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  const to = RECOLOR[hex];
  if (!to) continue;
  d[i] = parseInt(to.slice(0, 2), 16);
  d[i + 1] = parseInt(to.slice(2, 4), 16);
  d[i + 2] = parseInt(to.slice(4, 6), 16);
}
writePng(OUT, image);
console.log(`panel-red.png : ${w} × ${h} px`);

/**
 * L'intérieur gris-vert du pack devient transparent, pour laisser voir le fond de la carte :
 * remplissage depuis le centre, seulement les pixels de la couleur exacte du centre et reliés à
 * lui (les pixels de cette couleur dans le cadre lui-même ne sont pas touchés).
 */
function clearInterior() {
  const center = (h >> 1) * w + (w >> 1);
  const key = d.slice(center * 4, center * 4 + 3);
  const stack = [center];
  while (stack.length > 0) {
    const p = stack.pop();
    const i = p * 4;
    if (d[i + 3] === 0 || d[i] !== key[0] || d[i + 1] !== key[1] || d[i + 2] !== key[2]) continue;
    d[i + 3] = 0;
    const x = p % w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (p >= w) stack.push(p - w);
    if (p < w * (h - 1)) stack.push(p + w);
  }
}
