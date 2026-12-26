// Mêlée (Épée) : coup en arc dans la direction de marche. Mutations : Tourbillon (360°) et
// Estoc (long, étroit, vers l'ennemi le plus proche). Le dessin du coup passe par les effets.

import { clipFrameIndex } from '../core/EffectSheet';
import { TORNADO_LOOK, type ThrustLookName } from '../data/feel';
import { TORNADO_FX } from '../data/sprites';
import {
  MAX_REBOUNDS,
  MAX_TORNADOES,
  type AwakeningDef,
  type MeleeWeaponDef,
} from '../data/weapons';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { applyKnockback, damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { formatNumber } from '../ui/formatNumber';
import { lerp } from '../core/math';
import { cooldownStat, FLOAT_EPSILON, scaledCooldown } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

/**
 * Un coup : chaque ennemi dans l'arc (portée + son rayon, ouverture autour du regard) est
 * touché une fois. On compare des cosinus (produit scalaire) : pas d'atan2 par ennemi.
 */
function strike(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const { x, y } = ctx;
  let facingX = ctx.facingX;
  let facingY = ctx.facingY;
  const range = weapon.range;
  // Estoc : vise l'ennemi le plus proche au lieu de la direction de marche.
  if (weapon.mutation?.thrust) {
    const target = ctx.findNearest(x, y, range + MAX_ENEMY_RADIUS);
    if (target) {
      const d = Math.hypot(target.x - x, target.y - y) || 1;
      facingX = (target.x - x) / d;
      facingY = (target.y - y) / d;
    }
  }
  const thrust = weapon.mutation?.thrust ?? false;
  if (thrust && weapon.superMutation?.celestial) {
    // Percée céleste : une nouvelle attaque, de nouveaux ricochets.
    weapon.reboundsLeft = weapon.maxRebounds;
    ctx.events.onCelestial?.();
  }
  const kills = weapon.kills;
  hitArc(
    weapon,
    ctx,
    x,
    y,
    facingX,
    facingY,
    range,
    1,
    1,
    weapon.superMutation?.celestial ? 'celestial' : 'estoc',
  );
  // Percée céleste éveillée : un coup qui fauche la horde en offre un autre tout de suite
  const followUp = weapon.awakening?.followUp;
  if (followUp && weapon.kills - kills >= followUp.kills && ctx.now >= weapon.followUpAt) {
    weapon.followUpAt = ctx.now + followUp.gap;
    weapon.cooldownTimer = Math.min(weapon.cooldownTimer, followUp.delay);
  }
  const hurricane = weapon.superMutation?.hurricane;
  if (hurricane && ctx.now >= weapon.tornadoReadyAt) {
    weapon.tornadoReadyAt = ctx.now + hurricane.minGap;
    launchTornado(weapon, ctx, x, y, facingX, facingY);
  }
}

// Rangement d'une tornade dans `Weapon.tornadoes` : un bloc de T_STRIDE valeurs.
const T_X = 0;
const T_Y = 1;
const T_PREV_X = 2;
const T_PREV_Y = 3;
const T_DIR_X = 4;
const T_DIR_Y = 5;
const T_BORN = 6;
const T_STRIDE = 7;

/** Ouragan d'acier : lance une tornade (place libre, sinon la plus vieille est remplacée). */
function launchTornado(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
): void {
  const t = weapon.tornadoes;
  let slot = 0;
  let oldest = Infinity;
  for (let i = 0; i < MAX_TORNADOES; i++) {
    const born = t[i * T_STRIDE + T_BORN] ?? -Infinity;
    if (born < oldest) {
      oldest = born;
      slot = i;
    }
  }
  weapon.tornadoGiant[slot] = 0;
  const o = slot * T_STRIDE;
  t[o + T_X] = x;
  t[o + T_Y] = y;
  t[o + T_PREV_X] = x;
  t[o + T_PREV_Y] = y;
  t[o + T_DIR_X] = dirX;
  t[o + T_DIR_Y] = dirY;
  t[o + T_BORN] = ctx.now;
  ctx.events.onTornado?.();
}

/** La fusion d'une tornade géante (Ouragan éveillé), null pour une tornade ordinaire */
function giantOf(weapon: Weapon, i: number): NonNullable<AwakeningDef['merge']> | null {
  return weapon.tornadoGiant[i] ? (weapon.awakening?.merge ?? null) : null;
}

/** Ouragan éveillé : deux tornades qui se touchent deviennent une géante, qui avale les suivantes. */
function mergeTornadoes(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const merge = weapon.awakening?.merge;
  if (!merge) return;
  const t = weapon.tornadoes;
  for (let i = 0; i < MAX_TORNADOES; i++) {
    const a = i * T_STRIDE;
    for (let j = i + 1; j < MAX_TORNADOES; j++) {
      const b = j * T_STRIDE;
      if (t[a + T_BORN] === -Infinity) break;
      if (t[b + T_BORN] === -Infinity) continue;
      const giants = (weapon.tornadoGiant[i] ?? 0) + (weapon.tornadoGiant[j] ?? 0);
      if (giants === 2) continue;
      const dx = (t[b + T_X] ?? 0) - (t[a + T_X] ?? 0);
      const dy = (t[b + T_Y] ?? 0) - (t[a + T_Y] ?? 0);
      const touch = weapon.radius * (giants ? 1 + merge.radiusMult : 2);
      const distSq = dx * dx + dy * dy;
      if (distSq > touch * touch) {
        const dist = Math.sqrt(distSq);
        if (dist > merge.attractRange) continue;
        const step = (merge.attract * ctx.dt) / dist;
        t[a + T_X] = (t[a + T_X] ?? 0) + dx * step;
        t[a + T_Y] = (t[a + T_Y] ?? 0) + dy * step;
        t[b + T_X] = (t[b + T_X] ?? 0) - dx * step;
        t[b + T_Y] = (t[b + T_Y] ?? 0) - dy * step;
        continue;
      }
      if (giants) {
        // Avalée, sans prolonger la géante : sinon elle ne finirait jamais
        t[(weapon.tornadoGiant[i] ? b : a) + T_BORN] = -Infinity;
        continue;
      }
      // La plus récente donne sa direction ; la géante naît entre les deux
      const newest = (t[a + T_BORN] ?? 0) > (t[b + T_BORN] ?? 0) ? a : b;
      t[a + T_DIR_X] = t[newest + T_DIR_X] ?? 0;
      t[a + T_DIR_Y] = t[newest + T_DIR_Y] ?? 0;
      const x = (t[a + T_X] ?? 0) + dx / 2;
      const y = (t[a + T_Y] ?? 0) + dy / 2;
      t[a + T_X] = t[a + T_PREV_X] = x;
      t[a + T_Y] = t[a + T_PREV_Y] = y;
      t[a + T_BORN] = ctx.now;
      t[b + T_BORN] = -Infinity;
      weapon.tornadoGiant[i] = 1;
      ctx.events.onTornadoMerge?.(x, y, weapon.radius * merge.radiusMult);
    }
  }
}

/**
 * Ouragan d'acier : les tornades avancent, frappent les ennemis dedans (une horloge par ennemi
 * pour toutes : plusieurs tornades ne frappent pas plus vite) et les aspirent vers leur centre.
 */
function updateTornadoes(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const hurricane = weapon.superMutation?.hurricane;
  const t = weapon.tornadoes;
  for (let i = 0; i < MAX_TORNADOES; i++) {
    const o = i * T_STRIDE;
    const born = t[o + T_BORN] ?? -Infinity;
    if (born === -Infinity) continue;
    const giant = giantOf(weapon, i);
    if (!hurricane || ctx.now - born >= (giant ?? hurricane).duration) {
      t[o + T_BORN] = -Infinity;
      continue;
    }
    const x0 = t[o + T_X] ?? 0;
    const y0 = t[o + T_Y] ?? 0;
    t[o + T_PREV_X] = x0;
    t[o + T_PREV_Y] = y0;
    const x = x0 + (t[o + T_DIR_X] ?? 0) * hurricane.speed * ctx.dt;
    const y = y0 + (t[o + T_DIR_Y] ?? 0) * hurricane.speed * ctx.dt;
    t[o + T_X] = x;
    t[o + T_Y] = y;
    const radius = weapon.radius * (giant?.radiusMult ?? 1);
    const damage = weapon.damage * hurricane.damageRatio * (giant?.damageMult ?? 1);
    const candidates = ctx.candidates;
    const count = ctx.collisions.queryNeighbors(
      x,
      y,
      radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
      candidates,
    );
    for (let k = 0; k < count; k++) {
      const e = candidates[k];
      if (!e?.active || e.untouchable || ctx.now < e.nextTornadoHitAt) continue;
      const dx = x - e.x;
      const dy = y - e.y;
      const touch = radius + e.type.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq > touch * touch) continue;
      e.nextTornadoHitAt = ctx.now + hurricane.tickInterval;
      const dist = Math.sqrt(distSq) || 1;
      // Vers le centre : la tornade aspire au lieu de repousser
      damageEnemy(weapon, e, damage, ctx.events, 0, 0, 'direct', 0);
      if (e.active) applyKnockback(e, hurricane.pull, dx / dist, dy / dist);
    }
  }
}

/** Ouragan d'acier : tornades du pack en boucle (cercles qui tournent sans lui), effacées à la fin. */
function renderTornadoes(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
): void {
  const hurricane = weapon.superMutation?.hurricane;
  if (!hurricane) return;
  const t = weapon.tornadoes;
  const sheet = rc.effects?.[TORNADO_FX.effect];
  for (let i = 0; i < MAX_TORNADOES; i++) {
    const giant = giantOf(weapon, i);
    const radius = weapon.radius * (giant?.radiusMult ?? 1);
    const duration = (giant ?? hurricane).duration;
    const o = i * T_STRIDE;
    const born = t[o + T_BORN] ?? -Infinity;
    if (born === -Infinity) continue;
    const age = rc.time - born;
    if (age < 0 || age >= duration) continue;
    const x = lerp(t[o + T_PREV_X] ?? 0, t[o + T_X] ?? 0, rc.alpha);
    const y = lerp(t[o + T_PREV_Y] ?? 0, t[o + T_Y] ?? 0, rc.alpha);
    if (!rc.isOnScreen(x, y, radius * 3)) continue;
    const left = duration - age;
    const fade = left < hurricane.fadeOut ? left / hurricane.fadeOut : 1;
    if (sheet) {
      const [bx0, , bx1] = sheet.clip.bounds;
      // La Taille grossit la zone ; le dessin ne la suit qu'à moitié (lisibilité)
      const base = hurricane.radius * (giant?.radiusMult ?? 1);
      const drawn = base + (radius - base) * TORNADO_FX.sizeShare;
      const scale = (drawn * 2 * TORNADO_FX.cover) / (bx1 - bx0 || 1);
      const index = clipFrameIndex(sheet.clip, (age + i * 0.13) * 1000);
      ctx.globalAlpha = TORNADO_FX.alpha * fade;
      sheet.draw(ctx, index, x, y + radius * TORNADO_FX.footOffset, scale);
      continue;
    }
    // Sans le pack : 3 arcs qui tournent
    ctx.globalAlpha = fade;
    ctx.strokeStyle = TORNADO_LOOK.color;
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      const a = age * TORNADO_LOOK.spin + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(x, y, radius * (0.4 + k * 0.25), a, a + Math.PI * 0.9);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Touche chaque ennemi de l'arc (ou du cône de l'Estoc) partant de (x, y) dans la direction
 * (facingX, facingY). Percée céleste : chaque ennemi tué met un ricochet en attente.
 */
function hitArc(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  x: number,
  y: number,
  facingX: number,
  facingY: number,
  range: number,
  damageMult: number,
  knockbackMult: number,
  look: ThrustLookName,
): void {
  const fullCircle = weapon.arc >= Math.PI * 2 - FLOAT_EPSILON;
  const minCos = Math.cos(weapon.arc / 2);
  const thrust = weapon.mutation?.thrust ?? false;
  const celestial = thrust ? weapon.superMutation?.celestial : undefined;
  const angle = Math.atan2(facingY, facingX);
  if (thrust) ctx.events.onThrust?.(x, y, angle, weapon.arc, range, look);
  else ctx.events.onSlash?.(x, y, angle, weapon.arc, range, weapon.color);
  const halfTan = Math.tan(weapon.arc / 2);

  const reach = range + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(x, y, reach, candidates);
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > range + e.type.radius) continue;
    if (thrust) {
      // Estoc : le cône s'élargit avec la distance ; l'ennemi compte s'il le chevauche.
      const along = dx * facingX + dy * facingY;
      const side = Math.abs(dx * -facingY + dy * facingX);
      if (along < -e.type.radius || side > Math.max(along, 0) * halfTan + e.type.radius) continue;
    } else if (!fullCircle && dist > 0 && (dx * facingX + dy * facingY) / dist < minCos) {
      // Un ennemi collé au joueur (dist ≈ 0) est toujours touché.
      continue;
    }
    const dirX = dist > 0 ? dx / dist : facingX;
    const dirY = dist > 0 ? dy / dist : facingY;
    const kills = weapon.kills;
    damageEnemy(
      weapon,
      e,
      weapon.damage * damageMult,
      ctx.events,
      dirX,
      dirY,
      'direct',
      knockbackMult,
    );
    // Par les kills et la position d'avant : la place d'un mort peut déjà resservir (Diviseur)
    if (celestial && weapon.kills > kills)
      queueRebound(weapon, x + dx, y + dy, ctx.now, celestial.reboundGap);
  }
}

/** Percée céleste : met un ricochet en attente en (x, y), s'il en reste le droit et la place. */
function queueRebound(weapon: Weapon, x: number, y: number, now: number, gap: number): void {
  if (weapon.reboundsLeft <= 0 || weapon.reboundCount >= MAX_REBOUNDS) return;
  weapon.reboundsLeft--;
  const slot = (weapon.reboundHead + weapon.reboundCount) % MAX_REBOUNDS;
  weapon.rebounds[slot * 2] = x;
  weapon.rebounds[slot * 2 + 1] = y;
  // File vide : le premier ricochet part après un petit écart, pas dans la même image.
  if (weapon.reboundCount === 0) weapon.reboundAt = Math.max(weapon.reboundAt, now + gap);
  weapon.reboundCount++;
}

/** Percée céleste : lance les ricochets en attente, un toutes les `reboundGap` s. */
function updateRebounds(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const celestial = weapon.superMutation?.celestial;
  if (!celestial) {
    weapon.reboundCount = 0;
    return;
  }
  while (weapon.reboundCount > 0 && ctx.now >= weapon.reboundAt - FLOAT_EPSILON) {
    const slot = weapon.reboundHead;
    weapon.reboundHead = (weapon.reboundHead + 1) % MAX_REBOUNDS;
    weapon.reboundCount--;
    weapon.reboundAt = ctx.now + celestial.reboundGap;
    const x = weapon.rebounds[slot * 2] ?? 0;
    const y = weapon.rebounds[slot * 2 + 1] ?? 0;
    // Vers l'ennemi le plus proche de l'ennemi tué ; personne : le ricochet ne part pas.
    const target = ctx.findNearest(x, y, celestial.reboundRange + MAX_ENEMY_RADIUS);
    if (!target) continue;
    const d = Math.hypot(target.x - x, target.y - y) || 1;
    hitArc(
      weapon,
      ctx,
      x,
      y,
      (target.x - x) / d,
      (target.y - y) / d,
      celestial.reboundRange,
      celestial.reboundDamage,
      0,
      'rebound',
    );
  }
}

export const MELEE_BEHAVIOR: WeaponBehavior<MeleeWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.count = def.count;
    weapon.range = def.range;
    weapon.arc = (def.arcDeg * Math.PI) / 180;
  },

  levelBase(def, t) {
    t.count = def.count;
    t.arcDeg = def.arcDeg;
    t.range = def.range;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    // Le Duplicateur ne compte pas pour l'Épée (nerf : le combo la rendait trop forte), sauf pour
    // les ricochets de la Percée céleste.
    weapon.count = m?.count ?? t.count;
    // La Taille allonge la portée du coup, pas son ouverture. Tourbillon : 360° imposés ;
    // Estoc : 30° imposés et portée doublée.
    weapon.range = t.range * (m?.rangeMult ?? 1) * (mods.sizeMult ?? 1);
    // Percée céleste : le coup porte jusqu'au coin de l'écran.
    const celestial = weapon.superMutation?.celestial;
    if (celestial) weapon.range = celestial.range;
    weapon.maxRebounds = celestial
      ? celestial.maxRebounds + Math.floor((mods.extraCount ?? 0) / celestial.extraReboundEvery)
      : 0;
    // Ouragan d'acier : la Taille grossit aussi les tornades
    const hurricane = weapon.superMutation?.hurricane;
    if (hurricane) weapon.radius = hurricane.radius * (mods.sizeMult ?? 1);
    weapon.arc = (Math.min(360, m?.arcDeg ?? t.arcDeg) * Math.PI) / 180;
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  /**
   * Une attaque = un combo de `weapon.count` coups (1 : le Duplicateur ne compte plus), espacés
   * de `comboDelay`. Le délai entre deux attaques (Hâte comprise) part du début du combo.
   */
  update(weapon, def, ctx) {
    const now = ctx.now;
    updateRebounds(weapon, ctx);
    updateTornadoes(weapon, ctx);
    mergeTornadoes(weapon, ctx);
    weapon.cooldownTimer -= ctx.dt;
    if (weapon.cooldownTimer <= 0 && weapon.strikesLeft === 0) {
      // Estoc : sans ennemi à portée, l'arme reste prête (pas de coup dans le vide).
      if (weapon.mutation?.thrust && !ctx.findNearest(ctx.x, ctx.y, weapon.range)) return;
      weapon.cooldownTimer = weapon.cooldown;
      weapon.strikesLeft = weapon.count;
      weapon.nextStrikeAt = now;
    }
    if (weapon.strikesLeft > 0 && now >= weapon.nextStrikeAt - FLOAT_EPSILON) {
      weapon.strikesLeft--;
      weapon.nextStrikeAt = now + def.comboDelay;
      strike(weapon, ctx);
    }
  },

  /** Ouragan d'acier : les tornades, sous la horde (les ennemis restent visibles) */
  renderGround(ctx, weapon, _def, rc) {
    renderTornadoes(ctx, weapon, rc);
  },

  cardStats(weapon) {
    const hurricane = weapon.superMutation?.hurricane;
    if (hurricane) {
      return [
        ['tornade', `${formatNumber(hurricane.duration)} s`],
        ['taille', `${formatNumber(weapon.radius * 2)} px`],
        cooldownStat(weapon.cooldown),
      ];
    }
    // Percée céleste : ses rebonds, la seule chose que le Duplicateur change
    const rebounds: [string, string][] = weapon.superMutation?.celestial
      ? [['rebonds', formatNumber(weapon.maxRebounds)]]
      : [];
    return [
      ['ouverture', `${formatNumber((weapon.arc * 180) / Math.PI)}°`],
      ['portée', `${formatNumber(weapon.range)} px`],
      ...rebounds,
      cooldownStat(weapon.cooldown),
    ];
  },
};
