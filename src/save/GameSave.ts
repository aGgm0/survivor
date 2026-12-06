// Sauvegarde du jeu : profil et réglages, avec leurs copies de secours.
//
// Copies du profil, rangées à côté de lui dans le même stockage :
// - `<clé>.previous` : le profil d'avant la dernière écriture (« Restaurer la précédente »,
//   écran Profil) ; restaurer l'échange avec l'actuel, donc on peut revenir en arrière ;
// - `<clé>.v<n>` : la sauvegarde telle qu'elle était avant sa migration depuis la version n,
//   écrite une seule fois (jamais écrasée) ;
// - `<clé>.unreadable` : une sauvegarde qu'on n'a pas pu relire (JSON abîmé, ou écrite par une
//   version plus récente du jeu), gardée avant que la prochaine écriture ne l'écrase.

import type { SaveStore } from '../core/SaveStore';
import type { Profile } from '../data/profile';
import type { Settings } from '../data/settings';
import { PROFILE_KEY, PROFILE_VERSION, parseProfile, serializeProfile } from './profileSave';
import { isNewer, isRecord, versionOf } from './read';
import { SETTINGS_KEY, parseSettings, serializeSettings } from './settingsSave';

export const PREVIOUS_SUFFIX = '.previous';
export const UNREADABLE_SUFFIX = '.unreadable';

/** Clé de la copie faite avant la migration d'une sauvegarde de la version `version`. */
export function beforeMigrationKey(key: string, version: number): string {
  return `${key}.v${version}`;
}

/** Ce que le chargement a trouvé (pour les tests, et pour savoir quelle copie a été faite). */
export type LoadStatus = 'empty' | 'current' | 'migrated' | 'unreadable';

export class GameSave {
  /** Résultat du dernier `loadProfile` */
  profileStatus: LoadStatus = 'empty';

  constructor(private readonly store: SaveStore) {}

  /** Le profil sauvegardé (vide s'il n'y en a pas), après avoir mis de côté ce qui doit l'être. */
  loadProfile(): Profile {
    const text = this.store.loadText(PROFILE_KEY);
    const raw = this.store.load(PROFILE_KEY);
    this.profileStatus = statusOf(text, raw, PROFILE_VERSION);
    if (this.profileStatus === 'unreadable' && text !== null) {
      this.store.saveText(PROFILE_KEY + UNREADABLE_SUFFIX, text);
    } else if (this.profileStatus === 'migrated' && text !== null && isRecord(raw)) {
      const key = beforeMigrationKey(PROFILE_KEY, versionOf(raw));
      if (this.store.loadText(key) === null) this.store.saveText(key, text);
    }
    return parseProfile(raw);
  }

  /** Écrit le profil ; celui d'avant devient la copie « précédente ». */
  saveProfile(profile: Readonly<Profile>): boolean {
    const before = this.store.loadText(PROFILE_KEY);
    if (before !== null) this.store.saveText(PROFILE_KEY + PREVIOUS_SUFFIX, before);
    return this.store.save(PROFILE_KEY, serializeProfile(profile));
  }

  /** La copie « précédente », relue sans confiance, ou null s'il n'y en a pas (ou illisible). */
  previousProfile(): Profile | null {
    const raw = this.store.load(PROFILE_KEY + PREVIOUS_SUFFIX);
    return isRecord(raw) && !isNewer(raw, PROFILE_VERSION) ? parseProfile(raw) : null;
  }

  /**
   * Remplace le profil du jeu par `next` (import, restauration) et l'écrit. `target` est modifié
   * sur place : tout le jeu partage le même objet.
   */
  replaceProfile(target: Profile, next: Readonly<Profile>): boolean {
    Object.assign(target, structuredClone(next));
    return this.saveProfile(target);
  }

  loadSettings(): Settings {
    return parseSettings(this.store.load(SETTINGS_KEY));
  }

  saveSettings(settings: Readonly<Settings>): boolean {
    return this.store.save(SETTINGS_KEY, serializeSettings(settings));
  }
}

function statusOf(text: string | null, raw: unknown, current: number): LoadStatus {
  if (text === null) return 'empty';
  if (!isRecord(raw) || isNewer(raw, current)) return 'unreadable';
  return versionOf(raw) < current ? 'migrated' : 'current';
}
