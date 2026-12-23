// Dessin du donjon du duel : portail (et sa flèche hors champ), arène. Dessin seul.
import type { Camera } from '../../core/Camera';
import { DUEL_ARENA, DUEL_PORTAL } from '../../data/duel';
import { DUEL_LOOK } from '../../data/feel';
import type { Duel } from './Duel';
import { renderEdgeArrow } from './edgeArrow';
import { drawEmberRing } from './embers';

/** Anneau intérieur du portail : tourne en sens inverse, plus vite (créé une fois) */
const PORTAL_INNER_LOOK = { ...DUEL_LOOK.portalLook, spin: -DUEL_LOOK.portalLook.spin * 1.5 };

/**
 * Arène : la nuit au-delà du mur (rien du donjon ne s'y voit), le mur, et des cercles rituels
 * au sol. Dessiné sur le sol, sous tout le reste.
 */
export function renderArena(ctx: CanvasRenderingContext2D, camera: Camera, time: number): void {
  const t = DUEL_LOOK;
  const { x, y, radius } = DUEL_ARENA;
  // Nuit : tout l'écran, avec un trou rond (règle pair-impair)
  ctx.fillStyle = t.outside;
  ctx.beginPath();
  ctx.rect(camera.left, camera.top, camera.right - camera.left, camera.bottom - camera.top);
  ctx.arc(x, y, radius + t.wallWidth, 0, Math.PI * 2);
  ctx.fill('evenodd');
  // Mur : anneau épais, liseré clair côté arène
  ctx.strokeStyle = t.wallColor;
  ctx.lineWidth = t.wallWidth;
  ctx.beginPath();
  ctx.arc(x, y, radius + t.wallWidth / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = t.wallRim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  for (const r of t.ritualRadii) drawEmberRing(ctx, x, y, r, t.ritualLook, time, t.ritualAlpha);
}

/** Portail ouvert : 2 anneaux qui tournent et respirent ; il clignote avant de se refermer. */
export function renderPortal(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  duel: Duel,
  stageTime: number,
  time: number,
): void {
  if (duel.state !== 'portal') return;
  const t = DUEL_LOOK;
  const left = duel.portalUntil - stageTime;
  if (left < t.blinkLast && Math.floor(time * 6) % 2 === 1) return;
  const r = DUEL_PORTAL.radius * (1 + t.portalPulse * Math.sin(time * 4));
  const { portalX: x, portalY: y } = duel;
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = t.portalCore;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  drawEmberRing(ctx, x, y, r, t.portalLook, time);
  drawEmberRing(ctx, x, y, r * 0.6, PORTAL_INNER_LOOK, time, 0.8);
  ctx.globalAlpha = 1;
  renderEdgeArrow(ctx, camera, x, y, time, t.arrowColor);
}
