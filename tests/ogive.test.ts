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
const POOL = 50;

/** Mines niv 6 ; avec ou sans leur super mutation (l'Ogive) */
function mines(ogive: boolean): Weapon {
  const w = new Weapon(WEAPONS.caltrops);
  w.level = 5;
  w.setMutation(WEAPONS.caltrops.mutations[0] ?? null);
  if (ogive) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute(NO_MODS);
  return w;
}

function setup() {
  const enemies = new Pool(POOL, (i) => new Enemy(i));
  const collisions = new CollisionSystem(POOL);
  const seen = { hits: [] as [Enemy, number][], ogives: [] as [number, number][] };
  let now = 0;
  const system = new WeaponSystem(
    POOL,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (e, damage) => seen.hits.push([e, damage]),
      onKill: () => {},
      onOgive: (_x, _y, r) => seen.ogives.push([now, r]),
    },
    new Rng(1),
  );
  /** Un ennemi solide en (x, y) */
  const spawn = (x: number, y: number): Enemy => {
    const e = enemies.acquire();
    if (!e) throw new Error('réserve pleine');
    e.spawn(ENEMY_TYPES.basic, x, y);
    e.hp = 100_000;
    collisions.rebuild(enemies);
    return e;
  };
  /** Avance de `from` à `to` (s), 60 updates par seconde, joueur immobile en (0, 0) */
  const run = (w: Weapon, from: number, to: number): void => {
    for (let i = Math.round(from * 60); i < Math.round(to * 60); i++) {
      now = i / 60;
      system.update(1 / 60, [w], 0, 0, now);
    }
  };
  return { seen, spawn, run };
}

describe('Ogive (super mutation des Mines)', () => {
  it('une pose sur 6 ; sans personne, elle saute toute seule 3 s après la pose', () => {
    // Poses à 0, 2, 4, 6, 8, 10 s : la 6e porte l'Ogive, qui saute à 13 s.
    const w = mines(true);
    const { seen, run } = setup();
    run(w, 0, 12.9);
    expect(seen.ogives).toHaveLength(0);
    run(w, 12.9, 13.2);
    expect(seen.ogives).toHaveLength(1);
    expect(seen.ogives[0]?.[1]).toBe(350);
  });

  it('×12 les dégâts de l’arme jusqu’à 350 px', () => {
    const w = mines(true);
    const { seen, spawn, run } = setup();
    const far = spawn(330, 0);
    run(w, 0, 13.2);
    const hits = seen.hits.filter(([e]) => e === far);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.[1]).toBe(Math.ceil(w.damage * 12));
  });

  it('un ennemi qui la touche la fait sauter dès qu’elle est armée (1 s)', () => {
    const w = mines(true);
    const { seen, spawn, run } = setup();
    run(w, 0, 10.5);
    spawn(0, 0);
    run(w, 10.5, 10.9);
    expect(seen.ogives).toHaveLength(0);
    run(w, 10.9, 11.1);
    expect(seen.ogives).toHaveLength(1);
  });

  it('laisse un tapis de flammes de 200 px qui brûle 5 s', () => {
    const w = mines(true);
    const { seen, spawn, run } = setup();
    const near = spawn(180, 0);
    const out = spawn(260, 0);
    run(w, 0, 18.5);
    // 1 coup de l'explosion, puis une brûlure toutes les 0,5 s pendant 5 s
    const burns = seen.hits.filter(([e]) => e === near).length - 1;
    expect(burns).toBeGreaterThanOrEqual(9);
    expect(burns).toBeLessThanOrEqual(11);
    expect(seen.hits.filter(([e]) => e === out)).toHaveLength(1);
  });

  it('Mines : le Duplicateur n’ajoute que la moitié des mines (arrondi au-dessus)', () => {
    const counts = [0, 1, 2, 3, 4].map((extraCount) => {
      const w = new Weapon(WEAPONS.caltrops);
      w.level = 5;
      w.setMutation(WEAPONS.caltrops.mutations[0] ?? null);
      w.recompute({ ...NO_MODS, extraCount });
      return w.count;
    });
    const base = counts[0] ?? 0;
    expect(counts.map((c) => c - base)).toEqual([0, 1, 1, 2, 2]);
  });

  it('sans la super mutation, pas d’Ogive', () => {
    const { seen, run } = setup();
    run(mines(false), 0, 14);
    expect(seen.ogives).toHaveLength(0);
  });
});
