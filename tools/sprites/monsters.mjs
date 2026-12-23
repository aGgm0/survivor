/* global console, process */
// Atlas des monstres faits maison à partir du pack 0x72 (CC0) : `node tools/sprites/monsters.mjs`.
// Une rangée par monstre (8 images : 4 au repos puis 4 en course, ou un cycle de 8 : `fullCycle`), chargée en plus de l'atlas du
// pack (data/sprites.ts : MONSTERS_ATLAS_URLS) : public/assets/sprites/monsters/monsters.png et
// monsters_list (même format que tile_list du pack). Ajouter un monstre = un module ici.
//
// Retouches à la main : si tools/sprites/hand/<anim>.png existe (ex. charger_demon.png, une bande
// de 8 images côte à côte, 4 au repos puis 4 en course), il est pris TEL QUEL à la place du
// sprite généré : le script n'écrase jamais une retouche. `--export <anim>` écrit la version
// générée dans hand/ pour commencer à retoucher (sans écraser un fichier déjà là).
import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crop, readPng, writePng } from '../ui/png.mjs';
import { CHARGER_DEMON } from './charger-demon.mjs';
import { CHAMPION, CHAMPION_ATTACK } from './champion.mjs';
import { DEMON_PRINCE, DEMON_PRINCE_ATTACK, DEMON_PRINCE_RAGE } from './demon-prince.mjs';
import { EYE_BOSS, EYE_BOSS_RAGE } from './eye-boss.mjs';
import { FIRE_BEAST, FIRE_BEAST_RAGE } from './fire-beast.mjs';
import { KAMIKAZE_DEMON } from './kamikaze-demon.mjs';
import { SHAMAN_DEMON } from './shaman-demon.mjs';
import { SPLITTER_CHILD, SPLITTER_DEMON } from './splitter-demon.mjs';
import { SWARM_DEMON } from './swarm-demon.mjs';
import { TANK_DEMON } from './tank-demon.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ATLAS = join(ROOT, 'public', 'assets', 'sprites', '0x72', '0x72_DungeonTilesetII_v1.7.png');
const OUT_DIR = join(ROOT, 'public', 'assets', 'sprites', 'monsters');
const HAND_DIR = join(ROOT, 'tools', 'sprites', 'hand');
/** Dans l'ordre des rangées : un nouveau monstre s'ajoute en bas (les autres ne bougent pas). */
const MONSTERS = [
  TANK_DEMON,
  SWARM_DEMON,
  CHARGER_DEMON,
  KAMIKAZE_DEMON,
  SPLITTER_DEMON,
  SPLITTER_CHILD,
  SHAMAN_DEMON,
  EYE_BOSS,
  EYE_BOSS_RAGE,
  FIRE_BEAST,
  FIRE_BEAST_RAGE,
  CHAMPION,
  CHAMPION_ATTACK,
  DEMON_PRINCE,
  DEMON_PRINCE_ATTACK,
  DEMON_PRINCE_RAGE,
];

const atlas = readPng(ATLAS);

/** Bande de 8 images (largeur 8 × w) : celle retouchée à la main si elle existe, sinon générée. */
function stripOf(m) {
  const hand = join(HAND_DIR, `${m.anim}.png`);
  if (existsSync(hand)) {
    const img = readPng(hand);
    if (img.width !== m.w * 8 || img.height !== m.h)
      throw new Error(`${hand} : ${img.width} × ${img.height}, attendu ${m.w * 8} × ${m.h}`);
    console.log(`${m.anim} : retouche à la main (${hand})`);
    return Array.from({ length: 8 }, (_, n) => crop(img, [n * m.w, 0, m.w, m.h]));
  }
  return m.frames(atlas);
}

/** `--export <anim>` : la version générée dans hand/, pour commencer une retouche. */
const exportIndex = process.argv.indexOf('--export');
if (exportIndex >= 0) {
  const name = process.argv[exportIndex + 1];
  const m = MONSTERS.find((x) => x.anim === name);
  if (!m) throw new Error(`monstre inconnu : ${name} (${MONSTERS.map((x) => x.anim).join(', ')})`);
  const file = join(HAND_DIR, `${m.anim}.png`);
  if (existsSync(file)) throw new Error(`${file} existe déjà : il n'est pas écrasé`);
  const strip = { width: m.w * 8, height: m.h, data: Buffer.alloc(m.w * 8 * m.h * 4) };
  m.frames(atlas).forEach((f, n) => {
    for (let y = 0; y < m.h; y++)
      f.data.copy(strip.data, (y * m.w * 8 + n * m.w) * 4, y * m.w * 4, (y + 1) * m.w * 4);
  });
  mkdirSync(HAND_DIR, { recursive: true });
  writePng(file, strip);
  console.log(`Exporté pour retouche : ${file} (${m.w * 8} × ${m.h}, 8 images de ${m.w} × ${m.h})`);
}
const width = Math.max(...MONSTERS.map((m) => m.w * 8));
const height = MONSTERS.reduce((sum, m) => sum + m.h, 0);
const out = { width, height, data: Buffer.alloc(width * height * 4) };
const list = [];
let rowY = 0;
for (const m of MONSTERS) {
  stripOf(m).forEach((f, n) => {
    for (let y = 0; y < m.h; y++) {
      f.data.copy(out.data, ((rowY + y) * width + n * m.w) * 4, y * m.w * 4, (y + 1) * m.w * 4);
    }
    const rect = `${n * m.w} ${rowY} ${m.w} ${m.h}`;
    if (m.fullCycle) {
      // Un seul cycle de 8 images : le même au repos et en course
      list.push(`${m.anim}_idle_anim_f${n} ${rect}`, `${m.anim}_run_anim_f${n} ${rect}`);
    } else {
      const anim = n < 4 ? 'idle' : 'run';
      list.push(`${m.anim}_${anim}_anim_f${n % 4} ${rect}`);
    }
  });
  rowY += m.h;
}
mkdirSync(OUT_DIR, { recursive: true });
writePng(join(OUT_DIR, 'monsters.png'), out);
writeFileSync(join(OUT_DIR, 'monsters_list'), `${list.join('\n')}\n`);
console.log(`Atlas des monstres : ${MONSTERS.length} monstres, ${OUT_DIR}`);
