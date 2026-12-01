// Bête de feu (0.4, bloc C, fiche validée le 2026-12-01) : démon à quatre pattes, crinière de
// flammes et fissures de lave. Design fait sur demande de l'utilisateur, livré en planche
// (tools/sprites/src/fire-beast.png : rangée 1 = marche, rangée 2 = rage cabrée ; 8 images de
// 44 × 40, 15 couleurs, pattes sur la dernière ligne). Prise telle quelle, sans retouche.
//
// Atlas : `node tools/sprites/monsters.mjs` (fire_beast : marche ; fire_beast_rage : rage). Les
// 8 images forment UN cycle de marche : `fullCycle` les met toutes au repos ET en course (au lieu
// de 4 + 4 comme les autres monstres).
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crop, readPng } from '../ui/png.mjs';

const SRC = join(dirname(fileURLToPath(import.meta.url)), 'src', 'fire-beast.png');
const FRAME_W = 44;
const FRAME_H = 40;

/** Les 8 images d'une rangée de la planche. */
function rowFrames(row) {
  const src = readPng(SRC);
  return Array.from({ length: 8 }, (_, n) =>
    crop(src, [n * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H]),
  );
}

export const FIRE_BEAST = {
  anim: 'fire_beast',
  w: FRAME_W,
  h: FRAME_H,
  fullCycle: true,
  frames: () => rowFrames(0),
};
export const FIRE_BEAST_RAGE = {
  anim: 'fire_beast_rage',
  w: FRAME_W,
  h: FRAME_H,
  fullCycle: true,
  frames: () => rowFrames(1),
};
