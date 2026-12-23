/* global console */
// Atlas des apparences des persos (0.5.1) : `node tools/sprites/skins-atlas.mjs`, après une
// modification de skins.mjs. Sortie : public/assets/sprites/skins/skins.png (une rangée de 8 images
// de 28 × 36 par perso, 4 au repos puis 4 en course, dans l'ordre de SKINS) et skins_list (même
// format que tile_list du pack), chargés comme heroes.png (data/sprites.ts : SKINS_ATLAS_URLS).
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crop, readPng, writePng } from '../ui/png.mjs';
import { SKINS, SKIN_H, SKIN_W, skinFrame } from './skins.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ATLAS = join(ROOT, 'public', 'assets', 'sprites', '0x72', '0x72_DungeonTilesetII_v1.7.png');
const OUT_DIR = join(ROOT, 'public', 'assets', 'sprites', 'skins');

const atlas = readPng(ATLAS);
const width = SKIN_W * 8;
const height = SKIN_H * SKINS.length;
const out = { width, height, data: Buffer.alloc(width * height * 4) };
const list = [];
SKINS.forEach((skin, row) => {
  const heroes = Array.from({ length: 8 }, (_, n) => crop(atlas, [128 + n * 16, skin.y, 16, 28]));
  for (let n = 0; n < 8; n++) {
    const frame = Buffer.from(skinFrame(heroes, skin.upgrade, n).data);
    for (let y = 0; y < SKIN_H; y++) {
      const to = ((row * SKIN_H + y) * width + n * SKIN_W) * 4;
      frame.copy(out.data, to, y * SKIN_W * 4, (y + 1) * SKIN_W * 4);
    }
    const anim = n < 4 ? 'idle' : 'run';
    list.push(
      `skin_${skin.id}_${anim}_anim_f${n % 4} ${n * SKIN_W} ${row * SKIN_H} ${SKIN_W} ${SKIN_H}`,
    );
  }
});
mkdirSync(OUT_DIR, { recursive: true });
writePng(join(OUT_DIR, 'skins.png'), out);
writeFileSync(join(OUT_DIR, 'skins_list'), `${list.join('\n')}\n`);
console.log(`Apparences : ${SKINS.length}, ${OUT_DIR} (${width} × ${height})`);
