// Onde de choc (Marteau sismique) : le marteau frappe le sol, une onde roule tout droit vers
// l'ennemi le plus proche et touche chaque ennemi une fois à son passage. Mutations : Séisme
// (cercle autour du joueur, étourdit ; Cataclysme : 3 cercles à la suite) et Faille (l'onde laisse
// une crevasse qui ralentit et blesse ; Gouffre : elle aspire, puis se referme d'un coup).

import { clipFrameIndex, type EffectSheet } from '../core/EffectSheet';
import {
  ABYSS_RIFT,
  CATACLYSM_CRATER,
  LAVA_RIFT,
  QUAKE_ART,
  QUAKE_CRATER,
  QUAKE_LOOK,
  RIFT_LOOK,
  type RiftPalette,
} from '../data/feel';
import { QUAKE_FX } from '../data/sprites';
import { MAX_QUAKES, type ShockwaveWeaponDef } from '../data/weapons';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { applyKnockback, canFreeze, damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { applySlow } from '../systems/status';
import { formatNumber } from '../ui/formatNumber';
import { drawBlocks, drawCrater, drawRimJets, type Quake } from './quakeArt';
import { drawRift, drawRiftSparks, type Rift } from './riftArt';
import { cooldownStat, scaledCooldown } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

// Rangement d'une onde dans `Weapon.quakes` : un bloc de STRIDE valeurs. Tout ce qui dépend des
// passifs (portée, largeur) est noté au départ : une onde lancée ne change plus.
/** Temps de partie du départ ; -Infinity = place libre, dans le futur = pas encore partie */
const BORN = 0;
const X = 1;
const Y = 2;
const DIR_X = 3;
const DIR_Y = 4;
/** px : longueur de la ligne, ou rayon du cercle */
const REACH = 5;
/** px : demi-largeur de la ligne ; 0 = cercle */
const HALF = 6;
/** s pour arriver au bout */
const TRAVEL = 7;
/** N° de l'onde (compare à `Enemy.quakeHit`) ; le même pour toutes les ondes parties ensemble */
const ID = 8;
/** Part du recul de l'arme */
const PUSH = 9;
/** 1 = départ déjà annoncé (son) */
const HEARD = 10;
/** Onde d'un Éveil : CLOSING = se referme vers le centre, SIDE = petite crevasse du Gouffre */
const KIND = 11;
const CLOSING = 1;
const SIDE = 2;
/** Part des dégâts de l'arme (cercles en plus du Duplicateur) */
const POWER = 12;
const STRIDE = 13;
export const QUAKES_SIZE = MAX_QUAKES * STRIDE;

/** Lance une onde (place libre, sinon la plus vieille est remplacée). */
function launch(
  weapon: Weapon,
  born: number,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  reach: number,
  half: number,
  travel: number,
  push: number,
  kind = 0,
  power = 1,
  id = ++weapon.quakeIndex,
): void {
  const q = weapon.quakes;
  if (!q) return;
  let slot = 0;
  let oldest = Infinity;
  for (let i = 0; i < MAX_QUAKES; i++) {
    const b = q[i * STRIDE + BORN] ?? -Infinity;
    if (b < oldest) {
      oldest = b;
      slot = i;
    }
  }
  const o = slot * STRIDE;
  q[o + BORN] = born;
  q[o + X] = x;
  q[o + Y] = y;
  q[o + DIR_X] = dirX;
  q[o + DIR_Y] = dirY;
  q[o + REACH] = reach;
  q[o + HALF] = half;
  q[o + TRAVEL] = travel;
  q[o + ID] = id;
  q[o + PUSH] = push;
  q[o + KIND] = kind;
  q[o + POWER] = power;
  q[o + HEARD] = born === weapon.quakeAt ? 1 : 0; // le coup de marteau s'annonce lui-même
}

function strike(weapon: Weapon, def: ShockwaveWeaponDef, ctx: WeaponUpdateContext): boolean {
  const { x, y, now } = ctx;
  const target = ctx.findNearest(x, y, weapon.range + MAX_ENEMY_RADIUS);
  if (!target) return false; // personne à portée : l'arme attend, prête
  const d = Math.hypot(target.x - x, target.y - y);
  const dirX = d > 0 ? (target.x - x) / d : ctx.facingX;
  const dirY = d > 0 ? (target.y - y) / d : ctx.facingY;
  weapon.quakeAt = now;
  const circle = weapon.mutation?.quake;
  if (!circle) {
    const travel = weapon.range / (def.speed * (weapon.mutation?.speedMult ?? 1));
    // Duplicateur : les ondes partent tout autour, la 1re droit sur la cible. Un seul n° pour toutes :
    // près du joueur elles se chevauchent, et chaque ennemi n'est touché qu'une fois par coup.
    const id = ++weapon.quakeIndex;
    for (let i = 0; i < weapon.count; i++) {
      const a = (i / weapon.count) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const dx = dirX * cos - dirY * sin;
      const dy = dirX * sin + dirY * cos;
      launch(weapon, now, x, y, dx, dy, weapon.range, weapon.radius, travel, 1, 0, 1, id);
    }
    return true;
  }
  launch(weapon, now, x, y, 0, 0, weapon.radius, 0, circle.travel, 1);
  // Duplicateur : le même cercle encore, plus faible, avant ceux du Cataclysme
  const { gap, damageMult } = circle.repeat;
  const last = now + (weapon.count - 1) * gap;
  for (let i = 1; i < weapon.count; i++)
    launch(weapon, now + i * gap, x, y, 0, 0, weapon.radius, 0, circle.travel, 1, 0, damageMult);
  const more = weapon.superMutation?.cataclysm;
  if (!more) return true;
  for (let i = 0; i < more.ringScales.length; i++) {
    const reach = weapon.radius * (more.ringScales[i] ?? 1);
    const born = last + (i + 1) * more.gap;
    launch(weapon, born, x, y, 0, 0, reach, 0, circle.travel, more.knockbackMult);
  }
  // Éveillé : une fois le dernier cercle au bout, ils se referment, du plus grand au plus petit
  const back = weapon.awakening?.ringsReturn;
  if (!back) return true;
  const n = more.ringScales.length;
  const turn = last + n * more.gap + circle.travel;
  for (let i = 0; i <= n; i++) {
    const reach = weapon.radius * (more.ringScales[n - 1 - i] ?? 1);
    const born = turn + i * back.gap;
    launch(weapon, born, x, y, 0, 0, reach, 0, circle.travel, more.knockbackMult, CLOSING);
  }
  return true;
}

/** s que dure une onde, crevasse comprise ; sinon, le temps d'effacer ce qu'elle a cassé */
function lifetimeOf(weapon: Weapon, travel: number): number {
  return travel + (weapon.mutation?.crevasse?.duration ?? QUAKE_ART.linger);
}

function updateQuakes(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const q = weapon.quakes;
  if (!q) return;
  for (let i = 0; i < MAX_QUAKES; i++) {
    const o = i * STRIDE;
    const born = q[o + BORN] ?? -Infinity;
    if (born === -Infinity) continue;
    const age = ctx.now - born;
    if (age < 0) continue;
    const travel = q[o + TRAVEL] || 1;
    // Un cercle du Cataclysme part : le sol gronde de nouveau
    if (q[o + HEARD] === 0) {
      q[o + HEARD] = 1;
      ctx.events.onFire?.(weapon);
    }
    const ended = age >= lifetimeOf(weapon, travel);
    if (age < travel) sweep(weapon, ctx, o, age / travel, (age + ctx.dt) / travel);
    const crevasse = weapon.mutation?.crevasse;
    if (crevasse && (q[o + HALF] ?? 0) > 0) updateCrevasse(weapon, ctx, o, age / travel, ended);
    if (!ended) continue;
    q[o + BORN] = -Infinity;
    if (crevasse && q[o + KIND] !== SIDE) openSides(weapon, ctx, o);
  }
}

/** Gouffre éveillé : du milieu de la crevasse refermée, une petite s'ouvre de chaque côté. */
function openSides(weapon: Weapon, ctx: WeaponUpdateContext, o: number): void {
  const q = weapon.quakes;
  const sides = weapon.awakening?.sideRifts;
  if (!q || !sides) return;
  // Lu avant de lancer : la place de la grande est libre et peut resservir
  const reach = q[o + REACH] ?? 0;
  const dirX = q[o + DIR_X] ?? 0;
  const dirY = q[o + DIR_Y] ?? 0;
  const x = (q[o + X] ?? 0) + (dirX * reach) / 2;
  const y = (q[o + Y] ?? 0) + (dirY * reach) / 2;
  const half = (q[o + HALF] ?? 0) * sides.widthMult;
  const length = reach * sides.lengthMult;
  const travel = (q[o + TRAVEL] ?? 1) * sides.lengthMult;
  // Un n° commun à toutes les petites crevasses du coup, différent de celui des grandes
  const id = (q[o + ID] ?? 0) + 0.5;
  launch(weapon, ctx.now, x, y, -dirY, dirX, length, half, travel, 1, SIDE, 1, id);
  launch(weapon, ctx.now, x, y, dirY, -dirX, length, half, travel, 1, SIDE, 1, id);
}

/** Le front de l'onde passe de `from` à `to` (0 à 1 de sa portée) : touche ce qu'il croise. */
function sweep(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  o: number,
  from: number,
  to: number,
): void {
  const q = weapon.quakes;
  if (!q) return;
  const x = q[o + X] ?? 0;
  const y = q[o + Y] ?? 0;
  const dirX = q[o + DIR_X] ?? 0;
  const dirY = q[o + DIR_Y] ?? 0;
  const reach = q[o + REACH] ?? 0;
  const half = q[o + HALF] ?? 0;
  const id = q[o + ID] ?? 0;
  const push = q[o + PUSH] ?? 1;
  // Un cercle qui se referme balaie la même bande dans l'autre sens, et ramène vers le centre
  const closing = q[o + KIND] === CLOSING;
  const back = closing ? reach * (1 - Math.min(1, to)) : reach * from;
  const front = closing ? reach * (1 - from) : reach * Math.min(1, to);
  const outward = closing ? -1 : 1;
  const damage =
    weapon.damage *
    (q[o + POWER] ?? 1) *
    (closing ? (weapon.awakening?.ringsReturn?.damageMult ?? 1) : 1);
  const stun = weapon.mutation?.quake?.stun;
  const line = half > 0;
  // Ligne : cercle de recherche autour du front ; cercle : tout ce que l'onde a déjà couvert
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(
    line ? x + dirX * front : x,
    line ? y + dirY * front : y,
    (line ? half : front) + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active || e.quakeHit === id) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const r = e.type.radius;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const along = line ? dx * dirX + dy * dirY : dist;
    if (along - r > front || along + r < back) continue;
    if (line && Math.abs(dx * -dirY + dy * dirX) > half + r) continue;
    e.quakeHit = id;
    const outX = line ? dirX : dist > 0 ? (dx / dist) * outward : 1;
    const outY = line ? dirY : dist > 0 ? (dy / dist) * outward : 0;
    damageEnemy(weapon, e, damage, ctx.events, outX, outY, 'direct', push);
    // Étourdi une fois par `cooldown` au plus : sinon la Hâte figerait la horde pour toujours
    if (stun && e.active && canFreeze(e) && ctx.now >= e.nextQuakeStunAt) {
      e.freeze(ctx.now, stun.duration);
      e.nextQuakeStunAt = ctx.now + stun.cooldown;
    }
  }
}

/** Crevasse ouverte de l'origine jusqu'à `opened` (part de sa longueur) ; `closing` : dernière update. */
function updateCrevasse(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  o: number,
  opened: number,
  closing: boolean,
): void {
  const q = weapon.quakes;
  const crevasse = weapon.mutation?.crevasse;
  if (!q || !crevasse) return;
  const x = q[o + X] ?? 0;
  const y = q[o + Y] ?? 0;
  const dirX = q[o + DIR_X] ?? 0;
  const dirY = q[o + DIR_Y] ?? 0;
  const half = q[o + HALF] ?? 0;
  const id = q[o + ID] ?? 0;
  const length = (q[o + REACH] ?? 0) * Math.min(1, opened);
  const chasm = weapon.superMutation?.chasm;
  const pullRange = chasm && !closing ? chasm.pullRange : 0;
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(
    x + (dirX * length) / 2,
    y + (dirY * length) / 2,
    length / 2 + half + pullRange + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active || e.untouchable) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const r = e.type.radius;
    const along = dx * dirX + dy * dirY;
    const side = dx * -dirY + dy * dirX;
    if (along < -r || along > length + r) continue;
    const away = Math.abs(side);
    if (away > half + pullRange + r) continue;
    // Gouffre : les ennemis ordinaires glissent vers la fente (jusqu'au bord, pas au-delà)
    if (chasm && !closing && canFreeze(e) && away > r) {
      const toward = side > 0 ? -1 : 1;
      applyKnockback(e, chasm.pull * ctx.dt, -dirY * toward, dirX * toward);
    }
    if (away > half + r) continue;
    if (closing) {
      // Une fois par coup : les crevasses du Duplicateur se chevauchent près du joueur
      if (chasm && e.chasmHit !== id) {
        e.chasmHit = id;
        damageEnemy(weapon, e, weapon.damage * chasm.closeMult, ctx.events, 0, 0, 'direct', 0);
      }
      continue;
    }
    applySlow(e, crevasse.slow, crevasse.slowLinger, ctx.now);
    if (ctx.now < e.nextCrevasseHitAt) continue;
    // Le premier coup vient de l'onde elle-même : la crevasse attend un tick
    const first = e.nextCrevasseHitAt === 0 || ctx.now - e.nextCrevasseHitAt > crevasse.tick;
    e.nextCrevasseHitAt = ctx.now + crevasse.tick;
    if (first && e.quakeHit === id) continue;
    damageEnemy(weapon, e, weapon.damage * crevasse.damageRatio, ctx.events, 0, 0, 'direct', 0);
  }
  if (closing) ctx.events.onRiftClose?.(weapon);
}

export const SHOCKWAVE_BEHAVIOR: WeaponBehavior<ShockwaveWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.range = def.range;
    weapon.radius = def.halfWidth;
    weapon.quakes = new Float64Array(QUAKES_SIZE).fill(-Infinity);
  },

  levelBase(def, t) {
    t.range = def.range;
    t.radius = def.halfWidth;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    const size = mods.sizeMult ?? 1;
    // Duplicateur : une onde de plus par niveau ; un cercle seulement au max ; rien pour la Faille
    const extra = (mods.extraCount ?? 0) * (m?.extraCountMult ?? 1);
    weapon.count = 1 + Math.floor(extra / (m?.extraCountEvery ?? 1));
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
    // Séisme : `radius` est le rayon du cercle, et la portée à laquelle il se déclenche.
    weapon.radius = (m?.quake?.radius ?? t.radius * (m?.radiusMult ?? 1)) * size;
    weapon.range = m?.quake ? weapon.radius : t.range * (m?.rangeMult ?? 1) * size;
  },

  update(weapon, def, ctx) {
    weapon.cooldownTimer -= ctx.dt;
    if (weapon.cooldownTimer <= 0 && strike(weapon, def, ctx)) {
      weapon.cooldownTimer = weapon.cooldown;
      ctx.events.onFire?.(weapon);
    }
    updateQuakes(weapon, ctx);
  },

  /** Crevasses et cratères : avec le décor, sinon ils cachent les gemmes et les autres zones */
  renderFloor(ctx, weapon, _def, rc) {
    eachCircle(ctx, weapon, rc, drawCrater);
    const q = weapon.quakes;
    if (!q || !weapon.mutation?.crevasse) return;
    for (let i = 0; i < MAX_QUAKES; i++) {
      const o = i * STRIDE;
      const age = rc.time - (q[o + BORN] ?? -Infinity);
      if (age === Infinity || age < 0 || !((q[o + HALF] ?? 0) > 0)) continue;
      const rift = riftOf(weapon, q, o, age);
      if (rc.isOnScreen(rift.x, rift.y, rift.reach + rift.half))
        drawRift(ctx, rift, paletteOf(weapon));
    }
  },

  /** Rochers qui jaillissent au passage de l'onde : sous la horde */
  renderGround(ctx, weapon, _def, rc) {
    eachCircle(ctx, weapon, rc, drawBlocks);
    const q = weapon.quakes;
    if (!q) return;
    for (let i = 0; i < MAX_QUAKES; i++) {
      const o = i * STRIDE;
      const age = rc.time - (q[o + BORN] ?? -Infinity);
      if (age === Infinity || age < 0) continue;
      const x = q[o + X] ?? 0;
      const y = q[o + Y] ?? 0;
      if (!rc.isOnScreen(x, y, (q[o + REACH] ?? 0) + (q[o + HALF] ?? 0) * 2)) continue;
      if ((q[o + HALF] ?? 0) > 0) renderLine(ctx, weapon, q, o, age, rc);
    }
  },

  /** Front de l'onde, par-dessus la horde (pas de marteau dessiné : retour de jeu) */
  renderAbove(ctx, weapon, _def, rc) {
    renderSparks(ctx, weapon, rc);
    eachCircle(ctx, weapon, rc, drawRimJets);
    renderFronts(ctx, weapon, rc);
  },

  cardStats(weapon) {
    const more = weapon.superMutation?.cataclysm;
    if (weapon.mutation?.quake) {
      const last = more?.ringScales.at(-1) ?? 1;
      return [
        ['rayon', `${formatNumber(weapon.radius * last)} px`],
        ['cercles', formatNumber(weapon.count + (more?.ringScales.length ?? 0))],
        cooldownStat(weapon.cooldown),
      ];
    }
    return [
      ['longueur', `${formatNumber(weapon.range)} px`],
      ['largeur', `${formatNumber(weapon.radius * 2)} px`],
      ['ondes', formatNumber(weapon.count)],
      cooldownStat(weapon.cooldown),
    ];
  },
};

/** Une gerbe de rochers en (x, y), `age` s après le passage du front. */
function drawRocks(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  sheet: EffectSheet | undefined,
  x: number,
  y: number,
  width: number,
  age: number,
): void {
  if (age < 0) return;
  if (sheet) {
    const ms = QUAKE_FX.skipMs + age * 1000 * QUAKE_FX.speed;
    if (ms >= sheet.clip.totalMs) return;
    const [x0, , x1] = sheet.clip.bounds;
    const scale = width / (x1 - x0 || 1);
    sheet.drawAtPivot(ctx, clipFrameIndex(sheet.clip, ms), x, y, scale, scale);
    return;
  }
  // Sans le pack : un pavé qui saute et s'efface
  const t = age / QUAKE_LOOK.life;
  if (t >= 1) return;
  const size = QUAKE_LOOK.block * (1 - t);
  ctx.fillStyle = weapon.color;
  ctx.fillRect(x - size / 2, y - size / 2 - Math.sin(t * Math.PI) * QUAKE_LOOK.jump, size, size);
}

/**
 * Front de chaque onde, en carrés de pixels, là où elle touche à cet instant (il s'efface une fois
 * au bout) : un trait en travers de la ligne, ou un cercle.
 */
function renderFronts(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
): void {
  const q = weapon.quakes;
  if (!q) return;
  const { pixel, step, ringFade } = QUAKE_LOOK;
  // Mutations : le front est déjà de la couleur de ce qui sort du sol
  let colors: readonly string[] = QUAKE_LOOK.colors;
  if (weapon.mutation?.crevasse) colors = paletteOf(weapon).jet;
  else if (weapon.mutation?.quake) colors = circlePaletteOf(weapon).jet;
  for (let i = 0; i < MAX_QUAKES; i++) {
    const o = i * STRIDE;
    const age = rc.time - (q[o + BORN] ?? -Infinity);
    const travel = q[o + TRAVEL] || 1;
    if (age < 0 || age >= travel + ringFade) continue;
    const done = Math.min(1, age / travel);
    const closing = q[o + KIND] === CLOSING;
    const reach = (q[o + REACH] ?? 0) * (closing ? 1 - done : done);
    const half = q[o + HALF] ?? 0;
    const x = q[o + X] ?? 0;
    const y = q[o + Y] ?? 0;
    const dirX = q[o + DIR_X] ?? 0;
    const dirY = q[o + DIR_Y] ?? 0;
    ctx.globalAlpha = 1 - Math.max(0, age - travel) / ringFade;
    // Deux rangs : clair devant, sombre derrière
    for (let row = colors.length - 1; row >= 0; row--) {
      const r = reach - row * pixel;
      if (r <= 0) continue;
      ctx.fillStyle = colors[row] ?? '';
      const count = Math.ceil((half > 0 ? half * 2 : Math.PI * 2 * r) / step);
      for (let k = 0; k < count; k++) {
        const side = half > 0 ? (k + 0.5) * step - half : 0;
        const a = half > 0 ? 0 : (k / count) * Math.PI * 2;
        const px = half > 0 ? x + dirX * r - dirY * side : x + Math.cos(a) * r;
        const py = half > 0 ? y + dirY * r + dirX * side : y + Math.sin(a) * r;
        ctx.fillRect(Math.round(px - pixel / 2), Math.round(py - pixel / 2), pixel, pixel);
      }
    }
  }
  ctx.globalAlpha = 1;
}

function renderLine(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  q: Float64Array,
  o: number,
  age: number,
  rc: WeaponRenderContext,
): void {
  const reach = q[o + REACH] ?? 0;
  const travel = q[o + TRAVEL] ?? 1;
  const width = (q[o + HALF] ?? 0) * 2 * QUAKE_FX.cover;
  const steps = Math.max(1, Math.round(reach / (width * QUAKE_FX.spacing)));
  const sheet = rc.effects?.[QUAKE_FX.effect];
  for (let k = 1; k <= steps; k++) {
    const at = k / steps - 0.5 / steps;
    const x = (q[o + X] ?? 0) + (q[o + DIR_X] ?? 0) * reach * at;
    const y = (q[o + Y] ?? 0) + (q[o + DIR_Y] ?? 0) * reach * at;
    drawRocks(ctx, weapon, sheet, x, y, width, age - at * travel);
  }
}

/** Cercle à dessiner, réutilisé d'une onde à l'autre (rien créé à chaque image) */
const QUAKE: Quake = { x: 0, y: 0, reach: 0, base: 1, travel: 1, age: 0, closing: false };

/** Dessine chaque cercle parti et visible (Séisme, Cataclysme). */
function eachCircle(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
  draw: (ctx: CanvasRenderingContext2D, quake: Quake, palette: RiftPalette) => void,
): void {
  const q = weapon.quakes;
  if (!q || !weapon.mutation?.quake) return;
  const palette = circlePaletteOf(weapon);
  for (let i = 0; i < MAX_QUAKES; i++) {
    const o = i * STRIDE;
    const age = rc.time - (q[o + BORN] ?? -Infinity);
    if (age === Infinity || age < 0 || (q[o + HALF] ?? 0) > 0) continue;
    QUAKE.x = q[o + X] ?? 0;
    QUAKE.y = q[o + Y] ?? 0;
    QUAKE.reach = q[o + REACH] ?? 0;
    QUAKE.base = weapon.radius;
    QUAKE.travel = q[o + TRAVEL] || 1;
    QUAKE.age = age;
    QUAKE.closing = q[o + KIND] === CLOSING;
    if (rc.isOnScreen(QUAKE.x, QUAKE.y, QUAKE.reach)) draw(ctx, QUAKE, palette);
  }
}

function circlePaletteOf(weapon: Weapon): RiftPalette {
  return weapon.superMutation?.cataclysm ? CATACLYSM_CRATER : QUAKE_CRATER;
}

/** Crevasse à dessiner, réutilisée d'une onde à l'autre (rien créé à chaque image) */
const RIFT: Rift = {
  x: 0,
  y: 0,
  dirX: 1,
  dirY: 0,
  reach: 0,
  half: 0,
  travel: 1,
  since: 0,
  left: 0,
  seed: 0,
};

function riftOf(weapon: Weapon, q: Float64Array, o: number, age: number): Rift {
  RIFT.x = q[o + X] ?? 0;
  RIFT.y = q[o + Y] ?? 0;
  RIFT.dirX = q[o + DIR_X] ?? 0;
  RIFT.dirY = q[o + DIR_Y] ?? 0;
  RIFT.reach = q[o + REACH] ?? 0;
  RIFT.half = q[o + HALF] ?? 0;
  RIFT.travel = q[o + TRAVEL] || 1;
  RIFT.since = age;
  RIFT.left = lifetimeOf(weapon, RIFT.travel) - age;
  RIFT.seed = (q[o + ID] ?? 0) + o;
  return RIFT;
}

/** Faille : de la lave ; Gouffre : un abîme */
function paletteOf(weapon: Weapon): RiftPalette {
  return weapon.superMutation?.chasm ? ABYSS_RIFT : LAVA_RIFT;
}

/** Jets, braises ou poussière aspirée des crevasses ouvertes, par-dessus la horde. */
function renderSparks(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
): void {
  const q = weapon.quakes;
  if (!q || !weapon.mutation?.crevasse) return;
  const pull = weapon.superMutation?.chasm?.pullRange ?? 0;
  for (let i = 0; i < MAX_QUAKES; i++) {
    const o = i * STRIDE;
    const age = rc.time - (q[o + BORN] ?? -Infinity);
    if (age === Infinity || age < 0 || !((q[o + HALF] ?? 0) > 0)) continue;
    const rift = riftOf(weapon, q, o, age);
    if (rift.left <= 0 || !rc.isOnScreen(rift.x, rift.y, rift.reach + RIFT_LOOK.jetHeight))
      continue;
    drawRiftSparks(ctx, rift, paletteOf(weapon), pull);
  }
}
