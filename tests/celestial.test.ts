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
const POOL = 64;
const CELESTIAL = WEAPONS.sword.mutations[1]?.superMutation?.celestial;

/** Estoc niv 6 ; avec ou sans sa super mutation (la Percée céleste) */
function thrust(celestial: boolean, extraCount = 0): Weapon {
  const w = new Weapon(WEAPONS.sword);
  w.level = 5;
  w.setMutation(WEAPONS.sword.mutations[1] ?? null);
  if (celestial) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute({ ...NO_MODS, extraCount });
  return w;
}

/** Ennemis aux positions données, avec leurs PV (1 : tués du premier coup) */
function setup(enemies: readonly [number, number, number][]) {
  const pool = new Pool(POOL, (i) => new Enemy(i));
  const list: Enemy[] = [];
  for (const [x, y, hp] of enemies) {
    const e = pool.acquire();
    if (!e) continue;
    e.spawn(ENEMY_TYPES.basic, x, y);
    e.hp = hp;
    list.push(e);
  }
  const collisions = new CollisionSystem(POOL);
  collisions.rebuild(pool);
  const seen = { hits: [] as [Enemy, number][], thrusts: 0, celestials: 0 };
  const system = new WeaponSystem(
    POOL,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (e, damage) => seen.hits.push([e, damage]),
      onKill: (e) => {
        e.active = false;
      },
      onThrust: () => seen.thrusts++,
      onCelestial: () => seen.celestials++,
    },
    new Rng(1),
  );
  /** Une seule attaque : le délai de l'arme est bloqué après le premier coup */
  const run = (w: Weapon, seconds: number): void => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      system.update(1 / 60, [w], 0, 0, i / 60);
      w.cooldownTimer = 1000;
    }
  };
  return { list, seen, run };
}

describe('Percée céleste (super mutation de l’Estoc)', () => {
  it('le coup porte à 700 px', () => {
    const w = thrust(true);
    expect(w.range).toBe(700);
    const { list, seen, run } = setup([[650, 0, 100_000]]);
    run(w, 0.1);
    expect(seen.hits.map(([e]) => e)).toContain(list[0]);
    expect(seen.celestials).toBe(1);
  });

  it('un ennemi tué relance un estoc vers le plus proche, ×0,4, sans recul', () => {
    const w = thrust(true);
    // A tué par le coup principal (+x) ; B à 200 px au-dessus de A, hors du cône principal.
    const { list, seen, run } = setup([
      [100, 0, 1],
      [100, 150, 100_000],
    ]);
    run(w, 0.02);
    const b = list[1] as Enemy;
    expect(seen.hits.filter(([e]) => e === b)).toHaveLength(0);
    run(w, 0.2);
    const onB = seen.hits.filter(([e]) => e === b);
    expect(onB).toHaveLength(1);
    expect(onB[0]?.[1]).toBe(Math.ceil(w.damage * (CELESTIAL?.reboundDamage ?? 0)));
    expect(Math.hypot(b.vx, b.vy)).toBe(0);
  });

  it('les ricochets s’enchaînent, 5 au plus par attaque', () => {
    const w = thrust(true);
    // Le 1er tué en (100, 0), puis une colonne d'ennemis à 1 PV au-dessus de lui.
    const column: [number, number, number][] = [[100, 0, 1]];
    for (let k = 1; k <= 40; k++) column.push([100, k * 90, 1]);
    const { seen, run } = setup(column);
    run(w, 2);
    expect(seen.thrusts).toBe(1 + (CELESTIAL?.maxRebounds ?? 0));
    expect(CELESTIAL?.maxRebounds).toBe(5);
  });

  it('Duplicateur : un ricochet de plus tous les 2 niveaux, 2 au plus', () => {
    expect([0, 1, 2, 3, 4].map((n) => thrust(true, n).maxRebounds)).toEqual([5, 5, 6, 6, 7]);
    const column: [number, number, number][] = [[100, 0, 1]];
    for (let k = 1; k <= 40; k++) column.push([100, k * 90, 1]);
    const { seen, run } = setup(column);
    run(thrust(true, 4), 2);
    expect(seen.thrusts).toBe(1 + 7);
  });

  it('sans la super mutation, pas de ricochet, même avec le Duplicateur', () => {
    const w = thrust(false, 4);
    const { seen, run } = setup([
      [100, 0, 1],
      [100, 200, 100_000],
    ]);
    run(w, 0.5);
    expect(seen.thrusts).toBe(1);
    expect(seen.celestials).toBe(0);
  });
});
