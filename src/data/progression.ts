// Niveaux et level up (voir CLAUDE.md § 5.6).

/**
 * Courbe d'XP : `base + niveau × perLevel`, plus un terme qui grandit au carré après `steepFrom`.
 * Historique : × 10 → × 7 ("l'XP monte trop lentement" au début), puis terme au carré
 * (build complet atteint avant le boss de 9:00, surtout avec 4 passifs max) : 0,6, puis 0,75
 * (build complet à 08:44 et XP en plus des vagues bonus), puis 0,6 (partie de 20 min).
 */
export const XP_CURVE = {
  base: 5,
  perLevel: 7,
  /** Les niveaux jusqu'à celui-ci gardent l'ancienne courbe : le début de partie ne change pas */
  steepFrom: 10,
  /**
   * XP en plus par (niveau − steepFrom)². 0,75 → 0,6 (2026-12-02, partie de 20 min, ≈ 78 niveaux
   * pour finir son build) : build complet estimé vers 18:00 (bot invincible calé sur une partie
   * réelle : niveau 42 à 10:00)
   */
  steepFactor: 0.6,
} as const;

/** XP nécessaire pour passer du niveau `level` au suivant (entier). */
export function xpToNext(level: number): number {
  const over = Math.max(0, level - XP_CURVE.steepFrom);
  return Math.round(XP_CURVE.base + level * XP_CURVE.perLevel + XP_CURVE.steepFactor * over * over);
}

/**
 * Quand tout est au maximum (armes, mutations, passifs), il faut ×10 d'XP par niveau (×4
 * avant le 2026-11-21 : niveau 59 en sans fin, soins à répétition). Ces level up ne donnent
 * plus qu'un petit soin ou un peu d'or.
 */
export const MAXED_XP_MULT = 10;

/** Relances des cartes de level up par partie (la boutique pourra en ajouter) */
export const REROLLS_PER_RUN = 2;

/** Nombre de choix proposés à chaque level up */
export const UPGRADE_CHOICE_COUNT = 3;

// Règles débloquées par des exploits (0.5, data/feats.ts)
/** Bannir : cartes retirées du tirage par partie */
export const BANISHES_PER_RUN = 2;
/** Relance bonus */
export const BONUS_REROLLS = 1;
/** 4e carte : choix à chaque level up */
export const FOURTH_CARD_CHOICE_COUNT = 4;

/**
 * Tant que le joueur a moins d'armes que ça, au moins un des choix est une nouvelle arme
 * (s'il en reste à débloquer). Sinon on peut enchaîner les passifs et rester coincé avec une
 * seule arme, trop faible face à la horde.
 */
export const NEW_WEAPON_GUARANTEE_BELOW = 3;

/**
 * Début de partie : une carte de passif sort `weight` fois moins souvent qu'une carte d'arme,
 * pour les level up qui mènent à un niveau inférieur à `untilLevel`. Retour de jeu : un passif
 * niveau 1 (+10 % de dégâts...) pèse très peu face à une nouvelle arme. Ça ne change rien
 * à la fin de partie, contrairement à un buff des passifs.
 */
export const EARLY_PASSIVES = { weight: 0.5, untilLevel: 10 } as const;

/**
 * Emplacements : armes et passifs maximum en même temps. Une fois pleins, seuls ceux déjà
 * possédés peuvent encore monter de niveau : il faut choisir son build.
 */
export const MAX_WEAPONS = 5;
export const MAX_PASSIVES = 5;
