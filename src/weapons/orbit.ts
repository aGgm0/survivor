// Orbite (Orbes runiques) : des orbes tournent autour du joueur et blessent ce qu'ils touchent.
// Super mutations : Système solaire (des lunes autour de chaque orbe) et Ceinture runique (un
// 2e anneau d'orbes qui sort jusqu'au bord de l'écran, toutes les 3 s).

import { lerp } from '../core/math';
import { frameAt, type SpriteAtlas, type SpriteFrame } from '../core/SpriteAtlas';
import { BELT_BOLT_LOOK, BELT_RING } from '../data/feel';
import { ORB_SPRITE } from '../data/sprites';
import { SIZE_ORBIT_SHARE } from '../data/upgrades';
import { MAX_MOONS, MAX_ORBS, type AwakeningDef, type OrbitWeaponDef } from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import { SPLINTER } from '../entities/Projectile';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { formatNumber } from '../ui/formatNumber';
import { weaponTint } from './shared';
import { landRush, RUSH_ANGLES, rushProgress, startRush } from './rush';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

type BeltDef = NonNullable<NonNullable<Weapon['superMutation']>['belt']>;

/** Position (x ou y) de l'orbe n° `index` autour de (cx, cy) pour un angle donné. */
export function orbX(cx: number, angle: number, index: number, count: number, distance: number) {
  return cx + Math.cos(angle + (index * Math.PI * 2) / count) * distance;
}

export function orbY(cy: number, angle: number, index: number, count: number, distance: number) {
  return cy + Math.sin(angle + (index * Math.PI * 2) / count) * distance;
}

/** Montée douce (0 → 1) : la ceinture démarre et s'arrête sans à-coup. */
function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Part déployée de la Ceinture runique (0 : rentrée, 1 : au bord) à `clock` s du cycle. */
export function beltFactor(clock: number, belt: BeltDef): number {
  if (clock < belt.out) return smooth(clock / belt.out);
  if (clock < belt.out + belt.hold) return 1;
  return 1 - smooth((clock - belt.out - belt.hold) / belt.back);
}

/**
 * Touche les ennemis au contact d'un orbe (ou d'une lune) en (ox, oy) de rayon `radius`. `slot` :
 * case de `orbitHitAt` (délai de re-touche propre à cet orbe). Recul toujours vers l'extérieur,
 * depuis le joueur (depuis le centre de l'orbe, un ennemi frappé côté intérieur du cercle était
 * renvoyé... sur le joueur).
 */
function hitAround(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  ox: number,
  oy: number,
  radius: number,
  slot: number,
  rehit: number,
  damage: number,
  knockbackMult: number,
): void {
  const { x, y, now } = ctx;
  const candidates = ctx.candidates;
  const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
  const count = ctx.collisions.queryNeighbors(ox, oy, reach, candidates);
  for (let i = 0; i < count; i++) {
    const e: Enemy | undefined = candidates[i];
    if (!e?.active || now < (e.orbitHitAt[slot] ?? 0)) continue;
    const touch = radius + e.type.radius;
    const dx = e.x - ox;
    const dy = e.y - oy;
    if (dx * dx + dy * dy > touch * touch) continue;
    e.orbitHitAt[slot] = now + rehit;
    const ex = e.x - x;
    const ey = e.y - y;
    const dist = Math.sqrt(ex * ex + ey * ey) || 1;
    damageEnemy(weapon, e, damage, ctx.events, ex / dist, ey / dist, 'direct', knockbackMult);
  }
}

/**
 * Système solaire : chaque orbe a ses lunes, qui tournent autour de lui dans l'autre sens. Une
 * lune a son propre délai de re-touche (case MAX_ORBS + n° de la lune dans `orbitHitAt`).
 */
function updateMoons(weapon: Weapon, rehit: number, ctx: WeaponUpdateContext, orbs: number): void {
  const moons = weapon.superMutation?.moons;
  if (!moons) return;
  weapon.prevMoonAngle = weapon.moonAngle;
  weapon.moonAngle += moons.angularSpeed * ctx.dt;
  // Éveillées : toutes les 6 s, chacune fonce sur un ennemi ; en route, elles ne frappent pas
  const total = Math.min(orbs * moons.perOrb, MAX_MOONS);
  landRush(weapon, ctx);
  if (weapon.awakening?.rush && weapon.rushLanded) {
    for (let k = 0; k < total; k++)
      RUSH_ANGLES[k] = weapon.angle + (Math.floor(k / moons.perOrb) / orbs) * Math.PI * 2;
    startRush(weapon, ctx, total);
  }
  if (rushProgress(weapon, ctx.now) >= 0) return;
  const damage = weapon.damage * moons.damageMult;
  for (let o = 0; o < orbs; o++) {
    const ox = orbX(ctx.x, weapon.angle, o, orbs, weapon.orbitDistance);
    const oy = orbY(ctx.y, weapon.angle, o, orbs, weapon.orbitDistance);
    for (let k = 0; k < moons.perOrb; k++) {
      const slot = o * moons.perOrb + k;
      if (slot >= MAX_MOONS) return;
      const mx = orbX(ox, weapon.moonAngle, k, moons.perOrb, weapon.moonDistance);
      const my = orbY(oy, weapon.moonAngle, k, moons.perOrb, weapon.moonDistance);
      hitAround(
        weapon,
        ctx,
        mx,
        my,
        weapon.moonRadius,
        MAX_ORBS + slot,
        rehit,
        damage,
        moons.knockbackMult,
      );
    }
  }
}

/**
 * Ceinture runique : un 2e anneau d'autant d'orbes, en ovale (plus large que haut : la forme de
 * l'écran), qui sort toutes les `period` s ; les orbes normaux restent autour du joueur. Délai de
 * re-touche propre à chaque orbe de la ceinture (cases MAX_ORBS + n°, libres : la Tempête n'a pas
 * de lunes). Au début de chaque sortie : son (`onFire`).
 */
function updateBelt(weapon: Weapon, rehit: number, ctx: WeaponUpdateContext, orbs: number): void {
  const belt = weapon.superMutation?.belt;
  weapon.prevBeltX = weapon.beltX;
  weapon.prevBeltY = weapon.beltY;
  weapon.prevBeltAngle = weapon.beltAngle;
  if (!belt) {
    weapon.beltOut = 0;
    return;
  }
  if (weapon.beltClock === 0) ctx.events.onFire?.(weapon);
  const before = weapon.beltClock;
  weapon.beltClock += ctx.dt;
  if (weapon.beltClock >= belt.period) weapon.beltClock = 0;
  const f = beltFactor(weapon.beltClock, belt);
  weapon.beltOut = f;
  const base = weapon.orbitDistance;
  weapon.beltX = base + (belt.maxX - base) * f;
  weapon.beltY = base + (belt.maxY - base) * f;
  weapon.beltOrbRadius = weapon.orbRadius * (1 + (belt.maxOrbScale - 1) * f);
  // La rotation ne dépasse pas maxLinearSpeed au bord (sinon illisible, et les orbes sauteraient
  // par-dessus les ennemis)
  const angular = Math.min(weapon.angularSpeed, belt.maxLinearSpeed / Math.max(1, weapon.beltX));
  weapon.beltAngle += angular * ctx.dt;
  const bolts = weapon.awakening?.beltBolts;
  if (bolts && before < belt.out && weapon.beltClock >= belt.out)
    fireBeltBolts(weapon, ctx, orbs, bolts);
  if (f <= 0) return;
  const damage = weapon.damage * belt.damageMult;
  for (let o = 0; o < orbs; o++) {
    const bx = orbX(ctx.x, weapon.beltAngle, o, orbs, weapon.beltX);
    const by = orbY(ctx.y, weapon.beltAngle, o, orbs, weapon.beltY);
    hitAround(weapon, ctx, bx, by, weapon.beltOrbRadius, MAX_ORBS + o, rehit, damage, 1);
  }
}

/**
 * Ceinture runique éveillée : arrivé au bord, chaque orbe tire un trait qui passe par le joueur
 * et ressort de l'autre côté (vers l'extérieur, on ne le verrait pas : le bord de l'écran est là).
 */
function fireBeltBolts(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  orbs: number,
  bolts: NonNullable<AwakeningDef['beltBolts']>,
): void {
  for (let o = 0; o < orbs; o++) {
    const x = orbX(ctx.x, weapon.beltAngle, o, orbs, weapon.beltX);
    const y = orbY(ctx.y, weapon.beltAngle, o, orbs, weapon.beltY);
    const d = Math.hypot(ctx.x - x, ctx.y - y) || 1;
    const p = ctx.projectiles.acquire();
    if (!p) return;
    const dirX = (ctx.x - x) / d;
    const dirY = (ctx.y - y) / d;
    const damage = weapon.damage * bolts.damageMult;
    p.launch(weapon, (d * 2) / bolts.speed, x, y, dirX, dirY, damage, bolts.pierce);
    p.vx = dirX * bolts.speed;
    p.vy = dirY * bolts.speed;
    p.radius = bolts.radius;
    p.generation = SPLINTER;
    p.knockbackMult = 0; // sinon il ramènerait la horde sur le joueur
  }
}

/** Traits de la Ceinture éveillée : barre violette à cœur blanc, dans le sens du vol. */
function renderBeltBolts(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
): void {
  const { length, width, core } = BELT_BOLT_LOOK;
  for (const p of rc.projectiles.items) {
    if (!p.active || p.source !== weapon) continue;
    const x = p.renderX(rc.alpha);
    const y = p.renderY(rc.alpha);
    if (!rc.isOnScreen(x, y, length)) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(p.vy, p.vx));
    ctx.fillStyle = weapon.color;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(-length, -width / 2, length, width);
    ctx.globalAlpha = 1;
    ctx.fillRect(-length / 2, -width / 2, length / 2 + width / 2, width);
    ctx.fillStyle = core;
    ctx.fillRect(-length / 3, -width / 4, length / 3 + width / 2, width / 2);
    ctx.restore();
  }
}

/** Orbes (sprite de l'atlas, ou disques sans lui) en (cx, cy), sur une orbite de rx × ry px. */
function renderRing(
  ctx: CanvasRenderingContext2D,
  fx: SpriteAtlas | null | undefined,
  frame: SpriteFrame | null | undefined,
  cx: number,
  cy: number,
  angle: number,
  count: number,
  rx: number,
  ry: number,
  radius: number,
  color: string,
): void {
  if (fx && frame) {
    // Sprite à la taille exacte de la hitbox (niveaux, mutation, passif Taille compris).
    const scale = (radius * 2) / ORB_SPRITE.diameter;
    const tint = weaponTint(color);
    for (let o = 0; o < count; o++) {
      const x = orbX(cx, angle, o, count, rx);
      const y = orbY(cy, angle, o, count, ry);
      fx.draw(ctx, frame, x, y + (frame.h * scale) / 2, scale, false, tint);
    }
    return;
  }
  ctx.beginPath();
  for (let o = 0; o < count; o++) {
    const x = orbX(cx, angle, o, count, rx);
    const y = orbY(cy, angle, o, count, ry);
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

/**
 * Ceinture runique déployée : un ovale de carrés violets à l'orbite de la ceinture, plus visible
 * au bord (un carré tous les `BELT_RING.gap` px environ).
 */
function renderBeltRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  out: number,
): void {
  const n = Math.max(8, Math.round((Math.PI * (rx + ry)) / BELT_RING.gap));
  const s = BELT_RING.size;
  ctx.globalAlpha = BELT_RING.alpha * out;
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillRect(
      Math.round(x + Math.cos(a) * rx - s / 2),
      Math.round(y + Math.sin(a) * ry - s / 2),
      s,
      s,
    );
  }
  ctx.globalAlpha = 1;
}

export const ORBIT_BEHAVIOR: WeaponBehavior<OrbitWeaponDef> = {
  init(weapon, def) {
    // L'orbite n'a pas de délai : chaque orbe a son délai de re-touche par ennemi.
    weapon.cooldown = 0;
    weapon.count = def.count;
    weapon.orbRadius = def.orbRadius;
    weapon.angularSpeed = def.angularSpeed;
    weapon.orbitDistance = def.orbitDistance;
    weapon.rehitDelay = def.rehitCooldown;
  },

  levelBase(def, t) {
    t.count = def.count;
    t.orbitDistance = def.orbitDistance;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    const size = mods.sizeMult ?? 1;
    // Une mutation peut imposer un nombre (3 orbes géants, 9 orbes de tempête) ; le Duplicateur
    // s'ajoute APRÈS, donc aussi aux mutations.
    weapon.count = (m?.count ?? t.count) + (mods.extraCount ?? 0);
    weapon.orbRadius = def.orbRadius * (m?.orbRadiusMult ?? 1) * size;
    weapon.angularSpeed =
      def.angularSpeed * (m?.angularSpeedMult ?? 1) * (mods.projectileSpeedMult ?? 1);
    // L'orbite ne s'éloigne qu'avec une petite part du bonus de Taille (les orbes, eux, grossissent).
    weapon.orbitDistance =
      t.orbitDistance * (m?.orbitDistanceMult ?? 1) * (1 + (size - 1) * SIZE_ORBIT_SHARE);
    // La Hâte n'accélère pas les orbes. Frénésie (enchantement) réduit leur « délai » à eux : celui
    // avant qu'un orbe retouche le même ennemi.
    weapon.cooldown = 0;
    const effect = weapon.enchantment?.effect;
    weapon.rehitDelay = def.rehitCooldown * (effect?.kind === 'frenzy' ? effect.cooldownMult : 1);
    const moons = weapon.superMutation?.moons;
    weapon.moonRadius = moons ? weapon.orbRadius * moons.radiusMult : 0;
    weapon.moonDistance = moons ? moons.distance * size : 0;
  },

  /**
   * Les orbes tournent ; chacun blesse les ennemis qu'il touche. Un même orbe ne peut retoucher
   * le même ennemi qu'après `rehitCooldown` (sinon il prendrait des dégâts à chaque update).
   * Le délai est propre à chaque orbe : plusieurs orbes sur un même ennemi frappent tous.
   */
  update(weapon, _def, ctx) {
    weapon.prevAngle = weapon.angle;
    weapon.angle += weapon.angularSpeed * ctx.dt;
    const orbs = Math.min(weapon.count, MAX_ORBS);
    for (let o = 0; o < orbs; o++) {
      const ox = orbX(ctx.x, weapon.angle, o, orbs, weapon.orbitDistance);
      const oy = orbY(ctx.y, weapon.angle, o, orbs, weapon.orbitDistance);
      hitAround(weapon, ctx, ox, oy, weapon.orbRadius, o, weapon.rehitDelay, weapon.damage, 1);
    }
    updateMoons(weapon, weapon.rehitDelay, ctx, orbs);
    updateBelt(weapon, weapon.rehitDelay, ctx, orbs);
  },

  /** Orbes autour du joueur, à leur angle interpolé (rotation fluide à 144/240 Hz). */
  renderAbove(ctx, w, _def, rc) {
    const px = rc.playerX;
    const py = rc.playerY;
    const angle = lerp(w.prevAngle, w.angle, rc.alpha);
    const fx = rc.fx;
    const frame = fx && frameAt(fx.animation(ORB_SPRITE.anim), rc.time, ORB_SPRITE.frameTime);
    const orbs = Math.min(w.count, MAX_ORBS);
    // Ceinture runique : son ovale de points, puis ses orbes (sous les orbes normaux)
    const belt = w.superMutation?.belt;
    if (belt && w.beltOut > 0) {
      const bx = lerp(w.prevBeltX, w.beltX, rc.alpha);
      const by = lerp(w.prevBeltY, w.beltY, rc.alpha);
      const beltAngle = lerp(w.prevBeltAngle, w.beltAngle, rc.alpha);
      renderBeltRing(ctx, px, py, bx, by, belt.ringColor, w.beltOut);
      renderRing(ctx, fx, frame, px, py, beltAngle, orbs, bx, by, w.beltOrbRadius, w.color);
    }
    // Lunes (Système solaire) : sprite d'orbe plus petit, or pâle ; disques sans l'atlas
    const moons = w.superMutation?.moons;
    if (moons) {
      const moonAngle = lerp(w.prevMoonAngle, w.moonAngle, rc.alpha);
      const rush = rushProgress(w, rc.time);
      for (let o = 0; o < orbs; o++) {
        const ox = orbX(px, angle, o, orbs, w.orbitDistance);
        const oy = orbY(py, angle, o, orbs, w.orbitDistance);
        const d = w.moonDistance;
        for (let k = 0; rush >= 0 && k < moons.perOrb; k++) {
          // En ruée : chaque lune entre sa place et sa cible (un « anneau » d'une seule lune)
          const t = (o * moons.perOrb + k) * 2;
          const mx = orbX(ox, moonAngle, k, moons.perOrb, d);
          const my = orbY(oy, moonAngle, k, moons.perOrb, d);
          const x = lerp(mx, w.rushTargets[t] ?? mx, rush);
          const y = lerp(my, w.rushTargets[t + 1] ?? my, rush);
          renderRing(ctx, fx, frame, x, y, 0, 1, 0, 0, w.moonRadius, moons.color);
        }
        if (rush >= 0) continue;
        renderRing(
          ctx,
          fx,
          frame,
          ox,
          oy,
          moonAngle,
          moons.perOrb,
          d,
          d,
          w.moonRadius,
          moons.color,
        );
      }
    }
    if (w.awakening?.beltBolts) renderBeltBolts(ctx, w, rc);
    const d = w.orbitDistance;
    renderRing(ctx, fx, frame, px, py, angle, w.count, d, d, w.orbRadius, w.color);
  },

  cardStats(weapon) {
    const moons = weapon.superMutation?.moons;
    const stats: [string, string][] = [['orbes', formatNumber(weapon.count)]];
    if (moons) stats.push(['lunes', formatNumber(weapon.count * moons.perOrb)]);
    const belt = weapon.superMutation?.belt;
    if (belt) stats.push(['ceinture', `${formatNumber(belt.maxX)} px`]);
    stats.push(['orbite', `${formatNumber(weapon.orbitDistance)} px`]);
    return stats;
  },
};
