// Malédictions (0.5.1) : 4 crans choisis avant la partie. Plus dur, mais plus d'or. Les effets se
// cumulent (le cran III garde ceux des crans I et II) ; l'or, lui, est celui du cran choisi.

import type { Profile } from './profile';

/** Effets d'un cran sur la partie (1 = rien ne change). */
export interface CurseEffects {
  /** PV des ennemis, élites comprises, sans les boss (ils ont leur propre cran) */
  readonly hpMult: number;
  readonly bossHpMult: number;
  /** Tous les dégâts reçus par le joueur, boss compris */
  readonly damageMult: number;
  /** Vitesse des ennemis, sauf les boss : leurs attaques annoncées restent esquivables */
  readonly speedMult: number;
  /** Apparitions des vagues et des rushs (ni élites ni boss) : +5 % par cran */
  readonly spawnMult: number;
  /** Or gagné en plus (0,15 = +15 %), ajouté à celui de la Fortune */
  readonly goldPct: number;
}

export interface CurseDef {
  /** Chiffre romain affiché */
  readonly name: string;
  /** Ce que ce cran ajoute aux précédents */
  readonly adds: string;
  readonly condition: string;
  readonly effects: CurseEffects;
}

export const NO_CURSE: CurseEffects = {
  hpMult: 1,
  bossHpMult: 1,
  damageMult: 1,
  speedMult: 1,
  spawnMult: 1,
  goldPct: 0,
};

const I: CurseEffects = { ...NO_CURSE, hpMult: 1.2, spawnMult: 1.05, goldPct: 0.15 };
const II: CurseEffects = { ...I, damageMult: 1.25, spawnMult: 1.1, goldPct: 0.3 };
const III: CurseEffects = { ...II, speedMult: 1.1, spawnMult: 1.15, goldPct: 0.5 };
const IV: CurseEffects = { ...III, bossHpMult: 1.5, spawnMult: 1.2, goldPct: 0.75 };

/** Crans I à IV : le cran n est `CURSES[n - 1]`, 0 = aucune malédiction. */
export const CURSES: readonly CurseDef[] = [
  { name: 'I', adds: 'PV des ennemis +20 %', condition: 'Gagner une partie', effects: I },
  { name: 'II', adds: 'dégâts reçus +25 %', condition: 'Gagner au cran I', effects: II },
  { name: 'III', adds: 'vitesse des ennemis +10 %', condition: 'Gagner au cran II', effects: III },
  { name: 'IV', adds: 'PV des boss +50 %', condition: 'Gagner au cran III', effects: IV },
];

export function curseEffects(level: number): CurseEffects {
  return CURSES[level - 1]?.effects ?? NO_CURSE;
}

/** Plus haut cran jouable : I après une victoire, puis celui au-dessus du meilleur cran gagné. */
export function unlockedCurse(profile: Pick<Readonly<Profile>, 'victories' | 'bestCurse'>): number {
  return profile.victories > 0 ? Math.min(CURSES.length, profile.bestCurse + 1) : 0;
}

/** Malus d'un cran, un texte par effet : ceux de chaque cran, puis le nombre d'ennemis cumulé. */
function curseMaluses(level: number): string[] {
  const spawns = Math.round((curseEffects(level).spawnMult - 1) * 100);
  return [...CURSES.slice(0, level).map((c) => c.adds), `nombre d’ennemis +${spawns} %`];
}

/** Tout ce que change un cran, or compris : « PV des ennemis +20 % · dégâts reçus +25 % · or +30 % ». */
export function curseSummary(level: number): string {
  if (level <= 0) return 'Partie normale';
  return [...curseMaluses(level), `or +${Math.round(curseEffects(level).goldPct * 100)} %`].join(
    ' · ',
  );
}

/** Ce qu'un cran change, une ligne par effet : `good` = à l'avantage du joueur (menu pause). */
export function curseLines(level: number): { readonly text: string; readonly good: boolean }[] {
  if (level <= 0) return [];
  return [
    ...curseMaluses(level).map((text) => ({ text, good: false })),
    { text: `or +${Math.round(curseEffects(level).goldPct * 100)} %`, good: true },
  ];
}
