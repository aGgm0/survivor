// Boss à l'œil (0.4, bloc C) : œil démoniaque violet à cornes d'os, sur des pattes. Design de
// l'utilisateur (GIF `boss-oeil-anim.gif`, 8 images à 140 ms, deux poses : repos et charge
// enragée), ramené à la taille de ses pixels d'art dans tools/sprites/src/eye-boss.png (rangée 1 :
// repos, rangée 2 : charge ; 8 images de 34 × 50).
//
// Correction (demandée le 2026-12-01) : dans le GIF, le corps monte et descend de 2 px (cycle de
// 4 images) mais le bout des cornes reste fixe, donc les cornes s'étirent. Ici, le haut de chaque
// image (cornes et haut du corps) est repris de l'image 0 et décalé du même nombre de pixels que
// le corps : les cornes suivent le corps sans se déformer.
//
// Atlas : `node tools/sprites/monsters.mjs` (eye_boss : repos ; eye_boss_rage : charge ; 4 images au
// repos puis 4 en course, le cycle du GIF se répète toutes les 4 images).
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crop, readPng } from '../ui/png.mjs';

const SRC = join(dirname(fileURLToPath(import.meta.url)), 'src', 'eye-boss.png');
const FRAME_W = 34;
const FRAME_H = 50;
const INK = [0x12, 0x0a, 0x18];
/** Le haut du corps est repris jusqu'à 5 lignes sous son trait du haut (bases des cornes comprises) */
const HORN_ROWS_BELOW_TOP = 5;

/** Trait du haut du corps : 1re ligne avec 9 pixels de contour d'affilée. */
function bodyTop(img) {
  const d = img.data;
  for (let y = 0; y < FRAME_H; y++) {
    let run = 0;
    for (let x = 0; x < FRAME_W; x++) {
      const i = (y * FRAME_W + x) * 4;
      const ink = d[i + 3] && d[i] === INK[0] && d[i + 1] === INK[1] && d[i + 2] === INK[2];
      run = ink ? run + 1 : 0;
      if (run >= 9) return y;
    }
  }
  throw new Error('haut du corps introuvable');
}

/** Les 8 images d'une pose (rangée de la source), cornes recollées au corps. */
function poseFrames(row) {
  const src = readPng(SRC);
  const frames = Array.from({ length: 8 }, (_, n) =>
    crop(src, [n * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H]),
  );
  const ref = frames[0];
  const refTop = bodyTop(ref);
  for (const img of frames) {
    const top = bodyTop(img);
    const dy = top - refTop;
    // Haut de l'image (jusqu'aux bases des cornes) : celui de l'image 0, décalé de dy.
    for (let y = 0; y <= top + HORN_ROWS_BELOW_TOP; y++) {
      const from = y - dy;
      for (let x = 0; x < FRAME_W; x++) {
        const i = (y * FRAME_W + x) * 4;
        if (from < 0) img.data.fill(0, i, i + 4);
        else ref.data.copy(img.data, i, (from * FRAME_W + x) * 4, (from * FRAME_W + x) * 4 + 4);
      }
    }
  }
  return frames;
}

export const EYE_BOSS = { anim: 'eye_boss', w: FRAME_W, h: FRAME_H, frames: () => poseFrames(0) };
export const EYE_BOSS_RAGE = {
  anim: 'eye_boss_rage',
  w: FRAME_W,
  h: FRAME_H,
  frames: () => poseFrames(1),
};
