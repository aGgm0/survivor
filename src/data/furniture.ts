// Mobilier cassable, or et nourriture (voir CLAUDE.md § 5.9).

export const FURNITURE = {
  /** s entre deux apparitions de mobilier */
  spawnInterval: 15,
  /** Mobilier présent en même temps, au maximum */
  maxActive: 8,
  /** Chances qu'un meuble cassé lâche de l'or (sinon de la nourriture). 0,85 → 0,7 : on manquait de soins */
  goldChance: 0.7,
  /** Pièces lâchées : entre min et max... */
  goldMin: 1,
  goldMax: 2, // 3 → 2 : or −50 % (2026-11-21, 622 or à 14:00)
  /** ...+1 toutes les `goldBonusEvery` secondes de partie (un peu plus en fin de partie) */
  goldBonusEvery: 300,
  /** PV rendus par la nourriture */
  foodHeal: 20,
  /** Or donné directement à la mort d'un boss */
  bossGold: 12, // 25 → 12 : or −50 %
  /** Un élite tué lâche toujours de la nourriture (récompense après un combat dur) */
  eliteFood: true,
} as const;

/** Objets rares des caisses (0.4, fiche validée le 2026-12-02). */
export type RareKind = 'hourglass' | 'purse' | 'bomb' | 'magnet';
export const RARE_KINDS: readonly RareKind[] = ['hourglass', 'purse', 'bomb', 'magnet'];

export const RARE_DROPS = {
  /** Chances qu'une caisse lâche un objet rare à la place de l'or ou de la nourriture */
  chance: 0.05,
  /** s de partie avant le premier : pas de bombe sur la horde de la 1re minute */
  from: 60,
  /** Poids de chaque objet dans le tirage */
  weights: { hourglass: 1, purse: 1, bomb: 1, magnet: 1 } as Readonly<Record<RareKind, number>>,
  /** Sablier : s pendant lesquelles les ennemis sont figés ; boss et élites moins longtemps */
  timeStop: 6,
  timeStopBig: 2,
  /** Bourse : or d'un coup */
  purseGold: 20,
  /** Bombe : part des PV max retirée aux élites (les ordinaires meurent, les boss rien) */
  bombEliteDamage: 0.25,
} as const;

/** Objets au sol (pièces, nourriture) : apparence et aimant. */
export const PICKUPS = {
  poolSize: 200,
  goldColor: '#ffd54f',
  /** px : écart entre les objets lâchés par un même ennemi (gemme, pièce, nourriture) */
  dropSpread: 14,
  goldRadius: 6,
  foodColor: '#ff6f61',
  foodRadius: 8,
  /** Objets rares : rayon du rond de secours et scintillement autour */
  rareRadius: 9,
  rareColor: '#b388ff',
} as const;
