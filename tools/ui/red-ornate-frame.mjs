/* global console, process */
// Cadres ornés repeints, intérieur transparent : super mutation (variante D2 choisie le 2026-12-02
// sur tools/ui/super-card-preview.html : rouge, chaîne en or) et enchantement (B + C choisis le
// 2026-12-03 sur tools/ui/enchant-card-preview.html : violet, chaîne argentée). `node tools/ui/red-ornate-frame.mjs` (après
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

/**
 * Chaque couleur du cadre (relevées une à une dans panel.png : 13 couleurs en tout) → sa
 * nouvelle couleur. Repeindre couleur par couleur garde le dessin au pixel près ; seules les
 * teintes changent. Les couleurs absentes de la table (noir, ombres) restent telles quelles.
 */
const RED = {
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

/** Enchantement : ornements or → violet runique, chaîne bleue → argent lavande */
const VIOLET = {
  fbd693: 'f0e2ff',
  c99c61: 'c4a2ef',
  a37e37: '9468d0',
  '9b6526': '7448ae',
  '6c451f': '4c2a7c',
  '56210c': '2a1442',
  '15202f': '1a1226',
  '406c91': 'd8c8f0',
  '454c67': '8a7aa8',
  '00032d': '0c0614',
};

/** Éveil (0.6) : ornements or → blanc et bleu glacé, chaîne → argent */
const AWAKENED = {
  fbd693: 'ffffff',
  c99c61: 'bfe6ff',
  a37e37: '6fb4e8',
  '9b6526': '3f7fc0',
  '6c451f': '234a86',
  '56210c': '10264e',
  '15202f': '1c2533',
  '406c91': 'f2f6fc',
  '454c67': '9fb0c8',
  '00032d': '1c2533',
};

/** Arme rare de Lumière : ornements blanc et or, chaîne claire */
const RARE_LIGHT = {
  fbd693: 'ffffff',
  c99c61: 'ffe9a8',
  a37e37: 'f0c050',
  '9b6526': 'c48a2a',
  '6c451f': '7a5218',
  '56210c': '3d2a0c',
  '15202f': '4a3510',
  '406c91': 'fff6d0',
  '454c67': 'd8b860',
  '00032d': '2a1f06',
};

/** Arme rare des Ténèbres : ornements roses, chaîne violet sombre */
const RARE_DARK = {
  fbd693: 'ff9ad8',
  c99c61: 'e0409c',
  a37e37: 'a02478',
  '9b6526': '6e1858',
  '6c451f': '3f0e38',
  '56210c': '22061f',
  '15202f': '0d0510',
  '406c91': '6a3a80',
  '454c67': '3a1c48',
  '00032d': '050208',
};

if (!existsSync(SOURCE)) {
  console.error(`${SOURCE} introuvable : lancer d'abord node tools/ui/slice-darkages.mjs`);
  process.exit(1);
}

for (const [name, table] of [
  ['panel-red.png', RED],
  ['panel-violet.png', VIOLET],
  ['panel-awakened.png', AWAKENED],
  ['panel-rare-light.png', RARE_LIGHT],
  ['panel-rare-dark.png', RARE_DARK],
]) {
  const image = readPng(SOURCE);
  const { width, height, data } = image;
  clearInterior(data, width, height);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const hex = [data[i], data[i + 1], data[i + 2]]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('');
    const to = table[hex];
    if (!to) continue;
    data[i] = parseInt(to.slice(0, 2), 16);
    data[i + 1] = parseInt(to.slice(2, 4), 16);
    data[i + 2] = parseInt(to.slice(4, 6), 16);
  }
  writePng(join(DIR, name), image);
  console.log(`${name} : ${width} × ${height} px`);
}

/**
 * L'intérieur gris-vert du pack devient transparent, pour laisser voir le fond de la carte :
 * remplissage depuis le centre, seulement les pixels de la couleur exacte du centre et reliés à
 * lui (les pixels de cette couleur dans le cadre lui-même ne sont pas touchés).
 */
function clearInterior(d, w, h) {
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
