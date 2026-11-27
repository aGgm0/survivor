// L'Essaim (0.4, bloc B) : l'`imp` du pack 0x72 (CC0) repeint en violet, cornes rouges, et une
// paire de petites ailes de chauve-souris qui battent (choisi sur tools/sprites/bestiary-preview.html
// le 2026-11-27). 8 images de 16 × 16 (4 au repos puis 4 en course). L'atlas des monstres est
// construit par `node tools/sprites/monsters.mjs`.
import { crop } from '../ui/png.mjs';

const FRAME_W = 16;
const FRAME_H = 16;
/** x des 8 images de l'imp dans l'atlas (y 64), d'après tile_list_v1.7. */
const FRAMES_X = [368, 384, 400, 416, 432, 448, 464, 480];
const FRAMES_Y = 64;

/**
 * Couleurs de l'imp → Essaim. L'imp n'a qu'une couleur de corps ; ses cornes et ses pieds ont le
 * même violet (5f2d56) : on les sépare par la hauteur (cornes au-dessus de la ligne 9).
 */
function paint(hex, y) {
  if (hex === 'da4e38') return '8a4cd0'; // corps
  if (hex === '5f2d56') return y < 9 ? 'e0402a' : '3e1e66'; // cornes rouges, pieds sombres
  if (hex === '62232f') return '2a1040'; // bouche
  return undefined;
}

const INK = '222222';
const MEMBRANE = '5a2a90';
/**
 * Ailes (I = contour, M = membrane), collées au corps : levées sur les images paires, baissées
 * sur les impaires (elles battent). La droite est le miroir de la gauche.
 */
const WING_UP = ['I...', 'II..', 'IMI.', 'IMMI', '.IMM', '..II'];
const WING_DOWN = ['...I', '.IIM', 'IMMM', 'IMIM', 'I.I.'];
/** Colonne du bord gauche du corps : le haut de ce bord sert d'ancre (il monte en courant). */
const BODY_X = 4;

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (d, i) =>
  [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');

function swarmFrame(atlas, x, n) {
  const img = crop(atlas, [x, FRAMES_Y, FRAME_W, FRAME_H]);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const to = paint(hexOf(d, i), Math.floor(i / 4 / FRAME_W));
    if (to) d.set(rgb(to), i);
  }
  const filled = (px, py) => d[(py * FRAME_W + px) * 4 + 3] > 0;
  let top = 0;
  while (top < FRAME_H && !filled(BODY_X, top)) top++;
  const up = n % 2 === 0;
  const shape = up ? WING_UP : WING_DOWN;
  const dy = up ? -2 : 2;
  // Les pixels ajoutés ne sont tracés qu'après : on ne teste que le dessin d'origine.
  const added = [];
  for (const side of [0, 1])
    shape.forEach((row, j) =>
      [...row].forEach((c, i) => {
        const px = side ? FRAME_W - 1 - i : i;
        const py = top + dy + j;
        if (c === '.' || py < 0 || py >= FRAME_H || filled(px, py)) return;
        added.push([px, py, c === 'I' ? INK : MEMBRANE]);
      }),
    );
  for (const [px, py, color] of added) d.set([...rgb(color), 255], (py * FRAME_W + px) * 4);
  return img;
}

/** Les 8 images de l'Essaim. */
export function swarmFrames(atlas) {
  return FRAMES_X.map((x, n) => swarmFrame(atlas, x, n));
}

export const SWARM_DEMON = { anim: 'swarm_demon', w: FRAME_W, h: FRAME_H, frames: swarmFrames };
