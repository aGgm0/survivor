import type { ResistType } from './combat';
import type { WeaponFamily } from './weapons';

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
   * plate (0.5) ; fixées par perso dans data/characters.ts.
   */
  readonly physicalResist: number;
  readonly magicalResist: number;
  /** Bonus du perso sur ses armes (0.5). Absent : aucun */
  readonly bonus?: CharacterBonus;
}

/**
 * Bonus d'un perso (0.5, bloc B) : un bonus de type (dégâts ou pénétration des armes physiques ou
 * magiques) et un bonus de famille (data/weapons.ts : `family`). Chaque champ absent = 0.
 * Les pourcentages s'ajoutent à ceux des passifs de même nature (Taille, Vélocité, Hâte...).
 */
export interface CharacterBonus {
  /** Dégâts des armes de ce type : 0.1 = +10 % */
  readonly typeDamage?: Readonly<Partial<Record<ResistType, number>>>;
  /** Pénétration des armes de ce type */
  readonly typePenetration?: Readonly<Partial<Record<ResistType, number>>>;
  readonly family?: FamilyBonus;
}

/** Bonus sur une famille d'armes : rien sur les autres. */
export interface FamilyBonus {
  readonly family: WeaponFamily;
  /** Dégâts : 0.1 = +10 % */
  readonly damage?: number;
  /** Vitesse des projectiles et des haches, rotation des orbes (comme la Vélocité) */
  readonly speed?: number;
  /** Taille : rayon de l'Aura, zones, portée de l'Épée (comme la Taille) */
  readonly size?: number;
  /** Délai entre deux tirs (comme la Hâte) : 0.1 = −10 % */
  readonly cooldown?: number;
  /** Recul : 0.25 = +25 % */
  readonly knockback?: number;
  /** Sauts de chaîne en plus */
  readonly jumps?: number;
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
