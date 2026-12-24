// Projectile (Trait arcanique) : tire vers l'ennemi le plus proche quand le délai est écoulé.

import {
  frameAt,
  type SpriteAnimation,
  type SpriteAtlas,
  type SpriteFrame,
} from '../core/SpriteAtlas';
import { clipFrameIndex, type EffectSheet } from '../core/EffectSheet';
import { LANCE_LOOK, RAIN_LOOK, SPARK_LOOK } from '../data/feel';
import { ARROW_FLIGHT_FX, ARROW_SPRITE, BOLT_SPRITE, ENEMY_ANIM_OFFSET } from '../data/sprites';
import { MAX_RAIN_ARROWS, type AwakeningDef, type ProjectileWeaponDef } from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import { SPLINTER } from '../entities/Projectile';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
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
  const ballista = weapon.superMutation?.ballista;
  const lifetime =
    weapon.awakening?.starArrows?.flight ??
    ballista?.lifetime ??
    def.projectileLifetime * (weapon.superMutation?.lance?.lifetimeMult ?? 1);
  const damage = weapon.damage * (ballista?.damageMult ?? 1);
  let fired = 0;
  for (let i = 0; i < count; i++) {
    const projectile = ctx.projectiles.acquire();
    if (!projectile) break;
    const angle = baseAngle + (i - (count - 1) / 2) * spread;
    projectile.launch(weapon, lifetime, x, y, Math.cos(angle), Math.sin(angle), damage);
    fired++;
  }
  return fired > 0;
}

/** Agrandissement du dessin des flèches : Baliste, sinon Flèche lourde, sinon 1 */
export function arrowLookScale(weapon: Weapon, splinter = false): number {
  if (splinter) return weapon.mutation?.lookScale ?? 1; // flèches de l'étoile : pas des carreaux
  return weapon.superMutation?.ballista?.lookScale ?? weapon.mutation?.lookScale ?? 1;
}

/** Flèches en vol : effet du pack en boucle, tourné dans le sens du tir, décalé par flèche. */
function renderFlights(
  weapon: Weapon,
  rc: WeaponRenderContext,
  ctx: CanvasRenderingContext2D,
  flight: EffectSheet,
): void {
  const items = rc.projectiles.items;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p?.active || p.source !== weapon) continue;
    const x = p.renderX(rc.alpha);
    const y = p.renderY(rc.alpha);
    const scale = ARROW_FLIGHT_FX.scale * arrowLookScale(weapon, p.generation === SPLINTER);
    if (!rc.isOnScreen(x, y, flight.clip.width * scale)) continue;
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
  const pivot = frame.w / 2;
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p?.active || p.source !== weapon) continue;
    const x = p.renderX(rc.alpha);
    const y = p.renderY(rc.alpha);
    const scale = ARROW_SPRITE.scale * arrowLookScale(weapon, p.generation === SPLINTER);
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

/** Valeurs par flèche du Ciel de flèches dans `Weapon.rainArrows` : x, y, temps d'impact, tombée */
const RAIN_STRIDE = 4;

/**
 * Point visé par une flèche de la pluie : un ennemi au hasard dans la zone (à `aimJitter` px
 * près), sinon un point au hasard dans le disque. Écrit dans `RAIN_AIM` (rien de créé).
 */
const RAIN_AIM = { x: 0, y: 0 };
function aimRainArrow(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  radius: number,
  jitter: number,
): void {
  const cx = weapon.rainX;
  const cy = weapon.rainY;
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(cx, cy, radius, candidates);
  const rangeSq = radius * radius;
  let n = 0;
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (e?.active && !e.untouchable && (e.x - cx) ** 2 + (e.y - cy) ** 2 <= rangeSq) n++;
  }
  if (n > 0) {
    let pick = ctx.rng.int(0, n - 1);
    for (let i = 0; i < count; i++) {
      const e = candidates[i];
      if (!e?.active || e.untouchable || (e.x - cx) ** 2 + (e.y - cy) ** 2 > rangeSq) continue;
      if (pick-- > 0) continue;
      const a = ctx.rng.next() * Math.PI * 2;
      const d = ctx.rng.next() * jitter;
      RAIN_AIM.x = e.x + Math.cos(a) * d;
      RAIN_AIM.y = e.y + Math.sin(a) * d;
      return;
    }
  }
  // Personne : un point au hasard, réparti sur toute la surface du disque.
  const a = ctx.rng.next() * Math.PI * 2;
  const d = Math.sqrt(ctx.rng.next()) * radius;
  RAIN_AIM.x = cx + Math.cos(a) * d;
  RAIN_AIM.y = cy + Math.sin(a) * d;
}

/**
 * Ciel de flèches : lance une pluie toutes les `rainInterval` s (centrée là où est le joueur à
 * ce moment), lâche ses flèches l'une après l'autre, et fait tomber celles qui arrivent au sol.
 */
function updateRain(weapon: Weapon, ctx: WeaponUpdateContext, sizeMult: number): void {
  const rain = weapon.superMutation?.arrowRain;
  if (!rain) return;
  const recall = weapon.awakening?.recall;
  const arrows = weapon.rainArrows;
  // Impacts : chaque flèche arrivée au sol touche une fois tout ce qui est à sa portée.
  const impact = rain.impactRadius * sizeMult;
  const damage = weapon.damage * rain.damageRatio;
  const candidates = ctx.candidates;
  for (let i = 0; i < MAX_RAIN_ARROWS; i++) {
    const o = i * RAIN_STRIDE;
    if ((arrows[o + 3] ?? 1) !== 0 || ctx.now < (arrows[o + 2] ?? 0)) continue;
    arrows[o + 3] = 1;
    const x = arrows[o] ?? 0;
    const y = arrows[o + 1] ?? 0;
    ctx.events.onEffect?.('arrowImpact', x, y, impact * 2, Math.PI / 2);
    const count = ctx.collisions.queryNeighbors(
      x,
      y,
      impact + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
      candidates,
    );
    for (let k = 0; k < count; k++) {
      const e = candidates[k];
      if (!e?.active) continue;
      const touch = impact + e.type.radius;
      if ((e.x - x) ** 2 + (e.y - y) ** 2 > touch * touch) continue;
      // Pas de recul : la pluie ne doit pas repousser la horde hors de la zone.
      damageEnemy(weapon, e, damage, ctx.events, 0, 0, 'direct', 0);
    }
  }
  // Nouvelle pluie
  weapon.rainTimer -= ctx.dt;
  if (weapon.rainTimer <= 0 && weapon.rainLeft === 0) {
    weapon.rainTimer = weapon.rainInterval;
    weapon.rainLeft = weapon.rainCount;
    weapon.rainNextAt = ctx.now;
    weapon.rainX = ctx.x;
    weapon.rainY = ctx.y;
    ctx.events.onArrowRain?.();
  }
  // Flèches lâchées l'une après l'autre sur la durée de la pluie.
  const gap = rain.duration / Math.max(1, weapon.rainCount);
  const radius = rain.radius * sizeMult;
  while (weapon.rainLeft > 0 && ctx.now >= weapon.rainNextAt) {
    const slot = freeRainSlot(arrows, ctx.now, recall?.hold ?? rain.stuck);
    if (slot < 0) break;
    aimRainArrow(weapon, ctx, radius, rain.aimJitter);
    const o = slot * RAIN_STRIDE;
    arrows[o] = RAIN_AIM.x;
    arrows[o + 1] = RAIN_AIM.y;
    arrows[o + 2] = ctx.now + rain.fall;
    arrows[o + 3] = 0;
    weapon.rainLeft--;
    weapon.rainNextAt += gap;
    if (recall && weapon.rainLeft === 0) weapon.rainRecallAt = ctx.now + rain.fall + recall.delay;
  }
  if (recall && ctx.now >= weapon.rainRecallAt) recallArrows(weapon, ctx, recall);
}

/**
 * Ciel de flèches éveillé : les flèches plantées repartent vers le joueur (là où il est à ce
 * moment) et touchent tout sur leur passage, sans recul : elles ne lui ramènent pas la horde.
 */
function recallArrows(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  recall: NonNullable<AwakeningDef['recall']>,
): void {
  weapon.rainRecallAt = Infinity;
  const arrows = weapon.rainArrows;
  for (let i = 0; i < MAX_RAIN_ARROWS; i++) {
    const o = i * RAIN_STRIDE;
    if (arrows[o + 3] !== 1 || ctx.now >= (arrows[o + 2] ?? 0) + recall.hold) continue;
    const x = arrows[o] ?? 0;
    const y = arrows[o + 1] ?? 0;
    const d = Math.hypot(ctx.x - x, ctx.y - y);
    arrows[o + 2] = -Infinity;
    if (d < 1) continue;
    const p = ctx.projectiles.acquire();
    if (!p) return;
    const dirX = (ctx.x - x) / d;
    const dirY = (ctx.y - y) / d;
    const damage = weapon.damage * recall.damageMult;
    p.launch(weapon, d / recall.speed, x, y, dirX, dirY, damage, recall.pierce);
    p.vx = dirX * recall.speed;
    p.vy = dirY * recall.speed;
    p.generation = SPLINTER;
    p.knockbackMult = 0;
  }
  ctx.events.onFire?.(weapon);
}

/** Emplacement libre : flèche tombée depuis plus de `stuck` s ; -1 si tout est pris. */
function freeRainSlot(arrows: Float64Array, now: number, stuck: number): number {
  for (let i = 0; i < MAX_RAIN_ARROWS; i++) {
    const o = i * RAIN_STRIDE;
    if ((arrows[o + 3] ?? 0) !== 0 && now >= (arrows[o + 2] ?? 0) + stuck) return i;
  }
  return -1;
}

/**
 * Ciel de flèches au sol : ombre de chaque flèche en chute (qui grandit jusqu'à l'impact) et
 * flèches plantées, un peu penchées, qui s'effacent à la fin.
 */
function renderRainGround(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
  fall: number,
  stuck: number,
): void {
  const look = RAIN_LOOK;
  const arrows = weapon.rainArrows;
  const frame = rc.sprites?.animation(ARROW_SPRITE.frame)[0];
  const scale = ARROW_SPRITE.scale * look.scale;
  const alpha = ctx.globalAlpha;
  for (let i = 0; i < MAX_RAIN_ARROWS; i++) {
    const o = i * RAIN_STRIDE;
    const landAt = arrows[o + 2] ?? -Infinity;
    const x = arrows[o] ?? 0;
    const y = arrows[o + 1] ?? 0;
    const age = rc.time - landAt;
    if (age >= stuck || !rc.isOnScreen(x, y, 40)) continue;
    if (age < 0) {
      // En chute : l'ombre grandit et fonce à l'approche.
      const p = Math.max(0, 1 + age / fall);
      ctx.globalAlpha = alpha * look.shadowAlpha * p;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(
        x,
        y,
        2 + p * look.shadowRadius,
        (2 + p * look.shadowRadius) * 0.4,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      continue;
    }
    // Plantée : pointe enfoncée de quelques px, penchée selon l'emplacement (fixe), fondu final.
    ctx.globalAlpha = alpha * Math.min(1, (stuck - age) / look.fadeOut);
    const tilt = (((i * 37) % 7) - 3) * look.tilt;
    if (frame && rc.sprites) {
      const half = (frame.h * scale) / 2;
      rc.sprites.drawRotated(
        ctx,
        frame,
        x + Math.sin(tilt) * half,
        y + look.buried - half * Math.cos(tilt),
        scale,
        Math.PI + tilt,
        frame.w / 2,
      );
    } else {
      ctx.strokeStyle = weapon.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.sin(tilt) * 18, y - Math.cos(tilt) * 18);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = alpha;
}

/** Ciel de flèches : flèches en chute, pointe en bas, qui accélèrent jusqu'au sol. */
function renderRainFalling(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
  fall: number,
  fallHeight: number,
): void {
  const arrows = weapon.rainArrows;
  const frame = rc.sprites?.animation(ARROW_SPRITE.frame)[0];
  const scale = ARROW_SPRITE.scale * RAIN_LOOK.scale;
  for (let i = 0; i < MAX_RAIN_ARROWS; i++) {
    const o = i * RAIN_STRIDE;
    const age = rc.time - (arrows[o + 2] ?? -Infinity);
    if (age >= 0 || age < -fall) continue;
    const p = 1 + age / fall;
    // Chute qui accélère : hauteur ∝ 1 - p².
    const height = fallHeight * (1 - p * p);
    const x = arrows[o] ?? 0;
    const y = (arrows[o + 1] ?? 0) - height;
    if (!rc.isOnScreen(x, y, 40)) continue;
    if (frame && rc.sprites) {
      rc.sprites.drawRotated(ctx, frame, x, y - (frame.h * scale) / 2, scale, Math.PI, frame.w / 2);
    } else {
      ctx.strokeStyle = weapon.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 18);
      ctx.stroke();
    }
  }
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
    const ballista = weapon.superMutation?.ballista;
    weapon.count = (ballista?.count ?? m?.count ?? t.count) + (mods.extraCount ?? 0);
    // Lance du néant : plus rapide, vit plus longtemps, traverse 60 ennemis
    const lance = weapon.superMutation?.lance;
    weapon.projectileSpeed = def.projectileSpeed * velocity * (lance?.speedMult ?? 1);
    weapon.projectileRadius = def.projectileRadius * size * (lance?.radiusMult ?? 1);
    // Durée de vie fixe : plus rapide = porte plus loin (et vise plus loin).
    weapon.range = weapon.projectileSpeed * def.projectileLifetime * (lance?.lifetimeMult ?? 1);
    weapon.explosionRadius = (m?.explosion?.radius ?? 0) * size;
    weapon.pierce = lance?.pierce ?? m?.pierce ?? def.pierce ?? 1;
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
    if (ballista) {
      // Carreau géant : plus lent, plus rare, vise aussi loin qu'il vole
      weapon.projectileSpeed = ballista.speed * velocity;
      weapon.projectileRadius = ballista.radius * size;
      weapon.range = weapon.projectileSpeed * ballista.lifetime;
      weapon.explosionRadius = ballista.burstRadius * size;
      weapon.cooldown *= ballista.cooldownMult;
    }
    const rain = weapon.superMutation?.arrowRain;
    if (rain) {
      weapon.rainInterval = scaledCooldown(rain.interval, 0, null, mods);
      weapon.rainCount = rain.arrows + rain.arrowsPerExtra * (mods.extraCount ?? 0);
      weapon.rainSize = size;
    }
  },

  update(weapon, def, ctx) {
    updateRain(weapon, ctx, weapon.rainSize);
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

  /** Ciel de flèches : ombres des flèches qui tombent et flèches plantées (sous les ennemis). */
  renderGround(ctx, weapon, _def, rc) {
    const rain = weapon.superMutation?.arrowRain;
    if (rain) {
      // Éveillé : plantées jusqu'à leur retour
      const stuck = weapon.awakening?.recall?.hold ?? rain.stuck;
      renderRainGround(ctx, weapon, rc, rain.fall, stuck);
    }
  },

  /** Un halo rond, puis le cœur (sprite orienté, ou disque sans atlas). Un chemin par passe. */
  renderAbove(ctx, weapon, def, rc) {
    const rain = weapon.superMutation?.arrowRain;
    if (rain) renderRainFalling(ctx, weapon, rc, rain.fall, rain.fallHeight);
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
    const ballista = weapon.superMutation?.ballista;
    if (ballista) {
      return [
        ['carreaux', formatNumber(weapon.count)],
        ['embroche', formatNumber(ballista.skewerMax)],
        ['explosion', `${formatNumber(weapon.explosionRadius)} px`],
        cooldownStat(weapon.cooldown),
      ];
    }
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
    const rain = weapon.superMutation?.arrowRain;
    if (rain) {
      return [
        ['projectiles', formatNumber(weapon.count)],
        ['flèches / pluie', formatNumber(weapon.rainCount)],
        cooldownStat(weapon.cooldown),
      ];
    }
    return [['projectiles', formatNumber(weapon.count)], cooldownStat(weapon.cooldown)];
  },
};
