import type { SoundSettings } from '../core/SoundLimiter';
import type { PrinceEvent } from '../systems/PrinceAbilitySystem';
import type { WeaponDef } from './weapons';

/** Dossier des bruitages (générés par tools/audio/build-sfx.mjs). */
export const SFX_DIR = `${import.meta.env.BASE_URL}assets/audio/sfx/`;
/** WAV et pas OGG : l'encodage OGG peut ajouter quelques ms de silence au début d'un son. */
export const SFX_EXTENSION = '.wav';

/**
 * Volume de base des effets (multiplié par le réglage du joueur). Tous les fichiers sont à la
 * même crête (−1 dB) : c'est `volume` ci-dessous qui fait l'équilibre entre les sons.
 */
export const SFX_BASE_VOLUME = 0.8;

/**
 * Réglages de chaque bruitage. Le danger d'un jeu du genre : 30 ennemis touchés dans la même
 * frame = 30 sons superposés, 30 fois plus forts. D'où, pour les sons fréquents :
 * - `volume` bas ;
 * - `minGap` : délai minimum (s) avant de rejouer le même son (les demandes entre-temps sont
 *   ignorées : on entend une rafale régulière au lieu d'un mur de bruit) ;
 * - `maxVoices` : copies du son qui peuvent sonner en même temps ;
 * - `pitchJitter` : hauteur tirée entre ×(1 − j) et ×(1 + j), pour éviter l'effet mitraillette.
 * Les sons importants (joueur touché, level up, boss) sont plus forts et presque pas limités.
 */
export const SFX = {
  'aura-burn': { volume: 0.08, minGap: 0.08, maxVoices: 2, pitchJitter: 0.08 },
  'enemy-hit': { volume: 0.15, minGap: 0.04, maxVoices: 3, pitchJitter: 0.06 },
  // Orbes : ils touchent sans arrêt, leurs sons restent au fond (retour de jeu, 0.6.3)
  'orb-hit': { volume: 0.14, minGap: 0.09, maxVoices: 2, pitchJitter: 0.06 },
  'bolt-shoot': { volume: 0.2, minGap: 0.06, maxVoices: 3, pitchJitter: 0.05 },
  'gem-pickup': { volume: 0.2, minGap: 0.04, maxVoices: 3, pitchJitter: 0.04 },
  'enemy-death': { volume: 0.25, minGap: 0.05, maxVoices: 4, pitchJitter: 0.08 },
  'bolt-burst': { volume: 0.3, minGap: 0.06, maxVoices: 3, pitchJitter: 0.06 },
  'coin-pickup': { volume: 0.3, minGap: 0.06, maxVoices: 3, pitchJitter: 0.03 },
  'sword-slash': { volume: 0.35, minGap: 0, maxVoices: 2, pitchJitter: 0.05 },
  'crate-break': { volume: 0.4, minGap: 0, maxVoices: 2, pitchJitter: 0.06 },
  heal: { volume: 0.5, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'level-up': { volume: 0.5, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'player-hurt': { volume: 0.6, minGap: 0.15, maxVoices: 1, pitchJitter: 0.05 },
  'boss-charge': { volume: 0.7, minGap: 0, maxVoices: 2, pitchJitter: 0 },
  'boss-summon': { volume: 0.7, minGap: 0, maxVoices: 2, pitchJitter: 0 },
  'boss-death': { volume: 0.7, minGap: 0, maxVoices: 2, pitchJitter: 0 },
  'ui-hover': { volume: 0.3, minGap: 0.03, maxVoices: 1, pitchJitter: 0 },
  'ui-click': { volume: 0.4, minGap: 0.03, maxVoices: 1, pitchJitter: 0 },
  // Armes du bloc C (0.3.1). Impacts au niveau des autres impacts ; départs au niveau du Trait.
  'chain-hit': { volume: 0.15, minGap: 0.04, maxVoices: 3, pitchJitter: 0.08 },
  'metal-hit': { volume: 0.15, minGap: 0.04, maxVoices: 3, pitchJitter: 0.06 },
  'chain-zap': { volume: 0.3, minGap: 0.06, maxVoices: 2, pitchJitter: 0.06 },
  'axe-throw': { volume: 0.25, minGap: 0.06, maxVoices: 2, pitchJitter: 0.06 },
  'bow-shoot': { volume: 0.25, minGap: 0.06, maxVoices: 3, pitchJitter: 0.05 },
  'spike-place': { volume: 0.25, minGap: 0.06, maxVoices: 2, pitchJitter: 0.08 },
  // Réaction en chaîne : jusqu'à 3 boums à la fois, espacés, sinon ça sature.
  'mine-boom': { volume: 0.45, minGap: 0.07, maxVoices: 3, pitchJitter: 0.1 },
  thunder: { volume: 0.4, minGap: 0.08, maxVoices: 2, pitchJitter: 0.06 },
  // Boss à l'œil (2026-12-01) : sons de boss, forts et peu limités (un seul boss à la fois)
  'gaze-aim': { volume: 0.55, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'gaze-fire': { volume: 0.75, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'eye-roar': { volume: 0.7, minGap: 0, maxVoices: 1, pitchJitter: 0.03 },
  // Bête de feu (2026-12-01) : sons de boss aussi
  'beast-leap': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0.03 },
  'beast-land': { volume: 0.8, minGap: 0, maxVoices: 1, pitchJitter: 0.04 },
  'breath-inhale': { volume: 0.55, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'breath-fire': { volume: 0.7, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'beast-roar': { volume: 0.75, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  // Donjon du duel (2026-12-02)
  'portal-open': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'duel-teleport': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'champion-dash': { volume: 0.55, minGap: 0, maxVoices: 1, pitchJitter: 0.05 },
  'blade-fan': { volume: 0.5, minGap: 0, maxVoices: 2, pitchJitter: 0.05 },
  'blade-rain': { volume: 0.5, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  // 4 lames à 0,25 s d'écart : chacune doit s'entendre
  'blade-land': { volume: 0.5, minGap: 0.05, maxVoices: 3, pitchJitter: 0.08 },
  'champion-roar': { volume: 0.75, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'duel-victory': { volume: 0.7, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  // Objets rares des caisses (2026-12-02)
  'time-stop': { volume: 0.65, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'screen-bomb': { volume: 0.8, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'magnet-pull': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  purse: { volume: 0.55, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  // Une par carte de super mutation, à 0,25 s d'écart : chacune doit s'entendre
  'card-reveal': { volume: 0.55, minGap: 0.05, maxVoices: 2, pitchJitter: 0.04 },
  // Peut tomber sur des dizaines d'ennemis d'un coup dans la horde : limité
  guillotine: { volume: 0.5, minGap: 0.06, maxVoices: 3, pitchJitter: 0.08 },
  // Une fois par chaîne de Surcharge qui dépasse 20 sauts (5 chaînes au plus par décharge)
  overload: { volume: 0.5, minGap: 0.15, maxVoices: 2, pitchJitter: 0.05 },
  // Lance du néant : une fois par tir (3 lances et plus partent ensemble)
  'void-lance': { volume: 0.45, minGap: 0.1, maxVoices: 2, pitchJitter: 0.06 },
  // Ceinture runique : une fois par sortie (toutes les 3 s)
  'rune-belt': { volume: 0.3, minGap: 0.5, maxVoices: 1, pitchJitter: 0.03 },
  firework: { volume: 0.4, minGap: 0.15, maxVoices: 2, pitchJitter: 0.08 },
  'solar-return': { volume: 0.4, minGap: 0.3, maxVoices: 1, pitchJitter: 0.04 },
  'ice-shatter': { volume: 0.32, minGap: 0.05, maxVoices: 3, pitchJitter: 0.12 },
  'celestial-pierce': { volume: 0.35, minGap: 0.2, maxVoices: 1, pitchJitter: 0.03 },
  'bramble-grow': { volume: 0.3, minGap: 0.15, maxVoices: 2, pitchJitter: 0.15 },
  'ogive-boom': { volume: 0.6, minGap: 0.5, maxVoices: 1, pitchJitter: 0.04 },
  'ballista-shot': { volume: 0.5, minGap: 0.15, maxVoices: 2, pitchJitter: 0.05 },
  'tornado-gust': { volume: 0.35, minGap: 0.2, maxVoices: 2, pitchJitter: 0.08 },
  'iron-ricochet': { volume: 0.3, minGap: 0.04, maxVoices: 3, pitchJitter: 0.12 },
  'ballista-burst': { volume: 0.55, minGap: 0.15, maxVoices: 2, pitchJitter: 0.06 },
  'arrow-rain': { volume: 0.4, minGap: 1, maxVoices: 1, pitchJitter: 0.05 },
  'storm-cloud': { volume: 0.45, minGap: 1, maxVoices: 1, pitchJitter: 0 },
  'eye-slam-warn': { volume: 0.6, minGap: 0.2, maxVoices: 1, pitchJitter: 0 },
  'eye-slam': { volume: 0.8, minGap: 0.2, maxVoices: 1, pitchJitter: 0.03 },
  // Marteau sismique (0.6) : une frappe toutes les ~1,5 s, elle doit peser
  'hammer-slam': { volume: 0.4, minGap: 0.1, maxVoices: 3, pitchJitter: 0.06 },
  // La Faille n'avait aucun son à elle (retour de jeu) : le sol se déchire, puis se referme
  // Orbes runiques : le poids d'une planète, une lune qui s'écrase
  'planet-hit': { volume: 0.2, minGap: 0.12, maxVoices: 2, pitchJitter: 0.12 },
  'moon-crash': { volume: 0.3, minGap: 0.12, maxVoices: 2, pitchJitter: 0.1 },
  'rift-open': { volume: 0.75, minGap: 0.3, maxVoices: 2, pitchJitter: 0.06 },
  'quake-boom': { volume: 0.75, minGap: 0.2, maxVoices: 3, pitchJitter: 0.06 },
  'cataclysm-wave': { volume: 0.65, minGap: 0.1, maxVoices: 4, pitchJitter: 0.1 },
  'rift-close': { volume: 0.5, minGap: 0.3, maxVoices: 2, pitchJitter: 0.06 },
  'chasm-close': { volume: 0.5, minGap: 0.2, maxVoices: 2, pitchJitter: 0.05 },
  // Fléau (0.6)
  'flail-hit': { volume: 0.2, minGap: 0.05, maxVoices: 3, pitchJitter: 0.08 },
  'flail-whip': { volume: 0.22, minGap: 0.25, maxVoices: 2, pitchJitter: 0.1 },
  'comet-crash': { volume: 0.5, minGap: 0.2, maxVoices: 2, pitchJitter: 0.05 },
  'hydra-grow': { volume: 0.3, minGap: 0.3, maxVoices: 2, pitchJitter: 0.08 },
  // Garde : un coup bloqué, au plus une fois toutes les 10 s
  'guard-block': { volume: 0.45, minGap: 0.2, maxVoices: 1, pitchJitter: 0.04 },
  // Ogive éveillée : l'aspiration, qui dure ses 0,5 s
  'ogive-pull': { volume: 0.45, minGap: 0.3, maxVoices: 1, pitchJitter: 0.03 },
  // Zéro absolu éveillé : un ennemi gelé lancé en glissade
  'ice-bowl': { volume: 0.4, minGap: 0.08, maxVoices: 3, pitchJitter: 0.1 },
  // Armes rares : synthé doux (tools/audio/soft-synth.mjs, RARE). `-hum` : bourdonnement tenu tant
  // que le rayon brûle (un bruit par brûlure faisait un train à vapeur, 2026-12-26)
  'beam-hum': { volume: 0.32, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prism-hum': { volume: 0.32, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'aurora-hum': { volume: 0.36, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'focus-hum': { volume: 0.48, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'beam-lock': { volume: 0.4, minGap: 0.3, maxVoices: 2, pitchJitter: 0.05 },
  'prism-lock': { volume: 0.4, minGap: 0.3, maxVoices: 2, pitchJitter: 0.04 },
  'aurora-lock': { volume: 0.45, minGap: 0.5, maxVoices: 2, pitchJitter: 0.03 },
  'focus-lock': { volume: 0.45, minGap: 0.4, maxVoices: 1, pitchJitter: 0.04 },
  zenith: { volume: 0.6, minGap: 0.3, maxVoices: 1, pitchJitter: 0.03 },
  'light-burst': { volume: 0.24, minGap: 0.12, maxVoices: 2, pitchJitter: 0.1 },
  'scythe-swing': { volume: 0.34, minGap: 0.1, maxVoices: 2, pitchJitter: 0.05 },
  'soul-hit': { volume: 0.14, minGap: 0.06, maxVoices: 3, pitchJitter: 0.12 },
  'soul-free': { volume: 0.22, minGap: 0.25, maxVoices: 2, pitchJitter: 0.08 },
  'legion-rise': { volume: 0.26, minGap: 0.3, maxVoices: 2, pitchJitter: 0.06 },
  'army-rise': { volume: 0.3, minGap: 0.6, maxVoices: 1, pitchJitter: 0.05 },
  'soul-burst': { volume: 0.28, minGap: 0.1, maxVoices: 3, pitchJitter: 0.1 },
  reaper: { volume: 0.65, minGap: 0.5, maxVoices: 1, pitchJitter: 0.03 },
  'relic-beam': { volume: 0.85, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  // Prince des démons (0.5.2) : annonces sans variation de hauteur, elle changerait leur durée
  'prince-claws': { volume: 0.55, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-slash': { volume: 0.7, minGap: 0, maxVoices: 1, pitchJitter: 0.05 },
  'prince-orbs': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-ring': { volume: 0.55, minGap: 0, maxVoices: 2, pitchJitter: 0.04 },
  'prince-rifts': { volume: 0.7, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-burst': { volume: 0.8, minGap: 0, maxVoices: 1, pitchJitter: 0.03 },
  'prince-eclipse': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-harpoon': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-hook': { volume: 0.75, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-wall': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-sweep': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-scythes': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-spin': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-mirrors': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-shatter': { volume: 0.75, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-hole': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-implode': { volume: 0.75, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-judgment': { volume: 0.6, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-smite': { volume: 0.75, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-rebirth': { volume: 0.75, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-roar': { volume: 0.8, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'abyss-collapse': { volume: 0.7, minGap: 0, maxVoices: 1, pitchJitter: 0 },
  'prince-death': { volume: 0.8, minGap: 0, maxVoices: 1, pitchJitter: 0 },
} as const satisfies Record<string, SoundSettings>;

/**
 * Son de l'annonce de la charge selon le type d'ennemi (absent : `boss-charge`, celui des boss
 * actuels et des Chargeurs pour l'instant).
 */
export const CHARGE_WARNING_SOUNDS: Readonly<Record<string, SfxName>> = {
  eyeBoss: 'eye-roar',
  champion: 'champion-dash',
};

/** Son de l'annonce d'un sort selon le type d'ennemi (absent : `chain-zap`, celui des Chamans). */
export const CAST_WARNING_SOUNDS: Readonly<Record<string, SfxName>> = {
  champion: 'blade-fan',
};

export type SfxName = keyof typeof SFX;

/** Prince des démons : un son par annonce et par coup */
export const PRINCE_SOUNDS = {
  claws: 'prince-claws',
  slash: 'prince-slash',
  orbs: 'prince-orbs',
  ring: 'prince-ring',
  rifts: 'prince-rifts',
  burst: 'prince-burst',
  eclipse: 'prince-eclipse',
  phase: 'prince-roar',
  rebirth: 'prince-rebirth',
  reborn: 'prince-roar',
  harpoon: 'prince-harpoon',
  hook: 'prince-hook',
  wall: 'prince-wall',
  sweep: 'prince-sweep',
  scythes: 'prince-scythes',
  spin: 'prince-spin',
  mirrors: 'prince-mirrors',
  shatter: 'prince-shatter',
  blackHole: 'prince-hole',
  implode: 'prince-implode',
  judgment: 'prince-judgment',
  smite: 'prince-smite',
} as const satisfies Record<PrinceEvent, SfxName>;

/**
 * Son d'impact selon le type d'arme. L'épée garde l'impact standard : on entend déjà son
 * « swoosh » à chaque coup. Un nouveau type d'arme doit avoir son son (vérifié par TypeScript).
 */
export const HIT_SOUNDS = {
  projectile: 'enemy-hit',
  melee: 'enemy-hit',
  orbit: 'orb-hit',
  aura: 'aura-burn',
  chain: 'chain-hit',
  boomerang: 'metal-hit',
  zone: 'metal-hit',
  shockwave: 'enemy-hit',
  flail: 'flail-hit',
  beam: null, // son tenu : SHAPE_SOUNDS, HUM_SOUND
  scythe: 'soul-hit',
} as const satisfies Record<WeaponDef['kind'], SfxName | null>;

/**
 * Son du départ d'un tir (événement `fired`), selon le type d'arme. `null` : les armes qui ne
 * « tirent » pas (l'Épée a déjà son coup, l'aura et les orbes agissent en continu).
 */
export const FIRE_SOUNDS = {
  projectile: 'bolt-shoot',
  melee: null,
  orbit: null,
  aura: null,
  chain: 'chain-zap',
  boomerang: 'axe-throw',
  zone: 'spike-place',
  shockwave: 'hammer-slam',
  flail: 'flail-whip',
  beam: 'beam-lock',
  scythe: 'scythe-swing',
} as const satisfies Record<WeaponDef['kind'], SfxName | null>;

/**
 * Sons propres à une forme de l'arme, à la place de ceux de son type : id de la mutation, ou
 * `super:<mutation>`. `souls` : la Faux libère des âmes ; `hum` : le
 * rayon brûle. Absent : le son de la forme d'avant.
 */
export const SHAPE_SOUNDS: Readonly<
  Record<string, { readonly fire?: SfxName; readonly hum?: SfxName; readonly souls?: SfxName }>
> = {
  prism: { fire: 'prism-lock', hum: 'prism-hum' },
  'super:prism': { fire: 'aurora-lock', hum: 'aurora-hum' },
  focusedBeam: { fire: 'focus-lock', hum: 'focus-hum' },
  legion: { souls: 'legion-rise' },
  'super:legion': { souls: 'army-rise' },
};

/** Rayon : son tenu, un peu plus aigu à pleine charge ; `silence` : s sans brûler avant de rejouer l'allumage */
export const HUM_SOUND = { name: 'beam-hum', rise: 0.2, silence: 0.8 } as const;

/** Départ d'une arme à projectiles qui tire des flèches (`look: 'arrow'`) : corde d'arc. */
export const ARROW_FIRE_SOUND: SfxName = 'bow-shoot';

/** Dossier des musiques (OGG à −16 LUFS, originaux dans assets-src/). */
export const MUSIC_DIR = `${import.meta.env.BASE_URL}assets/audio/music/`;
export const MUSIC_EXTENSION = '.ogg';

/**
 * Les musiques : `loop` = en boucle (sinon jouée une fois, comme les jingles de fin) ;
 * `volume` = volume propre du morceau. Les jingles sont plus forts : très courts, ils doivent
 * ressortir par-dessus le bilan (crête des fichiers vers −7 dB, donc ×1,8 ne sature pas).
 */
export const MUSIC = {
  menu: { loop: true, volume: 1 },
  run: { loop: true, volume: 1 },
  boss: { loop: true, volume: 1 },
  victory: { loop: false, volume: 1.8 },
  defeat: { loop: false, volume: 1.8 },
} as const satisfies Record<string, { loop: boolean; volume: number }>;

export type MusicName = keyof typeof MUSIC;

/**
 * Volume de base de la musique (avant le réglage du joueur) : la musique est à −16 LUFS, plus
 * forte en continu que les bruitages, qui doivent rester lisibles par-dessus.
 */
export const MUSIC_BASE_VOLUME = 0.55;
/** s : fondu quand on change de musique (menu → partie → boss) */
export const MUSIC_FADE = 0.8;
/** Volume de la musique pendant la pause (fraction) */
export const MUSIC_PAUSE_DUCK = 0.35;

/**
 * Compresseur à la sortie (filet de sécurité) : si beaucoup de sons forts tombent ensemble, il
 * baisse le volume global un instant au lieu de laisser saturer.
 */
export const SFX_COMPRESSOR = {
  /** dB à partir desquels il commence à agir */
  threshold: -14,
  knee: 8,
  ratio: 6,
  /** s pour réagir / pour relâcher */
  attack: 0.003,
  release: 0.2,
};
