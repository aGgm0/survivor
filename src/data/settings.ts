// Réglages du joueur (écran Options). Leur lecture et leur écriture sont dans src/save/.

export interface Settings {
  /** Afficher les nombres de dégâts au-dessus des ennemis */
  damageNumbers: boolean;
  /** Petit compteur FPS permanent (sans ouvrir l'overlay F3) */
  fpsCounter: boolean;
  /** Mettre la partie en pause quand l'onglet est caché */
  pauseOnHidden: boolean;
  /** Tremblement de l'écran sur les gros chocs (certains joueurs le supportent mal) */
  screenShake: boolean;
  /** 4 choix au level up, une fois la règle « 4e carte » débloquée (data/feats.ts) */
  fourthCard: boolean;
  /** Volume général (0 à 1), appliqué à tout le son */
  volumeMaster: number;
  /** Volume de la musique (0 à 1) */
  volumeMusic: number;
  /** Volume des bruitages (0 à 1) */
  volumeSfx: number;
}

/** Les réglages oui / non (cases à cocher). */
export type SettingKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];
/** Les réglages de volume (curseurs). */
export type VolumeKey = 'volumeMaster' | 'volumeMusic' | 'volumeSfx';

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  damageNumbers: true,
  fpsCounter: false,
  pauseOnHidden: true,
  screenShake: true,
  fourthCard: true,
  volumeMaster: 0.8,
  volumeMusic: 0.7,
  volumeSfx: 0.8,
};

/** Ordre et libellés de l'écran Options. */
export const SETTING_LABELS: readonly (readonly [SettingKey, string])[] = [
  ['damageNumbers', 'Nombres de dégâts'],
  ['fpsCounter', 'Compteur FPS'],
  ['pauseOnHidden', "Pause quand l'onglet est caché"],
  ['screenShake', "Tremblement de l'écran"],
  ['fourthCard', '4e carte au level up'],
];

/** Curseurs de volume de l'écran Options, dans l'ordre. */
export const VOLUME_LABELS: readonly (readonly [VolumeKey, string])[] = [
  ['volumeMaster', 'Volume général'],
  ['volumeMusic', 'Musique'],
  ['volumeSfx', 'Effets sonores'],
];

/** Pas des curseurs : 10 %. */
export const VOLUME_STEP = 0.1;
