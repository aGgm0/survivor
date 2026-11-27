/* global console */
// Atlas des monstres faits maison à partir du pack 0x72 (CC0) : `node tools/sprites/monsters.mjs`.
// Une rangée par monstre (8 images : 4 au repos puis 4 en course), chargée en plus de l'atlas du
// pack (data/sprites.ts : MONSTERS_ATLAS_URLS) : public/assets/sprites/monsters/monsters.png et
// monsters_list (même format que tile_list du pack). Ajouter un monstre = un module ici.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng, writePng } from '../ui/png.mjs';
import { ARMORED_DEMON } from './armored-demon.mjs';
import { SWARM_DEMON } from './swarm-demon.mjs';
import { TANK_DEMON } from './tank-demon.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ATLAS = join(ROOT, 'public', 'assets', 'sprites', '0x72', '0x72_DungeonTilesetII_v1.7.png');
const OUT_DIR = join(ROOT, 'public', 'assets', 'sprites', 'monsters');
/** Dans l'ordre des rangées : un nouveau monstre s'ajoute en bas (les autres ne bougent pas). */
const MONSTERS = [TANK_DEMON, SWARM_DEMON, ARMORED_DEMON];

const atlas = readPng(ATLAS);
const width = Math.max(...MONSTERS.map((m) => m.w * 8));
const height = MONSTERS.reduce((sum, m) => sum + m.h, 0);
const out = { width, height, data: Buffer.alloc(width * height * 4) };
const list = [];
let rowY = 0;
for (const m of MONSTERS) {
  m.frames(atlas).forEach((f, n) => {
    for (let y = 0; y < m.h; y++) {
      f.data.copy(out.data, ((rowY + y) * width + n * m.w) * 4, y * m.w * 4, (y + 1) * m.w * 4);
    }
    const anim = n < 4 ? 'idle' : 'run';
    list.push(`${m.anim}_${anim}_anim_f${n % 4} ${n * m.w} ${rowY} ${m.w} ${m.h}`);
  });
  rowY += m.h;
}
mkdirSync(OUT_DIR, { recursive: true });
writePng(join(OUT_DIR, 'monsters.png'), out);
writeFileSync(join(OUT_DIR, 'monsters_list'), `${list.join('\n')}\n`);
console.log(`Atlas des monstres : ${MONSTERS.length} monstres, ${OUT_DIR}`);
