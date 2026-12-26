import { describe, expect, it } from 'vitest';
import { CLOSE_RANGE } from '../src/data/combat';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Pool } from '../src/core/Pool';
import { WEAPONS, weaponMaxLevel } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { ShatterSystem } from '../src/systems/ShatterSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const AURA = WEAPONS.burningAura;
const FROST = AURA.mutations[0]!;
const ZERO = FROST.superMutation.absoluteZero!;
const DT = 1 / 60;

function frost(zero: boolean): Weapon {
  const w = new Weapon(AURA);
  w.level = weaponMaxLevel(AURA);
  w.setMutation(FROST);
  if (zero) w.setSuperMutation(FROST.superMutation);
  w.recompute(NO_MODS);
  return w;
}

/** Ennemis immortels aux positions données (axe x), joueur en (0, 0), aura de givre */
function inAura(zero: boolean, placed: [keyof typeof ENEMY_TYPES, number][]) {
  const enemies = new Pool(20, (i) => new Enemy(i));
  for (const [type, x] of placed) {
    const e = enemies.acquire();
    e?.spawn(ENEMY_TYPES[type], x, 0);
    if (e) e.hp = 1e6;
  }
  const collisions = new CollisionSystem(20);
  collisions.rebuild(enemies);
  let hits = 0;
  const system = new WeaponSystem(20, collisions, new Pool(1, () => new Projectile()), {
    onHit: () => hits++,
    onKill: () => {},
  });
  const w = frost(zero);
  let now = 10;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      system.update(DT, [w], 0, 0, now);
      now += DT;
    }
  };
  return { list: enemies.items.filter((e) => e.active), run, now: () => now, w };
}

describe('Zéro absolu : gel', () => {
  it('gelé au 4e coup d’affilée de l’aura (≈ 1,8 s), pendant 1,5 s', () => {
    const { list, run, now, w } = inAura(true, [['basic', 60]]);
    const e = list[0]!;
    run(0.6 * 3 - 0.05); // 3 coups (0 ; 0,6 ; 1,2)
    expect(e.isFrozen(now())).toBe(false);
    run(0.1); // 4e coup à 1,8 s
    expect(e.isFrozen(now())).toBe(true);
    expect(e.shatterBy).toBe(w);
    expect(e.frozenUntil - now()).toBeGreaterThan(ZERO.freezeDuration - 0.2);
  });

  it('ni les élites ni les boss', () => {
    const { list, run, now } = inAura(true, [['fastElite', 60]]);
    run(3);
    expect(list[0]!.isFrozen(now())).toBe(false);
  });

  it('sorti de l’aura, le compteur repart de zéro', () => {
    const { list, run, now } = inAura(true, [['basic', 60]]);
    const e = list[0]!;
    run(1.25); // 3 coups
    expect(e.chillHits).toBe(3);
    e.x = 5000; // hors de l'aura, son ralentissement retombe
    run(1);
    e.x = 60;
    run(0.05); // 1er coup en revenant
    expect(e.chillHits).toBe(1);
    expect(e.isFrozen(now())).toBe(false);
  });

  it('sans la super mutation : jamais gelé', () => {
    const { list, run, now } = inAura(false, [['basic', 60]]);
    run(4);
    expect(list[0]!.isFrozen(now())).toBe(false);
  });
});

describe('Zéro absolu : éclat', () => {
  /** Une file de basiques espacés de `gap` px ; le 1er est gelé par l'arme, puis tué */
  function chain(gap: number, count: number) {
    const enemies = new Pool(40, (i) => new Enemy(i));
    for (let i = 0; i < count; i++) enemies.acquire()?.spawn(ENEMY_TYPES.basic, i * gap, 0);
    const list = enemies.items.filter((e) => e.active);
    const collisions = new CollisionSystem(40);
    collisions.rebuild(enemies);
    const w = frost(true);
    const now = 10;
    let bursts = 0;
    const box: { shatters?: ShatterSystem } = {};
    const events = {
      onHit: () => {},
      onKill: (e: Enemy) => {
        box.shatters?.enemyDied(e, now);
        enemies.release(e);
      },
    };
    const shatters = new ShatterSystem(40, collisions, events, () => bursts++);
    box.shatters = shatters;
    const first = list[0]!;
    first.freeze(now, 1.5);
    first.shatterBy = w;
    events.onKill(first);
    return { list, shatters, now, w, bursts: () => bursts };
  }

  it('blesse ×1,5 et gèle 1 s les voisins à 70 px', () => {
    const { list, shatters, now, w, bursts } = chain(60, 2);
    const n = list[1]!;
    n.hp = 1e6;
    shatters.update(now);
    expect(bursts()).toBe(1);
    // ×1,5 des dégâts de l'arme, +20 % de près, moins la petite résistance magique du basique (10)
    const dealt = 1e6 - n.hp;
    expect(dealt).toBeGreaterThanOrEqual(Math.floor(w.damage * ZERO.shatterDamageRatio * 0.9));
    expect(dealt).toBeLessThanOrEqual(
      Math.ceil(w.damage * ZERO.shatterDamageRatio * (1 + CLOSE_RANGE.bonus)),
    );
    expect(n.isFrozen(now)).toBe(true);
    expect(n.frozenUntil - now).toBeCloseTo(ZERO.shatterFreeze);
  });

  it('réaction en chaîne : un gelé tué par l’éclat éclate à son tour', () => {
    const { list, shatters, now, bursts } = chain(60, 6);
    for (const e of list) e.hp = 1; // l'éclat les tue tous
    shatters.update(now);
    expect(bursts()).toBe(6);
    expect(list.every((e) => !e.active)).toBe(true);
  });

  it('gelé par le Sablier (pas par l’aura) : pas d’éclat', () => {
    const { list, shatters, now, bursts } = chain(60, 2);
    const e = list[1]!;
    e.freeze(now, 6);
    e.shatterBy = null;
    shatters.enemyDied(e, now);
    // L'éclat du 1er compte, pas celui-ci
    shatters.update(now);
    expect(bursts()).toBe(1);
  });
});

describe('ennemi figé : son dessin ne bouge plus', () => {
  it('retient le début du gel et sa vitesse ; une prolongation ne les change pas', () => {
    const e = new Enemy(0);
    e.spawn(ENEMY_TYPES.basic, 0, 0);
    e.vx = 80;
    e.freeze(10, 1);
    expect(e.frozenAt).toBe(10);
    expect(e.frozenSpeedSq).toBe(6400);
    expect(e.frozenFacing).toBe(0);
    e.frozenFacing = 1;
    e.vx = 0;
    e.freeze(10.5, 2); // prolongé (éclat, Sablier) : même image, même côté
    expect(e.frozenAt).toBe(10);
    expect(e.frozenSpeedSq).toBe(6400);
    expect(e.frozenFacing).toBe(1);
    e.freeze(20, 1); // nouveau gel, après le dégel
    expect(e.frozenAt).toBe(20);
    expect(e.frozenFacing).toBe(0);
  });
});
