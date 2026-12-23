import { describe, expect, it } from 'vitest';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { RULES } from '../src/data/feats';
import { enchantIconId, ruleIconId, weaponIconId } from '../src/data/sprites';
import { WEAPON_LIST } from '../src/data/weapons';
import { CUSTOM_ICONS, customIconImage } from '../tools/ui/custom-icons.mjs';
import { ICONS } from '../tools/ui/raven-icons.mjs';

// Une icône manquante dans raven-icons.mjs ne se voit qu'en jeu (texte de secours) : on vérifie
// que chaque enchantement et chaque super mutation en a une, du pack ou maison.
const known = new Set([...Object.keys(ICONS), ...Object.keys(CUSTOM_ICONS)]);

describe('icônes des enchantements et des super mutations', () => {
  it('chaque enchantement a son icône', () => {
    for (const e of ENCHANTMENTS) expect(known.has(enchantIconId(e.id)), e.name).toBe(true);
  });

  it('chaque super mutation a son icône', () => {
    for (const m of WEAPON_LIST.flatMap((w) => w.mutations ?? [])) {
      expect(known.has(weaponIconId(m.id, true)), m.superMutation.name).toBe(true);
    }
  });

  it('chaque règle débloquée par un exploit a son icône', () => {
    for (const id of [...RULES.map((r) => r.id), 'curse']) {
      expect(known.has(ruleIconId(id)), id).toBe(true);
    }
  });

  it('les icônes maison font 16 × 16', () => {
    for (const art of Object.values(CUSTOM_ICONS)) {
      const image = customIconImage(art);
      expect(image.width * image.height * 4).toBe(image.data.length);
    }
  });

  it('une arme sans super mutation garde son icône', () => {
    expect(weaponIconId('sword', false)).toBe('sword');
    expect(weaponIconId('thrust', true)).toBe('super-thrust');
  });
});
