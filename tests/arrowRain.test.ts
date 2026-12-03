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
const POOL = 200;

/** Volée niv 6 ; avec ou sans sa super mutation (le Ciel de flèches) */
function volley(rain: boolean, mods: object = {}): Weapon {
  const w = new Weapon(WEAPONS.bow);
  w.level = 5;
  w.setMutation(WEAPONS.bow.mutations[1] ?? null);
  if (rain) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute({ ...NO_MODS, ...mods });
  return w;
}

/** `count` ennemis solides en cercles autour du joueur, entre 60 et 300 px */
function setup(count: number) {
  const enemies = new Pool(POOL, (i) => new Enemy(i));
  const list: Enemy[] = [];
  for (let i = 0; i < count; i++) {
    const e = enemies.acquire();
    if (!e) continue;
    const d = 60 + (i % 5) * 60;
    e.spawn(ENEMY_TYPES.basic, Math.cos(i * 2.4) * d, Math.sin(i * 2.4) * d);
    e.hp = 100_000;
    list.push(e);
  }
  const collisions = new CollisionSystem(POOL);
  collisions.rebuild(enemies);
  const seen = {
    hits: [] as number[],
    impacts: [] as [number, number][],
    rains: 0,
  };
  const system = new WeaponSystem(
    POOL,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (_e, damage) => seen.hits.push(damage),
      onKill: () => {},
      onEffect: (name, x, y) => {
        if (name === 'arrowImpact') seen.impacts.push([x, y]);
      },
      onArrowRain: () => seen.rains++,
    },
    new Rng(1),
  );
  return { system, seen, list };
}

/** `seconds` d'updates à 60 par seconde depuis `from` ; les tirs normaux sont bloqués */
function run(system: WeaponSystem, w: Weapon, seconds: number, from = 0): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.cooldownTimer = 1000;
    system.update(1 / 60, [w], 0, 0, from + i / 60);
  }
}

describe('Ciel de flèches (super mutation de la Volée)', () => {
  it('24 flèches en 1,2 s, qui tombent toutes (0,35 s de chute)', () => {
    const w = volley(true);
    const { system, seen } = setup(30);
    run(system, w, 1);
    expect(seen.rains).toBe(1);
    expect(seen.impacts.length).toBeGreaterThan(10);
    expect(seen.impacts.length).toBeLessThan(24);
    run(system, w, 1, 1);
    expect(seen.impacts).toHaveLength(24);
  });

  it('une pluie toutes les 4 s', () => {
    const w = volley(true);
    const { system, seen } = setup(30);
    run(system, w, 3.9);
    expect(seen.rains).toBe(1);
    run(system, w, 0.3, 3.9);
    expect(seen.rains).toBe(2);
  });

  it('la Hâte raccourcit le délai, le Duplicateur ajoute 5 flèches par niveau', () => {
    const w = volley(true, { cooldownMult: 0.5, extraCount: 2 });
    expect(w.rainInterval).toBeCloseTo(2);
    expect(w.rainCount).toBe(34);
  });

  it('chaque flèche vise un ennemi de la zone : toutes touchent', () => {
    const w = volley(true);
    const { system, seen } = setup(30);
    run(system, w, 2);
    expect(seen.hits.length).toBeGreaterThanOrEqual(24);
    // ×0,8 les dégâts de l'arme, arrondi au-dessus (ennemis sans résistance)
    expect(seen.hits[0]).toBe(Math.ceil(w.damage * 0.8));
  });

  it('sans recul', () => {
    const w = volley(true);
    const { system, list } = setup(30);
    run(system, w, 2);
    for (const e of list) expect(Math.hypot(e.vx, e.vy)).toBe(0);
  });

  it('personne : les flèches tombent quand même dans le disque, sans rien toucher', () => {
    const w = volley(true);
    const { system, seen } = setup(0);
    run(system, w, 2);
    expect(seen.impacts).toHaveLength(24);
    expect(seen.hits).toHaveLength(0);
    for (const [x, y] of seen.impacts) expect(Math.hypot(x, y)).toBeLessThanOrEqual(320);
  });

  it('sans la super mutation, pas de pluie', () => {
    const { system, seen } = setup(30);
    run(system, volley(false), 2);
    expect(seen.rains).toBe(0);
    expect(seen.impacts).toHaveLength(0);
  });
});
