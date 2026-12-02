// Champion du donjon du duel (0.4, bloc C, fiche validée le 2026-12-01) : démon chevalier.
// Design fait sur demande de l'utilisateur, livré en planche (tools/sprites/src/champion.png :
// rangée 1 = marche, rangée 2 = attaque, épée levée ; 8 images de 36 × 44, 16 couleurs, pieds sur
// la dernière ligne). Prise telle quelle, sans retouche.
//
// Atlas : `node tools/sprites/monsters.mjs` (champion : marche ; champion_attack : annonces de ses
// attaques). Les 8 images forment un seul cycle (`fullCycle`).
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crop, readPng } from '../ui/png.mjs';

const SRC = join(dirname(fileURLToPath(import.meta.url)), 'src', 'champion.png');
const FRAME_W = 36;
const FRAME_H = 44;

/** Les 8 images d'une rangée de la planche. */
function rowFrames(row) {
  const src = readPng(SRC);
  return Array.from({ length: 8 }, (_, n) =>
    crop(src, [n * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H]),
  );
}

export const CHAMPION = {
  anim: 'champion',
  w: FRAME_W,
  h: FRAME_H,
  fullCycle: true,
  frames: () => rowFrames(0),
};
export const CHAMPION_ATTACK = {
  anim: 'champion_attack',
  w: FRAME_W,
  h: FRAME_H,
  fullCycle: true,
  frames: () => rowFrames(1),
};
