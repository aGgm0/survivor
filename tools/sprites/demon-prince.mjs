// Prince des démons, boss secret du cran IV (0.5.2). Design fait sur demande de l'utilisateur,
// livré en planche (tools/sprites/src/demon-prince.png : rangée 1 = marche, rangée 2 = attaque,
// griffes levées puis abattues, rangée 3 = marche enragée ; 8 images de 64 × 72, 15 couleurs,
// pieds sur la dernière ligne). Prise telle quelle, sans retouche.
//
// Atlas : `node tools/sprites/monsters.mjs`.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crop, readPng } from '../ui/png.mjs';

const SRC = join(dirname(fileURLToPath(import.meta.url)), 'src', 'demon-prince.png');
const W = 64;
const H = 72;

const row = (anim, n) => ({
  anim,
  w: W,
  h: H,
  fullCycle: true,
  frames: () => {
    const src = readPng(SRC);
    return Array.from({ length: 8 }, (_, k) => crop(src, [k * W, n * H, W, H]));
  },
});

export const DEMON_PRINCE = row('demon_prince', 0);
export const DEMON_PRINCE_ATTACK = row('demon_prince_attack', 1);
export const DEMON_PRINCE_RAGE = row('demon_prince_rage', 2);
