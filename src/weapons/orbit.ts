// Orbite (Orbes runiques) : des orbes tournent autour du joueur et blessent ce qu'ils touchent.

import { lerp } from '../core/math';
import { frameAt } from '../core/SpriteAtlas';
import { ORB_SPRITE } from '../data/sprites';
import { SIZE_ORBIT_SHARE } from '../data/upgrades';
import { MAX_MOONS, MAX_ORBS, type OrbitWeaponDef } from '../data/weapons';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { formatNumber } from '../ui/formatNumber';
import { weaponTint } from './shared';
import type { WeaponBehavior, WeaponUpdateContext } from './WeaponBehavior';

/** Position (x ou y) de l'orbe n° `index` autour de (cx, cy) pour un angle donné. */
export function orbX(cx: number, angle: number, index: number, count: number, distance: number) {
  return cx + Math.cos(angle + (index * Math.PI * 2) / count) * distance;
}

export function orbY(cy: number, angle: number, index: number, count: number, distance: number) {
  return cy + Math.sin(angle + (index * Math.PI * 2) / count) * distance;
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
  const { x, y, now } = ctx;
  const reach = weapon.moonRadius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
  const candidates = ctx.candidates;
  const damage = weapon.damage * moons.damageMult;
  for (let o = 0; o < orbs; o++) {
    const ox = orbX(x, weapon.angle, o, orbs, weapon.orbitDistance);
    const oy = orbY(y, weapon.angle, o, orbs, weapon.orbitDistance);
    for (let k = 0; k < moons.perOrb; k++) {
      const slot = o * moons.perOrb + k;
      if (slot >= MAX_MOONS) return;
      const mx = orbX(ox, weapon.moonAngle, k, moons.perOrb, weapon.moonDistance);
      const my = orbY(oy, weapon.moonAngle, k, moons.perOrb, weapon.moonDistance);
      const count = ctx.collisions.queryNeighbors(mx, my, reach, candidates);
      for (let i = 0; i < count; i++) {
        const e = candidates[i];
        if (!e?.active || now < (e.orbitHitAt[MAX_ORBS + slot] ?? 0)) continue;
        const touch = weapon.moonRadius + e.type.radius;
        const dx = e.x - mx;
        const dy = e.y - my;
        if (dx * dx + dy * dy > touch * touch) continue;
        e.orbitHitAt[MAX_ORBS + slot] = now + rehit;
        // Recul vers l'extérieur, depuis le joueur, comme les orbes
        const ex = e.x - x;
        const ey = e.y - y;
        const dist = Math.sqrt(ex * ex + ey * ey) || 1;
        damageEnemy(
          weapon,
          e,
          damage,
          ctx.events,
          ex / dist,
          ey / dist,
          'direct',
          moons.knockbackMult,
        );
      }
    }
  }
}

export const ORBIT_BEHAVIOR: WeaponBehavior<OrbitWeaponDef> = {
  init(weapon, def) {
    // L'orbite n'a pas de délai : chaque orbe a son délai de re-touche par ennemi.
    weapon.cooldown = 0;
    weapon.count = def.count;
    weapon.orbRadius = def.orbRadius;
    weapon.angularSpeed = def.angularSpeed;
    weapon.orbitDistance = def.orbitDistance;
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
    // La Hâte n'accélère pas les orbes.
    weapon.cooldown = 0;
    const moons = weapon.superMutation?.moons;
    weapon.moonRadius = moons ? weapon.orbRadius * moons.radiusMult : 0;
    weapon.moonDistance = moons ? moons.distance * size : 0;
  },

  /**
   * Les orbes tournent ; chacun blesse les ennemis qu'il touche. Un même orbe ne peut retoucher
   * le même ennemi qu'après `rehitCooldown` (sinon il prendrait des dégâts à chaque update).
   * Le délai est propre à chaque orbe : plusieurs orbes sur un même ennemi frappent tous.
   */
  update(weapon, def, ctx) {
    const { x, y, now } = ctx;
    weapon.prevAngle = weapon.angle;
    weapon.angle += weapon.angularSpeed * ctx.dt;

    const orbs = Math.min(weapon.count, MAX_ORBS);
    const reach = weapon.orbRadius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const candidates = ctx.candidates;
    for (let o = 0; o < orbs; o++) {
      const ox = orbX(x, weapon.angle, o, orbs, weapon.orbitDistance);
      const oy = orbY(y, weapon.angle, o, orbs, weapon.orbitDistance);
      const count = ctx.collisions.queryNeighbors(ox, oy, reach, candidates);
      for (let i = 0; i < count; i++) {
        const e = candidates[i];
        if (!e?.active || now < (e.orbitHitAt[o] ?? 0)) continue;
        const touch = weapon.orbRadius + e.type.radius;
        const dx = e.x - ox;
        const dy = e.y - oy;
        if (dx * dx + dy * dy > touch * touch) continue;
        e.orbitHitAt[o] = now + def.rehitCooldown;
        // Recul toujours vers l'extérieur, depuis le joueur. (Depuis le centre de l'orbe, un
        // ennemi frappé côté intérieur du cercle était renvoyé... sur le joueur.)
        const ex = e.x - x;
        const ey = e.y - y;
        const dist = Math.sqrt(ex * ex + ey * ey) || 1;
        damageEnemy(weapon, e, weapon.damage, ctx.events, ex / dist, ey / dist);
      }
    }
    updateMoons(weapon, def.rehitCooldown, ctx, orbs);
  },

  /** Orbes autour du joueur, à leur angle interpolé (rotation fluide à 144/240 Hz). */
  renderAbove(ctx, w, _def, rc) {
    const px = rc.playerX;
    const py = rc.playerY;
    const angle = lerp(w.prevAngle, w.angle, rc.alpha);
    const fx = rc.fx;
    const frame = fx && frameAt(fx.animation(ORB_SPRITE.anim), rc.time, ORB_SPRITE.frameTime);
    // Lunes (Système solaire) : sprite d'orbe plus petit, or pâle ; disques sans l'atlas
    const moons = w.superMutation?.moons;
    if (moons) {
      const moonAngle = lerp(w.prevMoonAngle, w.moonAngle, rc.alpha);
      const orbs = Math.min(w.count, MAX_ORBS);
      const scale = (w.moonRadius * 2) / ORB_SPRITE.diameter;
      const tint = weaponTint(moons.color);
      if (!(fx && frame)) ctx.beginPath();
      for (let o = 0; o < orbs; o++) {
        const ox = orbX(px, angle, o, orbs, w.orbitDistance);
        const oy = orbY(py, angle, o, orbs, w.orbitDistance);
        for (let k = 0; k < moons.perOrb; k++) {
          const x = orbX(ox, moonAngle, k, moons.perOrb, w.moonDistance);
          const y = orbY(oy, moonAngle, k, moons.perOrb, w.moonDistance);
          if (fx && frame) {
            fx.draw(ctx, frame, x, y + (frame.h * scale) / 2, scale, false, tint);
          } else {
            ctx.moveTo(x + w.moonRadius, y);
            ctx.arc(x, y, w.moonRadius, 0, Math.PI * 2);
          }
        }
      }
      if (!(fx && frame)) {
        ctx.fillStyle = moons.color;
        ctx.fill();
      }
    }
    if (fx && frame) {
      // Sprite à la taille exacte de la hitbox (niveaux, mutation, passif Taille compris).
      const scale = (w.orbRadius * 2) / ORB_SPRITE.diameter;
      const tint = weaponTint(w.color);
      for (let o = 0; o < w.count; o++) {
        const x = orbX(px, angle, o, w.count, w.orbitDistance);
        const y = orbY(py, angle, o, w.count, w.orbitDistance);
        fx.draw(ctx, frame, x, y + (frame.h * scale) / 2, scale, false, tint);
      }
      return;
    }
    ctx.beginPath();
    for (let o = 0; o < w.count; o++) {
      const x = orbX(px, angle, o, w.count, w.orbitDistance);
      const y = orbY(py, angle, o, w.count, w.orbitDistance);
      ctx.moveTo(x + w.orbRadius, y);
      ctx.arc(x, y, w.orbRadius, 0, Math.PI * 2);
    }
    ctx.fillStyle = w.color;
    ctx.fill();
  },

  cardStats(weapon) {
    const moons = weapon.superMutation?.moons;
    const stats: [string, string][] = [['orbes', formatNumber(weapon.count)]];
    if (moons) stats.push(['lunes', formatNumber(weapon.count * moons.perOrb)]);
    stats.push(['orbite', `${formatNumber(weapon.orbitDistance)} px`]);
    return stats;
  },
};
