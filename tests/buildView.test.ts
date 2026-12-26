import { describe, expect, it } from 'vitest';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { WEAPONS } from '../src/data/weapons';
import { Weapon } from '../src/entities/Weapon';
import { buildView } from '../src/systems/buildView';

const MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const enchant = (id: string) => ENCHANTMENTS.find((e) => e.id === id) ?? null;

function weapon(def: (typeof WEAPONS)[keyof typeof WEAPONS], level: number): Weapon {
  const w = new Weapon(def);
  w.level = level;
  w.recompute(MODS);
  return w;
}

describe('vue du build (menu pause)', () => {
  it('armes : nom, mutation, enchantement, stats, part des dégâts', () => {
    const bolt = weapon(WEAPONS.arcaneBolt, 8);
    const m = WEAPONS.arcaneBolt.mutations?.[0];
    if (!m) throw new Error('pas de mutation');
    bolt.setMutation(m);
    bolt.setSuperMutation(m.superMutation);
    bolt.enchantment = enchant('crit');
    bolt.recompute(MODS);
    bolt.totalDamage = 300;
    bolt.kills = 12;
    const sword = weapon(WEAPONS.sword, 2);
    sword.totalDamage = 100;

    const view = buildView([bolt, sword], new Map());
    expect(view.curse).toBeNull();
    const [b, s] = view.weapons;
    expect(b?.name).toBe(m.superMutation.name);
    expect(b?.from).toBe('de Trait arcanique');
    // Icône de la super mutation (« super-<mutation> », tools/ui/raven-icons.mjs)
    expect(b?.iconId).toBe(`super-${m.id}`);
    expect(b?.mutation).toBe('super');
    expect(b?.enchantment).toBe('Critique');
    expect(b?.enchantmentId).toBe('crit');
    expect(b?.share).toBeCloseTo(0.75);
    expect(b?.kills).toBe(12);
    expect(b?.stats[0]?.[0]).toBe('dégâts');
    expect(s?.from).toBe('Physique');
    expect(s?.mutation).toBe('none');
    expect(s?.enchantment).toBeNull();
    expect(s?.enchantmentId).toBeNull();
    expect(s?.share).toBeCloseTo(0.25);
  });

  it('passifs : niveau, bonus total, enchantement pris ou à prendre', () => {
    const sword = weapon(WEAPONS.sword, 1);
    sword.enchantment = enchant('crit'); // de Puissance
    const levels = new Map([
      ['power', 8],
      ['haste', 8],
      ['size', 3],
    ]);
    const [power, haste, size] = buildView([sword], levels).passives;
    expect(power).toMatchObject({
      name: 'Puissance',
      enchantment: 'Critique',
      enchantReady: false,
    });
    expect(haste).toMatchObject({ level: 8, enchantment: null, enchantReady: true });
    expect(size).toMatchObject({ level: 3, enchantment: null, enchantReady: false });
    // Chaque chiffre dit de quoi il parle
    expect(power?.bonuses).toEqual([['dégâts', '+80 %']]);
    expect(haste?.bonuses).toEqual([['délai', '−52 %']]);
  });

  it('aucune arme n’a encore frappé : 0 % partout', () => {
    expect(buildView([weapon(WEAPONS.sword, 1)], new Map()).weapons[0]?.share).toBe(0);
  });
});
