import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Pool } from '../src/core/Pool';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { FLIGHT_STRIDE } from '../src/weapons/boomerang';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;
const STORM = WEAPONS.throwingAxe.mutations[0]?.superMutation?.ironStorm;

/** Haches jumelles niv 6 ; avec ou sans leur super mutation (la Tempête de fer) */
function twinAxes(storm: boolean, extraCount = 0): Weapon {
  const w = new Weapon(WEAPONS.throwingAxe);
  w.level = 5;
  w.setMutation(WEAPONS.throwingAxe.mutations[0] ?? null);
  if (storm) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute({ ...NO_MODS, extraCount });
  return w;
}

/** Ennemis costauds immobiles aux positions données ; un seul lancer depuis (0, 0) */
function setup(positions: readonly [number, number][]) {
  const pool = new Pool(64, (i) => new Enemy(i));
  const list: Enemy[] = [];
  for (const [x, y] of positions) {
    const e = pool.acquire();
    if (!e) continue;
    e.spawn(ENEMY_TYPES.basic, x, y);
    e.hp = 100_000;
    list.push(e);
  }
  const collisions = new CollisionSystem(64);
  const hits = new Map<Enemy, number>();
  let ricochets = 0;
  const system = new WeaponSystem(64, collisions, new Pool(1, () => new Projectile()), {
    onHit: (e) => hits.set(e, (hits.get(e) ?? 0) + 1),
    onKill: () => {},
    onRicochet: () => ricochets++,
  });
  const run = (w: Weapon, seconds: number): void => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      list.forEach((e, k) => {
        const [x, y] = positions[k] ?? [0, 0];
        e.x = x; // gardés en place (le recul les pousserait)
        e.y = y;
        e.vx = 0;
        e.vy = 0;
      });
      collisions.rebuild(pool);
      system.update(DT, [w], 0, 0, i * DT);
      if (i === 0) w.cooldownTimer = 1000; // un seul lancer
    }
  };
  return { list, hits, run, ricochets: () => ricochets };
}

describe('Tempête de fer (super mutation des Haches jumelles)', () => {
  it('12 haches tout autour, +1 par Duplicateur, sans ×2 provisoire', () => {
    expect(twinAxes(true).count).toBe(12);
    expect(twinAxes(true, 2).count).toBe(14);
    expect(twinAxes(true).superDamageMult).toBe(1);
  });

  it('une hache qui touche ricoche vers l’ennemi le plus proche pas encore touché', () => {
    // Une ligne d'ennemis devant le joueur (+x), puis un à 150 px au-dessus du dernier
    const { list, hits, run, ricochets } = setup([
      [100, 0],
      [100, 150],
      [100, 290],
    ]);
    run(twinAxes(true), 1.5);
    expect(ricochets()).toBeGreaterThanOrEqual(2);
    for (const e of list) expect(hits.get(e)).toBeGreaterThanOrEqual(1);
  });

  it('5 ricochets au plus par hache, puis elle revient', () => {
    // Une rangée devant le joueur, sur la trajectoire d'une seule hache (les autres partent à 30°)
    const column: [number, number][] = [];
    for (let k = 0; k < 12; k++) column.push([100 + k * 120, 0]);
    const { run, ricochets } = setup(column);
    const w = twinAxes(true);
    run(w, 4);
    expect(ricochets()).toBe(STORM?.bounces);
    const f = w.flights;
    expect(f?.some((v, i) => i % FLIGHT_STRIDE === 0 && v !== 0)).toBe(false); // toutes revenues
  });

  it('sans la super mutation, pas de ricochet', () => {
    const { run, ricochets } = setup([
      [100, 0],
      [100, 150],
    ]);
    run(twinAxes(false), 1.5);
    expect(ricochets()).toBe(0);
  });
});
