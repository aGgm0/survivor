/* global console */
// Persos repeints à partir des héros du pack 0x72 (CC0) : `node tools/sprites/heroes.mjs`.
// Trois paires se ressemblaient (même robe, même tunique, même peau) : un perso de chaque paire
// change de couleurs, couleur par couleur, le dessin restant au pixel près. Couleurs choisies le
// 2026-12-06 sur la planche tools/sprites/hero-colors-preview.html (variantes A).
//
// Sortie : public/assets/sprites/heroes/heroes.png (une rangée de 8 images de 16 × 28 par perso :
// 4 au repos puis 4 en course) et heroes_list (même format que tile_list du pack), chargés en plus
// de l'atlas du pack (data/sprites.ts : HEROES_ATLAS_URLS). Les portraits de l'écran de choix
// lisent la même image (CSS : .character-portrait.is-recolored).
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crop, readPng, writePng } from '../ui/png.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ATLAS = join(ROOT, 'public', 'assets', 'sprites', '0x72', '0x72_DungeonTilesetII_v1.7.png');
const OUT_DIR = join(ROOT, 'public', 'assets', 'sprites', 'heroes');
const W = 16;
const H = 28;
/** x de la 1re image de repos des héros dans l'atlas du pack (tile_list_v1.7) */
const FIRST_X = 128;

/** Dans l'ordre des rangées : un nouveau perso s'ajoute en bas (data/sprites.ts lit leur rang). */
const HEROES = [
  {
    // Pyromancien : robe rouge braise (le mage de l'Arcaniste garde sa robe bleue)
    anim: 'pyromancer_hero',
    y: 132, // wizzard_f
    map: { '5698cc': 'da4e38', '5956bd': '9f294e' },
  },
  {
    // Runiste : tunique violette (l'elfe de l'Archère garde sa tunique verte)
    anim: 'runist_hero',
    y: 36, // elf_m
    map: { '4ba747': '8a63d2', '3d734f': '5f2d56', 314152: '3a1c38' },
  },
  {
    // Tempêtiste : peau bleu orage (le lézard de la Piégeuse garde sa peau verte)
    anim: 'stormcaller_hero',
    y: 228, // lizard_m
    map: { '4ba747': '5698cc', '3d734f': '5956bd' },
  },
];

function hex(data, i) {
  return [data[i], data[i + 1], data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function recolor(frame, map) {
  for (let i = 0; i < frame.data.length; i += 4) {
    if (frame.data[i + 3] === 0) continue;
    const to = map[hex(frame.data, i)];
    if (!to) continue;
    for (let k = 0; k < 3; k++) frame.data[i + k] = parseInt(to.slice(k * 2, k * 2 + 2), 16);
  }
  return frame;
}

const atlas = readPng(ATLAS);
const out = {
  width: W * 8,
  height: H * HEROES.length,
  data: Buffer.alloc(W * 8 * H * HEROES.length * 4),
};
const list = [];
HEROES.forEach((hero, row) => {
  for (let n = 0; n < 8; n++) {
    const frame = recolor(crop(atlas, [FIRST_X + n * W, hero.y, W, H]), hero.map);
    for (let y = 0; y < H; y++) {
      frame.data.copy(
        out.data,
        ((row * H + y) * out.width + n * W) * 4,
        y * W * 4,
        (y + 1) * W * 4,
      );
    }
    const anim = n < 4 ? 'idle' : 'run';
    list.push(`${hero.anim}_${anim}_anim_f${n % 4} ${n * W} ${row * H} ${W} ${H}`);
  }
});
mkdirSync(OUT_DIR, { recursive: true });
writePng(join(OUT_DIR, 'heroes.png'), out);
writeFileSync(join(OUT_DIR, 'heroes_list'), `${list.join('\n')}\n`);
console.log(`Persos repeints : ${HEROES.length}, ${OUT_DIR} (${out.width} × ${out.height})`);
