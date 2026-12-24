import { describe, expect, it } from 'vitest';
import { emptyProfile, superKey } from '../src/data/profile';
import { WEAPON_NOTES } from '../src/data/weaponNotes';
import { WEAPONS, WEAPON_LIST } from '../src/data/weapons';
import {
  isVariantPlayed,
  variantTable,
  variantsOf,
  weaponDiscoveries,
} from '../src/systems/weaponSheet';

const [base, piercing, lance] = variantsOf(WEAPONS.arcaneBolt);
if (!base || !piercing || !lance) throw new Error('variantes manquantes');

const value = (table: ReturnType<typeof variantTable>, label: string) =>
  table.rows.find((r) => r.label === label)?.values;

describe('fiche d’une arme (bestiaire)', () => {
  it('chaque arme, mutation et super mutation a sa note, et aucune note ne traîne', () => {
    const variants = WEAPON_LIST.flatMap((w) => variantsOf(w));
    for (const v of variants) expect(v.note, v.name).not.toBe('');
    const awakenings = variants.flatMap((v) => v.awakening ?? []);
    expect(awakenings).toHaveLength(24);
    for (const a of awakenings) expect(a.note, a.key).not.toBe('');
    expect(Object.keys(WEAPON_NOTES)).toHaveLength(variants.length + awakenings.length);
  });

  it('stats du premier et du dernier niveau, sans passifs', () => {
    const table = variantTable(WEAPONS.arcaneBolt, base);
    expect(table.levels).toEqual([1, 5]);
    expect(value(table, 'dégâts')).toEqual(['21', '35']); // 18 et 30, ×1,15, arrondis au-dessus
    expect(value(table, 'projectiles')).toEqual(['1', '3']);
    expect(value(table, 'pénétration')).toBeUndefined();
  });

  it('une mutation part du niveau 6, sa pénétration est montrée ; la super mutation change les stats', () => {
    const table = variantTable(WEAPONS.arcaneBolt, piercing);
    expect(table.levels).toEqual([6, 8]);
    expect(value(table, 'pénétration')).toEqual(['20', '20']);
    expect(value(variantTable(WEAPONS.arcaneBolt, lance), 'traverse')).toEqual(['60', '60']);
  });

  it('toutes les variantes se calculent, avec les mêmes lignes aux deux niveaux', () => {
    for (const def of WEAPON_LIST) {
      for (const v of variantsOf(def)) {
        const { rows } = variantTable(def, v);
        expect(rows.length).toBeGreaterThan(2);
        for (const r of rows) {
          expect(r.values).toHaveLength(2);
          for (const text of r.values) expect(text).toMatch(/^[-×]?\d/);
        }
      }
    }
  });

  it('révélée quand elle a été jouée ; une arme jouée avant la 0.3.7 n’a que sa base', () => {
    const profile = emptyProfile();
    expect(weaponDiscoveries(profile)).toEqual({ found: 0, total: 84 });
    const stats = { runs: 2, damage: 10, kills: 3, variants: {}, enchantments: {} };
    profile.weapons.arcaneBolt = stats;
    expect(isVariantPlayed(profile, WEAPONS.arcaneBolt, base)).toBe(true);
    expect(isVariantPlayed(profile, WEAPONS.arcaneBolt, piercing)).toBe(false);
    profile.weapons.arcaneBolt = {
      ...stats,
      variants: { [superKey('piercingBolt')]: { runs: 1, damage: 5, kills: 1 } },
    };
    expect(isVariantPlayed(profile, WEAPONS.arcaneBolt, lance)).toBe(true);
    expect(isVariantPlayed(profile, WEAPONS.arcaneBolt, piercing)).toBe(false);
    expect(weaponDiscoveries(profile).found).toBe(2);
  });
});
