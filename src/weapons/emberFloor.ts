// Aura ardente sans mutation : sol en braise et traînées de feu (voir EMBER_FLOOR_LOOK). Purement
// visuel : le bord extérieur est exactement le rayon des dégâts, tout dépend du temps de partie.

import { EMBER_FLOOR_LOOK as LOOK } from '../data/feel';

const TAU = Math.PI * 2;

/** Hasard stable : même valeur pour les mêmes entrées (la forme des fissures ne bouge pas) */
function hash(a: number, b = 0): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Un pixel à (dx, dy) du centre. La grille est calée sur le joueur, pas sur le monde : sinon les
 * fissures trembleraient quand il marche.
 */
function dot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  color: string,
): void {
  const px = LOOK.pixel;
  ctx.fillStyle = color;
  ctx.fillRect(cx + Math.round(dx / px) * px, cy + Math.round(dy / px) * px, px, px);
}

/** Couleur d'une fissure selon sa chaleur (0 à 1) */
function crackColor(heat: number): string {
  const [, hot, warm, cool, cold] = LOOK.colors;
  return heat > 0.7 ? hot : heat > 0.35 ? warm : heat > 0.1 ? cool : cold;
}

/** Sous la horde : sol rougi, fissures, bord, et la moitié arrière des traînées. */
export function drawEmberFloor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  ctx.fillStyle = LOOK.fill;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fill();

  const cracks = Math.round(radius / LOOK.crackEvery);
  for (let c = 0; c < cracks; c++) {
    const base = (c / cracks) * TAU + hash(c) * 0.5;
    // Part de l'intervalle écoulée depuis qu'une traînée est passée devant la fissure
    const passed = (time * LOOK.spin - base) / (TAU / LOOK.comets);
    const since = passed - Math.floor(passed);
    let a = base;
    let d = LOOK.crackStart + hash(c, 1) * 18;
    for (let s = 0; d < radius - 4; s++) {
      a += (hash(c, s + 3) - 0.5) * 0.16;
      d += LOOK.pixel;
      // La chaleur part du bord et rentre vers le joueur en s'éteignant
      const heat = 1 - since * 1.3 - (1 - d / radius) * 0.5;
      dot(ctx, cx, cy, Math.cos(a) * d, Math.sin(a) * d, crackColor(heat));
    }
  }

  const edge = Math.round((TAU * radius) / LOOK.edgeGap);
  for (let i = 0; i < edge; i++) {
    const a = (i / edge) * TAU;
    dot(ctx, cx, cy, Math.cos(a) * radius, Math.sin(a) * radius, LOOK.colors[3]);
  }
  drawFireTrails(ctx, x, y, radius, time, false);
}

/** Les traînées : la moitié arrière du cercle au sol, la moitié avant (`front`) devant la horde. */
export function drawFireTrails(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number,
  front: boolean,
): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const { colors, pixel } = LOOK;
  const length = Math.round((radius * LOOK.trail) / pixel);
  for (let k = 0; k < LOOK.comets; k++) {
    const head = time * LOOK.spin + (k * TAU) / LOOK.comets;
    for (let i = length; i >= 0; i--) {
      const p = i / length;
      const a = head - p * LOOK.trail;
      const sin = Math.sin(a);
      if (sin > 0 !== front) continue;
      const cos = Math.cos(a);
      const thick = Math.max(1, Math.round(LOOK.thickness * (1 - p)));
      for (let j = 0; j < thick; j++) {
        const r = radius - j * pixel + Math.sin(i * 0.5 + time * 9) * 2 * p;
        const heat = p + (j / thick) * 0.25;
        const color =
          heat < 0.12 ? colors[0] : heat < 0.35 ? colors[1] : heat < 0.7 ? colors[2] : colors[3];
        dot(ctx, cx, cy, cos * r, sin * r, color);
      }
    }
  }
}
