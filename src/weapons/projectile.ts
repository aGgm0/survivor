// Projectile (Trait arcanique) : tire vers l'ennemi le plus proche quand le délai est écoulé.

import {
  frameAt,
  type SpriteAnimation,
  type SpriteAtlas,
  type SpriteFrame,
} from '../core/SpriteAtlas';
import { clipFrameIndex, type EffectSheet } from '../core/EffectSheet';
import { LANCE_LOOK, SPARK_LOOK } from '../data/feel';
import { ARROW_FLIGHT_FX, ARROW_SPRITE, BOLT_SPRITE, ENEMY_ANIM_OFFSET } from '../data/sprites';
import type { ProjectileWeaponDef } from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import { formatNumber } from '../ui/formatNumber';
import { cooldownStat, scaledCooldown, weaponTint } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

/** Halo autour des projectiles : taille (× rayon) et opacité */
const PROJECTILE_GLOW_SCALE = 2;
const PROJECTILE_GLOW_ALPHA = 0.3;

/** Deux passes de dessin (halo puis cœur), définies une fois pour ne rien allouer par frame. */
const PROJECTILE_PASSES = [PROJECTILE_GLOW_SCALE, 1] as const;

/**
 * Tire `count` projectiles en éventail centré sur la cible
 * (ex. 3 projectiles à 12° d'écart : -12°, 0°, +12°).
 * Renvoie faux si la réserve de projectiles est vide (on retentera à l'update suivante).
 */
function fire(
  weapon: Weapon,
  def: ProjectileWeaponDef,
  ctx: WeaponUpdateContext,
  target: Enemy,
): boolean {
  const { x, y } = ctx;
  const baseAngle = Math.atan2(target.y - y, target.x - x);
  const spread = (def.spreadDeg * Math.PI) / 180;
  const count = weapon.count;
  const lifetime = def.projectileLifetime * (weapon.superMutation?.lance?.lifetimeMult ?? 1);
  let fired = 0;
  for (let i = 0; i < count; i++) {
    const projectile = ctx.projectiles.acquire();
    if (!projectile) break;
    const angle = baseAngle + (i - (count - 1) / 2) * spread;
    projectile.launch(weapon, lifetime, x, y, Math.cos(angle), Math.sin(angle));
    fired++;
  }
  return fired > 0;
}

/** Flèches en vol : effet du pack en boucle, tourné dans le sens du tir, décalé par flèche. */
function renderFlights(
  weapon: Weapon,
  rc: WeaponRenderContext,
  ctx: CanvasRenderingContext2D,
  flight: EffectSheet,
): void {
  const items = rc.projectiles.items;
  const scale = ARROW_FLIGHT_FX.scale * (weapon.mutation?.lookScale ?? 1);
  const reach = flight.clip.width * scale;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p?.active || p.source !== weapon) continue;
    const x = p.renderX(rc.alpha);
    const y = p.renderY(rc.alpha);
    if (!rc.isOnScreen(x, y, reach)) continue;
    const index = clipFrameIndex(flight.clip, (rc.time + i * 0.07) * 1000);
    flight.draw(ctx, index, x, y, scale, Math.atan2(p.vy, p.vx));
  }
}

/** Flèches : sprite du pack à sa couleur, centré sur le projectile, pointe dans le sens du tir. */
function renderArrows(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
  sprites: SpriteAtlas,
  frame: SpriteFrame,
): void {
  const items = rc.projectiles.items;
  const { rotation } = ARROW_SPRITE;
  const scale = ARROW_SPRITE.scale * (weapon.mutation?.lookScale ?? 1);
  const pivot = frame.w / 2;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p?.active || p.source !== weapon) continue;
    const x = p.renderX(rc.alpha);
    const y = p.renderY(rc.alpha);
    if (!rc.isOnScreen(x, y, (frame.h * scale) / 2)) continue;
    sprites.drawRotated(ctx, frame, x, y, scale, Math.atan2(p.vy, p.vx) + rotation, pivot);
  }
}

/** Projectiles d'une arme en sprites, tournés dans le sens du tir, tête = taille de la hitbox. */
function renderBolts(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
  fx: SpriteAtlas,
  bolt: SpriteAnimation,
): void {
  ctx.globalAlpha = 1;
  const tint = weaponTint(weapon.color);
  const items = rc.projectiles.items;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p?.active || p.source !== weapon || p.generation > 0) continue;
    const x = p.renderX(rc.alpha);
    const y = p.renderY(rc.alpha);
    const scale = (p.radius * 2) / BOLT_SPRITE.headDiameter;
    if (!rc.isOnScreen(x, y, BOLT_SPRITE.headCenterX * scale)) continue;
    const frame = frameAt(bolt, rc.time + i * ENEMY_ANIM_OFFSET, BOLT_SPRITE.frameTime);
    if (!frame) continue;
    const angle = Math.atan2(p.vy, p.vx);
    fx.drawRotated(ctx, frame, x, y, scale, angle, BOLT_SPRITE.headCenterX, tint);
  }
}

/**
 * Lance du néant : losange allongé violet-noir à cœur blanc, pointe dans le sens du tir, avec
 * une traînée de petits losanges qui s'effacent derrière (positions calculées, rien de gardé).
 */
function renderLances(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
): void {
  const look = LANCE_LOOK;
  const items = rc.projectiles.items;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p?.active || p.source !== weapon) continue;
    const x = p.renderX(rc.alpha);
    const y = p.renderY(rc.alpha);
    const half = p.radius * look.length;
    if (!rc.isOnScreen(x, y, half * (1 + look.trail * look.trailGap))) continue;
    const width = p.radius * look.width;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(p.vy, p.vx));
    for (let k = look.trail; k >= 1; k--) {
      ctx.globalAlpha = look.trailAlpha * (1 - k / (look.trail + 1));
      diamond(ctx, -k * half * look.trailGap, half * 0.6, width * 0.6, look.outer);
    }
    ctx.globalAlpha = 1;
    diamond(ctx, 0, half, width, look.outer);
    diamond(ctx, half * 0.15, half * 0.6, width * 0.35, look.core);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/**
 * Étincelles du Feu d'artifice : un carré pixel à leur couleur, cœur blanc, et une traînée de
 * carrés plus petits le long de leur vol (positions calculées depuis la vitesse, rien de gardé).
 */
function renderSparks(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
): void {
  const look = SPARK_LOOK;
  const items = rc.projectiles.items;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p?.active || p.source !== weapon || p.generation === 0) continue;
    const x = p.renderX(rc.alpha);
    const y = p.renderY(rc.alpha);
    if (!rc.isOnScreen(x, y, look.trailLength)) continue;
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const backX = -p.vx / speed;
    const backY = -p.vy / speed;
    ctx.fillStyle = p.color;
    for (let k = look.trail; k >= 1; k--) {
      const d = (k / look.trail) * look.trailLength;
      const size = Math.max(2, Math.round(p.radius * 2 * (1 - k / (look.trail + 1))));
      ctx.globalAlpha = look.trailAlpha * (1 - k / (look.trail + 1));
      ctx.fillRect(
        Math.round(x + backX * d - size / 2),
        Math.round(y + backY * d - size / 2),
        size,
        size,
      );
    }
    ctx.globalAlpha = 1;
    const size = Math.round(p.radius * 2);
    ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    ctx.fillStyle = look.core;
    ctx.fillRect(
      Math.round(x - look.coreSize / 2),
      Math.round(y - look.coreSize / 2),
      look.coreSize,
      look.coreSize,
    );
  }
  ctx.globalAlpha = 1;
}

/** Losange centré en (cx, 0) dans le repère tourné : demi-longueur `half`, demi-largeur `w`. */
function diamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  half: number,
  w: number,
  color: string,
) {
  ctx.beginPath();
  ctx.moveTo(cx + half, 0);
  ctx.lineTo(cx, w);
  ctx.lineTo(cx - half, 0);
  ctx.lineTo(cx, -w);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export const PROJECTILE_BEHAVIOR: WeaponBehavior<ProjectileWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.count = def.count;
    weapon.projectileSpeed = def.projectileSpeed;
    weapon.projectileRadius = def.projectileRadius;
    // Portée : distance parcourue par le projectile.
    weapon.range = def.projectileSpeed * def.projectileLifetime;
    weapon.pierce = def.pierce ?? 1;
  },

  levelBase(def, t) {
    t.count = def.count;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    const size = mods.sizeMult ?? 1;
    const velocity = mods.projectileSpeedMult ?? 1;
    // Une mutation peut imposer un nombre ; le Duplicateur s'ajoute APRÈS.
    weapon.count = (m?.count ?? t.count) + (mods.extraCount ?? 0);
    // Lance du néant : plus rapide, vit plus longtemps, traverse 60 ennemis
    const lance = weapon.superMutation?.lance;
    weapon.projectileSpeed = def.projectileSpeed * velocity * (lance?.speedMult ?? 1);
    weapon.projectileRadius = def.projectileRadius * size * (lance?.radiusMult ?? 1);
    // Durée de vie fixe : plus rapide = porte plus loin (et vise plus loin).
    weapon.range = weapon.projectileSpeed * def.projectileLifetime * (lance?.lifetimeMult ?? 1);
    weapon.explosionRadius = (m?.explosion?.radius ?? 0) * size;
    weapon.pierce = lance?.pierce ?? m?.pierce ?? def.pierce ?? 1;
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  update(weapon, def, ctx) {
    weapon.cooldownTimer -= ctx.dt;
    if (weapon.cooldownTimer > 0) return;
    const target = ctx.findNearest(ctx.x, ctx.y, weapon.range);
    if (!target) {
      // Personne à portée : l'arme reste prête (sans accumuler de tirs en retard).
      weapon.cooldownTimer = 0;
      return;
    }
    if (fire(weapon, def, ctx, target)) {
      weapon.cooldownTimer = weapon.cooldown;
      ctx.events.onFire?.(weapon);
    }
  },

  /** Un halo rond, puis le cœur (sprite orienté, ou disque sans atlas). Un chemin par passe. */
  renderAbove(ctx, weapon, def, rc) {
    // Flèches (Arc) : l'effet de vol du pack (en boucle, pointe sur le projectile) ; sans lui,
    // le sprite de flèche de l'atlas ; jamais de halo.
    const flight = def.look === 'arrow' ? rc.effects?.[ARROW_FLIGHT_FX.effect] : undefined;
    if (flight) {
      renderFlights(weapon, rc, ctx, flight);
      return;
    }
    const arrow = def.look === 'arrow' ? rc.sprites?.animation(ARROW_SPRITE.frame)[0] : undefined;
    if (arrow && rc.sprites) {
      renderArrows(ctx, weapon, rc, rc.sprites, arrow);
      return;
    }
    if (weapon.superMutation?.lance) {
      renderLances(ctx, weapon, rc);
      return;
    }
    const items = rc.projectiles.items;
    const fx = rc.fx;
    const bolt = fx?.animation(BOLT_SPRITE.anim);
    for (const pass of PROJECTILE_PASSES) {
      if (fx && bolt && bolt.length > 0 && pass === 1) {
        renderBolts(ctx, weapon, rc, fx, bolt);
        continue;
      }
      ctx.beginPath();
      for (let i = 0; i < items.length; i++) {
        const p = items[i];
        if (!p?.active || p.source !== weapon || p.generation > 0) continue;
        const x = p.renderX(rc.alpha);
        const y = p.renderY(rc.alpha);
        const r = p.radius * pass;
        if (!rc.isOnScreen(x, y, r)) continue;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.globalAlpha = pass === 1 ? 1 : PROJECTILE_GLOW_ALPHA;
      ctx.fillStyle = weapon.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (weapon.superMutation?.fireworks) renderSparks(ctx, weapon, rc);
  },

  cardStats(weapon) {
    const lance = weapon.superMutation?.lance;
    if (lance) {
      return [
        ['projectiles', formatNumber(weapon.count)],
        ['traverse', formatNumber(lance.pierce)],
        cooldownStat(weapon.cooldown),
      ];
    }
    const fireworks = weapon.superMutation?.fireworks;
    if (fireworks) {
      return [
        ['projectiles', formatNumber(weapon.count)],
        ['étincelles', formatNumber(fireworks.sparks)],
        cooldownStat(weapon.cooldown),
      ];
    }
    return [['projectiles', formatNumber(weapon.count)], cooldownStat(weapon.cooldown)];
  },
};
