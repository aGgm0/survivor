// Dessin de la quête du cran IV : bâtiments au sol, leurs noms et leurs flèches. Dessin seul.
import type { Camera } from '../../core/Camera';
import { frameAt, type SpriteAtlas } from '../../core/SpriteAtlas';
import { QUEST_LOOK, RITUAL_LOOK } from '../../data/feel';
import { SITES } from '../../data/quest';
import type { CryptRenderer } from './cryptRender';
import { drawLabel, renderEdgeArrow } from './edgeArrow';
import type { Quest } from './Quest';

/** Bâtiments : sous les gemmes et les ennemis (on marche devant, jamais bloqué). */
export function renderBuildings(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  quest: Quest,
  sprites: SpriteAtlas | null,
  crypt: CryptRenderer | null,
  time: number,
): void {
  const { scale, frameTime } = QUEST_LOOK;
  for (const site of quest.sites) {
    const { x, y } = site;
    const isCrypt = site.id === 'crypt';
    const reach = isCrypt ? QUEST_LOOK.cryptReach : QUEST_LOOK.reach;
    if (x < camera.left - reach || x > camera.right + reach) continue;
    if (y < camera.top - reach || y > camera.bottom + reach) continue;
    const def = SITES[site.id];
    if (isCrypt && crypt) {
      crypt.renderInside(ctx, x, y, quest, time);
    } else if (sprites) {
      for (const [name, tx, ty] of def.tiles) {
        const frame = frameAt(sprites.animation(name), time, frameTime);
        if (!frame) continue;
        const cx = x + (tx + frame.w / 2) * scale;
        sprites.draw(ctx, frame, cx, y + (ty + frame.h) * scale, scale, false);
      }
    } else {
      // Pack absent : un bloc de la couleur du bâtiment
      ctx.fillStyle = def.color;
      ctx.fillRect(x - 80, y - 96, 160, 96);
    }
    ctx.textAlign = 'center';
    drawLabel(
      ctx,
      def.name,
      x,
      y - (isCrypt ? QUEST_LOOK.cryptNameUp : QUEST_LOOK.nameUp),
      def.color,
    );
  }
}

/** Toit de la crypte : appelé après les ennemis, qui passent dessous. */
export function renderCryptRoof(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  quest: Quest,
  crypt: CryptRenderer | null,
  player: { readonly x: number; readonly y: number },
  time: number,
): void {
  const site = quest.crypt;
  if (!site || !crypt) return;
  const { x, y } = site;
  const reach = QUEST_LOOK.cryptReach;
  if (x < camera.left - reach || x > camera.right + reach) return;
  if (y < camera.top - reach || y > camera.bottom + reach) return;
  crypt.renderRoof(ctx, x, y, player, quest.hasKey, time);
}

/** Rituel : voile rouge qui monte, puis flash de la téléportation. */
export function renderRitualVeil(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  quest: Quest,
  time: number,
): void {
  const t = RITUAL_LOOK;
  const since = time - quest.ritualDoneAt;
  const alpha = quest.ritualDone ? 1 - since / t.flash : quest.ritualProgress * t.veil;
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = t.color;
  ctx.fillRect(camera.left, camera.top, camera.right - camera.left, camera.bottom - camera.top);
  ctx.restore();
}

/** Flèches vers les bâtiments hors champ, avec leur nom les premières secondes. */
export function renderQuestArrows(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  quest: Quest,
  stageTime: number,
  time: number,
): void {
  const cx = (camera.left + camera.right) / 2;
  const cy = (camera.top + camera.bottom) / 2;
  const named = stageTime - quest.openedAt < QUEST_LOOK.namedFor;
  for (const site of quest.sites) {
    if (site.id === 'crypt' && Math.hypot(site.x - cx, site.y - cy) < QUEST_LOOK.cryptArrowFrom)
      continue;
    const def = SITES[site.id];
    renderEdgeArrow(ctx, camera, site.x, site.y, time, def.color, named ? def.name : undefined);
  }
}
