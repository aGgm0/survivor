// Le Kamikaze (0.4, bloc B) : le `wogol` du pack 0x72 (CC0), côtes en braise, qui porte une
// bombe au-dessus de la tête avec une mèche qui crépite (variante A, choisie sur
// tools/sprites/bestiary-preview.html le 2026-11-28). 8 images de 16 × 23 (4 au repos puis 4 en
// course). L'atlas des monstres est construit par `node tools/sprites/monsters.mjs`.
import { crop } from '../ui/png.mjs';

const FRAME_W = 16;
const FRAME_H = 23;
/** x des 8 images du wogol dans l'atlas (y 249), d'après tile_list_v1.7. */
const FRAMES_X = [368, 384, 400, 416, 432, 448, 464, 480];
const FRAMES_Y = 249;

/** Pixels presque blancs du wogol : yeux en haut du corps, côtes en dessous. */
const WHITE = 'fdf7ed';
/** Les côtes (à partir de 6 px sous le haut de la tête) deviennent des braises. */
const RIBS_FROM = 6;
const EMBER = 'ff9a2a';

/**
 * Bombe (I contour, M corps, H reflet, f mèche, S étincelle), posée à (BOMB_X, haut de la tête +
 * BOMB_DY) : sa dernière ligne touche le haut de la tête, qui monte et descend en courant.
 */
const BOMB = [
  '.....S..',
  '....f...',
  '..IIfI..',
  '.IMMMHI.',
  '.IMMMMHI',
  '.IMMMMMI',
  '.IMMMMMI',
  '..IIIII.',
];
const BOMB_X = 5;
const BOMB_DY = -7;
/** Étincelle : une couleur par image (elle crépite) */
const SPARK = ['ffd25a', 'fff4c0', 'f08a1e', 'ffffff'];
const BOMB_COLORS = { I: '222222', M: '3b3f52', H: '9aa0b8', f: 'a8642a' };

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (d, i) =>
  [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');

function kamikazeFrame(atlas, x, n) {
  const img = crop(atlas, [x, FRAMES_Y, FRAME_W, FRAME_H]);
  const d = img.data;
  // Haut de la tête : 1re ligne remplie de l'image
  let top = 0;
  find: for (; top < FRAME_H; top++)
    for (let px = 0; px < FRAME_W; px++) if (d[(top * FRAME_W + px) * 4 + 3]) break find;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const y = Math.floor(i / 4 / FRAME_W);
    if (hexOf(d, i) === WHITE && y - top >= RIBS_FROM) d.set(rgb(EMBER), i);
  }
  BOMB.forEach((row, j) =>
    [...row].forEach((c, i) => {
      const py = top + BOMB_DY + j;
      if (c === '.' || py < 0) return;
      const color = c === 'S' ? SPARK[n % SPARK.length] : BOMB_COLORS[c];
      d.set([...rgb(color), 255], (py * FRAME_W + BOMB_X + i) * 4);
    }),
  );
  return img;
}

/** Les 8 images du Kamikaze. */
export function kamikazeFrames(atlas) {
  return FRAMES_X.map((x, n) => kamikazeFrame(atlas, x, n));
}

export const KAMIKAZE_DEMON = {
  anim: 'kamikaze_demon',
  w: FRAME_W,
  h: FRAME_H,
  frames: kamikazeFrames,
};
