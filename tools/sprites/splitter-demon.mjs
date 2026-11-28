// Le Diviseur (0.4, bloc B, fiche validée le 2026-11-29) : des siamois. Le parent est un démon à
// deux têtes sur un seul corps ; à sa mort, il se sépare en 2 petits démons à une tête. Base : le
// `goblin` du pack 0x72 (CC0), repeint en rose-magenta, petites cornes d'os.
// - parent : 2 gobelins qui se chevauchent (la 2e tête 1 px plus haute), les traits sombres
//   entre les deux corps effacés sous les têtes (corps commun) ;
// - enfant : un seul gobelin.
// 8 images (4 au repos puis 4 en course). Atlas : `node tools/sprites/monsters.mjs`.
import { Buffer } from 'node:buffer';
import { crop } from '../ui/png.mjs';

/** x des 8 images du goblin dans l'atlas (y 40, 16 × 16), d'après tile_list_v1.7. */
const FRAMES_X = [368, 384, 400, 416, 432, 448, 464, 480];
const FRAMES_Y = 40;
const GOBLIN = 16;

const INK = '222222';
const BONE = 'efe4c8';
const SKIN = 'd45aa0';
/** Couleurs du goblin → démon rose-magenta (le blanc des yeux est gardé) */
const PAINT = {
  '3d734f': SKIN, // peau
  '5c7a56': 'e88cc0', // peau claire
  314152: '9a2a72', // ombre
  '3e5442': '9a2a72', // ombre
};

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (d, i) =>
  [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');

function blank(width, height) {
  return { width, height, data: Buffer.alloc(width * height * 4) };
}

/** Accès aux pixels d'une image. */
function pixels(img) {
  const { width, height, data } = img;
  const idx = (x, y) => (y * width + x) * 4;
  const inside = (x, y) => x >= 0 && x < width && y >= 0 && y < height;
  return {
    get: (x, y) => (inside(x, y) && data[idx(x, y) + 3] ? hexOf(data, idx(x, y)) : ''),
    set: (x, y, hex) => inside(x, y) && data.set([...rgb(hex), 255], idx(x, y)),
    top() {
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (this.get(x, y)) return y;
      return 0;
    },
  };
}

/** Le goblin de l'image n, repeint. */
function goblin(atlas, n) {
  const img = crop(atlas, [FRAMES_X[n], FRAMES_Y, GOBLIN, GOBLIN]);
  const p = pixels(img);
  for (let y = 0; y < GOBLIN; y++)
    for (let x = 0; x < GOBLIN; x++) {
      const to = PAINT[p.get(x, y)];
      if (to) p.set(x, y, to);
    }
  return img;
}

/** Colle `src` dans `dst` en (dx, dy) : seuls les pixels opaques sont copiés. */
function blit(dst, src, dx, dy) {
  const s = pixels(src);
  const d = pixels(dst);
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++) {
      const hex = s.get(x, y);
      if (hex) d.set(dx + x, dy + y, hex);
    }
}

/** 2 petites cornes d'os sur une tête dont le bord gauche est en x0 (la tête fait 9 px). */
function horns(img, x0, top) {
  const p = pixels(img);
  for (const x of [x0 + 5, x0 + 11]) {
    p.set(x, top - 2, INK);
    p.set(x, top - 1, BONE);
  }
}

/** Enfant : un gobelin, 2 px de marge en haut pour les cornes. 16 × 18. */
function childFrame(atlas, n) {
  const img = blank(16, 18);
  blit(img, goblin(atlas, n), 0, 2);
  horns(img, 0, pixels(img).top());
  return img;
}

/** Parent : 2 gobelins collés (la 2e tête 1 px plus haute), corps commun. 22 × 18. */
function parentFrame(atlas, n) {
  const img = blank(22, 18);
  const g = goblin(atlas, n);
  blit(img, g, 0, 3);
  blit(img, g, 6, 2);
  const p = pixels(img);
  const top = p.top();
  // Coutures : sous les têtes, un trait sombre entre deux pixels de peau devient de la peau.
  for (let y = top + 3; y < img.height; y++)
    for (let x = 7; x < 12; x++) {
      const left = p.get(x - 1, y);
      const right = p.get(x + 1, y);
      if (p.get(x, y) === INK && left && right && left !== INK && right !== INK) p.set(x, y, SKIN);
    }
  horns(img, 0, top + 1);
  horns(img, 6, top);
  return img;
}

export const SPLITTER_DEMON = {
  anim: 'splitter_demon',
  w: 22,
  h: 18,
  frames: (atlas) => FRAMES_X.map((_, n) => parentFrame(atlas, n)),
};

export const SPLITTER_CHILD = {
  anim: 'splitter_child',
  w: 16,
  h: 18,
  frames: (atlas) => FRAMES_X.map((_, n) => childFrame(atlas, n)),
};
