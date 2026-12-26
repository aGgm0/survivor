// Profil du joueur : statistiques cumulées sur toutes les parties.
// Sa lecture sans confiance, son format versionné et ses copies de secours sont dans src/save/.

import type { RunReport } from '../types/RunReport';
import { STARTER_CHARACTER_ID, STARTER_WEAPON_IDS } from './unlocks';

/** Parties gardées dans l'historique du Profil (les plus récentes) */
export const HISTORY_SIZE = 5;

/** Clé de la variante « sans mutation » dans `WeaponStats.variants` */
export const NO_MUTATION = 'base';

/** Clé de la super mutation d'une mutation dans `WeaponStats.variants` */
export function superKey(mutationId: string): string {
  return `super:${mutationId}`;
}

/** Clé de l'Éveil de cette super mutation dans `WeaponStats.variants` */
export function awakeningKey(mutationId: string): string {
  return `awakening:${mutationId}`;
}

/** Cumul d'une variante d'arme (sans mutation, ou avec une de ses mutations). */
export interface VariantStats {
  runs: number;
  damage: number;
  kills: number;
}

/**
 * Cumul d'un enchantement porté : ce que l'arme a fait pendant qu'elle l'avait (`kills`, ...), et
 * tous ses kills dans ces mêmes parties (`weaponKills`), pour la part « % des kills ».
 */
export interface EnchantStats extends VariantStats {
  weaponKills: number;
}

/** Cumul pour une arme (mutée ou non, comptée sous l'arme de base). */
export interface WeaponStats {
  /** Parties terminées avec cette arme dans l'inventaire */
  runs: number;
  damage: number;
  kills: number;
  /**
   * Détail par variante (`NO_MUTATION` ou id de mutation), pour le Profil. Vide pour les parties
   * jouées avant la 0.3.7 : elles ne comptent que dans les totaux ci-dessus.
   */
  variants: Record<string, VariantStats>;
  /**
   * Par enchantement porté (id) : ce que l'arme a fait une fois enchantée (bloc F de la 0.4).
   * Vide pour les parties d'avant.
   */
  enchantments: Record<string, EnchantStats>;
}

/** Une arme dans l'historique : de quoi afficher son icône, son niveau et sa part des dégâts. */
export interface HistoryWeapon {
  id: string;
  /** Icône : celle de la mutation si l'arme est mutée */
  icon: string;
  short: string;
  level: number;
  /** Part des dégâts de la partie, de 0 à 1 */
  share: number;
  /** id de l'enchantement, null : aucun (ou partie jouée avant les enchantements) */
  enchantment: string | null;
  /** Super mutation prise (duel gagné) */
  superMutation: boolean;
}

/** Résumé d'une partie terminée, pour l'historique du Profil. */
export interface HistoryEntry {
  /** id du perso (data/characters.ts) ; '' si inconnu */
  character: string;
  /** Le perso portait son apparence spéciale */
  skin: boolean;
  victory: boolean;
  endless: boolean;
  /** s survécues */
  time: number;
  kills: number;
  gold: number;
  level: number;
  /** s : build complet, null s'il ne l'a jamais été */
  maxedAt: number | null;
  /** ms depuis 1970 : quand la partie a été enregistrée */
  at: number;
  weapons: HistoryWeapon[];
  passives: { id: string; level: number }[];
}

export interface Profile {
  /** Parties terminées (mort ou victoire). Une partie quittée en cours ne compte pas. */
  runs: number;
  victories: number;
  /** Victoires par perso (id), depuis la 0.5 ; un perso jamais gagnant est absent */
  characterVictories: Record<string, number>;
  /** Plus haut cran de malédiction gagné (0 : aucun), voir data/curses.ts */
  bestCurse: number;
  /** Run de malédiction en cours : crans gagnés d'affilée (0 à 3), voir data/curseRun.ts */
  curseRun: number;
  /** Runs de malédiction finies (cran IV gagné) */
  curseRunsWon: number;
  /** s : plus longue survie (sans fin compris : au-delà du dernier boss, c'est forcément du sans fin) */
  bestTime: number;
  /** s : temps survécu, toutes parties confondues */
  totalTime: number;
  totalKills: number;
  /**
   * Ennemis tués, par id de type : le bestiaire. Un id présent = fiche révélée, même à 0 (révélée
   * par la migration v2 → v3 : l'ennemi a été croisé avant que le jeu ne compte par type).
   */
  enemyKills: Record<string, number>;
  /** Plus haut niveau atteint */
  bestLevel: number;
  /** Par id d'arme de base */
  weapons: Record<string, WeaponStats>;
  /** Or disponible (gagné en partie, dépensé à la boutique) */
  gold: number;
  /** Rangs achetés à la boutique, par id de bonus (voir data/shop.ts) */
  shop: Record<string, number>;
  /** Persos débloqués (achetés, ou le perso de départ), par id ; voir data/unlocks.ts */
  unlockedCharacters: string[];
  /** Armes débloquées : les seules proposées au level up ; voir data/unlocks.ts */
  unlockedWeapons: string[];
  /** Persos qui portent leur apparence spéciale, par id ; voir data/skins.ts */
  wornSkins: string[];
  /** Dernières parties terminées, la plus récente en premier (HISTORY_SIZE au plus) */
  history: HistoryEntry[];
}

export function emptyProfile(): Profile {
  return {
    runs: 0,
    victories: 0,
    characterVictories: {},
    bestCurse: 0,
    curseRun: 0,
    curseRunsWon: 0,
    bestTime: 0,
    totalTime: 0,
    totalKills: 0,
    enemyKills: {},
    bestLevel: 0,
    weapons: {},
    unlockedCharacters: [STARTER_CHARACTER_ID],
    unlockedWeapons: [...STARTER_WEAPON_IDS],
    gold: 0,
    shop: {},
    wornSkins: [],
    history: [],
  };
}

/**
 * Ajoute une partie terminée au profil (modifie et renvoie le même objet). `now` : date de la
 * partie pour l'historique (ms depuis 1970), passée par les tests.
 */
export function recordRun(profile: Profile, report: RunReport, now = Date.now()): Profile {
  profile.runs++;
  if (report.victory) {
    profile.victories++;
    addCharacterVictory(profile.characterVictories, report.character);
    profile.bestCurse = Math.max(profile.bestCurse, report.curse ?? 0);
  }
  profile.bestTime = Math.max(profile.bestTime, report.time);
  profile.totalTime += report.time;
  profile.totalKills += report.kills;
  for (const [id, kills] of Object.entries(report.enemyKills)) {
    profile.enemyKills[id] = (profile.enemyKills[id] ?? 0) + kills;
  }
  profile.gold += report.gold;
  profile.bestLevel = Math.max(profile.bestLevel, report.level);
  for (const w of report.weapons) {
    const stats = (profile.weapons[w.id] ??= {
      runs: 0,
      damage: 0,
      kills: 0,
      variants: {},
      enchantments: {},
    });
    stats.runs++;
    stats.damage += w.damage;
    stats.kills += w.kills;
    // Ce qui a été fait avant la mutation compte « sans mutation », le reste pour la mutation ;
    // une partie compte dans chaque variante où l'arme a servi.
    if (w.mutation) {
      const before = { damage: w.damageBeforeMutation, kills: w.killsBeforeMutation };
      if (before.damage > 0 || before.kills > 0) {
        addVariant(stats.variants, NO_MUTATION, before.damage, before.kills);
      }
      // Super mutation : ce qui suit le duel compte pour elle, plus pour la mutation
      const end = w.superMutation
        ? { damage: w.damageBeforeSuper, kills: w.killsBeforeSuper }
        : { damage: w.damage, kills: w.kills };
      addVariant(stats.variants, w.mutation, end.damage - before.damage, end.kills - before.kills);
      if (w.superMutation) {
        addVariant(
          stats.variants,
          superKey(w.mutation),
          w.damage - end.damage,
          w.kills - end.kills,
        );
      }
      // Éveil : une part de la super mutation, qui garde son total (le tableau du Profil)
      if (w.awakening) {
        addVariant(stats.variants, awakeningKey(w.mutation), w.awakening.damage, w.awakening.kills);
      }
    } else {
      addVariant(stats.variants, NO_MUTATION, w.damage, w.kills);
    }
    if (w.enchantment) {
      const e = (stats.enchantments[w.enchantment] ??= {
        runs: 0,
        damage: 0,
        kills: 0,
        weaponKills: 0,
      });
      e.runs++;
      e.damage += Math.max(0, w.damage - w.damageBeforeEnchant);
      e.kills += Math.max(0, w.kills - w.killsBeforeEnchant);
      e.weaponKills += w.kills;
    }
  }
  profile.history.unshift({
    character: report.character,
    skin: report.skin === true,
    victory: report.victory,
    endless: report.endless,
    time: report.time,
    kills: report.kills,
    gold: report.gold,
    level: report.level,
    maxedAt: report.maxedAt,
    at: now,
    // Les cases de l'historique montrent le build de fin (sans l'arme échangée)
    weapons: report.weapons
      .filter((w) => !w.replaced)
      .map((w) => ({
        id: w.id,
        icon: w.icon,
        short: w.short,
        level: w.level,
        share: w.share,
        enchantment: w.enchantment,
        superMutation: w.superMutation,
      })),
    passives: report.passives.map((p) => ({ id: p.id, level: p.level })),
  });
  profile.history.length = Math.min(profile.history.length, HISTORY_SIZE);
  return profile;
}

/** Compte une victoire pour un perso (rien s'il est inconnu : tests, bot). */
export function addCharacterVictory(into: Record<string, number>, characterId: string): void {
  if (characterId) into[characterId] = (into[characterId] ?? 0) + 1;
}

/** Ajoute une partie à une ligne de détail (variante ou enchantement). */
function addVariant(
  into: Record<string, VariantStats>,
  key: string,
  damage: number,
  kills: number,
): void {
  const variant = (into[key] ??= { runs: 0, damage: 0, kills: 0 });
  variant.runs++;
  variant.damage += Math.max(0, damage);
  variant.kills += Math.max(0, kills);
}

/** L'arme la plus jouée (le plus de parties, puis le plus de dégâts), ou null si aucune. */
export function favoriteWeapon(profile: Readonly<Profile>): string | null {
  let best: string | null = null;
  let bestStats: WeaponStats | null = null;
  for (const [id, stats] of Object.entries(profile.weapons)) {
    const better =
      !bestStats ||
      stats.runs > bestStats.runs ||
      (stats.runs === bestStats.runs && stats.damage > bestStats.damage);
    if (better) {
      best = id;
      bestStats = stats;
    }
  }
  return best;
}
