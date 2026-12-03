import { describe, expect, it } from 'vitest';
import { ENCHANTMENTS, ENCHANT_BY_PASSIVE } from '../src/data/enchantments';
import { PASSIVES } from '../src/data/upgrades';
import { WEAPONS } from '../src/data/weapons';
import { Player } from '../src/entities/Player';
import { Weapon } from '../src/entities/Weapon';
import {
  applyUpgrade,
  availableUpgrades,
  enchantWeaponChoices,
  type Build,
} from '../src/systems/upgrades';

function build(passives: [string, number][]): Build {
  return {
    player: new Player(),
    weapons: [new Weapon(WEAPONS.arcaneBolt), new Weapon(WEAPONS.sword)],
    passiveLevels: new Map(passives),
  };
}

const maxOf = (id: string): number => PASSIVES.find((p) => p.id === id)?.maxLevel ?? 0;
const enchantCards = (b: Build) => availableUpgrades(b).filter((c) => c.kind === 'enchant');

describe('enchantements', () => {
  it('un enchantement par passif, chacun lié à un passif qui existe', () => {
    expect(ENCHANTMENTS).toHaveLength(PASSIVES.length);
    for (const p of PASSIVES) expect(ENCHANT_BY_PASSIVE.get(p.id)?.passiveId).toBe(p.id);
  });

  it('la carte n’apparaît qu’au niveau max du passif', () => {
    expect(enchantCards(build([['power', maxOf('power') - 1]]))).toHaveLength(0);
    const cards = enchantCards(build([['power', maxOf('power')]]));
    expect(cards).toHaveLength(1);
    expect(cards[0]?.title).toBe('Critique');
    // Duplicateur : niveau max 4
    expect(enchantCards(build([['duplicator', maxOf('duplicator')]]))).toHaveLength(1);
  });

  it('2e écran : une carte par arme sans enchantement, le choix enchante cette arme', () => {
    const b = build([['power', maxOf('power')]]);
    const enchant = ENCHANT_BY_PASSIVE.get('power');
    if (!enchant) throw new Error('pas de Critique');
    const picks = enchantWeaponChoices(b.weapons, enchant);
    expect(picks).toHaveLength(2);
    const second = picks[1];
    if (!second) throw new Error('pas de 2e carte');
    applyUpgrade(second, b);
    expect(b.weapons[1]?.enchantment).toBe(enchant);
    expect(b.weapons[0]?.enchantment).toBeNull();
    // Arme déjà enchantée : plus proposée
    expect(enchantWeaponChoices(b.weapons, enchant)).toHaveLength(1);
  });

  it('un passif n’enchante qu’une arme ; plus de carte si toutes les armes sont enchantées', () => {
    const b = build([
      ['power', maxOf('power')],
      ['haste', maxOf('haste')],
      ['size', maxOf('size')],
    ]);
    const [w0, w1] = b.weapons;
    if (!w0 || !w1) throw new Error('armes');
    w0.enchantment = ENCHANT_BY_PASSIVE.get('power') ?? null;
    expect(enchantCards(b).map((c) => c.title)).toEqual(['Frénésie', 'Gigantisme']);
    w1.enchantment = ENCHANT_BY_PASSIVE.get('haste') ?? null;
    expect(enchantCards(b)).toHaveLength(0);
  });
});
