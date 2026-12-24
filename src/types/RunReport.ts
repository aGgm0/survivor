// Bilan d'une partie : lu par l'écran de fin, le profil et les défis des persos.
// Calculé par systems/runReport.ts.

/** Une ligne du damage meter. */
export interface WeaponReport {
  /** id de l'arme de base (même mutée) : sert aux statistiques du profil */
  readonly id: string;
  readonly name: string;
  /** Icône à afficher : celle de la mutation si l'arme est mutée (comme dans le HUD) */
  readonly icon: string;
  /** id de la mutation de l'arme, null si elle n'est pas mutée (détail du Profil) */
  readonly mutation: string | null;
  /** id de l'enchantement de l'arme, null : aucun (historique du Profil) */
  readonly enchantment: string | null;
  /** Vrai si l'arme a pris sa super mutation (récompense du duel) */
  readonly superMutation: boolean;
  /** Part de `damage` et `kills` faite avant la mutation (0 sans mutation) */
  readonly damageBeforeMutation: number;
  readonly killsBeforeMutation: number;
  /** Même chose avant la super mutation et avant l'enchantement (0 sans eux) */
  readonly damageBeforeSuper: number;
  readonly killsBeforeSuper: number;
  readonly damageBeforeEnchant: number;
  readonly killsBeforeEnchant: number;
  /** Ce qu'elle a fait une fois éveillée ; absent : pas d'Éveil */
  readonly awakening?: { readonly damage: number; readonly kills: number };
  /** Vrai si elle a été échangée contre une arme rare en cours de partie */
  readonly replaced?: boolean;
  /** 2 lettres affichées à la place de l'icône si elle manque (pack Raven absent) */
  readonly short: string;
  readonly color: string;
  readonly level: number;
  /** Dégâts utiles infligés, arrondis */
  readonly damage: number;
  readonly kills: number;
  /** Part des dégâts totaux, de 0 à 1 */
  readonly share: number;
}

/** Ligne « Ulti » du damage meter (tous les lancements de la partie) */
export interface UltiReport {
  readonly name: string;
  readonly icon: string;
  readonly damage: number;
  readonly kills: number;
  /** Part des dégâts totaux (armes et ulti), de 0 à 1 */
  readonly share: number;
}

/** Un passif du build en fin de partie. */
export interface PassiveReport {
  readonly id: string;
  readonly level: number;
}

/** Bilan affiché sur l'écran de fin (victoire ou défaite). */
export interface RunReport {
  /** id du perso joué (data/characters.ts) ; '' si inconnu (tests, bot) */
  readonly character: string;
  /** Le perso portait son apparence spéciale (historique) ; absent : non */
  readonly skin?: boolean;
  /** Cran de malédiction, 1 à 4 (absent ou 0 : aucune) */
  readonly curse?: number;
  readonly victory: boolean;
  /** Vrai si le joueur a continué en mode sans fin après la victoire */
  readonly endless: boolean;
  /** s survécues */
  readonly time: number;
  readonly kills: number;
  /** Kills par type d'ennemi (id de data/enemies.ts) : bestiaire */
  readonly enemyKills: Readonly<Record<string, number>>;
  /** Or gagné pendant la partie */
  readonly gold: number;
  readonly level: number;
  /** s : moment où le build était complet (tout au max), null s'il ne l'a jamais été */
  readonly maxedAt: number | null;
  /** Armes triées de la plus efficace à la moins efficace */
  readonly weapons: readonly WeaponReport[];
  /** Dégâts des ultis (absent ou null : aucun) */
  readonly ulti?: UltiReport | null;
  /** Passifs du build (niveau > 0), dans l'ordre de data/upgrades.ts */
  readonly passives: readonly PassiveReport[];
}
