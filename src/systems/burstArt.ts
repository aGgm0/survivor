// Explosions du Trait éclaté et du Zéro absolu (le cristal vole en éclats), du Feu d'artifice (un bouquet), voir
// BURST_LOOKS. Purement visuel : les éclats vont jusqu'au bord exact de la zone touchée, et le
// centre reste vide pour qu'on voie la horde. Rien de gardé : tout se calcule depuis l'âge.

import { BURST_LOOKS, type BurstLookName } from '../data/feel';
import { hash } from '../weapons/riftArt';

const TAU = Math.PI * 2;
/** px : grille des pixels */
const PIXEL = 2;

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const side = Math.max(1, Math.round(size)) * PIXEL;
  ctx.fillRect(
    Math.round((x - side / 2) / PIXEL) * PIXEL,
    Math.round((y - side / 2) / PIXEL) * PIXEL,
    side,
    side,
  );
}

export function drawBurst(
  ctx: CanvasRenderingContext2D,
  name: BurstLookName,
  x: number,
  y: number,
  radius: number,
  age: number,
  color: string,
): void {
  const t = Math.min(1, age / BURST_LOOKS[name].life);
  if (name === 'bloom') drawBloom(ctx, x, y, radius, t, color);
  else drawShards(ctx, name, x, y, radius, t);
  ctx.globalAlpha = 1;
}

/** Éclats de cristal qui partent en étoile, chacun avec sa face claire, et un front fin au bord. */
function drawShards(
  ctx: CanvasRenderingContext2D,
  name: 'shards' | 'ice',
  x: number,
  y: number,
  radius: number,
  t: number,
): void {
  const { count, colors } = BURST_LOOKS[name];
  const [dark, mid, light] = colors;
  const out = 1 - (1 - t) ** 3;
  const seed = Math.round(x + y);
  // Front : tirets au bord de la zone, seulement au début
  if (t < 0.5) {
    ctx.fillStyle = mid;
    ctx.globalAlpha = 1 - t * 2;
    const dashes = Math.round(radius / 3);
    for (let i = 0; i < dashes; i++) {
      const a = (i / dashes) * TAU;
      dot(ctx, x + Math.cos(a) * radius * out, y + Math.sin(a) * radius * out, 1);
    }
  }
  ctx.globalAlpha = t < 0.6 ? 1 : Math.ceil((1 - t) * 7.5) / 3;
  for (let i = 0; i < count; i++) {
    const a = ((i + hash(seed, i) * 0.7) / count) * TAU;
    const far = i % 2 === 0 ? 1 : 0.55 + hash(seed, i + 40) * 0.3;
    const long = (i % 2 === 0 ? 15 : 10) * (1 - t * 0.55);
    const tip = Math.max(long, radius * far * out);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const wide = long * 0.32;
    const cx = x + cos * (tip - long * 0.6);
    const cy = y + sin * (tip - long * 0.6);
    const endX = x + cos * tip;
    const endY = y + sin * tip;
    const backX = x + cos * (tip - long);
    const backY = y + sin * (tip - long);
    for (let side = -1; side <= 1; side += 2) {
      ctx.fillStyle = side < 0 ? (t < 0.25 ? light : mid) : dark;
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(cx - sin * wide * side, cy + cos * wide * side);
      ctx.lineTo(backX, backY);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** Bouquet : des étoiles filent en rayons, ralentissent au bord, puis scintillent et s'éteignent. */
function drawBloom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  t: number,
  color: string,
): void {
  const { colors } = BURST_LOOKS.bloom;
  const count = Math.max(8, Math.round(radius / 5));
  const seed = Math.round(x + y);
  const turn = hash(seed) * TAU;
  const tail = 5;
  for (let k = tail; k >= 0; k--) {
    // Chaque point de la traînée est là où était l'étoile un peu avant
    const past = t - k * 0.045;
    if (past <= 0) continue;
    const out = 1 - (1 - Math.min(1, past * 1.25)) ** 3;
    const alpha = (1 - k / (tail + 1)) * (t < 0.55 ? 1 : (1 - t) / 0.45);
    if (alpha < 0.08) continue;
    ctx.fillStyle = k === 0 && t < 0.3 ? colors[2] : color;
    for (let i = 0; i < count; i++) {
      // Fin de vie : elles clignotent chacune leur tour
      if (t > 0.6 && hash(seed + i, Math.floor(t * 14)) < 0.4) continue;
      const a = turn + (i / count) * TAU;
      const reach = radius * out * (i % 2 === 0 ? 1 : 0.62);
      ctx.globalAlpha = alpha;
      dot(ctx, x + Math.cos(a) * reach, y + Math.sin(a) * reach, k === 0 ? 2 : 1);
    }
  }
}
