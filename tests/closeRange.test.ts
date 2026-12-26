import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { CLOSE_RANGE } from '../src/data/combat';
import { ULTIS } from '../src/data/ultis';
import { WEAPON_LIST, WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Weapon } from '../src/entities/Weapon';
import { damageEnemy } from '../src/systems/damage';

/** Dégâts d'un coup de 100 sur un basique dont le bord est à `gap` px du joueur (en 500, 0) */
function hit(weapon: Weapon, gap: number): number {
  const e = new Enemy(0);
  e.spawn(ENEMY_TYPES.basic, 500 + gap + ENEMY_TYPES.basic.radius, 0);
  e.hp = e.maxHp = 1e6;
  weapon.ownerX = 500;
  damageEnemy(weapon, e, 100, { onHit: () => {}, onKill: () => {} }, 1, 0);
  return 1e6 - e.hp;
}

describe('corps à corps', () => {
  it('5 armes à courte portée, +20 % sous 100 px seulement', () => {
    const close = WEAPON_LIST.filter((d) => d.closeRange).map((d) => d.id);
    expect(close.sort()).toEqual(['burningAura', 'caltrops', 'flail', 'runicOrbs', 'sword']);
    const sword = new Weapon(WEAPONS.sword);
    expect(hit(sword, CLOSE_RANGE.distance - 1)).toBe(120);
    expect(hit(sword, CLOSE_RANGE.distance + 1)).toBe(100);
    expect(hit(new Weapon(WEAPONS.arcaneBolt), 10)).toBe(100);
  });

  it('Estoc : ni bonus de près, ni buff de l’Épée', () => {
    const w = new Weapon(WEAPONS.sword);
    w.level = 6;
    w.setMutation(WEAPONS.sword.mutations[1]);
    w.recompute({ damageMult: 1, cooldownMult: 1, knockbackMult: 1 });
    expect(hit(w, 10)).toBe(100);
    // Avant la 0.6.1 : 28 × 2,4 × 1,15 (dégâts de toutes les armes) et 300 px
    expect(w.damage).toBeCloseTo(77.3, 0);
    expect(w.range).toBeCloseTo(300, 0);
  });

  it('les ultis faits de ces armes gardent leurs dégâts', () => {
    const { weapon } = ULTIS.bladeDance.effect;
    expect(new Weapon(weapon).closeRange).toBe(false);
  });
});
