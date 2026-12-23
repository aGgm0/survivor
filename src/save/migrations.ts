// Conversions d'une version du format de sauvegarde à la suivante.
//
// Une sauvegarde d'une ancienne version passe par chaque étape, dans l'ordre (v1 → v2 → v3...),
// AVANT d'être relue sans confiance par son lecteur (parseProfile). Chaque étape ne fait que
// changer la forme : la validation champ par champ reste le travail du lecteur.

import { count, isRecord } from './read';

/** Passe une sauvegarde (déjà un objet) de la version n à n + 1. */
export type Migration = (raw: Readonly<Record<string, unknown>>) => Record<string, unknown>;

/*
 * v1 → v2 (0.5, 2026-12-10) : les défis des persos sont remplacés par des achats à l'or. Personne
 * ne perd rien : un perso dont le défi était réussi reste débloqué, avec son arme ; une arme déjà
 * jouée reste débloquée. Les règles des défis sont recopiées ici telles qu'elles étaient en 0.4 :
 * une migration ne doit pas dépendre des données actuelles du jeu, qui changeront encore.
 */
const V1_STARTER_WEAPONS = ['arcaneBolt', 'burningAura', 'runicOrbs', 'sword'];
const V1_CHARACTER_WEAPONS: Readonly<Record<string, string>> = {
  arcanist: 'arcaneBolt',
  pyromancer: 'burningAura',
  runist: 'runicOrbs',
  bladeMage: 'sword',
  archer: 'bow',
  berserker: 'throwingAxe',
  trapper: 'caltrops',
  stormcaller: 'chainLightning',
};
/** Défis à kills cumulés : arme et nombre de kills */
const V1_KILL_CHALLENGES: Readonly<Record<string, readonly [string, number]>> = {
  pyromancer: ['burningAura', 5000],
  bladeMage: ['sword', 3000],
  archer: ['bow', 3000],
  trapper: ['caltrops', 4000],
  stormcaller: ['chainLightning', 5000],
};
/** Défis « boss tué avec telle arme » : id gardé dans `challenges` */
const V1_BOSS_CHALLENGES: Readonly<Record<string, string>> = {
  runist: 'runistBoss',
  berserker: 'berserkerBoss',
};

const toV2: Migration = (raw) => {
  const { challenges, ...rest } = raw;
  const done = Array.isArray(challenges) ? challenges : [];
  const weapons = isRecord(raw.weapons) ? raw.weapons : {};
  const statOf = (id: string, key: 'kills' | 'runs'): number => {
    const w = weapons[id];
    return isRecord(w) ? count(w[key]) : 0;
  };
  const characters = ['arcanist'];
  for (const [id, [weapon, kills]] of Object.entries(V1_KILL_CHALLENGES)) {
    if (statOf(weapon, 'kills') >= kills) characters.push(id);
  }
  for (const [id, challenge] of Object.entries(V1_BOSS_CHALLENGES)) {
    if (done.includes(challenge)) characters.push(id);
  }
  const unlockedWeapons = new Set(V1_STARTER_WEAPONS);
  for (const id of Object.keys(weapons)) if (statOf(id, 'runs') > 0) unlockedWeapons.add(id);
  for (const id of characters) {
    const weapon = V1_CHARACTER_WEAPONS[id];
    if (weapon) unlockedWeapons.add(weapon);
  }
  return { ...rest, unlockedCharacters: characters, unlockedWeapons: [...unlockedWeapons] };
};

/*
 * v2 → v3 (0.5, 2026-12-23) : le bestiaire. Les kills n'étaient pas comptés par type : un ennemi
 * arrivé avant le meilleur temps du joueur est révélé, avec un compte de 0. Heures d'arrivée (s)
 * recopiées telles qu'elles étaient ce jour-là. Pas le Champion : le duel est facultatif.
 */
const V2_ARRIVALS: Readonly<Record<string, number>> = {
  basic: 0,
  fast: 0,
  swarm: 120,
  fastElite: 180,
  tank: 240,
  shaman: 240,
  boss: 300,
  basicElite: 420,
  splitter: 450,
  splitterChild: 450,
  kamikaze: 480,
  armored: 600,
  charger: 600,
  shamanElite: 660,
  fireBeast: 750,
  chargerElite: 840,
  kamikazeElite: 1020,
  splitterElite: 1110,
  eyeBoss: 1200,
};

const toV3: Migration = (raw) => {
  const best = count(raw.bestTime);
  const enemyKills: Record<string, number> = {};
  for (const [id, time] of Object.entries(V2_ARRIVALS)) if (best > time) enemyKills[id] = 0;
  return { ...raw, enemyKills };
};

/** Étapes du profil : `PROFILE_MIGRATIONS[n]` passe de la version n à n + 1. */
export const PROFILE_MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: toV2,
  2: toV3,
};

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
