import { describe, expect, it } from 'vitest';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ULTIS } from '../src/data/ultis';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Player } from '../src/entities/Player';
import { Weapon } from '../src/entities/Weapon';
import { describeChoice } from '../src/systems/choiceDetails';
import { damageEnemy } from '../src/systems/damage';

const CRIT = ENCHANTMENTS.find((e) => e.id === 'crit') ?? null;

function sword(level: number, mutation = -1, enchanted = false): Weapon {
  const w = new Weapon(WEAPONS.sword);
  w.level = level;
  if (mutation >= 0) w.setMutation(WEAPONS.sword.mutations[mutation] ?? null);
  if (enchanted) w.setEnchantment(CRIT);
  w.recompute(new Player());
  w.ownerX = -5000; // loin : sans le bonus de corps à corps
  return w;
}

describe('critique de base de l’Épée', () => {
  it('15 % ×2, puis 25 % au niveau 5, gardé par les deux mutations', () => {
    expect([sword(1).critChance, sword(1).critMult]).toEqual([0.15, 2]);
    expect(sword(4).critChance).toBeCloseTo(0.15);
    expect(sword(5).critChance).toBeCloseTo(0.25);
    expect(sword(6, 0).critChance).toBeCloseTo(0.25);
    expect(sword(6, 1).critChance).toBeCloseTo(0.25);
  });

  it('avec l’enchantement Critique : les chances s’ajoutent, ×2,5', () => {
    const w = sword(6, 0, true);
    expect(w.critChance).toBeCloseTo(0.4);
    expect(w.critMult).toBe(2.5);
  });

  it('au coup : environ 15 % des ennemis touchés prennent le double', () => {
    const w = sword(1);
    const e = new Enemy(0);
    e.spawn(ENEMY_TYPES.fast, 0, 0);
    e.hp = e.maxHp = 1e9;
    let crits = 0;
    for (let i = 0; i < 4000; i++)
      damageEnemy(
        w,
        e,
        100,
        {
          onHit: (_e, d, kind) => {
            expect(d).toBe(kind === 'crit' ? 200 : 100);
            if (kind === 'crit') crits++;
          },
          onKill: () => {},
        },
        1,
        0,
      );
    expect(crits / 4000).toBeGreaterThan(0.12);
    expect(crits / 4000).toBeLessThan(0.18);
  });

  it('c’est la seule arme à en avoir un ; pas la Danse des lames', () => {
    const others = Object.values(WEAPONS).filter((d) => d.id !== 'sword');
    expect(others.every((d) => new Weapon(d).critChance === 0)).toBe(true);
    expect(new Weapon(ULTIS.bladeDance.effect.weapon).critChance).toBe(0);
  });

  it('carte de niveau : l’enchantement compte avant et après', () => {
    const weapon = sword(6, 0, true);
    const { changes } = describeChoice(
      { kind: 'weaponLevel', weapon, title: '', description: '', levelText: '' },
      { player: new Player(), weapons: [weapon], passiveLevels: new Map() },
    );
    expect(changes.map((c) => c.label)).toContain('dégâts');
    expect(changes.some((c) => c.label.startsWith('crit'))).toBe(false);
  });
});
