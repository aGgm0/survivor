/* global console */
// Golem orange du pack « Golems » (version gratuite) pour le Blindé (0.4, bloc B, choisi le
// 2026-11-27) : `node tools/sprites/import-golem.mjs`.
// Licence du pack : usage permis (même commercial), mais NI redistribution NI modification. Donc :
// - les images sont copiées TELLES QUELLES (pas de teinte, pas de retouche, pas de recollage) ;
// - le dossier public/assets/sprites/golems/ est ignoré par git : seul le zip itch l'emporte ;
// - la seule chose à nous est la liste qui découpe chaque image (90 × 64) autour du golem, à la
//   même taille pour toutes, pour que ses pieds touchent le bas (format tile_list du pack 0x72).
// Sans le pack, le jeu montre le démon en armure (tools/sprites/armored-demon.mjs) à la place.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng } from '../ui/png.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(
  ROOT,
  'tools/sprites/golems-pack/Golems_Free_Version/Golem_1/Orange/No_Swoosh_VFX',
);
const OUT = join(ROOT, 'public/assets/sprites/golems');
const FRAME_W = 90;
/** Animation du pack → nom dans le jeu (idle / run comme les autres ennemis). */
const ANIMS = [
  { file: 'Golem_1_idle.png', anim: 'golem_idle_anim' },
  { file: 'Golem_1_walk.png', anim: 'golem_run_anim' },
];

if (!existsSync(SRC)) throw new Error(`Pack Golems absent : ${SRC}`);

// Cadre commun : le plus petit rectangle qui contient le golem dans TOUTES les images des deux
// animations (position dans l'image de 90 × 64) : il ne saute pas d'une image à l'autre.
let x0 = FRAME_W;
let x1 = 0;
let y0 = Infinity;
let y1 = 0;
const images = ANIMS.map((a) => readPng(join(SRC, a.file)));
for (const img of images) {
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      if (!img.data[(y * img.width + x) * 4 + 3]) continue;
      const fx = x % FRAME_W;
      x0 = Math.min(x0, fx);
      x1 = Math.max(x1, fx);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
}
const w = x1 - x0 + 1;
const h = y1 - y0 + 1;

mkdirSync(OUT, { recursive: true });
ANIMS.forEach((a, i) => {
  copyFileSync(join(SRC, a.file), join(OUT, a.file));
  const frames = images[i].width / FRAME_W;
  const list = Array.from(
    { length: frames },
    (_, f) => `${a.anim}_f${f} ${f * FRAME_W + x0} ${y0} ${w} ${h}`,
  );
  writeFileSync(join(OUT, `${a.file.replace('.png', '')}_list`), `${list.join('\n')}\n`);
  console.log(`${a.anim} : ${frames} images de ${w} × ${h}`);
});
console.log(`Golem copié (sans modification) : ${OUT}`);
