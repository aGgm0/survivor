import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import { DUEL_REWARD } from '../src/data/duel';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { ENEMY_TYPES, type EnemyType } from '../src/data/enemies';
import { WEAPONS, type MutationDef, type SuperMutationDef } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Player } from '../src/entities/Player';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { damageEnemy, type HitEvents } from '../src/systems/damage';
import { applyUpgrade, availableUpgrades, awakeningChoice } from '../src/systems/upgrades';
import { WeaponSystem } from '../src/systems/WeaponSystem';

/** Hache du bourreau mutée, avec ou sans sa super mutation (la Guillotine) */
function axe(guillotine: boolean): Weapon {
  const w = new Weapon(WEAPONS.throwingAxe);
  const executioner = WEAPONS.throwingAxe.mutations?.find((m) => m.name === 'Hache du bourreau');
  w.setMutation(executioner as MutationDef);
  if (guillotine) w.setSuperMutation(w.mutation?.superMutation ?? null);
  return w;
}

/** Ennemi sans résistance (les seuils se lisent en PV exacts) */
function target(type: EnemyType, hp: number): Enemy {
  const e = new Enemy();
  e.type = { ...type, resistances: undefined };
  e.maxHp = 100;
  e.hp = hp;
  return e;
}

function hit(w: Weapon, e: Enemy, amount: number): { executed: number; killed: number } {
  const seen = { executed: 0, killed: 0 };
  const events: HitEvents = {
    onHit: () => {},
    onKill: () => seen.killed++,
    onExecute: () => seen.executed++,
  };
  damageEnemy(w, e, amount, events, 1, 0);
  return seen;
}

describe('Guillotine (super mutation de la Hache du bourreau)', () => {
  it('exécute un ennemi laissé sous 25 % de ses PV, pas au-dessus', () => {
    const w = axe(true);
    const low = target(ENEMY_TYPES.basic, 50);
    expect(hit(w, low, 26)).toEqual({ executed: 1, killed: 1 }); // reste 24 % : exécuté
    expect(low.hp).toBeLessThanOrEqual(0);
    const high = target(ENEMY_TYPES.basic, 50);
    expect(hit(w, high, 20)).toEqual({ executed: 0, killed: 0 }); // reste 30 %
    expect(high.hp).toBe(30);
  });

  it('élites : seuil de 15 %', () => {
    const w = axe(true);
    expect(hit(w, target(ENEMY_TYPES.basicElite, 50), 36).executed).toBe(1); // reste 14 %
    expect(hit(w, target(ENEMY_TYPES.basicElite, 50), 30).executed).toBe(0); // reste 20 %
  });

  it('jamais les boss', () => {
    const w = axe(true);
    const boss = target(ENEMY_TYPES.boss, 50);
    expect(hit(w, boss, 40).executed).toBe(0);
    expect(boss.hp).toBe(10);
  });

  it('sans la Guillotine, rien n’est exécuté', () => {
    expect(hit(axe(false), target(ENEMY_TYPES.basic, 50), 26).executed).toBe(0);
  });

  it('le damage meter compte les PV qui restaient, pas plus', () => {
    const w = axe(true);
    hit(w, target(ENEMY_TYPES.basic, 50), 26);
    expect(w.totalDamage).toBe(50);
    expect(w.kills).toBe(1);
  });

  it('les 24 super mutations sont codées', () => {
    const all = Object.values(WEAPONS).flatMap((def) => def.mutations.map((m) => m.superMutation));
    expect(all).toHaveLength(24);
    expect(all.every((sm) => sm.coded === true)).toBe(true);
  });

  it('une super mutation codée remplace le ×2 provisoire', () => {
    const w = axe(true);
    expect(w.superDamageMult).toBe(1);
    expect(w.displayName).toBe('Guillotine');
    // Une super mutation pas codée (il n'en reste plus) garderait le ×2
    const bolt = new Weapon(WEAPONS.sword);
    bolt.setMutation(WEAPONS.sword.mutations?.[0] as MutationDef);
    const uncoded: SuperMutationDef = { name: 'Essai', description: 'pas codée' };
    bolt.setSuperMutation(uncoded);
    expect(bolt.superDamageMult).toBe(DUEL_REWARD.damageMult);
  });
});

describe('Guillotine éveillée', () => {
  /** Une rangée d'ennemis presque morts ; renvoie l'arme après `seconds` s */
  function play(awakened: boolean, seconds: number): Weapon {
    const w = axe(true);
    w.awakened = awakened;
    w.level = 8;
    w.recompute(new Player());
    w.cooldown = 999; // un seul lancer : le reste vient des haches relancées
    const pool = new Pool(20, (i) => new Enemy(i));
    // Zigzag : une hache qui file droit n'en touche qu'un
    for (let i = 0; i < 8; i++) {
      const e = pool.acquire()!;
      e.spawn(ENEMY_TYPES.basic, 150 + i * 90, i % 2 ? 230 : 0);
      e.maxHp = 1000;
      e.hp = w.damage + 100;
    }
    const collisions = new CollisionSystem(20);
    const system = new WeaponSystem(20, collisions, new Pool(1, () => new Projectile()), {
      onHit: () => {},
      onKill: (e) => pool.release(e),
    });
    for (let t = 0; t < seconds; t += 1 / 60) {
      collisions.rebuild(pool);
      w.syncPrevious();
      system.update(1 / 60, [w], 0, 0, t);
    }
    return w;
  }

  it('une exécution relance une hache vers un autre ennemi, 5 fois à la suite au plus', () => {
    const plain = play(false, 4).executions;
    const awake = play(true, 4).executions;
    expect(plain).toBeGreaterThan(0);
    expect(awake).toBeGreaterThan(plain);
  });

  it('prête seulement au niveau max, enchantée, avec sa super mutation ; perdue avec elle', () => {
    const w = axe(true);
    w.level = 8;
    expect(w.canAwaken).toBe(false);
    w.setEnchantment(ENCHANTMENTS[0]!);
    expect(w.canAwaken).toBe(true);
    w.level = 7;
    expect(w.canAwaken).toBe(false);
    w.level = 8;
    const build = { player: new Player(), weapons: [w], passiveLevels: new Map<string, number>() };
    const kinds = (awakeningUnlocked: boolean) =>
      availableUpgrades({ ...build, awakeningUnlocked }).map((c) => c.kind);
    expect(kinds(false)).not.toContain('awakening');
    expect(kinds(true)).toContain('awakening');
    applyUpgrade(awakeningChoice(w), build);
    expect(w.awakening?.rethrow?.chain).toBe(5);
    expect(kinds(true)).not.toContain('awakening');
    w.setSuperMutation(null);
    expect(w.awakened).toBe(false);
  });
});
