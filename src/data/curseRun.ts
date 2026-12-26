// Run de malédiction (0.6.3) : les 4 crans d'affilée, à part des parties normales. Une victoire
// ouvre le cran suivant, une mort (ou une partie quittée) ramène au cran I.
//
// La mise : dès qu'une partie commence, la run est remise à zéro dans la sauvegarde ; la victoire
// la rend, un cran plus loin. Fermer l'onglet en pleine partie ne permet donc pas d'éviter la perte.
import { CURSES } from './curses';
import type { Profile } from './profile';

/** Ce que la run lit et écrit dans le profil */
export type CurseRunState = Pick<Profile, 'curseRun' | 'curseRunsWon'>;

/** Il faut avoir gagné une partie normale pour y accéder. */
export function isCurseRunUnlocked(profile: Pick<Readonly<Profile>, 'victories'>): boolean {
  return profile.victories > 0;
}

/** Cran de la prochaine partie de la run (1 à 4) */
export function nextCurse(state: Readonly<CurseRunState>): number {
  return Math.min(CURSES.length, state.curseRun + 1);
}

/** Une partie de la run commence : renvoie son cran, et met la run en jeu. */
export function stakeCurseRun(state: CurseRunState): number {
  const level = nextCurse(state);
  state.curseRun = 0;
  return level;
}

/** Partie gagnée au cran `level` : le suivant s'ouvre ; au dernier, la run est finie. */
export function winCurseRun(state: CurseRunState, level: number): void {
  const finished = level >= CURSES.length;
  state.curseRun = finished ? 0 : level;
  if (finished) state.curseRunsWon++;
}

/** Partie de test (menu F2) : elle ne compte pas, la mise est rendue. */
export function refundCurseRun(state: CurseRunState, level: number): void {
  state.curseRun = level - 1;
}
