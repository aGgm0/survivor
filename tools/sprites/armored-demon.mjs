// Le Blindé (0.4, bloc B) : un gros démon en armure, à la corpulence du tank (32 × 36). Base : le
// `big_zombie` du pack 0x72 (CC0) pour le corps et l'animation, mais la silhouette change pour qu'il
// ne ressemble plus au pack (retour du 2026-11-27 : « faut les rendre plus uniques ») :
// - la masse verte qui flotte au-dessus de sa tête est retirée ;
// - heaume en dôme au-dessus d'un visage de démon comme celui du tank (yeux, défenses) ;
// - grandes cornes de bélier qui partent sur les côtés du heaume ;
// - épaulières d'acier à pointe ;
// - corps de démon rouge, ceinture et jambières de fer (le plastron et la « mâchoire » de fer
//   essayés le 2026-11-27 ont été retirés : « bizarre »).
// Toutes les pièces sont placées par rapport au trait du haut de la tête, retrouvé dans chaque
// image : la tête monte, descend et s'écrase différemment d'une image à l'autre.
// 8 images de 32 × 36 (4 au repos puis 4 en course). Atlas : `node tools/sprites/monsters.mjs`.
import { Buffer } from 'node:buffer';
import { crop } from '../ui/png.mjs';

const FRAME_W = 32;
const FRAME_H = 36;
/** x des 8 images du big_zombie dans l'atlas (y 332), d'après tile_list_v1.7. */
const FRAMES_X = [16, 48, 80, 112, 144, 176, 208, 240];
const FRAMES_Y = 332;

const INK = '222222';
const BONE = 'fdf7ed';
const BONE_SHADE = 'c9bfae';
const STEEL = '8a8f9c';
const STEEL_LIGHT = 'b8bcc8';
const STEEL_DARK = '5e6270';
const RECOLOR = {
  aa8d7a: 'da4e38', // peau → rouge des démons
  '775c55': '9f294e', // ombre de la peau → cramoisi
  333333: '4a4e5a', // ceinture → fer
  '483b3a': '2a2a34', // jambes → fer sombre
};
/** La masse verte qui flotte au-dessus de la tête : retirée avec son contour. */
const FLOATING = new Set(['4ba747', '97da3f']);

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (d, i) =>
  [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');

/** Accès simple aux pixels d'une image de 32 × 36. */
function canvas(img) {
  const d = img.data;
  const inside = (x, y) => x >= 0 && x < FRAME_W && y >= 0 && y < FRAME_H;
  const idx = (x, y) => (y * FRAME_W + x) * 4;
  return {
    get: (x, y) => (inside(x, y) && d[idx(x, y) + 3] ? hexOf(d, idx(x, y)) : ''),
    set: (x, y, hex) => inside(x, y) && d.set([...rgb(hex), 255], idx(x, y)),
    clear: (x, y) => inside(x, y) && d.fill(0, idx(x, y), idx(x, y) + 4),
  };
}

/** Trait du haut de la tête : 1re ligne avec 10 pixels de contour d'affilée → [x de gauche, y]. */
function headLine(c) {
  for (let y = 0; y < FRAME_H; y++) {
    let run = 0;
    for (let x = 0; x < FRAME_W; x++) {
      run = c.get(x, y) === INK ? run + 1 : 0;
      if (run >= 10) {
        let left = x;
        while (c.get(left - 1, y) === INK) left--;
        return [left, y];
      }
    }
  }
  throw new Error('tête introuvable');
}

/**
 * Dessine une liste de lignes de pixels à partir de (x0, y0). Caractères : '#' contour, 'S' acier,
 * 'L' acier clair, 'D' acier sombre, 'B' os, 'b' os ombré, 'W' blanc (yeux), '.' rien (on garde).
 */
const SKIN = 'da4e38';
const SKIN_SHADE = '9f294e';
const PALETTE = {
  '#': INK,
  S: STEEL,
  L: STEEL_LIGHT,
  D: STEEL_DARK,
  B: BONE,
  b: BONE_SHADE,
  W: BONE,
  r: SKIN,
  c: SKIN_SHADE,
};
function stamp(c, x0, y0, rows, mirror = false) {
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const hex = PALETTE[ch];
      if (hex) c.set(mirror ? x0 - i : x0 + i, y0 + j, hex);
    }),
  );
}

// Pièces, relatives au coin gauche (hx, hy) du trait du haut de la tête (12 px de large).
/** Dôme du heaume, au-dessus du trait de la tête (3 lignes), de hx à hx + 11. */
const HELM_DOME = ['...######...', '..#LLLLLL#..', '.#LSSSSSSS#.'];
/**
 * Visage, comme celui du tank (retour du 2026-11-27 : « que la tête soit mieux faite, comme le
 * tank ») : peau rouge, ombre sous le heaume, 2 yeux de 2 × 2, bouche centrée avec 2
 * défenses. 10 px de large (entre les 2 contours de la tête), 8 lignes sous le trait du haut.
 */
// Retouches du 2026-11-28 : les 2 yeux de la même taille (2 × 2), bouche centrée entre eux,
// défenses qui descendent vers le sol (pas vers le ciel).
const FACE = [
  'crrrrrrrrr',
  'crcccccccr',
  'crWWrrrWWr',
  'crWWrrrWWr',
  'crrrrrrrrr',
  'crrrrrrrrr',
  'crB#####Br',
  'crBrrrrrBr',
];
/** Corne de bélier gauche : part du bord du heaume et s'enroule vers l'extérieur et le haut. */
const HORN = ['.##...', '#Bb#..', '#B#...', '#Bb##.', '.#bBB#', '..####'];
/** Épaulière gauche à pointe (au-dessus du bras gauche, plus massif). */
const PAULDRON = ['..#...', '.#L#..', '.#S#..', '#LSSS#', '#SSSD#', '#DDDD#', '.####.'];
/** Petite épaulière droite. */
const PAULDRON_RIGHT = ['.#..', '#L#.', '#SS#', '#DS#', '.##.'];

function armoredFrame(atlas, frameX) {
  const img = crop(atlas, [frameX, FRAMES_Y, FRAME_W, FRAME_H]);
  const c = canvas(img);
  const [hx, hy] = headLine(c);
  const orig = canvas({ data: Buffer.from(img.data) });

  for (let y = 0; y < FRAME_H; y++)
    for (let x = 0; x < FRAME_W; x++) {
      const hex = orig.get(x, y);
      if (!hex) continue;
      // Tout ce qui est au-dessus de la tête est la masse verte (et son contour) : retirée.
      if (y < hy || FLOATING.has(hex)) {
        c.clear(x, y);
        continue;
      }
      const to = RECOLOR[hex];
      if (to) c.set(x, y, to);
    }

  // Heaume : dôme au-dessus du trait de la tête, qui devient le bord d'acier du heaume.
  stamp(c, hx, hy - 3, HELM_DOME);
  for (let x = hx + 1; x <= hx + 10; x++) c.set(x, hy, x === hx + 1 ? STEEL_LIGHT : STEEL);
  // Visage redessiné entre les 2 contours de la tête (la tête du big_zombie va du trait du haut
  // jusqu'au trait du cou, 9 lignes plus bas, dans les 8 images). Contour de droite refermé.
  stamp(c, hx + 1, hy + 1, FACE);
  for (let y = hy + 1; y <= hy + 8; y++) c.set(hx + 11, y, INK);

  // Cornes de bélier, de chaque côté du heaume.
  stamp(c, hx - 4, hy - 4, HORN);
  stamp(c, hx + 15, hy - 4, HORN, true);

  // Épaulières : la grosse à gauche (sur le bras), la petite à droite.
  stamp(c, hx - 5, hy + 2, PAULDRON);
  stamp(c, hx + 11, hy + 4, PAULDRON_RIGHT);

  return img;
}

/** Les 8 images du Blindé. */
export function armoredFrames(atlas) {
  return FRAMES_X.map((x) => armoredFrame(atlas, x));
}

export const ARMORED_DEMON = {
  anim: 'armored_demon',
  w: FRAME_W,
  h: FRAME_H,
  frames: armoredFrames,
};
