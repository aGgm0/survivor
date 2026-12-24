import { describe, expect, it } from 'vitest';
import { CHARACTERS, DEFAULT_CHARACTER } from '../src/data/characters';
import { emptyProfile } from '../src/data/profile';
import { CHARACTER_SPRITES } from '../src/data/sprites';
import {
  CHARACTER_PRICE,
  STARTER_WEAPON_IDS,
  WEAPON_PRICE,
  buyCharacter,
  buyWeapon,
  characterPrice,
  isCharacterUnlocked,
  isWeaponUnlocked,
  lockedWeaponIds,
} from '../src/data/unlocks';

const byId = (id: string) => CHARACTERS.find((c) => c.id === id)!;
const ARCANIST = byId('arcanist');

describe('persos de départ', () => {
  it('l’Arcaniste est toujours disponible, c’est le perso par défaut', () => {
    expect(DEFAULT_CHARACTER).toBe(ARCANIST);
    expect(isCharacterUnlocked(ARCANIST, emptyProfile())).toBe(true);
    for (const c of CHARACTERS) {
      if (c !== ARCANIST) expect(isCharacterUnlocked(c, emptyProfile()), c.id).toBe(false);
    }
  });

  it('chaque perso commence avec une arme différente', () => {
    expect(new Set(CHARACTERS.map((c) => c.weapon.id)).size).toBe(CHARACTERS.length);
  });

  it('8 persos : une arme de départ par arme du jeu, chacun avec son apparence', () => {
    expect(CHARACTERS).toHaveLength(8);
    for (const c of CHARACTERS) expect(CHARACTER_SPRITES[c.id], c.id).toBeDefined();
    // Toutes les animations différentes : pas deux persos identiques à l'écran
    const looks = CHARACTERS.map((c) => CHARACTER_SPRITES[c.id]?.idle);
    expect(new Set(looks).size).toBe(CHARACTERS.length);
  });

  it('persos repeints : le sprite du pack en secours, une rangée chacun de heroes.png', () => {
    const recolored = CHARACTERS.map((c) => CHARACTER_SPRITES[c.id]).filter(
      (l) => l?.heroRow !== undefined,
    );
    expect(recolored).toHaveLength(3);
    expect(new Set(recolored.map((l) => l?.heroRow))).toEqual(new Set([0, 1, 2]));
    for (const look of recolored) {
      expect(look?.fallback?.idle).toBeDefined();
      expect(look?.fallback?.idle).not.toBe(look?.idle);
    }
  });
});

describe('déblocages à l’or', () => {
  it('au départ : Trait, Aura, Orbes et Épée ; les autres armes sont verrouillées', () => {
    const profile = emptyProfile();
    expect(profile.unlockedWeapons).toEqual(STARTER_WEAPON_IDS);
    expect([...lockedWeaponIds(profile)].sort()).toEqual([
      'bow',
      'caltrops',
      'chainLightning',
      'flail',
      'seismicHammer',
      'throwingAxe',
    ]);
  });

  it('prix d’un perso : le perso seul, ou perso + arme si son arme est verrouillée', () => {
    const profile = emptyProfile();
    expect(characterPrice(ARCANIST, profile)).toBeNull();
    expect(characterPrice(byId('runist'), profile)).toBe(CHARACTER_PRICE);
    expect(characterPrice(byId('archer'), profile)).toBe(CHARACTER_PRICE + WEAPON_PRICE);
    profile.unlockedWeapons.push('bow');
    expect(characterPrice(byId('archer'), profile)).toBe(CHARACTER_PRICE);
  });

  it('acheter un perso retire l’or et débloque son arme ; trop cher : rien ne change', () => {
    const profile = emptyProfile();
    profile.gold = CHARACTER_PRICE + WEAPON_PRICE - 1;
    expect(buyCharacter(profile, byId('archer'))).toBe(false);
    expect(profile.gold).toBe(CHARACTER_PRICE + WEAPON_PRICE - 1);
    profile.gold += 1;
    expect(buyCharacter(profile, byId('archer'))).toBe(true);
    expect(profile.gold).toBe(0);
    expect(isCharacterUnlocked(byId('archer'), profile)).toBe(true);
    expect(isWeaponUnlocked('bow', profile)).toBe(true);
    expect(buyCharacter(profile, byId('archer'))).toBe(false); // déjà à soi
  });

  it('acheter une arme ; déjà débloquée, inconnue ou trop chère : rien', () => {
    const profile = emptyProfile();
    profile.gold = 600;
    expect(buyWeapon(profile, 'sword')).toBe(false);
    expect(buyWeapon(profile, 'nope')).toBe(false);
    expect(buyWeapon(profile, 'caltrops')).toBe(true);
    expect(profile.gold).toBe(600 - WEAPON_PRICE);
    expect(lockedWeaponIds(profile).has('caltrops')).toBe(false);
    profile.gold = 10;
    expect(buyWeapon(profile, 'bow')).toBe(false);
  });

  it('tout débloquer coûte 3 600 or', () => {
    const profile = emptyProfile();
    profile.gold = 1e6;
    for (const c of CHARACTERS) buyCharacter(profile, c);
    // Le Marteau et le Fléau ne sont l'arme d'aucun perso : ils s'achètent à part
    expect(buyWeapon(profile, 'flail')).toBe(true);
    expect(buyWeapon(profile, 'seismicHammer')).toBe(true);
    expect(1e6 - profile.gold).toBe(3600);
    expect(lockedWeaponIds(profile).size).toBe(0);
  });
});
