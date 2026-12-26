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
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { growBramble } from '../src/weapons/zone';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const POOL = 20;

/** Champ de ronces niv 6 ; avec ou sans sa super mutation (la Forêt vivante) */
function brambles(forest: boolean): Weapon {
  const w = new Weapon(WEAPONS.caltrops);
  w.level = 5;
  w.setMutation(WEAPONS.caltrops.mutations[1] ?? null);
  if (forest) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute(NO_MODS);
  return w;
}

/** Un ennemi solide en (0, 0), sur la ronce posée sous le joueur */
function setup(type: EnemyType = ENEMY_TYPES.basic) {
  const enemies = new Pool(POOL, (i) => new Enemy(i));
  const e = enemies.acquire();
  if (!e) throw new Error('réserve vide');
  e.spawn(type, 0, 0);
  e.hp = 100_000;
  const collisions = new CollisionSystem(POOL);
  collisions.rebuild(enemies);
  const system = new WeaponSystem(
    POOL,
    collisions,
    new Pool(1, () => new Projectile()),
    { onHit: () => {}, onKill: () => {} },
    new Rng(1),
  );
  const run = (w: Weapon, from: number, to: number): void => {
    for (let i = Math.round(from * 60); i < Math.round(to * 60); i++) {
      system.update(1 / 60, [w], 0, 0, i / 60);
    }
  };
  return { e, run };
}

/** Ronces repoussées encore vivantes (case KIND = 2 du tableau des zones) */
function grownCount(w: Weapon, now: number): number {
  const z = w.zones;
  if (!z) return 0;
  let n = 0;
  for (let i = 0; i < z.length / 7; i++) {
    if (z[i * 7] === 1 && z[i * 7 + 6] === 2 && now < (z[i * 7 + 4] ?? 0)) n++;
  }
  return n;
}

describe('Forêt vivante (super mutation du Champ de ronces)', () => {
  it('enracine 0,75 s, puis 1,5 s de répit avant de pouvoir l’être de nouveau', () => {
    const w = brambles(true);
    const { e, run } = setup();
    run(w, 0, 0.05);
    expect(e.rootUntil).toBeCloseTo(0.75, 1);
    expect(e.nextRootAt).toBeCloseTo(2.25, 1);
    run(w, 0.05, 2);
    expect(e.rootUntil).toBeCloseTo(0.75, 1);
    run(w, 2, 2.4);
    expect(e.rootUntil).toBeGreaterThan(2.9);
  });

  it('ni les élites ni les boss', () => {
    const { e, run } = setup(REAL_TYPES.basicElite);
    run(brambles(true), 0, 0.5);
    expect(e.rootUntil).toBe(-Infinity);
  });

  it('sans la super mutation, ni enracinement ni marque', () => {
    const { e, run } = setup();
    run(brambles(false), 0, 0.5);
    expect(e.rootUntil).toBe(-Infinity);
    expect(e.forestBy).toBeNull();
  });

  it('un ennemi dans une ronce posée est marqué (sa mort fera repousser une ronce)', () => {
    const w = brambles(true);
    const { e, run } = setup();
    run(w, 0, 0.1);
    expect(e.forestBy).toBe(w);
  });

  it('repousse : 8 au plus, jamais à moins de 40 px d’une autre ronce', () => {
    const w = brambles(true);
    const { run } = setup();
    run(w, 0, 0.05); // une ronce posée en (0, 0)
    expect(growBramble(w, 20, 0, 0.1)).toBe(false); // trop près de la ronce posée
    let grown = 0;
    for (let k = 0; k < 20; k++) if (growBramble(w, 200 + k * 60, 0, 0.1)) grown++;
    expect(grown).toBe(8);
    expect(grownCount(w, 0.1)).toBe(8);
  });

  it('une ronce repoussée s’éteint au bout de 4 s', () => {
    const w = brambles(true);
    expect(growBramble(w, 500, 0, 0)).toBe(true);
    expect(grownCount(w, 3.9)).toBe(1);
    expect(grownCount(w, 4.1)).toBe(0);
  });

  it('un ennemi dans une ronce repoussée n’est pas marqué (pas de réaction en chaîne)', () => {
    const w = brambles(true);
    const { e, run } = setup();
    // Le joueur ne pose rien (délai bloqué) ; une ronce repousse sur l’ennemi (0, 0).
    expect(growBramble(w, 0, 0, 0)).toBe(true);
    for (let i = 0; i < 6; i++) {
      w.cooldownTimer = 1000;
      run(w, i / 60, (i + 1) / 60);
    }
    expect(e.forestBy).toBeNull();
    expect(e.rootUntil).toBeGreaterThan(0);
  });
});
