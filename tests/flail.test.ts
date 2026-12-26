import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { FLAIL_STRIDE, MAX_FLAIL_HEADS, WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { flailHeads } from '../src/weapons/flail';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;
const DEF = WEAPONS.flail;
const SPEED = 200;

/** `mutation` 0 = Boule de démolition, 1 = trois têtes, -1 = aucune */
function flail(mutation = -1, superMutation = false, mods = {}): Weapon {
  const w = new Weapon(DEF);
  if (mutation >= 0) {
    w.level = 6;
    w.setMutation(DEF.mutations[mutation] ?? null);
    if (superMutation) w.setSuperMutation(w.mutation?.superMutation ?? null);
  }
  w.recompute({ ...NO_MODS, ...mods });
  return w;
}

type Placed = readonly [number, number, keyof typeof ENEMY_TYPES];

function world(w: Weapon, placed: readonly Placed[] = []) {
  const pool = new Pool(32, (i) => new Enemy(i));
  const list = placed.map(([x, y, type]) => {
    const e = pool.acquire();
    if (!e) throw new Error('réserve pleine');
    e.spawn(ENEMY_TYPES[type], x, y);
    e.hp = e.maxHp = 100_000;
    return e;
  });
  const collisions = new CollisionSystem(32);
  const hits = list.map((): number[] => []);
  const comets: [number, number][] = [];
  let grown = 0;
  const system = new WeaponSystem(
    32,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (e, damage) => hits[list.indexOf(e)]?.push(damage),
      onKill: () => {},
      onComet: (x, y) => comets.push([x, y]),
      onHydraHead: () => grown++,
    },
    new Rng(1),
  );
  const me = { x: 0, y: 0, now: 0 };
  /** Avance de `seconds` ; renvoie la plus forte puissance de la 1re boule pendant ce temps */
  const run = (seconds: number, vx = 0, vy = 0): number => {
    let best = 0;
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      me.x += vx * DT;
      me.y += vy * DT;
      collisions.rebuild(pool);
      system.update(DT, [w], me.x, me.y, me.now);
      me.now += DT;
      best = Math.max(best, w.flails?.[5] ?? 0);
    }
    return best;
  };
  return { list, hits, run, me, comets, grown: () => grown };
}

const angleOf = (w: Weapon, i = 0) => w.flails?.[i * FLAIL_STRIDE] ?? 0;
const lengthOf = (w: Weapon, i = 0) => w.flails?.[i * FLAIL_STRIDE + 2] ?? 0;
const powerOf = (w: Weapon, i = 0) => w.flails?.[i * FLAIL_STRIDE + 5] ?? 0;

describe('Fléau', () => {
  it('à l’arrêt : tourne au bout de sa chaîne, coups à ×1', () => {
    const w = flail();
    const { run } = world(w);
    run(3);
    const before = angleOf(w);
    run(1);
    expect(angleOf(w) - before).toBeCloseTo(DEF.angularSpeed, 1);
    expect(lengthOf(w)).toBeCloseTo(DEF.chain, 0);
    expect(powerOf(w)).toBeCloseTo(1, 1);
  });

  it('en marche : tourne toujours, moins vite qu’à l’arrêt', () => {
    const w = flail();
    const { run } = world(w);
    run(3, SPEED);
    const before = angleOf(w);
    run(1, SPEED);
    expect(angleOf(w) - before).toBeCloseTo(DEF.angularSpeed * DEF.movingPace, 1);
    expect(powerOf(w)).toBeCloseTo(DEF.movingPace, 1);
  });

  it('la chaîne reste attachée : points réguliers entre le joueur et la boule', () => {
    const w = flail();
    const { run, me } = world(w);
    for (const [vx, vy] of [
      [SPEED, 0],
      [-SPEED, 0],
      [0, SPEED],
      [0, 0],
    ] as const) {
      run(0.7, vx, vy);
      let x = me.x;
      let y = me.y;
      const rope = w.flailRope ?? new Float64Array(0);
      for (let o = 0; o < 8 * 4; o += 4) {
        const nx = rope[o] ?? 0;
        const ny = rope[o + 1] ?? 0;
        expect(Math.hypot(nx - x, ny - y)).toBeLessThan((DEF.chain / 9) * 1.6);
        x = nx;
        y = ny;
      }
    }
  });

  it('un demi-tour la fait fouetter à pleine puissance', () => {
    const w = flail();
    const { run } = world(w);
    run(4, SPEED);
    expect(run(1, -SPEED)).toBeGreaterThan(1.8);
    run(3, -SPEED);
    expect(powerOf(w)).toBeCloseTo(DEF.movingPace, 1); // puis elle se calme
  });

  it('un virage à angle droit la relance moins qu’un demi-tour', () => {
    const w = flail();
    const { run } = world(w);
    run(4, SPEED);
    const best = run(1, 0, SPEED);
    expect(best).toBeGreaterThan(1.1);
    expect(best).toBeLessThan(1.6);
  });

  it('une même boule ne retouche un ennemi qu’après 0,5 s', () => {
    const w = flail();
    const { run, hits } = world(w, [[100, 0, 'boss']]);
    run(4);
    const n = hits[0]?.length ?? 0;
    expect(n).toBeGreaterThan(1);
    expect(n).toBeLessThanOrEqual(8);
  });

  it('Duplicateur : une boule de plus ; la Hâte ne change rien', () => {
    expect(flail(-1, false, { extraCount: 2 }).count).toBe(3);
    const hasted = flail(-1, false, { cooldownMult: 0.5 });
    expect(hasted.rehitDelay).toBe(DEF.rehitCooldown);
    expect(hasted.angularSpeed).toBe(DEF.angularSpeed);
  });

  it('une téléportation ne la fait pas fouetter', () => {
    const w = flail();
    const { run, me } = world(w);
    run(3);
    me.x += 1_000_000;
    expect(run(0.5)).toBeLessThan(1.3);
  });
});

describe('Boule de démolition et Comète', () => {
  it('boule et dégâts doublés, plus lente', () => {
    const base = new Weapon(DEF);
    base.level = 5;
    base.recompute(NO_MODS);
    const w = flail(0);
    expect(w.orbRadius / base.orbRadius).toBeCloseTo(2);
    expect(w.knockback / base.knockback).toBeCloseTo(2);
    expect(w.angularSpeed / base.angularSpeed).toBeCloseTo(0.7);
    expect(w.penetration).toBe(20);
  });

  it('s’écrase toutes les 4 s, sur l’élite avant l’ennemi plus proche', () => {
    const w = flail(0, true);
    const { run, comets, hits } = world(w, [
      [60, 0, 'basic'],
      [0, 420, 'basicElite'],
    ]);
    run(8.8);
    expect(comets).toHaveLength(3);
    expect(comets[0]?.[1]).toBeCloseTo(420, -1);
    expect(Math.max(...(hits[1] ?? []))).toBe(Math.ceil(w.damage * 5));
  });

  it('sans cible, elle attend', () => {
    const { run, comets } = world(flail(0, true));
    run(6);
    expect(comets).toHaveLength(0);
  });
});

describe('Fléau à trois têtes et Hydre', () => {
  it('trois boules, trois longueurs de chaîne', () => {
    const w = flail(1);
    world(w).run(4);
    expect(flailHeads(w, 0)).toBe(3);
    const lengths = [0, 1, 2].map((i) => Math.round(lengthOf(w, i)));
    expect(new Set(lengths).size).toBe(3);
  });

  it('une tête tous les 10 kills, 12 au plus, 8 s chacune', () => {
    const w = flail(1, true);
    const { run, me, grown } = world(w);
    run(0.1);
    w.kills += 25;
    run(DT);
    expect(flailHeads(w, me.now)).toBe(5);
    w.kills += 500;
    run(DT);
    expect(flailHeads(w, me.now)).toBe(MAX_FLAIL_HEADS);
    expect(grown()).toBe(9);
    run(8.1);
    expect(flailHeads(w, me.now)).toBe(3);
  });
});
