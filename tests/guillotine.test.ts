import { describe, expect, it } from 'vitest';
import { DUEL_REWARD } from '../src/data/duel';
import { ENEMY_TYPES, type EnemyType } from '../src/data/enemies';
import { WEAPONS, type MutationDef } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Weapon } from '../src/entities/Weapon';
import { damageEnemy, type HitEvents } from '../src/systems/damage';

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

  it('une super mutation codée remplace le ×2 provisoire', () => {
    const w = axe(true);
    expect(w.superDamageMult).toBe(1);
    expect(w.displayName).toBe('Guillotine');
    // Les autres (pas encore codées) gardent le ×2
    const bolt = new Weapon(WEAPONS.throwingAxe);
    bolt.setMutation(WEAPONS.throwingAxe.mutations?.[0] as MutationDef);
    bolt.setSuperMutation(bolt.mutation?.superMutation ?? null);
    expect(bolt.superDamageMult).toBe(DUEL_REWARD.damageMult);
  });
});
