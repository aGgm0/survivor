// Petits outils pour relire une sauvegarde sans lui faire confiance (elle peut être corrompue,
// venir d'une autre version du jeu ou avoir été modifiée à la main).

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Nombre positif et fini, sinon 0 (une valeur négative ou NaN ne doit pas passer). */
export function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/** Numéro de format écrit dans la sauvegarde ; 1 s'il manque (les premières n'en avaient pas toutes). */
export function versionOf(raw: Readonly<Record<string, unknown>>): number {
  return typeof raw.version === 'number' && Number.isFinite(raw.version) ? raw.version : 1;
}

/** Écrite par une version du jeu plus récente : on ne devine pas son format. */
export function isNewer(raw: Readonly<Record<string, unknown>>, current: number): boolean {
  return versionOf(raw) > current;
}
