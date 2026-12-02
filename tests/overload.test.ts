import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const POOL = 300;

/** Arc continu niv 6 ; avec ou sans sa super mutation (la Surcharge) */
function arc(overload: boolean, extraChains = 0): Weapon {
  const w = new Weapon(WEAPONS.chainLightning);
  w.level = 5;
  w.setMutation(WEAPONS.chainLightning.mutations[1] ?? null);
  w.recompute({ ...NO_MODS, extraCount: extraChains });
  if (overload) w.setSuperMutation(w.mutation?.superMutation ?? null);
  return w;
}

/**
 * `count` ennemis solides en ligne, espacés de `gap` px depuis 100 px du joueur ; `rows` lignes
 * en étoile autour de lui (une chaîne par ligne avec le Duplicateur).
 */
function setup(count: number, gap: number, rows = 1) {
  const enemies = new Pool(POOL, (i) => new Enemy(i));
  for (let r = 0; r < rows; r++) {
    const angle = (r / rows) * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const e = enemies.acquire();
      const d = 100 + i * gap;
      e?.spawn(ENEMY_TYPES.basic, Math.cos(angle) * d, Math.sin(angle) * d);
      if (e) e.hp = 100_000;
    }
  }
  const collisions = new CollisionSystem(POOL);
  collisions.rebuild(enemies);
  const seen = { hits: [] as number[], sparks: 0, overloads: 0 };
  const system = new WeaponSystem(
    POOL,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (_e, damage) => seen.hits.push(damage),
      onKill: () => {},
      onOverloadSpark: () => seen.sparks++,
      onOverload: () => seen.overloads++,
    },
    new Rng(1),
  );
  return { system, seen };
}

describe('Surcharge (super mutation de l’Arc continu)', () => {
  it('saute jusqu’à 40 fois, +5 % de dégâts par saut (additif)', () => {
    const w = arc(true);
    const { system, seen } = setup(60, 40);
    system.update(1 / 60, [w], 0, 0, 0);
    expect(seen.hits).toHaveLength(41); // 1 cible + 40 sauts
    const d = w.damage;
    expect(seen.hits[0]).toBe(Math.ceil(d));
    expect(seen.hits[20]).toBe(Math.ceil(d * 2));
    expect(seen.hits[40]).toBe(Math.ceil(d * 3));
  });

  it('s’arrête quand il n’y a plus personne à portée', () => {
    const { system, seen } = setup(10, 40);
    system.update(1 / 60, [arc(true)], 0, 0, 0);
    expect(seen.hits).toHaveLength(10);
  });

  it('étincelles à partir du 20e saut, son une fois par chaîne', () => {
    const { system, seen } = setup(60, 40);
    system.update(1 / 60, [arc(true)], 0, 0, 0);
    expect(seen.sparks).toBe(21); // sauts 20 à 40
    expect(seen.overloads).toBe(1);
  });

  it('chaque chaîne du Duplicateur fait ses 40 sauts', () => {
    const w = arc(true, 2);
    // 3 lignes de 60 en étoile : une chaîne de 41 coups par ligne
    const { system, seen } = setup(60, 40, 3);
    system.update(1 / 60, [w], 0, 0, 0);
    expect(seen.hits).toHaveLength(3 * 41);
    expect(seen.overloads).toBe(3);
  });

  it('sans la Surcharge, l’Arc continu garde ses sauts et sa perte', () => {
    const { system, seen } = setup(60, 40);
    const w = arc(false);
    system.update(1 / 60, [w], 0, 0, 0);
    expect(seen.hits).toHaveLength(w.jumps + 1);
    expect(seen.sparks).toBe(0);
  });

  it('remplace le ×2 provisoire', () => {
    expect(arc(true).superDamageMult).toBe(1);
  });
});
