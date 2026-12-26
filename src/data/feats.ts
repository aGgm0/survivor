// Exploits (0.5, bloc E) : l'or achète de la puissance (Boutique), les exploits débloquent des
// règles de partie. Rien n'est sauvegardé en plus : chaque condition se lit dans les statistiques
// du profil, donc un exploit déjà fait avant cette version compte.

import type { RunReport } from '../types/RunReport';
import { CHARACTERS } from './characters';
import { CURSES } from './curses';
import { isCurseRunUnlocked } from './curseRun';
import { recordRun, superKey, type Profile } from './profile';
import { BANISHES_PER_RUN, BONUS_REROLLS, FOURTH_CARD_CHOICE_COUNT } from './progression';
import { SKIN_NAMES, isSkinUnlocked } from './skins';
import { WEAPON_LIST } from './weapons';

export type RuleId = 'banish' | 'bonusReroll' | 'fourthCard' | 'awakening';

export interface FeatProgress {
  readonly done: number;
  readonly goal: number;
}

/** Ce qu'une partie débloque, pour l'écran de fin : une règle, un cran de malédiction ou une apparence */
export interface Unlock {
  readonly id: RuleId | 'curse' | 'skin';
  readonly name: string;
  /** Ce que ça change en partie */
  readonly description: string;
  /** Apparence débloquée : le perso (son portrait remplace l'icône) */
  readonly character?: string;
}

export interface RuleDef extends Unlock {
  readonly id: RuleId;
  /** Ce qu'il faut faire pour la débloquer */
  readonly condition: string;
  readonly progress: (profile: Readonly<Profile>) => FeatProgress;
}

/** Persos différents avec lesquels il faut gagner pour la 4e carte */
const FOURTH_CARD_CHARACTERS = 3;

/** Duel gagné : le Champion compté comme tué (0.5), ou une super mutation déjà portée (0.4) */
function hasWonDuel(profile: Readonly<Profile>): boolean {
  if ((profile.enemyKills.champion ?? 0) > 0) return true;
  return WEAPON_LIST.some((w) =>
    (w.mutations ?? []).some(
      (m) => (profile.weapons[w.id]?.variants[superKey(m.id)]?.runs ?? 0) > 0,
    ),
  );
}

export const RULES: readonly RuleDef[] = [
  {
    id: 'banish',
    name: 'Bannir',
    description: `${BANISHES_PER_RUN} fois par partie, retire une carte du tirage jusqu’à la fin`,
    condition: 'Tuer la Bête de feu',
    // Un compte de 0 = seulement croisée (sauvegarde d'avant la 0.5) : elle reste à tuer
    progress: (p) => ({ done: Math.min(1, p.enemyKills.fireBeast ?? 0), goal: 1 }),
  },
  {
    id: 'bonusReroll',
    name: 'Relance bonus',
    description: `+${BONUS_REROLLS} relance par partie`,
    condition: 'Gagner un duel',
    progress: (p) => ({ done: hasWonDuel(p) ? 1 : 0, goal: 1 }),
  },
  {
    id: 'fourthCard',
    name: '4e carte',
    description: `${FOURTH_CARD_CHOICE_COUNT} choix au level up au lieu de 3`,
    condition: `Gagner avec ${FOURTH_CARD_CHARACTERS} persos différents`,
    progress: (p) => ({
      done: Math.min(FOURTH_CARD_CHARACTERS, Object.keys(p.characterVictories).length),
      goal: FOURTH_CARD_CHARACTERS,
    }),
  },
  {
    id: 'awakening',
    name: 'Éveil',
    description: 'Une super mutation au niveau max et enchantée gagne une règle en plus',
    // Pas le nom du boss : il reste une surprise
    condition: 'Vaincre ce qui dort sous la crypte',
    progress: (p) => ({ done: Math.min(1, p.enemyKills.demonPrince ?? 0), goal: 1 }),
  },
];

export function isRuleUnlocked(rule: RuleDef, profile: Readonly<Profile>): boolean {
  const { done, goal } = rule.progress(profile);
  return done >= goal;
}

/** Règles débloquées dans ce profil : passées à la partie. */
export function unlockedRules(profile: Readonly<Profile>): ReadonlySet<RuleId> {
  return new Set(RULES.filter((r) => isRuleUnlocked(r, profile)).map((r) => r.id));
}

/**
 * Règles que cette partie débloque, pour les annoncer sur l'écran de fin. Calculé sur une copie du
 * profil : une victoire n'est inscrite qu'en quittant l'écran (le sans fin reste possible).
 */
export function newlyUnlocked(profile: Readonly<Profile>, report: RunReport): Unlock[] {
  const next = recordRun(structuredClone(profile) as Profile, report);
  const before = unlockedRules(profile);
  const after = unlockedRules(next);
  const unlocks: Unlock[] = RULES.filter((r) => after.has(r.id) && !before.has(r.id));
  if (isCurseRunUnlocked(next) && !isCurseRunUnlocked(profile)) {
    unlocks.push({
      id: 'curse',
      name: 'Run de malédiction',
      description: '4 crans d’affilée, de plus en plus durs : au menu, « Jouer »',
    });
  }
  // Cran gagné : annoncé une fois, pas de nouveau après le sans fin
  const curse = report.victory && !report.endless ? (report.curse ?? 0) : 0;
  if (curse > 0) {
    const opened = CURSES[curse];
    unlocks.push(
      opened
        ? { id: 'curse', name: `Cran ${opened.name}`, description: opened.adds }
        : { id: 'curse', name: 'Run gagnée', description: 'Les 4 crans de malédiction d’affilée' },
    );
  }
  const id = report.character;
  if (isSkinUnlocked(next, id) && !isSkinUnlocked(profile, id)) {
    unlocks.push({
      id: 'skin',
      name: SKIN_NAMES[id] ?? 'Apparence',
      description: `Apparence : ${CHARACTERS.find((c) => c.id === id)?.name}, à choisir sur sa carte`,
      character: id,
    });
  }
  return unlocks;
}
