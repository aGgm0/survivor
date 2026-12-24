// Ruée (Éveils de l'Hydre et du Système solaire) : boules ou lunes se jettent chacune sur un
// ennemi, explosent à l'arrivée, puis reviennent à leur place. La position exacte reste calculée
// par l'arme : ici, seulement où en est la ruée, qui elle vise et l'explosion.

import { MAX_MOONS } from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import type { WeaponUpdateContext } from './WeaponBehavior';

/** Angle de chaque boule autour du joueur, rempli par l'arme avant `startRush` (rien de créé) */
export const RUSH_ANGLES = new Float64Array(MAX_MOONS);

/** Écart d'angle ramené entre -π et π */
export function wrapAngle(a: number): number {
  return a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
}

/** Où en est la ruée, de 0 (à leur place) à 1 (sur leur cible) ; -1 quand il n'y en a pas. */
export function rushProgress(weapon: Weapon, now: number): number {
  const rush = weapon.awakening?.rush;
  const age = now - weapon.rushAt;
  if (!rush || age >= rush.out + rush.back) return -1;
  return age < rush.out ? (age / rush.out) ** 2 : 1 - (age - rush.out) / rush.back;
}

/** Lance une ruée de `heads` boules si le délai est passé et s'il y a quelqu'un à portée. */
export function startRush(weapon: Weapon, ctx: WeaponUpdateContext, heads: number): void {
  const rush = weapon.awakening?.rush;
  if (!rush || !weapon.rushLanded || ctx.now < weapon.rushReadyAt) return;
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(ctx.x, ctx.y, rush.range, candidates);
  for (let h = 0; h < heads; h++) {
    // La cible la plus proche du côté où se trouve la boule : elles partent tout autour
    const angle = RUSH_ANGLES[h] ?? 0;
    let best: Enemy | undefined;
    let bestScore = Infinity;
    for (let i = 0; i < count; i++) {
      const e = candidates[i];
      if (!e?.active || e.untouchable || e.type.prop) continue;
      const dx = e.x - ctx.x;
      const dy = e.y - ctx.y;
      const d = Math.hypot(dx, dy);
      if (d > rush.range) continue;
      const score = d + Math.abs(wrapAngle(Math.atan2(dy, dx) - angle)) * rush.range;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    if (!best) return; // personne à portée : elles restent prêtes
    weapon.rushTargets[h * 2] = best.x;
    weapon.rushTargets[h * 2 + 1] = best.y;
  }
  weapon.rushAt = ctx.now;
  weapon.rushHeads = heads;
  weapon.rushLanded = false;
  weapon.rushReadyAt = ctx.now + rush.gap;
  ctx.events.onFire?.(weapon);
}

/** À l'arrivée, chaque boule explose. Vrai une seule fois par ruée. */
export function landRush(weapon: Weapon, ctx: WeaponUpdateContext): boolean {
  const rush = weapon.awakening?.rush;
  if (!rush || weapon.rushLanded || ctx.now - weapon.rushAt < rush.out) return false;
  weapon.rushLanded = true;
  const { radius } = rush;
  const damage = weapon.damage * rush.damageMult;
  const { candidates } = ctx;
  for (let h = 0; h < weapon.rushHeads; h++) {
    const x = weapon.rushTargets[h * 2] ?? 0;
    const y = weapon.rushTargets[h * 2 + 1] ?? 0;
    ctx.events.onRushHit?.(x, y, radius, rush.fx);
    const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const count = ctx.collisions.queryNeighbors(x, y, reach, candidates);
    for (let i = 0; i < count; i++) {
      const e = candidates[i];
      if (!e?.active || e.untouchable) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + e.type.radius) continue;
      const nx = d > 0 ? dx / d : 1;
      const ny = d > 0 ? dy / d : 0;
      damageEnemy(weapon, e, damage, ctx.events, nx, ny, 'direct', rush.knockbackMult);
    }
  }
  return true;
}
