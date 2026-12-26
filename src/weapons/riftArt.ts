// Crevasse de la Faille (lave) et du Gouffre (abîme), voir RIFT_LOOK. Purement visuel : sa longueur
// et sa largeur sont celles de la zone qui blesse. La fente est peinte une seule fois, pixel par
// pixel, dans une petite image ; en jeu on en copie des tranches (15 crevasses à l'écran, au pire).

import { RIFT_LOOK as LOOK, type RiftPalette } from '../data/feel';

const TAU = Math.PI * 2;
const { width: W, height: H } = LOOK.art;

/** Hasard stable : même valeur pour les mêmes entrées */
export function hash(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Bruit lissé de 0 à 1 le long de la fente, un point tous les `step` px ; se répète sur W. */
function noise(x: number, step: number, seed: number): number {
  const cells = W / step;
  const i = Math.floor(x / step);
  const t = x / step - i;
  const a = hash(i % cells, seed);
  const b = hash((i + 1) % cells, seed);
  return a + (b - a) * t * t * (3 - 2 * t);
}

export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/**
 * Une image de la fente. `phase` (0 à 1) fait couler le fond ; `hot` : elle vient de s'ouvrir, tout
 * est chauffé à blanc.
 */
function paint(
  palette: RiftPalette,
  phase: number,
  hot: boolean,
  core = 0,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(W, H);
  const put = (x: number, y: number, color: string, alpha = 1): void => {
    if (y < 0 || y >= H) return;
    const o = (y * W + x) * 4;
    const [r, g, b] = rgb(color);
    image.data[o] = r;
    image.data[o + 1] = g;
    image.data[o + 2] = b;
    image.data[o + 3] = Math.round(alpha * 255);
  };
  const { depth, stone, wall } = palette;
  for (let x = 0; x < W; x++) {
    const mid = H / 2 + (noise(x, 20, 1) - 0.5) * 7;
    // Bords déchiquetés : une grande ondulation, plus des dents de 2 px
    const teeth = (seed: number) => (hash(Math.floor(x / 2), seed) - 0.5) * 2.4;
    const top = Math.round(mid - 4 - noise(x, 10, 2) * 4 - teeth(3));
    const bottom = Math.round(mid + 4 + noise(x, 10, 4) * 4 + teeth(5));

    // Sol qui rougeoie autour, en damier
    for (let y = top - 9; y <= bottom + 9; y++)
      if ((x + y) % 2 === 0) put(x, y, palette.glow, hot ? 0.5 : 0.22);

    // Dalles de pierre soulevées de chaque côté, avec un trou entre deux
    for (const side of [-1, 1]) {
      const block = Math.floor(x / 8);
      const inBlock = x % 8;
      const tall = 3 + Math.floor(hash(block, side + 7) * 5);
      if (inBlock === 7 || hash(block, side + 11) < 0.18) continue;
      for (let k = 1; k <= tall; k++) {
        const outer = k === tall;
        const lit = side < 0 ? outer : k === 1;
        const dark = side < 0 ? k === 1 : outer;
        const tone = lit || inBlock === 0 ? stone[0] : dark || inBlock === 6 ? stone[2] : stone[1];
        put(x, side < 0 ? top - k : bottom + k, tone);
      }
    }

    // Fissures fines qui partent sur les côtés
    if (hash(Math.floor(x / 3), 21) < 0.13) {
      const side = hash(Math.floor(x / 3), 22) < 0.5 ? -1 : 1;
      const reach = 8 + Math.floor(hash(Math.floor(x / 3), 23) * 6);
      if (x % 3 === 0)
        for (let k = 1; k <= reach; k++) {
          const bend = Math.round((hash(x, k + 40) - 0.5) * 1.4 + k * 0.25);
          put((x + bend + W) % W, side < 0 ? top - k : bottom + k, depth[k < reach / 2 ? 3 : 1]);
        }
    }

    // Dedans : la paroi du fond d'abord (on voit l'épaisseur du sol), puis la lave ou le vide
    for (let y = top; y <= bottom; y++) {
      const fromTop = y - top;
      if (!hot && fromTop < 3) {
        put(x, y, wall[fromTop] ?? wall[2]);
        continue;
      }
      const edge = Math.min(fromTop - 2, bottom - y) / 5;
      const flow =
        Math.sin((x / W) * TAU * 14 + y * 0.9 + phase * TAU) * 0.22 +
        Math.sin((x / W) * TAU * 31 - y * 1.7 - phase * TAU) * 0.16;
      const heat = hot ? 0.75 + edge * 0.4 : palette.heat + edge * core + flow;
      const i = Math.max(0, Math.min(depth.length - 1, Math.floor(heat * depth.length)));
      put(x, y, depth[i] ?? depth[0]);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

interface RiftFrames {
  readonly flow: readonly HTMLCanvasElement[];
  readonly cool: readonly HTMLCanvasElement[];
  readonly hot: HTMLCanvasElement;
}

const cache = new Map<RiftPalette, RiftFrames | null>();

/** Images d'une palette, peintes à la première crevasse ; null hors du navigateur (tests). */
function framesOf(palette: RiftPalette): RiftFrames | null {
  const known = cache.get(palette);
  if (known !== undefined) return known;
  let frames: RiftFrames | null = null;
  if (typeof document !== 'undefined') {
    const flow: HTMLCanvasElement[] = [];
    const cool: HTMLCanvasElement[] = [];
    for (let i = 0; i < LOOK.frames; i++) {
      const bright = paint(palette, i / LOOK.frames, false, palette.core);
      const dark = paint(palette, i / LOOK.frames, false, palette.coolCore);
      if (bright) flow.push(bright);
      if (dark) cool.push(dark);
    }
    const hot = paint(palette, 0, true);
    if (hot && flow.length === LOOK.frames) frames = { flow, cool, hot };
  }
  cache.set(palette, frames);
  return frames;
}

/** Une crevasse à dessiner : `since` s depuis son ouverture, `left` s avant sa fin. */
export interface Rift {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  reach: number;
  half: number;
  travel: number;
  since: number;
  left: number;
  seed: number;
}

/** Largeur (0 à 1) à `u` de sa longueur : elle s'élargit vite, puis finit en pointe. */
function taper(u: number): number {
  return Math.min(1, 0.5 + u * 5, 0.12 + (1 - u) * 4.5);
}

/** Ouverture (0 à 1, un peu plus au moment où ça craque) d'un point ouvert depuis `t` s */
function opening(t: number, left: number): number {
  const p = Math.min(1, t / LOOK.openTime);
  const pop = 1 + LOOK.pop * Math.sin(Math.min(1, t / (LOOK.openTime * 2.5)) * Math.PI);
  const shut = Math.min(1, Math.max(0, left) / LOOK.closeTime);
  return p * pop * (1 - (1 - shut) * (1 - shut));
}

/** Au sol, sous la horde : la fente. */
export function drawRift(ctx: CanvasRenderingContext2D, rift: Rift, palette: RiftPalette): void {
  const frames = framesOf(palette);
  if (!frames) return;
  const { reach, travel, since, left, seed } = rift;
  // `zoneHeight` px d'art = la largeur de la zone qui blesse
  const scale = (rift.half * 2) / LOOK.art.zoneHeight;
  const slice = LOOK.slice * scale;
  const count = Math.ceil(reach / slice);
  const offset = Math.floor(hash(seed, 1) * (W / LOOK.slice));
  const frame = Math.floor(since * LOOK.fps) % LOOK.frames;
  const flow = frames.flow[frame] ?? frames.hot;
  const cool = frames.cool[frame] ?? flow;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(rift.x, rift.y);
  ctx.rotate(Math.atan2(rift.dirY, rift.dirX));
  // Vers la gauche : retournée dans sa hauteur, pour garder la paroi du fond en haut
  if (rift.dirX < 0) ctx.scale(1, -1);
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const t = since - u * travel;
    if (t < 0) break;
    const open = taper(u) * opening(t, left);
    if (open <= 0) continue;
    const image =
      t < LOOK.hotTime || left < LOOK.flashTime ? frames.hot : t < LOOK.coolTime ? flow : cool;
    const h = H * scale * open;
    const sx = ((offset + i) * LOOK.slice) % W;
    // +0,5 px : pas de trait entre deux tranches une fois tournées
    ctx.drawImage(image, sx, 0, LOOK.slice, H, i * slice, -h / 2, slice + 0.5, h);
  }
  ctx.restore();
}

/** Une flamme en carrés de pixels, droite vers le haut de l'écran. */
export function drawJet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  wide: number,
  colors: readonly string[],
): void {
  const p = LOOK.pixel;
  const rows = Math.floor(height / p);
  for (let k = 0; k < rows; k++) {
    const up = k / rows;
    const cells = Math.max(1, Math.round(wide * (1 - up)));
    ctx.fillStyle = colors[Math.min(colors.length - 1, Math.floor(up * colors.length))] ?? '';
    const sway = Math.round(Math.sin(k * 0.9 + x) * up * 1.5) * p;
    ctx.fillRect(
      Math.round(x + sway - (cells * p) / 2),
      Math.round(y - (k + 1) * p),
      cells * p,
      p + 0.5,
    );
  }
}

/** Par-dessus la horde : jets au passage de la fente et braises (lave), ou poussière aspirée (abîme). */
export function drawRiftSparks(
  ctx: CanvasRenderingContext2D,
  rift: Rift,
  palette: RiftPalette,
  pullRange: number,
): void {
  const { x, y, dirX, dirY, reach, half, travel, since, left, seed } = rift;
  const count = Math.round(reach / LOOK.jetEvery);
  const fade = Math.min(1, Math.max(0, left) / LOOK.closeTime);
  const p = LOOK.pixel;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.3 + hash(seed, i) * 0.4) / count;
    const t = since - u * travel;
    if (t < 0) break;
    const px = x + dirX * reach * u;
    const py = y + dirY * reach * u;
    // Jaillit quand la fente passe
    const burst = t / LOOK.jetTime;
    if (burst < 1) {
      const height = LOOK.jetHeight * (0.6 + hash(seed + 5, i) * 0.6) * Math.sin(burst * Math.PI);
      drawJet(ctx, px, py, height, 3, palette.jet);
    }
    if (pullRange > 0) {
      // Abîme : des grains venus des deux côtés tombent dedans, de plus en plus vite
      for (const side of [-1, 1]) {
        const k = (since * LOOK.dustRate + hash(seed + i, side + 3)) % 1;
        const away = side * (half * 0.3 + (half + pullRange) * (1 - k * k));
        ctx.globalAlpha = fade * k;
        ctx.fillStyle = palette.jet[k > 0.6 ? 0 : 1] ?? '';
        ctx.fillRect(Math.round(px - dirY * away), Math.round(py + dirX * away), p, p);
      }
    } else {
      // Lave : une braise monte et s'éteint
      const k = (since * LOOK.emberRate + hash(seed + i, 9)) % 1;
      const drift = Math.sin(k * 5 + i) * 6 + (hash(seed + i, 10) - 0.5) * half;
      ctx.globalAlpha = fade * (1 - k);
      ctx.fillStyle = palette.jet[k < 0.4 ? 0 : 1] ?? '';
      ctx.fillRect(Math.round(px + drift), Math.round(py - k * LOOK.emberRise), p, p);
    }
    ctx.globalAlpha = 1;
  }
}
