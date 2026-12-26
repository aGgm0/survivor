// Coup d'estoc (Estoc, Percée céleste et ses rebonds), voir THRUST_LOOKS. Purement visuel : une
// lance d'énergie file jusqu'au bout de la portée, et des ondes en V s'ouvrent derrière elle à la
// largeur exacte du cône qui touche (l'ancien trait fin ne montrait pas la zone).

import type { ThrustLook } from '../data/feel';

/** Hasard stable : même valeur pour les mêmes entrées */
function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Demi-épaisseur (0 à 1) de la lance à `u` de sa longueur : effilée derrière, pointe devant. */
function profile(u: number): number {
  return Math.min(1, u * 1.6, (1 - u) * 5);
}

/** La lance, de `tail` à `front`, en colonnes de pixels : bord, corps, cœur. */
function drawLance(
  ctx: CanvasRenderingContext2D,
  look: ThrustLook,
  tail: number,
  front: number,
  width: number,
  age: number,
): void {
  const p = look.pixel;
  const length = front - tail;
  if (length < p) return;
  const layers = look.lance;
  for (let i = 0; i < layers.length; i++) {
    ctx.fillStyle = layers[i] ?? '';
    const share = 1 - i / layers.length;
    for (let d = 0; d < length; d += p) {
      // Bord qui vibre : de l'énergie, pas une barre
      const shiver = i === 0 ? 0.8 + 0.35 * Math.sin(d * 0.09 - age * 60) : 1;
      const half = Math.round((width * share * shiver * profile(d / length)) / p) * p;
      if (half > 0) ctx.fillRect(tail + d, -half, p + 0.5, half * 2);
    }
  }
}

/** Ondes en V, pointe devant : chacune s'ouvre jusqu'aux bords du cône au passage de la lance. */
function drawWaves(
  ctx: CanvasRenderingContext2D,
  look: ThrustLook,
  range: number,
  halfTan: number,
  age: number,
): void {
  const p = look.pixel;
  for (let i = 0; i < look.waves.length; i++) {
    const share = look.waves[i] ?? 0;
    const t = (age - share * look.lunge) / look.waveTime;
    if (t <= 0 || t >= 1) continue;
    const at = range * share;
    const open = at * halfTan * (1 - (1 - t) * (1 - t));
    ctx.globalAlpha = 1 - t * t;
    ctx.fillStyle = look.wave;
    const count = Math.ceil(open / p);
    for (let k = 0; k <= count; k++) {
      const side = k * p;
      // Épaisse à la pointe, fine sur les bords, et de plus en plus fine
      const thick = p * Math.max(1, Math.round(look.waveWidth * (1 - k / (count + 1)) * (1 - t)));
      const x = at - side * look.sweepBack - thick;
      ctx.fillRect(x, side - p / 2, thick, p + 0.5);
      if (k > 0) ctx.fillRect(x, -side - p / 2, thick, p + 0.5);
    }
  }
  ctx.globalAlpha = 1;
}

/** Filets de vitesse dans le cône, de part et d'autre de la lance. */
function drawStreaks(
  ctx: CanvasRenderingContext2D,
  look: ThrustLook,
  range: number,
  halfTan: number,
  age: number,
): void {
  const p = look.pixel;
  const t = age / look.life;
  ctx.fillStyle = look.wave;
  ctx.globalAlpha = 0.7 * (1 - t);
  for (let i = 0; i < look.streaks; i++) {
    const slope = (hash(i, 1) * 2 - 1) * halfTan * 0.95;
    const from = 0.15 + hash(i, 2) * 0.4;
    const head = range * Math.min(1, from + (age / look.lunge) * 0.35 + t * 0.2);
    const length = range * (0.06 + hash(i, 3) * 0.1) * (1 - t);
    if (head > range * Math.min(1, age / look.lunge)) continue; // jamais devant la lance
    for (let d = Math.max(0, head - length); d < head; d += p)
      ctx.fillRect(d, Math.round((d * slope) / p) * p, p + 0.5, p);
  }
  ctx.globalAlpha = 1;
}

/** Percée céleste : halos traversés par la lance (cercles vus de côté), qui s'élargissent. */
function drawHalos(
  ctx: CanvasRenderingContext2D,
  look: ThrustLook,
  range: number,
  halfTan: number,
  age: number,
): void {
  const p = look.pixel;
  for (let i = 0; i < look.halos.length; i++) {
    const share = look.halos[i] ?? 0;
    const t = (age - share * look.lunge) / look.haloTime;
    if (t <= 0 || t >= 1) continue;
    const at = range * share;
    const ry = Math.min(look.haloMax, at * halfTan) * (0.35 + 0.65 * (1 - (1 - t) ** 3));
    const rx = ry * 0.28;
    const count = Math.ceil((Math.PI * 2 * ry) / (p * 1.3));
    ctx.globalAlpha = 1 - t * t;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const x = at + Math.cos(a) * rx;
      const y = Math.sin(a) * ry;
      // Moitié de devant plus claire : on lit un anneau, pas une ellipse à plat
      ctx.fillStyle = Math.cos(a) > 0 ? look.haloFront : look.haloBack;
      ctx.fillRect(Math.round(x / p) * p, Math.round(y / p) * p, p, p);
    }
  }
  ctx.globalAlpha = 1;
}

/** Au bout : une étoile à 4 branches et des éclats qui partent vers l'avant. */
function drawImpact(
  ctx: CanvasRenderingContext2D,
  look: ThrustLook,
  range: number,
  age: number,
): void {
  const t = (age - look.lunge) / look.impactTime;
  if (t <= 0 || t >= 1) return;
  const p = look.pixel;
  const reach = look.impact * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.625);
  ctx.fillStyle = look.lance[look.lance.length - 1] ?? '';
  for (let d = 0; d < reach; d += p) {
    const thick = d < reach * 0.35 ? p * 2 : p;
    ctx.fillRect(range - d, -thick / 2, p, thick);
    ctx.fillRect(range + d * 0.6, -thick / 2, p, thick);
    ctx.fillRect(range - thick / 2, d, thick, p);
    ctx.fillRect(range - thick / 2, -d - p, thick, p);
  }
  ctx.fillStyle = look.wave;
  for (let i = 0; i < look.shards; i++) {
    const a = (hash(i, 5) - 0.5) * 2.4;
    const far = look.impact * (0.4 + hash(i, 6)) * (1 - (1 - t) * (1 - t));
    const size = t < 0.5 ? p * 1.5 : p;
    ctx.globalAlpha = 1 - t;
    ctx.fillRect(range + Math.cos(a) * far * 0.8, Math.sin(a) * far, size, size);
  }
  ctx.globalAlpha = 1;
}

/** Percée céleste : étincelles en croix le long du passage, qui scintillent et montent. */
function drawStars(
  ctx: CanvasRenderingContext2D,
  look: ThrustLook,
  x: number,
  y: number,
  angle: number,
  range: number,
  age: number,
): void {
  const p = look.pixel;
  const fx = Math.cos(angle);
  const fy = Math.sin(angle);
  for (let i = 0; i < look.stars; i++) {
    const share = (i + hash(i, 7)) / look.stars;
    const start = share * look.lunge + hash(i, 8) * 0.12;
    const t = (age - start) / (look.life - start);
    if (t <= 0 || t >= 1) continue;
    const side = (hash(i, 9) - 0.5) * 90;
    const px = Math.round(x + fx * range * share - fy * side);
    const py = Math.round(y + fy * range * share + fx * side - t * 26);
    const arm = Math.round(Math.sin(t * Math.PI) * (1 + hash(i, 10) * 2)) * p;
    ctx.fillStyle = i % 3 === 0 ? look.wave : look.haloFront;
    ctx.fillRect(px - arm, py, arm * 2 + p, p);
    ctx.fillRect(px, py - arm, p, arm * 2 + p);
  }
}

/** Dessine un estoc parti de (x, y) il y a `age` s ; `arc` et `range` : le cône qui touche. */
export function drawThrust(
  ctx: CanvasRenderingContext2D,
  look: ThrustLook,
  x: number,
  y: number,
  angle: number,
  arc: number,
  range: number,
  age: number,
): void {
  const halfTan = Math.tan(arc / 2);
  const out = Math.min(1, age / look.lunge);
  const front = range * (1 - (1 - out) * (1 - out));
  // L'arrière part après : la lance file et sort par le bout, au lieu de s'effacer sur place
  const leave = Math.max(0, (age - look.hold) / (look.life - look.hold));
  const tail = look.start + (range - look.start) * leave * leave;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  drawStreaks(ctx, look, range, halfTan, age);
  drawWaves(ctx, look, range, halfTan, age);
  drawHalos(ctx, look, range, halfTan, age);
  drawLance(ctx, look, tail, front, look.width * (1 - leave * 0.7), age);
  drawImpact(ctx, look, range, age);
  ctx.restore();
  drawStars(ctx, look, x, y, angle, range, age);
}
