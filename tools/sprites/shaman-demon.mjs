// Le Chaman (0.4, bloc B, fiche validée le 2026-11-29) : l'`orc_shaman` du pack 0x72 (CC0) en
// démon (peau rouge, marques violettes, robe violet sombre), cornes d'os en V sur la tête, et un
// grand bâton d'os tenu à la main, orbe violet qui pulse au bout (variante A, choisie sur
// tools/sprites/bestiary-preview.html le 2026-11-29). Le bâton est à droite : le sprite regarde à
// droite. Image élargie de 4 px de chaque côté (24 × 23) pour le bâton. 8 images (4 au repos puis
// 4 en course). Atlas : `node tools/sprites/monsters.mjs`.
//
// Position de l'orbe (pour le sort) : centre en x 20, 5 px au-dessus du haut de la tête.
import { Buffer } from 'node:buffer';
import { crop } from '../ui/png.mjs';

const SRC_W = 16;
const PAD = 4;
const FRAME_W = SRC_W + PAD * 2;
const FRAME_H = 23;
/** x des 8 images de l'orc_shaman dans l'atlas (y 201), d'après tile_list_v1.7. */
const FRAMES_X = [368, 384, 400, 416, 432, 448, 464, 480];
const FRAMES_Y = 201;

const INK = '222222';
const BONE = 'efe4c8';
const PAINT = {
  '3d734f': 'da4e38', // peau → rouge des démons
  314152: '9f294e', // ombre
  d44e52: 'c58cff', // marques → violet
  '62232f': '2a1838', // ceinture → violet très sombre
  '8f4029': '4a2a70', // robe → violet sombre
};
const COLORS = { I: INK, H: BONE, O: 'b14cff', o: '6a2aa0', L: 'f0d0ff', S: 'da4e38' };

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (d, i) =>
  [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');

/** Pixels [x, dy, couleur] d'une grille (une lettre par pixel, '.' = rien) posée en (x0, dy0). */
function grid(rows, x0, dy0) {
  const out = [];
  rows.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c !== '.') out.push([x0 + i, dy0 + j, COLORS[c]]);
    }),
  );
  return out;
}

/** Cornes en V sur les coins du haut de la tête */
const HORNS = [
  ...grid(['I..', 'HI.', 'IHI', '.IH'], 6, -3),
  ...grid(['..I', '.IH', 'IHI', 'HI.'], 16, -3),
];

/** Bâton tenu à la main, orbe en haut (le reflet monte et descend d'une image à l'autre). */
function staff(n) {
  const orb =
    n % 2 === 0
      ? ['.III.', 'IOLOI', 'IOOOI', 'IoOoI', '.III.']
      : ['.III.', 'IOOOI', 'IOLOI', 'IoOoI', '.III.'];
  const pole = [];
  for (let dy = -2; dy < 15; dy++) pole.push([19, dy, INK], [20, dy, BONE], [21, dy, INK]);
  return [
    ...grid(orb, 18, -7),
    ...pole,
    ...grid(['III'], 19, 15),
    ...grid(['II.', 'SSI', 'SSI', 'II.'], 18, 7),
  ];
}

function shamanFrame(atlas, x, n) {
  const src = crop(atlas, [x, FRAMES_Y, SRC_W, FRAME_H]);
  const img = { width: FRAME_W, height: FRAME_H, data: Buffer.alloc(FRAME_W * FRAME_H * 4) };
  const d = img.data;
  let top = FRAME_H;
  for (let y = 0; y < FRAME_H; y++)
    for (let sx = 0; sx < SRC_W; sx++) {
      const i = (y * SRC_W + sx) * 4;
      if (!src.data[i + 3]) continue;
      top = Math.min(top, y);
      const hex = PAINT[hexOf(src.data, i)] ?? hexOf(src.data, i);
      d.set([...rgb(hex), 255], (y * FRAME_W + sx + PAD) * 4);
    }
  for (const [px, dy, color] of [...HORNS, ...staff(n)]) {
    const py = top + dy;
    if (py < 0 || py >= FRAME_H || px < 0 || px >= FRAME_W) continue;
    d.set([...rgb(color), 255], (py * FRAME_W + px) * 4);
  }
  return img;
}

/** Les 8 images du Chaman. */
export function shamanFrames(atlas) {
  return FRAMES_X.map((x, n) => shamanFrame(atlas, x, n));
}

export const SHAMAN_DEMON = { anim: 'shaman_demon', w: FRAME_W, h: FRAME_H, frames: shamanFrames };
