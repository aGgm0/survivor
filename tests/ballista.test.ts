import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { ENEMY_TYPES as REAL_TYPES, type EnemyType } from '../src/data/enemies';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import type { HitEvents } from '../src/systems/damage';
import { ProjectileSystem } from '../src/systems/ProjectileSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const POOL = 64;
const DT = 1 / 60;
const BALLISTA = WEAPONS.bow.mutations[0]?.superMutation?.ballista;

/** Flèche lourde niv 6 ; avec ou sans sa super mutation (la Baliste) */
function heavyArrow(ballista: boolean, extraCount = 0): Weapon {
  const w = new Weapon(WEAPONS.bow);
  w.level = 5;
  w.setMutation(WEAPONS.bow.mutations[0] ?? null);
  if (ballista) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute({ ...NO_MODS, extraCount });
  return w;
}

/** Ennemis aux positions données (PV donnés), une seule salve tirée depuis (0, 0) vers +x */
function setup(enemies: readonly [number, number, number, EnemyType?][]) {
  const pool = new Pool(POOL, (i) => new Enemy(i));
  const list: Enemy[] = [];
  for (const [x, y, hp, type] of enemies) {
    const e = pool.acquire();
    if (!e) continue;
    e.spawn(type ?? ENEMY_TYPES.basic, x, y);
    e.hp = hp;
    e.maxHp = hp;
    list.push(e);
  }
  const collisions = new CollisionSystem(POOL);
  const projectiles = new Pool(32, () => new Projectile());
  const seen = { hits: new Map<Enemy, number[]>(), bursts: [] as [number, number][], fired: 0 };
  const events: HitEvents = {
    onHit: (e, damage) => seen.hits.set(e, [...(seen.hits.get(e) ?? []), damage]),
    onKill: (e) => {
      e.active = false;
    },
    onBallista: (x, y) => seen.bursts.push([x, y]),
    onFire: () => seen.fired++,
  };
  const system = new WeaponSystem(POOL, collisions, projectiles, events, new Rng(1));
  const flight = new ProjectileSystem(POOL, collisions, events);
  /** Une seule salve : le délai de l'arme est bloqué après le premier tir */
  const run = (w: Weapon, seconds: number): void => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      collisions.rebuild(pool);
      system.update(DT, [w], 0, 0, i * DT);
      flight.update(DT, projectiles);
      if (seen.fired > 0) w.cooldownTimer = 1000;
    }
  };
  return { list, seen, run, projectiles };
}

describe('Baliste (super mutation de la Flèche lourde)', () => {
  it('un carreau géant par tir (+1 par Duplicateur), plus lent, plus rare, ×1,5', () => {
    const plain = heavyArrow(false);
    const w = heavyArrow(true);
    expect(w.count).toBe(1);
    expect(heavyArrow(true, 2).count).toBe(3);
    expect(w.projectileSpeed).toBe(BALLISTA?.speed);
    expect(w.projectileRadius).toBe(BALLISTA?.radius);
    expect(w.cooldown).toBeCloseTo(plain.cooldown * (BALLISTA?.cooldownMult ?? 0));
    expect(w.superDamageMult).toBe(1); // codée : plus de ×2 provisoire
  });

  it('embroche les ennemis touchés et les traîne avec lui (immobiles)', () => {
    const { list, run } = setup([
      [100, 0, 100_000],
      [200, 0, 100_000],
    ]);
    const w = heavyArrow(true);
    run(w, 0.6); // le carreau (480 px/s) a passé les deux ennemis
    for (const e of list) {
      expect(e.skeweredBy).not.toBeNull();
      expect(e.isFrozen(0)).toBe(true);
      expect(e.x).toBeGreaterThan(220); // traînés au-delà de leur place
    }
  });

  it('8 embrochés au plus : les suivants sont touchés mais pas traînés', () => {
    const row: [number, number, number][] = [];
    for (let k = 0; k < 12; k++) row.push([60 + k * 30, 0, 100_000]);
    const { list, seen, run } = setup(row);
    run(heavyArrow(true), 1);
    expect(list.filter((e) => e.skeweredBy !== null)).toHaveLength(BALLISTA?.skewerMax ?? 0);
    expect(list.every((e) => seen.hits.has(e))).toBe(true);
  });

  it('explose en bout de course : 50 % des dégâts cumulés, puis relâche les embrochés', () => {
    const { list, seen, run } = setup([
      [100, 0, 100_000],
      [200, 0, 100_000],
    ]);
    const w = heavyArrow(true);
    run(w, 2.2); // 1,9 s de vol, puis l'explosion
    expect(seen.bursts).toHaveLength(1);
    const hit = Math.ceil(w.damage * (BALLISTA?.damageMult ?? 0));
    for (const e of list) {
      const damages = seen.hits.get(e) ?? [];
      // Le coup du carreau, puis l'explosion : la moitié des deux coups
      expect(damages).toEqual([hit, hit]);
      expect(e.skeweredBy).toBeNull();
      expect(e.isFrozen(0)).toBe(false);
    }
  });

  it('s’arrête et explose sur une élite, sans l’embrocher', () => {
    const { list, seen, run } = setup([
      [100, 0, 100_000],
      [200, 0, 100_000, REAL_TYPES.basicElite],
      [400, 0, 100_000],
    ]);
    run(heavyArrow(true), 1);
    expect(seen.bursts).toHaveLength(1);
    expect(seen.bursts[0]?.[0]).toBeLessThan(260);
    expect(list[1]?.skeweredBy).toBeNull();
    expect(seen.hits.has(list[2] as Enemy)).toBe(false); // le carreau n'est pas allé plus loin
  });

  it('explosion plafonnée à ×10 un coup', () => {
    const row: [number, number, number][] = [];
    for (let k = 0; k < 30; k++) row.push([60 + k * 25, (k % 3) * 10 - 10, 100_000]);
    const { seen, run } = setup(row);
    const w = heavyArrow(true);
    run(w, 2.2);
    const hit = Math.ceil(w.damage * (BALLISTA?.damageMult ?? 0));
    const max = Math.max(...[...seen.hits.values()].flat());
    expect(max).toBeLessThanOrEqual(Math.ceil(hit * (BALLISTA?.burstCap ?? 0)));
    expect(max).toBeGreaterThan(hit);
  });

  it('un embroché tué rapporte son kill et ne bloque rien', () => {
    const { list, run } = setup([[100, 0, 1]]);
    run(heavyArrow(true), 0.4);
    expect(list[0]?.active).toBe(false);
  });
});
