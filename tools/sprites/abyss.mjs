// L'autre monde du boss secret (cran IV, 0.5.2), dessiné pour la planche buildings-preview.html :
// une île de pierre brisée qui flotte dans un vide rouge. Tout est calculé en gros pixels (2 px
// en jeu), une fois ; à chaque frame on ne fait que copier des images. Pas encore dans le jeu.
/* global document */

/** px en jeu d'un pixel dessiné */
export const PX = 2;
/** Rayon de l'île (px en jeu) à chaque phase : elle s'effondre à 66 % et 33 % des PV du boss */
export const RADII = [620, 500, 380];
const CLIFF = 130;

function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
/** Bruit lisse : 4 coins au hasard, mélangés */
function noise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u;
  const low = hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u;
  return top * (1 - v) + low * v;
}
const fbm = (x, y) =>
  noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const STONE = ['#33262f', '#3b2c36', '#2c2029', '#46323c'].map(rgb);
const JOINT = rgb('#1a1118');
const RIM = rgb('#8a5a5c');
const CRACK = ['#c8461e', '#8a2418', '#4e1a1c'].map(rgb);
const ROCK = ['#4a2c34', '#38202a', '#2a1620', '#1c0e16'].map(rgb);
const VOID = ['#0b0308', '#1a060e', '#2e0a14', '#48101a', '#641820'].map(rgb);

function paint(w, h, color) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = color(x, y);
      if (c) image.data.set([c[0], c[1], c[2], 255], (y * w + x) * 4);
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Île ronde de `radius` px, sa falaise dessous. `cx`, `cy` : son centre dans l'image. */
export function island(radius, seed) {
  const r = radius / PX;
  const pad = 14;
  const size = Math.ceil((r + pad) * 2);
  const c = size / 2;
  // Le bord dentelé dépasse toujours du cercle : le sol jouable est entier
  const edgeAt = (a) => r + 2 + fbm(Math.cos(a) * 5 + seed, Math.sin(a) * 5 + seed) * 11;
  const cliff = Math.min(CLIFF, radius * 0.7) / PX;
  const canvas = paint(size, size + Math.ceil(cliff) + 10, (x, y) => {
    const dx = x - c + 0.5;
    const dy = y - c + 0.5;
    const d = Math.hypot(dx, dy);
    const edge = edgeAt(Math.atan2(dy, dx));
    if (d < edge) {
      const crack = Math.abs(fbm(x / 46 + seed, y / 46) - 0.5);
      const near = d / r; // les fissures s'ouvrent vers le bord
      if (crack < near * near * 0.006) return CRACK[0];
      if (crack < 0.001 + near * near * 0.01) return CRACK[1];
      if (crack < 0.004 + near * near * 0.014) return CRACK[2];
      if (edge - d < 2.5) return RIM;
      const row = Math.floor(y / 16);
      const col = Math.floor((x + (row % 2) * 8) / 16);
      if (y % 16 === 0 || (x + (row % 2) * 8) % 16 < 1) return JOINT;
      if (hash(x * 0.7, y * 1.3) > 0.985) return JOINT;
      return STONE[Math.floor(hash(col + seed, row) * 3.3)];
    }
    // Falaise : sous le bord d'en bas, de plus en plus courte vers les côtés
    if (dy < 0 || Math.abs(dx) > r) return null;
    const under = dy - Math.sqrt(Math.max(0, (r + 6) ** 2 - dx * dx));
    const depth = cliff * (1 - (dx / r) ** 2) * (0.45 + 0.75 * fbm(x / 9 + seed, 3));
    if (under > depth) return null;
    const shade = under / cliff + (fbm(x / 6, y / 22 + seed) - 0.5) * 0.7;
    if (Math.abs(fbm(x / 14 + seed, y / 30) - 0.5) < 0.012 && under < depth * 0.6) return CRACK[1];
    return ROCK[Math.max(0, Math.min(3, Math.floor(shade * 4)))];
  });
  return { canvas, cx: c, cy: c };
}

/** Le vide : nuées rouges en bandes nettes, plus claires vers le bas */
export function buildAbyss() {
  const sky = paint(800, 520, (x, y) => {
    const n = fbm(x / 110, y / 60) * 0.75 + (y / 520) * 0.5 + (hash(x, y) - 0.5) * 0.03;
    return VOID[Math.max(0, Math.min(4, Math.floor(n * 5.2 - 0.9)))];
  });
  const rocks = Array.from({ length: 16 }, (_, i) => {
    const a = i * 2.4;
    return {
      ...island(26 + hash(i, 4) * 70, i * 3.7 + 9),
      x: Math.cos(a) * (800 + hash(i, 1) * 420),
      y: Math.sin(a) * (760 + hash(i, 2) * 300),
      bob: hash(i, 3) * 6,
    };
  });
  return { sky, rocks, islands: RADII.map((r) => island(r, 2)) };
}

/**
 * Dessine l'autre monde centré sur l'île, la caméra en (camX, camY). `fall` : 0 à 1, avancement de
 * l'effondrement de la phase d'avant (l'anneau perdu tombe dans le vide).
 */
export function drawAbyss(ctx, abyss, view, phase, fall, time) {
  const { w, h, camX, camY } = view;
  ctx.imageSmoothingEnabled = false;
  // Le ciel bouge peu : il est loin
  const sx = Math.max(-160, Math.min(160, camX * 0.15));
  const sy = Math.max(-150, Math.min(150, camY * 0.15));
  ctx.drawImage(abyss.sky, w / 2 - 800 - sx, h / 2 - 520 - sy, 1600, 1040);
  const put = (o, x, y) =>
    ctx.drawImage(
      o.canvas,
      Math.round(w / 2 - camX + x - o.cx * PX),
      Math.round(h / 2 - camY + y - o.cy * PX),
      o.canvas.width * PX,
      o.canvas.height * PX,
    );
  for (const r of abyss.rocks) put(r, r.x, r.y + Math.round(Math.sin(time * 0.8 + r.bob) * 5) * PX);
  if (phase > 0 && fall < 1) {
    ctx.globalAlpha = 1 - fall;
    put(abyss.islands[phase - 1], Math.sin(time * 60) * 3 * (1 - fall), fall * fall * 420);
    ctx.globalAlpha = 1;
  }
  put(abyss.islands[phase], 0, 0);
  // Braises qui montent du vide
  for (let i = 0; i < 90; i++) {
    const speed = 30 + hash(i, 7) * 60;
    const x = hash(i, 8) * (w + 200) - 100 - ((camX * 0.6) % 200) + Math.sin(time + i) * 14;
    const y = h + 20 - ((time * speed + hash(i, 9) * (h + 40)) % (h + 40));
    ctx.fillStyle = i % 3 === 0 ? '#ffb060' : '#e8482a';
    const s = i % 4 === 0 ? 4 : 2;
    ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, s, s);
  }
}
