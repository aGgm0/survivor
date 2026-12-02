import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { damageEnemy } from '../src/systems/damage';
import { WeaponSystem } from '../src/systems/WeaponSystem';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;

/** Orbes géants niv 6, avec ou sans leur super mutation (le Système solaire) */
function giantOrbs(solar: boolean): Weapon {
  const w = new Weapon(WEAPONS.runicOrbs);
  w.level = 5;
  w.setMutation(WEAPONS.runicOrbs.mutations[0] ?? null);
  if (solar) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute(NO_MODS);
  return w;
}

/** Une update de l'arme autour du joueur en (0, 0), avec un ennemi solide en (x, y) */
function oneUpdate(w: Weapon, x: number, y: number): number[] {
  const enemies = new Pool(4, (i) => new Enemy(i));
  const e = enemies.acquire();
  e?.spawn(ENEMY_TYPES.basic, x, y);
  if (e) e.hp = 100_000;
  const collisions = new CollisionSystem(4);
  collisions.rebuild(enemies);
  const hits: number[] = [];
  const system = new WeaponSystem(
    4,
    collisions,
    new Pool(1, () => new Projectile()),
    { onHit: (_e, damage) => hits.push(damage), onKill: () => {} },
    new Rng(1),
  );
  system.update(DT, [w], 0, 0, 0);
  return hits;
}

describe('Système solaire (super mutation des Orbes géants)', () => {
  it('2 lunes par orbe, petites, à 55 px de leur orbe', () => {
    const w = giantOrbs(true);
    expect(w.moonRadius).toBeCloseTo(w.orbRadius * 0.45);
    expect(w.moonDistance).toBe(55);
  });

  it('une lune touche ce que l’orbe ne touche pas, à ×0,75 des dégâts', () => {
    // Lune n° 1 de l'orbe n° 0 : à 55 px au-delà de l'orbe (131 px), hors de portée de l'orbe
    const solar = giantOrbs(true);
    const hits = oneUpdate(solar, solar.orbitDistance + 58, 0);
    expect(hits).toEqual([Math.ceil(solar.damage * 0.75)]);
    expect(oneUpdate(giantOrbs(false), solar.orbitDistance + 58, 0)).toEqual([]);
  });

  it('les lunes tournent dans l’autre sens que les orbes', () => {
    const w = giantOrbs(true);
    oneUpdate(w, 5000, 0);
    expect(w.angle).toBeGreaterThan(0);
    expect(w.moonAngle).toBeLessThan(0);
  });

  it('recul ×0,5 pour une lune', () => {
    const w = giantOrbs(true);
    const push = (mult: number) => {
      const e = new Enemy(0);
      e.spawn(ENEMY_TYPES.basic, 0, 0);
      e.hp = 100_000;
      damageEnemy(w, e, 1, { onHit: () => {}, onKill: () => {} }, 1, 0, 'direct', mult);
      return e.vx;
    };
    expect(push(0.5)).toBeCloseTo(push(1) / 2);
  });

  it('remplace le ×2 provisoire', () => {
    expect(giantOrbs(true).superDamageMult).toBe(1);
  });
});
