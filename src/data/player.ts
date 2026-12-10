// Stats de base du joueur (voir CLAUDE.md § 5.2). Chaque perso peut avoir les siennes
// (`CharacterDef.stats`, data/characters.ts) : les passifs et la Boutique en ajoutent un pourcentage.

/** Ce qu'un perso peut changer à la base du joueur. */
export interface PlayerBaseStats {
  readonly maxHp: number;
  /** px/s */
  readonly speed: number;
  /** px, rayon dans lequel les gemmes d'XP sont attirées */
  readonly pickupRadius: number;
  /** PV rendus par seconde (régénération de base : 0.1 = 6 PV par minute) */
  readonly regen: number;
  /**
   * Résistances aux coups physiques (contact, charges...) et magiques (sorts, feu, explosions),
   * comme celles des ennemis : réduction = A / (A + 100) (data/combat.ts). Remplacent l'armure
   * plate (0.5) ; à 0 / 0 pour tous les persos tant que le bloc B ne les a pas fixées.
   */
  readonly physicalResist: number;
  readonly magicalResist: number;
}

export const PLAYER_BASE = {
  maxHp: 100,
  speed: 200,
  pickupRadius: 60,
  regen: 0.1,
  physicalResist: 0,
  magicalResist: 0,
  /** px, taille du joueur (affichage et hitbox) : la même pour tous les persos */
  radius: 16,
} as const satisfies PlayerBaseStats & { radius: number };
