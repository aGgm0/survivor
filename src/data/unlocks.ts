// Déblocages à l'or (0.5, fiche validée le 2026-12-10, prix à régler en jouant) : les défis des
// persos sont retirés. Un perso ou une arme verrouillés s'achètent avec l'or du profil ; une arme
// verrouillée ne sort jamais au level up.
import { CHARACTERS, type CharacterDef } from './characters';
import type { Profile } from './profile';
import { COMMON_WEAPONS, WEAPONS } from './weapons';

/** Prix d'un perso (sans son arme) */
export const CHARACTER_PRICE = 300;
/** Prix d'une arme */
export const WEAPON_PRICE = 250;

/** Perso disponible dès la 1re partie */
export const STARTER_CHARACTER_ID = 'arcanist';
/** Armes disponibles dès la 1re partie : les 4 premières du jeu (2 magiques, 1 physique, 1 de zone) */
export const STARTER_WEAPON_IDS: readonly string[] = [
  WEAPONS.arcaneBolt.id,
  WEAPONS.burningAura.id,
  WEAPONS.runicOrbs.id,
  WEAPONS.sword.id,
];

export function isCharacterUnlocked(character: CharacterDef, profile: Readonly<Profile>): boolean {
  return profile.unlockedCharacters.includes(character.id);
}

export function isWeaponUnlocked(weaponId: string, profile: Readonly<Profile>): boolean {
  return profile.unlockedWeapons.includes(weaponId);
}

/** Prix d'un perso verrouillé (son arme comprise si elle l'est aussi), null s'il est débloqué. */
export function characterPrice(character: CharacterDef, profile: Readonly<Profile>): number | null {
  if (isCharacterUnlocked(character, profile)) return null;
  return CHARACTER_PRICE + (isWeaponUnlocked(character.weapon.id, profile) ? 0 : WEAPON_PRICE);
}

/** Prix d'une arme verrouillée, null si elle est débloquée. */
export function weaponPrice(weaponId: string, profile: Readonly<Profile>): number | null {
  return isWeaponUnlocked(weaponId, profile) ? null : WEAPON_PRICE;
}

/** Achète un perso et son arme si elle est verrouillée. Faux (rien ne change) si trop cher. */
export function buyCharacter(profile: Profile, character: CharacterDef): boolean {
  const price = characterPrice(character, profile);
  if (price === null || profile.gold < price) return false;
  profile.gold -= price;
  profile.unlockedCharacters.push(character.id);
  if (!isWeaponUnlocked(character.weapon.id, profile))
    profile.unlockedWeapons.push(character.weapon.id);
  return true;
}

/** Achète une arme. Faux (rien ne change) si elle est déjà débloquée ou trop chère. */
export function buyWeapon(profile: Profile, weaponId: string): boolean {
  const price = weaponPrice(weaponId, profile);
  if (price === null || profile.gold < price || !COMMON_WEAPONS.some((w) => w.id === weaponId))
    return false;
  profile.gold -= price;
  profile.unlockedWeapons.push(weaponId);
  return true;
}

/** Armes que la partie ne propose pas au level up (celles que le profil n'a pas débloquées). */
export function lockedWeaponIds(profile: Readonly<Profile>): ReadonlySet<string> {
  return new Set(COMMON_WEAPONS.map((w) => w.id).filter((id) => !isWeaponUnlocked(id, profile)));
}

/** Ids des persos qui existent (lecture de la sauvegarde) */
export const KNOWN_CHARACTER_IDS: ReadonlySet<string> = new Set(CHARACTERS.map((c) => c.id));
