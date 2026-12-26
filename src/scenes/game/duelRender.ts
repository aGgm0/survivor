// Dessin du donjon du duel : portail (et sa flèche hors champ), arène. Dessin seul.
import type { Camera } from '../../core/Camera';
import { DUEL_ARENA } from '../../data/duel';
import { DUEL_LOOK } from '../../data/feel';
import type { Duel } from './Duel';
import { drawLabel, renderEdgeArrow } from './edgeArrow';
import { drawEmberRing, strokeOutline } from './embers';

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

/** Portail affiché ? Il clignote avant de se refermer. */
function portalShown(duel: Duel, stageTime: number, time: number): boolean {
  if (duel.state !== 'portal') return false;
  const left = duel.portalUntil - stageTime;
  return left >= DUEL_LOOK.blinkLast || Math.floor(time * 6) % 2 === 0;
}

/** Cercle du portail au sol, sous la horde. */
export function renderPortalGround(
  ctx: CanvasRenderingContext2D,
  duel: Duel,
  stageTime: number,
  time: number,
): void {
  if (!portalShown(duel, stageTime, time)) return;
  const t = DUEL_LOOK;
  ctx.beginPath();
  ctx.arc(duel.portalX, duel.portalY, t.gateGround, 0, Math.PI * 2);
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = t.arrowColor;
  ctx.fill();
  strokeOutline(ctx);
  drawEmberRing(ctx, duel.portalX, duel.portalY, t.gateGround, t.portalLook, time);
  ctx.globalAlpha = 1;
}

/**
 * Porte du duel, debout par-dessus la horde (au sol, on ne la voyait plus dans la mêlée) : ovale en
 * gros pixels où tourne une spirale, étincelles, nom et temps restant. Hors champ : une flèche.
 */
export function renderPortal(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  duel: Duel,
  stageTime: number,
  time: number,
): void {
  if (!portalShown(duel, stageTime, time)) return;
  const t = DUEL_LOOK;
  const { halfW, halfH, pixel: p, alpha, spin, arms } = t.gate;
  const { portalX: x, portalY } = duel;
  const y = portalY + 20 - halfH; // son pied, un peu devant le centre du cercle
  if (
    x + halfW > camera.left &&
    x - halfW < camera.right &&
    y + halfH > camera.top &&
    y - halfH < camera.bottom
  ) {
    for (let gy = -halfH - p; gy <= halfH; gy += p) {
      for (let gx = -halfW - p; gx <= halfW; gx += p) {
        const u = (gx + p / 2) / halfW;
        const v = (gy + p / 2) / halfH;
        const d = Math.hypot(u, v);
        const a = Math.atan2(v, u);
        // Bord qui ondule, comme des flammes
        const edge = 0.94 + 0.05 * Math.sin(a * 7 + time * 5) * Math.sin(a * 3 - time * 3);
        if (d > edge + 0.07) continue;
        ctx.globalAlpha = 1;
        if (d > edge) ctx.fillStyle = t.gateOutline;
        else if (d > edge - 0.12) ctx.fillStyle = t.gateRim[d > edge - 0.06 ? 1 : 0];
        else {
          ctx.globalAlpha = alpha;
          // Bras de la spirale, de plus en plus sombres vers le cœur
          const arm = 0.5 + 0.5 * Math.sin(a * arms + d * 9 - time * spin * arms);
          const shade = Math.min(3, Math.floor(arm * (0.6 + d) * 2.6));
          ctx.fillStyle = t.gateColors[shade] ?? t.gateColors[0];
        }
        ctx.fillRect(x + gx, y + gy, p + 0.5, p + 0.5); // +0,5 : pas de trait entre deux pixels
      }
    }
    ctx.fillStyle = t.gateRim[0];
    for (let i = 0; i < t.gateSparks; i++) {
      const rise = (time * 0.55 + i * 0.618) % 1;
      const side = Math.sin(i * 12.9) * (halfW + 22);
      ctx.globalAlpha = 1 - rise;
      ctx.fillRect(
        Math.round((x + side + Math.sin(time * 3 + i) * 5) / 2) * 2,
        Math.round((portalY + 20 - rise * t.gateSparkRise) / 2) * 2,
        p + (i % 2) * 2,
        p + (i % 2) * 2,
      );
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    const left = Math.max(0, Math.ceil(duel.portalUntil - stageTime));
    drawLabel(ctx, `Duel · ${left} s`, x, y - halfH - 16, t.gateRim[0], t.gateFont);
    ctx.textAlign = 'left';
  }
  renderEdgeArrow(ctx, camera, x, portalY, time, t.arrowColor, 'Duel');
  ctx.textAlign = 'left';
}
