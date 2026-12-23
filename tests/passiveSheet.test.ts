import { describe, expect, it } from 'vitest';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { PASSIVE_NOTES, enchantNoteKey } from '../src/data/passiveNotes';
import { emptyProfile, type WeaponStats } from '../src/data/profile';
import { PASSIVES } from '../src/data/upgrades';
import {
  PASSIVE_GROUPS,
  enchantDiscoveries,
  enchantRecord,
  passiveTable,
} from '../src/systems/passiveSheet';

const table = (id: string) => {
  const passive = PASSIVES.find((p) => p.id === id);
  if (!passive) throw new Error(id);
  return passiveTable(passive);
};

/** Une arme jouée avec un enchantement */
const enchanted = (id: string, runs: number, kills: number): WeaponStats => ({
  runs,
  damage: 0,
  kills,
  variants: {},
  enchantments: { [id]: { runs, damage: 0, kills, weaponKills: kills } },
});

describe('fiche d’un passif (bestiaire)', () => {
  it('chaque passif et chaque enchantement a sa note, et aucune note ne traîne', () => {
    const keys = [...PASSIVES.map((p) => p.id), ...ENCHANTMENTS.map((e) => enchantNoteKey(e.id))];
    expect(Object.keys(PASSIVE_NOTES).sort()).toEqual(keys.sort());
  });

  it('tous les passifs sont dans un groupe, une seule fois', () => {
    const grouped = PASSIVE_GROUPS.flatMap((g) => g.passives.map((p) => p.id));
    expect(grouped.sort()).toEqual(PASSIVES.map((p) => p.id).sort());
  });

  it('bonus total par niveau : réduit après le niveau 5, régénération à part', () => {
    expect(table('haste').levels).toEqual([1, 5, 8]);
    expect(table('haste').rows[0]?.values).toEqual(['−8 %', '−40 %', '−52 %']);
    expect(table('vitality').rows.map((r) => r.values)).toEqual([
      ['+15', '+75', '+120'],
      ['+0,3 PV/s', '+1,5 PV/s', '+2,4 PV/s'],
    ]);
  });

  it('un passif au maximum avant le niveau 5 n’a que ses vrais niveaux', () => {
    expect(table('duplicator').levels).toEqual([1, 4]);
    expect(table('duplicator').rows[0]?.values).toEqual(['+1', '+4']);
  });

  it('un enchantement est découvert une fois porté ; ses kills s’additionnent entre armes', () => {
    const profile = emptyProfile();
    expect(enchantDiscoveries(profile)).toBe(0);
    profile.weapons.sword = enchanted('crit', 1, 40);
    profile.weapons.bow = enchanted('crit', 2, 60);
    expect(enchantRecord(profile, 'crit')).toEqual({ runs: 3, kills: 100 });
    expect(enchantRecord(profile, 'echo').runs).toBe(0);
    expect(enchantDiscoveries(profile)).toBe(1);
  });
});
