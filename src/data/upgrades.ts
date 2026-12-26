// Upgrades passifs (voir CLAUDE.md § 5.6). Data-driven : ajouter un passif = ajouter une entrée.

/** Stat du joueur modifiée par un passif. */
export type PassiveStat =
  | 'maxHp'
  | 'speedPct'
  | 'pickupPct'
  | 'damagePct'
  | 'cooldownPct'
  | 'knockbackPct'
  | 'sizePct'
  | 'velocityPct'
  | 'extraCount'
  | 'penetration'
  /** Armure et résistance magique du joueur à la fois */
  | 'resist'
  /** Vitesse de recharge de l'ulti */
  | 'ultiPct';

export interface PassiveDef {
  readonly id: string;
  readonly name: string;
  /** 2 lettres affichées dans la case de l'inventaire du HUD (en attendant de vraies icônes) */
  readonly short: string;
  /** Texte affiché sur l'écran de level up (effet d'un niveau) */
  readonly description: string;
  readonly maxLevel: number;
  readonly stat: PassiveStat;
  /**
   * Gain par niveau. Pour les `...Pct`, en fraction de la valeur de base
   * (0.08 = +8 % de la vitesse de départ à chaque niveau).
   */
  readonly amount: number;
  /**
   * Bonus de chaque niveau à partir du niveau 6 (LATE_PASSIVE_LEVEL), s'il est plus petit
   * (Célérité, Hâte : à 64 % de vitesse ou de délai en moins, le jeu casserait). Absent = `amount`.
   */
  readonly lateAmount?: number;
  /** PV/s de régénération en plus à chaque niveau (Vitalité : les PV max seuls ne soignaient pas) */
  readonly regenPerLevel?: number;
  /** Bas de la carte de level up : ce que le passif touche (ex. « Toutes armes ») */
  readonly scope: string;
}

export const PASSIVES: readonly PassiveDef[] = [
  {
    id: 'vitality',
    name: 'Vitalité',
    short: 'Vi',
    description: '+15 PV max · +0,3 PV/s de régénération',
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Toi',
    stat: 'maxHp',
    amount: 15,
    regenPerLevel: 0.3,
  },
  {
    id: 'swiftness',
    name: 'Célérité',
    short: 'Cé',
    description: '+8 % de vitesse',
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Toi',
    stat: 'speedPct',
    amount: 0.08,
    lateAmount: 0.04,
  },
  {
    id: 'attraction',
    name: 'Attraction',
    short: 'At',
    description: '+30 % de rayon d’aimant',
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Ramassage des gemmes, de l’or et de la nourriture',
    stat: 'pickupPct',
    amount: 0.3,
  },
  {
    id: 'power',
    name: 'Puissance',
    short: 'Pu',
    description: '+10 % de dégâts',
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Toutes armes',
    stat: 'damagePct',
    amount: 0.1,
  },
  {
    id: 'haste',
    name: 'Hâte',
    short: 'Hâ',
    description: 'Délai −8 %',
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Toutes armes sauf les orbes',
    stat: 'cooldownPct',
    amount: 0.08,
    lateAmount: 0.04,
  },
  {
    id: 'impact',
    name: 'Impact',
    short: 'Im',
    description: '+8 % de recul',
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Recul de toutes les armes',
    stat: 'knockbackPct',
    // 25 % → 8 % : +125 % au niveau 5 repoussait la horde hors de portée. Recul de base +15 %.
    amount: 0.08,
  },
  {
    id: 'size',
    name: 'Taille',
    short: 'Ta',
    description: '+4 % de taille',
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Projectiles, orbes, aura, explosions, mêlée',
    stat: 'sizePct',
    // 7 % → 4 % : gros nerf (retour de jeu). Sur l'aura, ça se cumule avec l'Aura de givre (×1,4).
    amount: 0.04,
  },
  {
    id: 'velocity',
    name: 'Vélocité',
    short: 'Vé',
    description: '+5 % de vitesse des tirs',
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Projectiles, orbes et Fléau',
    stat: 'velocityPct',
    amount: 0.05, // 10 % → 5 % : gros nerf (retour de jeu)
  },
  {
    id: 'duplicator',
    name: 'Duplicateur',
    short: 'Du',
    description: '+1 projectile',
    // Le plus fort des passifs : seulement 3 niveaux (Tempête : 9 + 3 = 12 orbes, le maximum).
    maxLevel: 4, // 3 → 4 (2026-12-02)
    scope: 'Toutes les armes sauf l’Épée et l’Aura',
    stat: 'extraCount',
    amount: 1,
  },
  {
    id: 'penetration',
    name: 'Pénétration',
    short: 'Pé',
    description: '+5 de pénétration',
    // 0.3 : +10 → +5 par niveau (retour : « sinon broken »). +25 au niveau 5 : le boss (30) passe
    // de −23 % à −5 %, le tank (50) de −33 % à −20 %. Une pénétration plus forte que la
    // résistance ne fait pas plus de dégâts (voir resistReduction).
    maxLevel: 8, // 5 → 8 (2026-12-02)
    scope: 'Armure et résistance magique des ennemis',
    stat: 'penetration',
    amount: 5,
  },
  // 0.6 (fiche validée le 2026-12-24)
  {
    id: 'carapace',
    name: 'Carapace',
    short: 'Ca',
    description: '+6 d’armure · +6 de résistance magique',
    // +48 au niveau 8 : 32 % de dégâts en moins, 39 % avec toute la Boutique
    maxLevel: 8,
    scope: 'Coups reçus',
    stat: 'resist',
    amount: 6,
  },
  {
    id: 'fervor',
    name: 'Ferveur',
    short: 'Fe',
    description: 'Ulti rechargé 5 % plus vite',
    maxLevel: 8,
    scope: 'Recharge de l’ulti',
    stat: 'ultiPct',
    amount: 0.05,
  },
];

/**
 * Part du bonus de Taille appliquée à la distance des orbes : 0,3 → au niveau 5 (+20 % de taille),
 * l'orbite s'éloigne de +6 % (105 → ~111 px). Demandé : "légèrement, mais un peu quand même".
 */
export const SIZE_ORBIT_SHARE = 0.3;

/**
 * Choix de secours quand tout est au maximum : un level up n'est jamais vide. 2026-11-21 :
 * +30 PV → au choix +15 PV ou +10 or (les soins de fin de partie étaient trop nombreux).
 */
export const HEAL_UPGRADE = {
  name: 'Soin',
  description: '+15 PV',
  amount: 15,
} as const;

export const GOLD_UPGRADE = {
  name: 'Bourse',
  description: '+10 or',
  amount: 10,
} as const;

/** Niveau de passif à partir duquel `lateAmount` remplace `amount` */
export const LATE_PASSIVE_LEVEL = 6;

/** Bonus du niveau `level` (1 = premier) d'un passif. */
export function passiveAmountAt(passive: PassiveDef, level: number): number {
  return level >= LATE_PASSIVE_LEVEL ? (passive.lateAmount ?? passive.amount) : passive.amount;
}

/** Texte de la carte du niveau `level` : le chiffre suit `lateAmount` (Célérité, Hâte : 8 % puis 4 %). */
export function passiveDescriptionAt(passive: PassiveDef, level: number): string {
  const amount = passiveAmountAt(passive, level);
  if (amount === passive.amount) return passive.description;
  const percent = (n: number) => `${Math.round(n * 100)} %`;
  return passive.description.replace(percent(passive.amount), percent(amount));
}

/** Bonus total d'un passif après `level` niveaux. */
export function passiveAmountTotal(passive: PassiveDef, level: number): number {
  let total = 0;
  for (let i = 1; i <= level; i++) total += passiveAmountAt(passive, i);
  return total;
}
