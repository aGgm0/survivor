import { describe, expect, it } from 'vitest';
import { CLOSE_RANGE } from '../src/data/combat';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { beltFactor } from '../src/weapons/orbit';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;
const BELT = WEAPONS.runicOrbs.mutations[1]?.superMutation.belt;

/** Tempête d'orbes niv 6, avec ou sans sa super mutation (la Ceinture runique) */
function orbStorm(belt: boolean): Weapon {
  const w = new Weapon(WEAPONS.runicOrbs);
  w.level = 5;
  w.setMutation(WEAPONS.runicOrbs.mutations[1] ?? null);
  if (belt) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute(NO_MODS);
  return w;
}

/** `seconds` s d'updates, joueur en (0, 0), ennemis solides sur une ellipse de `rx` × `ry` px */
function run(w: Weapon, seconds: number, rx = 0, ry = rx) {
  const enemies = new Pool(64, (i) => new Enemy(i));
  for (let i = 0; rx > 0 && i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const e = enemies.acquire();
    e?.spawn(ENEMY_TYPES.basic, Math.cos(a) * rx, Math.sin(a) * ry);
    if (e) e.hp = 1e9;
  }
  const collisions = new CollisionSystem(64);
  collisions.rebuild(enemies);
  const seen = { hits: [] as number[], fires: 0, maxX: 0, maxY: 0 };
  const system = new WeaponSystem(
    64,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (_e, damage) => seen.hits.push(damage),
      onKill: () => {},
      onFire: () => seen.fires++,
    },
    new Rng(1),
  );
  for (let t = 0; t < seconds; t += DT) {
    system.update(DT, [w], t, 0, 0);
    seen.maxX = Math.max(seen.maxX, w.beltX);
    seen.maxY = Math.max(seen.maxY, w.beltY);
  }
  return seen;
}

describe('Ceinture runique (super mutation de la Tempête d’orbes)', () => {
  it('cycle de 3 s : sort en 0,6 s, reste 1,2 s au bord, revient en 0,6 s', () => {
    if (!BELT) throw new Error();
    expect(beltFactor(0, BELT)).toBe(0);
    expect(beltFactor(0.6, BELT)).toBe(1);
    expect(beltFactor(1.7, BELT)).toBe(1);
    expect(beltFactor(2.4, BELT)).toBe(0);
    expect(beltFactor(2.9, BELT)).toBe(0);
  });

  it('la ceinture va jusqu’à un ovale de 560 × 330 px, ses orbes doublent, puis revient', () => {
    const w = orbStorm(true);
    const seen = run(w, 1.5);
    expect(seen.maxX).toBeCloseTo(560, 0);
    expect(seen.maxY).toBeCloseTo(330, 0);
    expect(w.beltOrbRadius).toBeCloseTo(w.orbRadius * 2);
    run(w, 1);
    expect(w.beltOut).toBe(0);
  });

  it('les orbes normaux restent autour du joueur pendant la sortie', () => {
    const w = orbStorm(true);
    // Ennemis collés à l'orbite normale : touchés même ceinture déployée, aux dégâts normaux
    const seen = run(w, 1.5, w.orbitDistance);
    expect(seen.hits).toContain(Math.ceil(w.damage * (1 + CLOSE_RANGE.bonus)));
  });

  it('touche les ennemis au bord, à ×2,5 des dégâts ; la Tempête seule ne les atteint pas', () => {
    const w = orbStorm(true);
    const seen = run(w, 2, 560, 330);
    expect(seen.hits.length).toBeGreaterThan(48);
    expect(seen.hits.every((h) => h === Math.ceil(w.damage * 2.5))).toBe(true);
    expect(run(orbStorm(false), 2, 560, 330).hits).toHaveLength(0);
  });

  it('un son par sortie : 2 en 4 s', () => {
    expect(run(orbStorm(true), 4).fires).toBe(2);
  });

  it('au bord, la ceinture ne dépasse pas 2 000 px/s', () => {
    const w = orbStorm(true);
    run(w, 1.2);
    const step = (w.beltAngle - w.prevBeltAngle) / DT;
    expect(step * w.beltX).toBeLessThanOrEqual(2000 + 1);
  });

  it('remplace le ×2 provisoire', () => {
    expect(orbStorm(true).superDamageMult).toBe(1);
  });
});
