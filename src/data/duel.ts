// Donjon du duel (0.4, bloc C, fiche validée le 2026-12-01) : voir CLAUDE.md § 9.

/**
 * Portail : ouvert `open` s (temps de partie) à `distance` px devant le joueur ; on entre en le
 * touchant (son rayon + celui du joueur). Un seul par partie.
 */
export const DUEL_PORTAL = {
  distance: 300,
  radius: 46,
  open: 60,
} as const;

/**
 * Arène : cercle de `radius` px, centré très loin du reste du monde (`x`, `y`) pour que rien de la
 * partie ne s'y trouve ; son bord est un mur. Le joueur arrive à `playerStart` du centre (en bas).
 */
export const DUEL_ARENA = {
  x: 1_000_000,
  y: 0,
  radius: 500,
  playerStart: { x: 0, y: 250 },
  /** s avant la première attaque du Champion (sa pluie de lames a son propre délai) */
  firstAttack: 2,
} as const;

/**
 * Récompense du duel gagné, PROVISOIRE (option A, 2026-12-01) : une arme mutée au choix gagne
 * ×`damageMult` dégâts, en attendant les vraies super mutations (0.4, bloc E).
 */
export const DUEL_REWARD = {
  damageMult: 2,
} as const;

/** Ennemis de l'arène en même temps au plus (le Champion, et de la marge) */
export const ARENA_POOL_SIZE = 16;
