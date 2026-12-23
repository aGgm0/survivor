import type { Camera } from '../../core/Camera';
import { EDGE_ARROW } from '../../data/feel';

/**
 * Flèche au bord de l'écran, pointée vers (x, y) ; rien si ce point est à l'écran. `label` : nom
 * écrit à côté, vers l'intérieur. Partagée par le portail du duel et la quête.
 */
export function renderEdgeArrow(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  x: number,
  y: number,
  time: number,
  color: string,
  label?: string,
): void {
  const m = EDGE_ARROW.margin;
  const my = EDGE_ARROW.marginY;
  if (x > camera.left + m && x < camera.right - m && y > camera.top + my && y < camera.bottom - my)
    return;
  const cx = (camera.left + camera.right) / 2;
  const cy = (camera.top + camera.bottom) / 2;
  const dx = x - cx;
  const dy = y - cy;
  // Jusqu'au bord du rectangle (moins la marge), dans la direction du point
  const sx = (camera.right - camera.left) / 2 - m;
  const sy = (camera.bottom - camera.top) / 2 - my;
  const k = Math.min(sx / Math.abs(dx || 1e-6), sy / Math.abs(dy || 1e-6));
  const ax = cx + dx * k;
  const ay = cy + dy * k;
  const a = Math.atan2(dy, dx);
  const s = EDGE_ARROW.size * (1 + 0.15 * Math.sin(time * 6));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ax + Math.cos(a) * s, ay + Math.sin(a) * s);
  ctx.lineTo(ax + Math.cos(a + 2.5) * s, ay + Math.sin(a + 2.5) * s);
  ctx.lineTo(ax + Math.cos(a - 2.5) * s, ay + Math.sin(a - 2.5) * s);
  ctx.closePath();
  ctx.fill();
  if (!label) return;
  // Du côté du centre : le nom ne sort jamais de l'écran
  const side = Math.abs(dx / sx) > Math.abs(dy / sy);
  ctx.textAlign = side ? (dx > 0 ? 'right' : 'left') : 'center';
  const tx = side ? ax - Math.sign(dx) * EDGE_ARROW.labelGap : ax;
  const ty = side ? ay + 4 : ay - Math.sign(dy) * EDGE_ARROW.labelGap + 4;
  drawLabel(ctx, label, tx, ty, color);
}

/** Petit nom sur une ombre dure (lisible sur la horde). L'alignement est à régler avant. */
export function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  font: string = EDGE_ARROW.font,
): void {
  ctx.font = font;
  ctx.fillStyle = '#000000';
  ctx.fillText(text, Math.round(x) + 2, Math.round(y) + 2);
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y));
}
