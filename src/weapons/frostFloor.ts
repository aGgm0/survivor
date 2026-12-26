// Aura de givre (fougères de gel qui poussent depuis le bord, vent et flocons) et Zéro absolu
// (cristal de neige géant gravé au sol, pics de glace dressés sur le bord), voir FROST_LOOK.
// Purement visuel : le bord extérieur est exactement le rayon des dégâts. Le sol gelé est peint
// une seule fois par rayon ; le reste dépend du temps de partie.

import { FROST_LOOK as LOOK } from '../data/feel';
import { noise } from './orbArt';
import { hash } from './riftArt';

const TAU = Math.PI * 2;
const floors = new Map<number, HTMLCanvasElement | null>();

/** Branche de givre : une tige, et des barbes des deux côtés, de plus en plus courtes */
function branch(
  put: (x: number, y: number, color: string) => void,
  x: number,
  y: number,
  angle: number,
  length: number,
  barb: number,
  every: number,
  seed: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let s = 0; s <= length; s++) {
    put(x + cos * s, y + sin * s, LOOK.stem);
    if (s === 0 || s % every !== 0) continue;
    const reach = barb * (1 - s / (length + 1)) * (seed < 0 ? 1 : 0.6 + hash(seed, s) * 0.6);
    for (let side = -1; side <= 1; side += 2) {
      const a = angle + (side * TAU) / 6;
      for (let b = 1; b <= reach; b++)
        put(x + cos * s + Math.cos(a) * b, y + sin * s + Math.sin(a) * b, LOOK.barb);
    }
  }
}

/** Sol gelé de rayon `half` pixels d'art */
function paint(half: number, zero: boolean): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = half * 2 + 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const put = (x: number, y: number, color: string): void => {
    if (x * x + y * y > half * half) return;
    ctx.fillStyle = color;
    const px = Math.round(x) + half;
    const py = Math.round(y) + half;
    ctx.clearRect(px, py, 1, 1); // les branches se croisent sans s'additionner
    ctx.fillRect(px, py, 1, 1);
  };
  const band = Math.min(LOOK.band, half * 0.5);
  for (let y = -half; y <= half; y++) {
    for (let x = -half; x <= half; x++) {
      const d = Math.sqrt(x * x + y * y);
      if (d > half) continue;
      // Plus on approche du bord, plus le gel est serré
      const near = Math.max(0, 1 - (half - d) / band);
      const n = noise((Math.atan2(y, x) / TAU + 1) % 1, (d / half) * 2 - 1, 34, zero ? 7 : 3);
      const color =
        d > half - 1 ? LOOK.edge : n < near * 0.75 ? LOOK.frost : zero ? LOOK.deep : LOOK.fill;
      ctx.fillStyle = color;
      ctx.fillRect(x + half, y + half, 1, 1);
    }
  }
  if (zero) {
    // Cristal de neige : 6 bras jusqu'au bord, et un hexagone qui les relie
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + TAU / 12;
      branch(put, Math.cos(a) * 9, Math.sin(a) * 9, a, half - 10, half * 0.34, 9, -1);
      const r = half * 0.42;
      const next = a + TAU / 6;
      const steps = Math.ceil(r);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        put(
          (Math.cos(a) * (1 - t) + Math.cos(next) * t) * r,
          (Math.sin(a) * (1 - t) + Math.sin(next) * t) * r,
          LOOK.barb,
        );
      }
    }
  } else {
    const count = Math.max(8, Math.round((TAU * half) / LOOK.fernEvery));
    for (let k = 0; k < count; k++) {
      const a = ((k + hash(k, 2) * 0.6) / count) * TAU;
      const length = half * (0.2 + hash(k, 5) * 0.26);
      const lean = a + Math.PI + (hash(k, 9) - 0.5) * 0.7;
      branch(put, Math.cos(a) * half, Math.sin(a) * half, lean, length, 7, 4, k + 1);
    }
  }
  return canvas;
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, size = 1): void {
  const p = LOOK.pixel;
  ctx.fillRect(Math.round(x / p) * p, Math.round(y / p) * p, size * p, size * p);
}

/** Pic de glace debout, pointe en haut : face claire à gauche, sombre à droite */
export function drawIcicle(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottom: number,
  height: number,
  wide: number,
  lean: number,
): void {
  const p = LOOK.pixel;
  const rows = Math.max(2, Math.round(height / p));
  const [outline, dark, mid, light] = LOOK.crystal;
  const side = (k: number) =>
    Math.max(1, Math.round((wide / p) * Math.min(1, ((rows - k) / rows) * 1.6)));
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < rows; k++) {
      const w = side(k);
      const cx = Math.round((x + (lean * k) / rows) / p) * p;
      const y = Math.round(bottom / p) * p - (k + 1) * p;
      if (pass === 0) {
        ctx.fillStyle = outline;
        ctx.fillRect(cx - (w + 1) * p, y - (k === rows - 1 ? p : 0), (w * 2 + 2) * p, p * 2);
        continue;
      }
      ctx.fillStyle = k > rows * 0.72 ? light : mid;
      ctx.fillRect(cx - w * p, y, w * p, p);
      ctx.fillStyle = dark;
      ctx.fillRect(cx, y, w * p, p);
    }
  }
}

/** Au sol, sous la horde */
export function drawFrostFloor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
  zero: boolean,
): void {
  const p = LOOK.pixel;
  const half = Math.max(8, Math.round(radius / p));
  const cx = Math.round(x);
  const cy = Math.round(y);
  if (typeof document === 'undefined') {
    ctx.fillStyle = LOOK.fill;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.fill();
  } else {
    const key = half * 2 + (zero ? 1 : 0);
    let floor = floors.get(key);
    if (floor === undefined) floors.set(key, (floor = paint(half, zero)));
    if (floor) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(floor, cx - radius, cy - radius, radius * 2, radius * 2);
    }
  }
  if (zero) {
    // Le froid part du joueur et court le long des 6 bras
    const wave = (time / LOOK.pulse) % 1;
    ctx.fillStyle = LOOK.glint;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + TAU / 12;
      for (let s = 0; s < 9; s++) {
        const d = (wave * 1.15 - s * 0.018) * radius;
        if (d < 18 || d > radius) continue;
        ctx.globalAlpha = (1 - s / 9) * 0.9;
        dot(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, s < 3 ? 2 : 1);
      }
    }
  }
  // Vent : filets de neige qui tournent, chacun à son rayon
  ctx.fillStyle = LOOK.wind;
  for (let k = 0; k < LOOK.gusts; k++) {
    const r0 = radius * (0.38 + (k / LOOK.gusts) * 0.55);
    const head = -time * LOOK.spin * (1.25 - k * 0.12) + k * 2.4;
    const steps = Math.round((r0 * LOOK.gustLength) / 5);
    for (let s = 0; s < steps; s++) {
      const u = s / steps;
      const a = head + u * LOOK.gustLength;
      const r = Math.min(radius - 2, r0 + Math.sin(u * 5 + k) * 5);
      ctx.globalAlpha = (1 - u) * 0.65;
      dot(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  }
  ctx.globalAlpha = 1;
  if (zero) drawIceRim(ctx, x, y, radius, false);
}

/** Zéro absolu : pics de glace sur le bord ; la moitié avant (`front`) passe devant la horde */
export function drawIceRim(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  front: boolean,
): void {
  const count = Math.round((TAU * radius) / LOOK.icicleEvery);
  for (let i = 0; i < count; i++) {
    const a = ((i + hash(i, 4) * 0.5) / count) * TAU;
    const sin = Math.sin(a);
    if (sin > 0 !== front) continue;
    const height = 10 + hash(i, 8) * 14;
    const cos = Math.cos(a);
    drawIcicle(ctx, x + cos * radius, y + sin * radius + 3, height, 4, cos * 6);
  }
}

/** Flocons qui tombent dans le cercle, devant la horde : petits et peu nombreux */
export function drawFlakes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
): void {
  const count = Math.round(radius / LOOK.flakeEvery);
  ctx.fillStyle = LOOK.flake;
  for (let i = 0; i < count; i++) {
    // Une corde du cercle par flocon : il naît sur le bord du haut et finit sur celui du bas
    const across = (hash(i, 1) * 2 - 1) * 0.92;
    const fall = (time * (0.22 + hash(i, 2) * 0.16) + hash(i, 3)) % 1;
    const reach = Math.sqrt(1 - across * across) * radius;
    const px = x + across * radius + Math.sin(time * 1.7 + i) * 5;
    const py = y - reach + fall * reach * 2;
    ctx.globalAlpha = Math.min(1, Math.min(fall, 1 - fall) * 6) * 0.9;
    dot(ctx, px, py);
    if (i % 3 !== 0) continue;
    dot(ctx, px - 4, py);
    dot(ctx, px + 4, py);
    dot(ctx, px, py - 4);
    dot(ctx, px, py + 4);
  }
  ctx.globalAlpha = 1;
}

/** Ennemi gelé par l'aura : trois pics sortent du sol à ses pieds */
export function drawIceBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  feet: number,
  radius: number,
): void {
  drawIcicle(ctx, x - radius * 0.85, feet + 2, radius * 1.1, 4, -3);
  drawIcicle(ctx, x + radius * 0.85, feet + 2, radius * 1.3, 4, 3);
  drawIcicle(ctx, x + radius * 0.1, feet + 4, radius * 0.6, 4, 0);
}
