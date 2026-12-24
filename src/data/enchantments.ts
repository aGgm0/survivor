// Enchantements (0.4, bloc E ; fiche validée le 2026-12-03, « ok reco » + Écho pour le
// Duplicateur) : un passif au niveau max enchante UNE arme au choix. L'effet dépend du passif
// seul et passe par des stats communes à toutes les armes. Un seul enchantement par arme.

/** Ce que fait un enchantement (un seul effet chacun) */
export type EnchantEffect =
  /** Chaque kill de l'arme soigne `perKill` PV, au plus `maxPerSecond` PV/s */
  | { readonly kind: 'lifesteal'; readonly perKill: number; readonly maxPerSecond: number }
  /** Dégâts ×`damageMult` quand le joueur bouge */
  | { readonly kind: 'momentum'; readonly damageMult: number }
  /** XP ×`xpMult` sur les ennemis que l'arme tue */
  | { readonly kind: 'harvest'; readonly xpMult: number }
  /** `chance` de faire ×`mult` */
  | { readonly kind: 'crit'; readonly chance: number; readonly mult: number }
  /** Délai de l'arme ×`cooldownMult` */
  | { readonly kind: 'frenzy'; readonly cooldownMult: number }
  /** Fige `duration` s, au plus une fois toutes les `cooldown` s par ennemi (ni élites ni boss) */
  | { readonly kind: 'stun'; readonly duration: number; readonly cooldown: number }
  /** Taille de l'arme ×`sizeMult` */
  | { readonly kind: 'giant'; readonly sizeMult: number }
  /** Ralentit de `amount` pendant `duration` s */
  | { readonly kind: 'snare'; readonly amount: number; readonly duration: number }
  /** `chance` qu'un coup frappe une 2e fois, ×`damageMult`, sans recul (jamais en chaîne) */
  | { readonly kind: 'echo'; readonly chance: number; readonly damageMult: number }
  /** Chaque coup retire `amount` aux résistances, jusqu'à `max`, pendant `duration` s */
  | {
      readonly kind: 'armorBreak';
      readonly amount: number;
      readonly max: number;
      readonly duration: number;
    }
  /**
   * `hits` coups de l'arme chargent un bouclier : il bloque le prochain coup reçu d'au moins
   * `minDamage` (un petit coup ne l'use pas), puis `shield` s d'invincibilité ; une fois par
   * `cooldown` s
   */
  | {
      readonly kind: 'guard';
      readonly hits: number;
      readonly minDamage: number;
      readonly shield: number;
      readonly cooldown: number;
    }
  /**
   * Ses kills comptent ×`killMult` pour la jauge de l'ulti, et tous les kills peuvent la faire
   * avancer de `maxKillSeconds` s par seconde (1 sans l'enchantement : déjà atteint en fin de partie)
   */
  | { readonly kind: 'catalyst'; readonly killMult: number; readonly maxKillSeconds: number };

export interface EnchantDef {
  readonly id: string;
  /** Le passif (au niveau max) qui donne cet enchantement */
  readonly passiveId: string;
  readonly name: string;
  /** Stats seulement, séparées par « · » (comme les autres cartes) */
  readonly description: string;
  readonly effect: EnchantEffect;
  /** Effet branché dans le jeu ; absent : la carte existe, l'effet pas encore */
  readonly coded?: true;
}

export const ENCHANTMENTS: readonly EnchantDef[] = [
  {
    id: 'lifesteal',
    passiveId: 'vitality',
    name: 'Vampirisme',
    description: '+0,5 PV par ennemi tué · 3 PV soignés par seconde au maximum',
    effect: { kind: 'lifesteal', perKill: 0.5, maxPerSecond: 3 },
    coded: true,
  },
  {
    id: 'momentum',
    passiveId: 'swiftness',
    name: 'Élan',
    description: 'Dégâts +20 % en mouvement',
    effect: { kind: 'momentum', damageMult: 1.2 },
    coded: true,
  },
  {
    id: 'harvest',
    passiveId: 'attraction',
    name: 'Moisson',
    description: '+15 % d’XP par ennemi tué',
    effect: { kind: 'harvest', xpMult: 1.15 },
    coded: true,
  },
  {
    id: 'crit',
    passiveId: 'power',
    name: 'Critique',
    description: '15 % de chances de coup critique · dégâts du critique ×2,5',
    effect: { kind: 'crit', chance: 0.15, mult: 2.5 },
    coded: true,
  },
  {
    id: 'frenzy',
    passiveId: 'haste',
    name: 'Frénésie',
    description: 'Délai −15 %',
    effect: { kind: 'frenzy', cooldownMult: 0.85 },
    coded: true,
  },
  {
    id: 'stun',
    passiveId: 'impact',
    name: 'Étourdissement',
    description: 'Fige 0,3 s · 1 fois toutes les 2 s par ennemi',
    effect: { kind: 'stun', duration: 0.3, cooldown: 2 },
    coded: true,
  },
  {
    id: 'giant',
    passiveId: 'size',
    name: 'Gigantisme',
    description: 'Taille de l’arme +25 %',
    effect: { kind: 'giant', sizeMult: 1.25 },
    coded: true,
  },
  {
    id: 'snare',
    passiveId: 'velocity',
    name: 'Entrave',
    description: 'Ralentit de 20 % pendant 1 s',
    effect: { kind: 'snare', amount: 0.2, duration: 1 },
    coded: true,
  },
  {
    id: 'echo',
    passiveId: 'duplicator',
    name: 'Écho',
    description: '25 % de chances de frapper 2 fois · 2e coup : 60 % des dégâts',
    effect: { kind: 'echo', chance: 0.25, damageMult: 0.6 },
    coded: true,
  },
  {
    id: 'armorBreak',
    passiveId: 'penetration',
    name: 'Brise-armure',
    description: 'Résistances de l’ennemi −10 par coup · résistances −30 au maximum · dure 3 s',
    effect: { kind: 'armorBreak', amount: 10, max: 30, duration: 3 },
    coded: true,
  },
  {
    id: 'guard',
    passiveId: 'carapace',
    name: 'Garde',
    description:
      'Bloque un gros coup après 20 coups donnés · puis invincible 0,5 s · 1 fois toutes les 10 s',
    effect: { kind: 'guard', hits: 20, minDamage: 10, shield: 0.5, cooldown: 10 },
    coded: true,
  },
  {
    id: 'catalyst',
    passiveId: 'fervor',
    name: 'Catalyse',
    description: 'Ses kills remplissent l’ulti 2 fois plus vite',
    effect: { kind: 'catalyst', killMult: 2, maxKillSeconds: 1.5 },
    coded: true,
  },
];

/** L'enchantement d'un passif (par l'id du passif) */
export const ENCHANT_BY_PASSIVE: ReadonlyMap<string, EnchantDef> = new Map(
  ENCHANTMENTS.map((e) => [e.passiveId, e]),
);
