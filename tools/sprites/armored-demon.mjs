// Le Blindé (0.4, bloc B) : le `masked_orc` du pack 0x72 (CC0) en démon en armure. Le masque blanc
// (qui faisait crâne) devient un heaume de fer avec 2 yeux blancs comme le tank, une grille à la
// place des dents, et de petites cornes en os. Choisi sur tools/sprites/bestiary-preview.html le
// 2026-11-27 (variante A). 8 images de 16 × 23. Atlas : `node tools/sprites/monsters.mjs`.
import { Buffer } from 'node:buffer';
import { crop } from '../ui/png.mjs';

const FRAME_W = 16;
const FRAME_H = 23;
/** x des 8 images du masked_orc dans l'atlas (y 153), d'après tile_list_v1.7. */
const FRAMES_X = [368, 384, 400, 416, 432, 448, 464, 480];
const FRAMES_Y = 153;

const INK = '222222';
const BONE = 'fdf7ed';
const MASK = 'fdf7ed';
const RECOLOR = {
  '3d734f': 'da4e38', // peau verte → rouge des démons
  314152: '9f294e', // ombre → cramoisi
  d3bfa9: '4a4e5a', // dents → grille de fer
  '8f4029': '4a4e5a', // brun → fer (bras, jambes)
  '62232f': '2a2a34',
};
const HELM = '8a8f9c';
const HELM_LIGHT = 'b8bcc8';

/**
 * Cornes en croissant [x, dy] : dy compté depuis le haut de la tête de chaque image (elle monte
 * et descend). La droite est le miroir de la gauche (la tête va de x 4 à 13).
 */
const HORN_LEFT = [
  [4, -1, INK],
  [5, -1, BONE],
  [6, -1, INK],
  [3, -2, INK],
  [4, -2, BONE],
  [5, -2, INK],
  [3, -3, INK],
];
const HORNS = [...HORN_LEFT, ...HORN_LEFT.map(([x, dy, c]) => [17 - x, dy, c])];

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (d, i) =>
  [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');

function armoredFrame(atlas, x) {
  const img = crop(atlas, [x, FRAMES_Y, FRAME_W, FRAME_H]);
  const d = img.data;
  const orig = Buffer.from(d);
  /** Couleur d'origine (avant repeinte), '' si vide ou hors de l'image */
  const at = (px, py) => {
    if (px < 0 || px >= FRAME_W || py < 0 || py >= FRAME_H) return '';
    const i = (py * FRAME_W + px) * 4;
    return orig[i + 3] ? hexOf(orig, i) : '';
  };
  let top = 0;
  while (top < FRAME_H && ![...Array(FRAME_W).keys()].some((px) => at(px, top))) top++;
  for (let py = 0; py < FRAME_H; py++) {
    // Les images ne s'écrasent pas toutes pareil : on trouve les yeux par le motif du masque
    // (« D A A D » en x 8 à 11) plutôt que par une hauteur fixe.
    const isEye = (y) => at(8, y) === MASK && at(9, y) === INK && at(11, y) === MASK;
    const eyeRow = isEye(py);
    // 1re des 2 lignes de l'œil : l'œil de face ne fait qu'un pixel de haut (2 × 1)
    const firstEyeRow = eyeRow && !isEye(py - 1);
    const topBand = [9, 10, 11, 12, 13, 14].every((k) => at(k, py) === MASK);
    for (let px = 0; px < FRAME_W; px++) {
      const hex = at(px, py);
      if (!hex) continue;
      let to;
      // Retour du 2026-11-27 : œil de face en 2 × 1 (x 9-10, ligne du haut seulement) ; œil de
      // côté poussé d'un cran vers le bord (x 13, à la place du contour), et le pixel qu'il
      // quitte (x 12) en gris du heaume.
      if (firstEyeRow && (px === 9 || px === 10)) to = BONE;
      else if (eyeRow && px === 13) to = BONE;
      else if (eyeRow && px === 12) to = HELM;
      else if (hex === MASK) to = topBand ? HELM_LIGHT : HELM;
      else to = RECOLOR[hex];
      if (to) d.set(rgb(to), (py * FRAME_W + px) * 4);
    }
  }
  for (const [px, dy, color] of HORNS) {
    const py = top + dy;
    if (py >= 0) d.set([...rgb(color), 255], (py * FRAME_W + px) * 4);
  }
  return img;
}

/** Les 8 images du Blindé. */
export function armoredFrames(atlas) {
  return FRAMES_X.map((x) => armoredFrame(atlas, x));
}

export const ARMORED_DEMON = {
  anim: 'armored_demon',
  w: FRAME_W,
  h: FRAME_H,
  frames: armoredFrames,
};
