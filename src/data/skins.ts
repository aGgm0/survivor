// Apparences des persos (0.5.1) : une par perso, seulement visuelle (mêmes stats, même hitbox).
// Gagner une partie avec un perso débloque la sienne : la condition se lit dans les victoires par
// perso du profil, donc les victoires passées comptent. Dessins : tools/sprites/skins.mjs.

import type { Profile } from './profile';

/** Nom de l'apparence de chaque perso, dans l'ordre des rangées de skins.png */
export const SKIN_NAMES: Readonly<Record<string, string>> = {
  arcanist: 'Archimage',
  pyromancer: 'Phénix',
  runist: 'Archonte',
  bladeMage: 'Chevalier noir',
  archer: 'Ombre des bois',
  berserker: 'Jarl',
  trapper: 'Reine des ronces',
  stormcaller: 'Dragon d’orage',
};

export function isSkinUnlocked(
  profile: Pick<Readonly<Profile>, 'characterVictories'>,
  characterId: string,
): boolean {
  return characterId in SKIN_NAMES && (profile.characterVictories[characterId] ?? 0) > 0;
}

/**
 * Apparences portées : lues et changées dans le profil. Avec `unlockAll` (lien de dev ?tout), elles
 * sont toutes disponibles et le choix reste en mémoire : le profil n'est jamais modifié.
 */
export class Wardrobe {
  private readonly trial = new Set<string>();

  constructor(
    private readonly profile: Profile,
    private readonly unlockAll = false,
  ) {}

  isUnlocked(characterId: string): boolean {
    return this.unlockAll ? characterId in SKIN_NAMES : isSkinUnlocked(this.profile, characterId);
  }

  isWorn(characterId: string): boolean {
    if (!this.isUnlocked(characterId)) return false;
    return this.unlockAll
      ? this.trial.has(characterId)
      : this.profile.wornSkins.includes(characterId);
  }

  /** Met ou enlève l'apparence. Vrai si le profil a changé (à sauvegarder). */
  toggle(characterId: string): boolean {
    if (!this.isUnlocked(characterId)) return false;
    const worn = this.isWorn(characterId);
    if (this.unlockAll) {
      if (worn) this.trial.delete(characterId);
      else this.trial.add(characterId);
      return false;
    }
    this.profile.wornSkins = worn
      ? this.profile.wornSkins.filter((id) => id !== characterId)
      : [...this.profile.wornSkins, characterId];
    return true;
  }
}
