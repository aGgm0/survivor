// Dessin de la quête du cran IV : bâtiments au sol, leurs noms et leurs flèches. Dessin seul.
import type { Camera } from '../../core/Camera';
import { frameAt, type SpriteAtlas } from '../../core/SpriteAtlas';
import { QUEST_LOOK, RITUAL_LOOK } from '../../data/feel';
import {
  BLOOD_FOUNTAIN,
  CHALLENGES,
  SEALED_CHEST,
  SHRINES,
  SITES,
  type ShrineId,
  type SiteDef,
} from '../../data/quest';
import { drawBits, type CryptRenderer } from './cryptRender';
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
  if (!quest.isOpen) return;
  const t = QUEST_LOOK;
  for (const site of quest.sites) {
    const isCrypt = site.id === 'crypt';
    const reach = isCrypt ? QUEST_LOOK.cryptReach : QUEST_LOOK.reach;
    if (!isNear(camera, site.x, site.y, reach)) continue;
    if (!isCrypt) {
      drawBuilding(ctx, SITES[site.id], site.x, site.y, sprites, time);
      continue;
    }
    if (crypt) crypt.renderInside(ctx, site.x, site.y, quest, time);
    ctx.textAlign = 'center';
    drawLabel(ctx, SITES.crypt.name, site.x, site.y - QUEST_LOOK.cryptNameUp, SITES.crypt.color);
  }
  const { blood } = quest;
  if (isNear(camera, blood.x, blood.y, QUEST_LOOK.reach)) {
    // Purifiée : la même que la source
    const def = quest.done.has('fountains') ? SITES.fountains : BLOOD_FOUNTAIN;
    drawBuilding(ctx, def, blood.x, blood.y, sprites, time);
  }
  renderSlabs(ctx, camera, quest, sprites, time);
  if (quest.chestsOut || quest.hasKey) {
    for (const chest of quest.chests) {
      if (!isNear(camera, chest.x, chest.y, 120)) continue;
      // Ouvert : vide (la clé), ou plus là du tout (c'était une Mimique)
      const taken = chest === quest.keyHolder;
      if (!chest.opened && quest.hasKey) continue; // les autres s'effacent avec le mystère
      drawBuilding(ctx, SEALED_CHEST, chest.x, chest.y, sprites, time);
      if (chest.opened && !taken) continue;
      const frames = sprites?.animation(taken ? 'chest_empty_open_anim' : 'chest_full_open_anim');
      const frame = taken ? frames?.[frames.length - 1] : frames?.[0];
      if (sprites && frame) sprites.draw(ctx, frame, chest.x, chest.y + 16, t.scale, false);
    }
  }
  // Coffre de la Tanière : endormi, ou vide une fois la Mimique tuée ; parti pendant le défi
  if (quest.active !== 'lair' && sprites) {
    const { x, y } = quest.chest;
    const name = quest.done.has('lair') ? 'chest_empty_open_anim' : 'chest_mimic_open_anim';
    const frames = sprites.animation(name);
    const frame = quest.done.has('lair') ? frames[frames.length - 1] : frames[0];
    if (frame && isNear(camera, x, y, 60)) {
      sprites.draw(ctx, frame, x, y + 16, QUEST_LOOK.scale, false);
    }
  }
}

function isNear(camera: Camera, x: number, y: number, reach: number): boolean {
  if (x < camera.left - reach || x > camera.right + reach) return false;
  return y > camera.top - reach && y < camera.bottom + reach;
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  def: SiteDef,
  x: number,
  y: number,
  sprites: SpriteAtlas | null,
  time: number,
): void {
  const { scale, frameTime } = QUEST_LOOK;
  if (sprites) {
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
  drawLabel(ctx, def.name, x, y - (def.nameUp ?? QUEST_LOOK.nameUp), def.color);
}

/** Dalles : bleues une fois touchées ; celle à atteindre porte un anneau qui pulse. */
function renderSlabs(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  quest: Quest,
  sprites: SpriteAtlas | null,
  time: number,
): void {
  const done = quest.done.has('slabs');
  const next = done ? -1 : quest.active === 'slabs' ? quest.nextSlab : 0;
  const { radius } = CHALLENGES.slabs;
  for (let i = 0; i < quest.slabs.length; i++) {
    const slab = quest.slabs[i];
    if (!slab || !isNear(camera, slab.x, slab.y, 80)) continue;
    const pressed = done || (quest.active === 'slabs' && i < quest.nextSlab);
    const frame = sprites?.animation(pressed ? 'button_blue_down' : 'button_red_up')[0];
    if (sprites && frame) {
      sprites.draw(ctx, frame, slab.x, slab.y + (frame.h * 3) / 2, 3, false);
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = i === next ? QUEST_LOOK.slabNext : QUEST_LOOK.slabRest;
    ctx.globalAlpha = i === next ? 1 : 0.5;
    ctx.beginPath();
    const pulse = i === next ? 5 * Math.sin(time * 6) : 0;
    ctx.arc(slab.x, slab.y, radius + pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** Au-dessus de la tête : la fiole d'eau pure, ou la clé qu'on vient de trouver. */
export function renderCarriedWater(
  ctx: CanvasRenderingContext2D,
  quest: Quest,
  sprites: SpriteAtlas | null,
  x: number,
  y: number,
  time: number,
): void {
  if (time - quest.keyAt < QUEST_LOOK.keyFor) {
    const { keyBits, keyColor, keyShade } = QUEST_LOOK;
    const ky = y - 52 + Math.round(Math.sin(time * 5)) * 2;
    ctx.fillStyle = keyShade;
    drawBits(ctx, keyBits, x + 2, ky + 2, 3);
    ctx.fillStyle = keyColor;
    drawBits(ctx, keyBits, x, ky, 3);
  }
  if (quest.active !== 'fountains') return;
  const frame = sprites?.animation('flask_big_blue')[0];
  const top = y - 40 + Math.round(Math.sin(time * 5)) * 2;
  if (sprites && frame) sprites.draw(ctx, frame, x, top, QUEST_LOOK.scale, false);
}

/** Défi en cours, résultat, ou consigne à l'approche d'un sanctuaire : en bas au milieu. */
export function renderQuestText(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  quest: Quest,
  player: { readonly x: number; readonly y: number },
  time: number,
): void {
  if (!quest.isOpen) return;
  const t = QUEST_LOOK;
  let text = challengeText(quest);
  let color: string = t.textColor;
  if (!text && time - quest.messageAt < t.messageFor) {
    text = quest.message;
    color = t.messageColor;
  }
  if (!text) text = hintText(quest, player);
  if (!text) return;
  ctx.textAlign = 'center';
  drawLabel(
    ctx,
    text,
    (camera.left + camera.right) / 2,
    camera.bottom - t.textBottom,
    color,
    t.textFont,
  );
}

function challengeText(quest: Quest): string {
  const seconds = Math.ceil(quest.timeLeft);
  if (quest.active === 'fountains') {
    return `Eau pure : ${(quest.water / CHALLENGES.fountains.doses) * 100} %`;
  }
  if (quest.active === 'slabs') {
    return `Dalle ${quest.nextSlab + 1} / ${quest.slabs.length} · ${seconds} s`;
  }
  return quest.active === 'lair' ? `Tue la Mimique · ${seconds} s` : '';
}

const HINTS: Readonly<Record<ShrineId, string>> = {
  fountains: 'Porte l’eau pure à la fontaine de sang',
  slabs: `Touche les ${CHALLENGES.slabs.count} dalles en ${CHALLENGES.slabs.time} s`,
  lair: 'Ce coffre a des dents…',
};

function hintText(quest: Quest, player: { readonly x: number; readonly y: number }): string {
  for (const id of SHRINES) {
    if (quest.done.has(id)) continue;
    const { x, y } = quest.startOf(id);
    if (Math.hypot(player.x - x, player.y - y) < CHALLENGES.hintDistance) return HINTS[id];
  }
  return cryptHint(quest, player);
}

/** Devant la crypte : ce qu'il manque pour aller plus loin. */
function cryptHint(quest: Quest, player: { readonly x: number; readonly y: number }): string {
  const crypt = quest.crypt;
  if (!crypt || quest.ritualDone) return '';
  if (Math.hypot(player.x - crypt.x, player.y - crypt.y) > CHALLENGES.hintDistance) return '';
  if (quest.candles < SHRINES.length) {
    return `Scellée · réussis les défis (${quest.candles} / ${SHRINES.length})`;
  }
  if (!quest.hasKey) return 'La clé est dans un des coffres scellés';
  if (!quest.eyeDead) return 'Le rituel attend la mort du boss de 20:00';
  return quest.ritualProgress > 0 ? 'Reste dans le cercle' : 'Entre dans le cercle';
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
  // Un défi en cours : une seule flèche, vers son but
  if (quest.active) {
    const to = quest.target(quest.active);
    const def = quest.active === 'fountains' ? BLOOD_FOUNTAIN : SITES[quest.active];
    if (to) renderEdgeArrow(ctx, camera, to.x, to.y, time, def.color);
    return;
  }
  if (quest.chestsOut) {
    for (const chest of quest.chests) {
      if (!chest.opened) renderEdgeArrow(ctx, camera, chest.x, chest.y, time, SEALED_CHEST.color);
    }
    return; // la crypte est encore fermée : seulement les coffres
  }
  for (const site of quest.sites) {
    if (site.id === 'crypt') {
      if (Math.hypot(site.x - cx, site.y - cy) < QUEST_LOOK.cryptArrowFrom) continue;
    } else if (quest.done.has(site.id)) continue;
    const def = SITES[site.id];
    renderEdgeArrow(ctx, camera, site.x, site.y, time, def.color, named ? def.name : undefined);
  }
}
