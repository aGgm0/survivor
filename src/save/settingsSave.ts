// Lecture et écriture des réglages (data/settings.ts) : format versionné, relu sans confiance.

import { DEFAULT_SETTINGS, SETTING_LABELS, VOLUME_LABELS, type Settings } from '../data/settings';
import { GAME_VERSION } from '../data/version';
import { isNewer, isRecord } from './read';

/** Clé de sauvegarde. Le préfixe évite les collisions avec d'autres jeux sur le même domaine. */
export const SETTINGS_KEY = 'survivor.settings';

/** Version du format sauvegardé (voir PROFILE_VERSION pour quand l'augmenter). */
export const SETTINGS_VERSION = 1;

/**
 * Lit une sauvegarde sans lui faire confiance : chaque champ absent ou du mauvais type prend
 * sa valeur par défaut. Renvoie toujours des réglages complets et valides.
 */
export function parseSettings(raw: unknown): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS };
  if (!isRecord(raw)) return settings;
  // Version inconnue (plus récente que le jeu) : on ne devine pas, valeurs par défaut.
  if (isNewer(raw, SETTINGS_VERSION)) return settings;
  for (const [key] of SETTING_LABELS) {
    const value = raw[key];
    if (typeof value === 'boolean') settings[key] = value;
  }
  // Volumes : nombre ramené entre 0 et 1 (une sauvegarde trafiquée ne doit pas assourdir).
  for (const [key] of VOLUME_LABELS) {
    const value = raw[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      settings[key] = Math.min(1, Math.max(0, value));
    }
  }
  return settings;
}

/** Ce qui est écrit dans localStorage (avec le numéro de version). */
export function serializeSettings(settings: Readonly<Settings>): Record<string, unknown> {
  // savedWith : version du jeu qui a écrit la sauvegarde (ignorée à la lecture, utile aux migrations).
  return { version: SETTINGS_VERSION, savedWith: GAME_VERSION, ...settings };
}
