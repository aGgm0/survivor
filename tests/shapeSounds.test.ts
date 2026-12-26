import { describe, expect, it } from 'vitest';
import { SFX, SHAPE_SOUNDS } from '../src/data/audio';
import { WEAPON_LIST, weaponFinalLevel, weaponShownLevel, WEAPONS } from '../src/data/weapons';

const FILES = import.meta.glob('../public/assets/audio/sfx/*.wav', { query: '?url' });

describe('sons propres à une forme d’arme', () => {
  it('chaque bruitage du jeu a son fichier', () => {
    for (const name of Object.keys(SFX))
      expect(FILES, name).toHaveProperty([`../public/assets/audio/sfx/${name}.wav`]);
  });

  it('chaque clé est une mutation qui existe', () => {
    const ids = new Set(WEAPON_LIST.flatMap((w) => (w.mutations ?? []).map((m) => m.id)));
    for (const key of Object.keys(SHAPE_SOUNDS)) expect(ids).toContain(key.replace('super:', ''));
  });
});

describe('crans de niveau montrés', () => {
  it('sans mutation : 6 ; une fois mutée : jusqu’au dernier niveau', () => {
    expect(weaponShownLevel(WEAPONS.sword, false)).toBe(6);
    expect(weaponShownLevel(WEAPONS.sword, true)).toBe(weaponFinalLevel(WEAPONS.sword));
  });
});
