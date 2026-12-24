// Armes rares (0.6, fiche validée le 2026-12-24) : lâchées par les boss, jamais au level up, ni à
// la Boutique, ni en arme de départ.
import { WEAPON_LIST, type WeaponDef } from './weapons';

export const RARE_WEAPON = {
  /** Chances par boss tué (Champion compris) ; une seule arme rare proposée par partie */
  bossChance: 0.1,
  /** Niveau auquel elle arrive : prête à muter (au niveau 1 à 9:00, personne ne l'échangerait) */
  level: 5,
} as const;

export const RARE_WEAPONS: readonly WeaponDef[] = WEAPON_LIST.filter((w) => w.rare === true);
