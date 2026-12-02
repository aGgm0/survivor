import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Pool } from '../src/core/Pool';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { ProjectileSystem } from '../src/systems/ProjectileSystem';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const POOL = 200;
const DT = 1 / 60;

/** Trait perçant niv 6, avec ou sans sa super mutation (la Lance du néant) */
function bolt(lance: boolean): Weapon {
  const w = new Weapon(WEAPONS.arcaneBolt);
  w.level = 5;
  w.setMutation(WEAPONS.arcaneBolt.mutations[0] ?? null);
  if (lance) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute(NO_MODS);
  return w;
}

/**
 * Un projectile de `w` tiré vers la droite à travers `count` ennemis espacés de `gap` px, le
 * premier à `start` px
 */
function shoot(w: Weapon, count: number, gap: number, start = 60): number[] {
  const enemies = new Pool(POOL, (i) => new Enemy(i));
  for (let i = 0; i < count; i++) {
    const e = enemies.acquire();
    e?.spawn(ENEMY_TYPES.basic, start + i * gap, 0);
    if (e) e.hp = 100_000;
  }
  const collisions = new CollisionSystem(POOL);
  collisions.rebuild(enemies);
  const hits: number[] = [];
  const system = new ProjectileSystem(POOL, collisions, {
    onHit: (_e, damage) => hits.push(damage),
    onKill: () => {},
  });
  const projectiles = new Pool(1, () => new Projectile());
  const lifetime =
    WEAPONS.arcaneBolt.projectileLifetime * (w.superMutation?.lance?.lifetimeMult ?? 1);
  projectiles.acquire()?.launch(w, lifetime, 0, 0, 1, 0);
  for (let t = 0; t < lifetime + 0.1; t += DT) system.update(DT, projectiles);
  return hits;
}

describe('Lance du néant (super mutation du Trait perçant)', () => {
  it('traverse 60 ennemis, pas un de plus', () => {
    expect(shoot(bolt(true), 80, 25)).toHaveLength(60);
  });

  it('+10 % de dégâts par ennemi traversé, ×4 au plus', () => {
    const w = bolt(true);
    const hits = shoot(w, 60, 25);
    const d = w.damage;
    expect(hits[0]).toBe(Math.ceil(d));
    expect(hits[10]).toBe(Math.ceil(d * 2));
    expect(hits[30]).toBe(Math.ceil(d * 4));
    expect(hits[59]).toBe(Math.ceil(d * 4));
  });

  it('portée ×3 : vitesse ×1,5, durée ×2', () => {
    const plain = bolt(false);
    const lance = bolt(true);
    expect(lance.projectileSpeed).toBeCloseTo(plain.projectileSpeed * 1.5);
    expect(lance.range).toBeCloseTo(plain.range * 3);
    // Un ennemi à 1 500 px : hors de portée du Trait perçant, touché par la lance
    expect(shoot(plain, 1, 0, 1500)).toHaveLength(0);
    expect(shoot(lance, 1, 0, 1500)).toHaveLength(1);
  });

  it('sans la lance, le Trait perçant garde ses 5 ennemis et ses dégâts fixes', () => {
    const w = bolt(false);
    const hits = shoot(w, 20, 25);
    expect(hits).toHaveLength(5);
    expect(new Set(hits).size).toBe(1);
  });

  it('remplace le ×2 provisoire', () => {
    expect(bolt(true).superDamageMult).toBe(1);
  });
});
