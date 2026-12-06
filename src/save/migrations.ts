// Conversions d'une version du format de sauvegarde à la suivante.
//
// Une sauvegarde d'une ancienne version passe par chaque étape, dans l'ordre (v1 → v2 → v3...),
// AVANT d'être relue sans confiance par son lecteur (parseProfile). Chaque étape ne fait que
// changer la forme : la validation champ par champ reste le travail du lecteur.

/** Passe une sauvegarde (déjà un objet) de la version n à n + 1. */
export type Migration = (raw: Readonly<Record<string, unknown>>) => Record<string, unknown>;

/**
 * Étapes du profil : `PROFILE_MIGRATIONS[n]` passe de la version n à n + 1.
 * Vide : la v1 est encore le format actuel (la v2 viendra avec le premier champ qui change de
 * sens, voir PROFILE_VERSION).
 */
export const PROFILE_MIGRATIONS: Readonly<Record<number, Migration>> = {};

/**
 * Amène `raw` (écrite en version `from`) jusqu'à la version `to`, ou null s'il manque une étape
 * (on ne devine pas). Ne modifie jamais `raw`. Le résultat porte le nouveau numéro de version.
 */
export function migrate(
  raw: Readonly<Record<string, unknown>>,
  from: number,
  to: number,
  migrations: Readonly<Record<number, Migration>>,
): Record<string, unknown> | null {
  let current: Record<string, unknown> = { ...raw };
  for (let v = from; v < to; v++) {
    const step = migrations[v];
    if (!step) return null;
    current = { ...step(current), version: v + 1 };
  }
  return current;
}
