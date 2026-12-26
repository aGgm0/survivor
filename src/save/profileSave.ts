// Lecture et écriture du profil (data/profile.ts) : format versionné, relu sans confiance.

import { CHARACTERS } from '../data/characters';
import { CURSES } from '../data/curses';
import { ENCHANTMENTS } from '../data/enchantments';
import {
  HISTORY_SIZE,
  NO_MUTATION,
  addCharacterVictory,
  emptyProfile,
  superKey,
  awakeningKey,
  type EnchantStats,
  type HistoryEntry,
  type HistoryWeapon,
  type Profile,
  type VariantStats,
} from '../data/profile';
import { ENEMY_BY_ID } from '../data/enemies';
import { SHOP_ITEMS } from '../data/shop';
import { SKIN_NAMES } from '../data/skins';
import { PASSIVES } from '../data/upgrades';
import { KNOWN_CHARACTER_IDS } from '../data/unlocks';
import { GAME_VERSION } from '../data/version';
import { WEAPON_LIST } from '../data/weapons';
import { PROFILE_MIGRATIONS, migrate, type Migration } from './migrations';
import { count, isNewer, isRecord, versionOf } from './read';

/** Clé de sauvegarde. Le préfixe évite les collisions avec d'autres jeux sur le même domaine. */
export const PROFILE_KEY = 'survivor.profile';
/**
 * Version du format. À augmenter quand un champ change de sens, avec sa conversion dans
 * `PROFILE_MIGRATIONS` (save/migrations.ts) : une ancienne sauvegarde doit toujours se relire.
 * Un champ seulement ajouté n'a pas besoin de nouvelle version (absent = vide).
 * v2 (0.5) : déblocages à l'or (`unlockedCharacters`, `unlockedWeapons`) à la place des défis.
 * v3 (0.5) : `enemyKills` (bestiaire), rempli d'après le meilleur temps pour les anciennes parties.
 */
export const PROFILE_VERSION = 3;

const KNOWN_WEAPON_IDS = new Set(WEAPON_LIST.map((w) => w.id));
const ENCHANT_IDS = new Set(ENCHANTMENTS.map((e) => e.id));
/** Icônes possibles d'une arme de l'historique : l'arme ou une de ses mutations */
const KNOWN_ICON_IDS = new Set(
  WEAPON_LIST.flatMap((w) => [w.id, ...(w.mutations ?? []).map((m) => m.id)]),
);
const KNOWN_PASSIVE_IDS = new Set(PASSIVES.map((p) => p.id));

/** ids des mutations d'une arme */
function mutationIds(weaponId: string): string[] {
  return (WEAPON_LIST.find((w) => w.id === weaponId)?.mutations ?? []).map((m) => m.id);
}

/**
 * Une partie de l'historique relue sans confiance : null si elle est abîmée ; une arme ou un
 * passif inconnu (retiré du jeu) est simplement enlevé.
 */
function parseHistoryEntry(raw: unknown): HistoryEntry | null {
  if (!isRecord(raw) || typeof raw.victory !== 'boolean') return null;
  const weapons: HistoryWeapon[] = [];
  if (Array.isArray(raw.weapons)) {
    for (const w of raw.weapons) {
      if (!isRecord(w) || typeof w.id !== 'string' || !KNOWN_WEAPON_IDS.has(w.id)) continue;
      const icon = typeof w.icon === 'string' && KNOWN_ICON_IDS.has(w.icon) ? w.icon : w.id;
      weapons.push({
        id: w.id,
        icon,
        short: typeof w.short === 'string' ? w.short.slice(0, 3) : '',
        level: Math.floor(count(w.level)),
        share: Math.min(1, count(w.share)),
        // Absents dans une partie enregistrée avant le bloc F : ni enchantement, ni super mutation
        enchantment:
          typeof w.enchantment === 'string' && ENCHANT_IDS.has(w.enchantment)
            ? w.enchantment
            : null,
        superMutation: w.superMutation === true,
      });
    }
  }
  const passives: { id: string; level: number }[] = [];
  if (Array.isArray(raw.passives)) {
    for (const p of raw.passives) {
      if (!isRecord(p) || typeof p.id !== 'string' || !KNOWN_PASSIVE_IDS.has(p.id)) continue;
      passives.push({ id: p.id, level: Math.floor(count(p.level)) });
    }
  }
  return {
    character: typeof raw.character === 'string' ? raw.character : '',
    skin: raw.skin === true, // absent avant la 0.5.1
    victory: raw.victory,
    endless: raw.endless === true,
    time: count(raw.time),
    kills: count(raw.kills),
    gold: count(raw.gold),
    level: Math.floor(count(raw.level)),
    maxedAt: typeof raw.maxedAt === 'number' && raw.maxedAt >= 0 ? raw.maxedAt : null,
    at: count(raw.at),
    weapons,
    passives,
  };
}

/**
 * Relit une sauvegarde sans lui faire confiance : tout champ invalide repart de 0. Une sauvegarde
 * d'une ancienne version passe d'abord par ses migrations (`migrations` : pour les tests).
 */
export function parseProfile(
  input: unknown,
  migrations: Readonly<Record<number, Migration>> = PROFILE_MIGRATIONS,
): Profile {
  const profile = emptyProfile();
  if (!isRecord(input)) return profile;
  if (isNewer(input, PROFILE_VERSION)) return profile;
  const raw = migrate(input, versionOf(input), PROFILE_VERSION, migrations);
  if (!raw) return profile;
  profile.runs = count(raw.runs);
  profile.victories = count(raw.victories);
  profile.bestTime = count(raw.bestTime);
  profile.totalTime = count(raw.totalTime);
  profile.totalKills = count(raw.totalKills);
  profile.bestLevel = count(raw.bestLevel);
  profile.gold = count(raw.gold);
  // Absent avant la 0.5.1 : aucun cran gagné
  profile.bestCurse = Math.min(CURSES.length, Math.floor(count(raw.bestCurse)));
  // Absents avant la 0.6.3 : pas de run en cours
  profile.curseRun = Math.min(CURSES.length - 1, Math.floor(count(raw.curseRun)));
  profile.curseRunsWon = Math.floor(count(raw.curseRunsWon));
  if (isRecord(raw.enemyKills)) {
    for (const [id, kills] of Object.entries(raw.enemyKills)) {
      // 0 est gardé : l'ennemi est connu, sans compte. Mobilier et types inconnus ignorés.
      const type = ENEMY_BY_ID.get(id);
      if (type && !type.prop) profile.enemyKills[id] = Math.floor(count(kills));
    }
  }
  if (isRecord(raw.shop)) {
    for (const [id, rank] of Object.entries(raw.shop)) {
      // Un bonus retiré du jeu (ou inventé) est ignoré ; le rang est borné au maximum.
      const item = SHOP_ITEMS.find((i) => i.id === id);
      const r = Math.floor(count(rank));
      if (item && r > 0) profile.shop[id] = Math.min(r, item.prices.length);
    }
  }
  if (isRecord(raw.weapons)) {
    for (const [id, stats] of Object.entries(raw.weapons)) {
      // Une arme retirée du jeu (ou un id inventé) est ignorée.
      if (!KNOWN_WEAPON_IDS.has(id) || !isRecord(stats)) continue;
      const variants: Record<string, VariantStats> = {};
      if (isRecord(stats.variants)) {
        // Seulement « sans mutation » et les mutations de cette arme (une mutation retirée est ignorée).
        const mutations = mutationIds(id);
        const known = new Set([
          NO_MUTATION,
          ...mutations,
          ...mutations.map(superKey),
          ...mutations.map(awakeningKey),
        ]);
        for (const [key, v] of Object.entries(stats.variants)) {
          if (!known.has(key) || !isRecord(v)) continue;
          variants[key] = { runs: count(v.runs), damage: count(v.damage), kills: count(v.kills) };
        }
      }
      // Enchantements : seulement ceux qui existent ; absents dans une sauvegarde d'avant
      const enchantments: Record<string, EnchantStats> = {};
      if (isRecord(stats.enchantments)) {
        for (const [key, v] of Object.entries(stats.enchantments)) {
          if (!ENCHANT_IDS.has(key) || !isRecord(v)) continue;
          enchantments[key] = {
            runs: count(v.runs),
            damage: count(v.damage),
            kills: count(v.kills),
            weaponKills: count(v.weaponKills),
          };
        }
      }
      profile.weapons[id] = {
        runs: count(stats.runs),
        damage: count(stats.damage),
        kills: count(stats.kills),
        variants,
        enchantments,
      };
    }
  }
  // Déblocages : seulement des persos et des armes qui existent ; ceux de départ toujours là
  // (emptyProfile), et l'arme d'un perso débloqué l'est aussi.
  for (const id of strings(raw.unlockedCharacters)) {
    if (KNOWN_CHARACTER_IDS.has(id) && !profile.unlockedCharacters.includes(id)) {
      profile.unlockedCharacters.push(id);
    }
  }
  const weaponIds = [
    ...strings(raw.unlockedWeapons),
    ...CHARACTERS.filter((c) => profile.unlockedCharacters.includes(c.id)).map((c) => c.weapon.id),
  ];
  for (const id of weaponIds) {
    if (KNOWN_WEAPON_IDS.has(id) && !profile.unlockedWeapons.includes(id)) {
      profile.unlockedWeapons.push(id);
    }
  }
  for (const id of strings(raw.wornSkins)) {
    if (id in SKIN_NAMES && !profile.wornSkins.includes(id)) profile.wornSkins.push(id);
  }
  // Ancienne sauvegarde : pas d'historique, il commence vide.
  if (Array.isArray(raw.history)) {
    for (const item of raw.history) {
      const entry = parseHistoryEntry(item);
      if (entry && profile.history.length < HISTORY_SIZE) profile.history.push(entry);
    }
  }
  if (isRecord(raw.characterVictories)) {
    for (const [id, wins] of Object.entries(raw.characterVictories)) {
      const n = Math.floor(count(wins));
      if (KNOWN_CHARACTER_IDS.has(id) && n > 0) profile.characterVictories[id] = n;
    }
  } else {
    // Sauvegarde d'avant ce compteur : on retrouve au moins les victoires encore dans l'historique
    for (const entry of profile.history) {
      if (entry.victory && KNOWN_CHARACTER_IDS.has(entry.character)) {
        addCharacterVictory(profile.characterVictories, entry.character);
      }
    }
  }
  return profile;
}

/** Les chaînes d'une liste (rien si ce n'est pas une liste) */
function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** Ce qui est écrit dans le stockage (avec le numéro de version). */
export function serializeProfile(profile: Readonly<Profile>): Record<string, unknown> {
  // savedWith : version du jeu qui a écrit la sauvegarde (ignorée à la lecture, utile aux migrations).
  return { version: PROFILE_VERSION, savedWith: GAME_VERSION, ...profile };
}
