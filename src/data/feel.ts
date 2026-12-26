// « Game feel » : retours purement visuels (tremblement, particules). Aucun effet sur le jeu.
import type { ShakeSettings } from '../core/Camera';

/** Tremblement de l'écran : trauma² × maxOffset px, le trauma redescend de `decay` par seconde. */
export const SHAKE: ShakeSettings = {
  decay: 1.6,
  maxOffset: 14,
  frequency: 40,
};

/** Une gerbe de particules : combien, à quelle vitesse, quelle taille, combien de temps. */
export interface BurstSettings {
  readonly count: number;
  /** px/s au départ (tiré entre les deux) */
  readonly speedMin: number;
  readonly speedMax: number;
  /** px (carrés de « gros pixels », comme les sprites ×2) */
  readonly size: number;
  /** s (tirée entre 60 % et 100 %) */
  readonly life: number;
}

export const PARTICLES = {
  /** Réserve : pleine (grosse horde qui meurt d'un coup), les nouvelles sont sautées */
  poolSize: 600,
  /** Freinage (1/s) : les éclats partent vite puis ralentissent */
  drag: 5,
  /** Mort d'un ennemi, couleur de son type ; `perRadius` : éclats en plus par px de rayon */
  death: { count: 4, perRadius: 0.25, speedMin: 60, speedMax: 220, size: 4, life: 0.45 },
  bossDeath: { count: 60, speedMin: 80, speedMax: 420, size: 6, life: 0.9 },
  crate: { count: 8, speedMin: 50, speedMax: 180, size: 4, life: 0.4 },
  crateColor: '#9a6b3f',
  /** Level up : anneau d'étincelles qui part du joueur */
  levelUp: { count: 28, speedMin: 260, speedMax: 300, size: 4, life: 0.5 },
  /** Bombe (objet rare) : grand anneau d'éclats orange autour du joueur */
  rareBomb: { count: 48, speedMin: 520, speedMax: 640, size: 6, life: 0.8 },
  rareBombColor: '#ff9e40',
  levelUpColor: '#ffe27a',
  /** Exécution (Guillotine) : gerbe rouge en plus de l'éclat de mort normal */
  execute: { count: 10, speedMin: 120, speedMax: 320, size: 4, life: 0.4 },
  executeColor: '#d01830',
  /** Surcharge : étincelles blanc-bleu sur chaque cible au-delà du 20e saut */
  overloadSpark: { count: 5, speedMin: 80, speedMax: 220, size: 4, life: 0.3 },
  overloadSparkColor: '#dff6ff',
  /** Éclat d'un gelé (Zéro absolu) : éclats de glace */
  shatter: { count: 8, speedMin: 90, speedMax: 240, size: 4, life: 0.35 },
  shatterColor: '#bfeaff',
  /** Coup critique (enchantement Critique) : petite gerbe rouge sur l'ennemi */
  crit: { count: 5, speedMin: 100, speedMax: 240, size: 4, life: 0.3 },
  critColor: '#ff8a70',
} as const;

/**
 * Apparence d'une aura : un anneau de braises carrées (pixels de 2 px) posé sur le bord de la
 * zone qui brûle, qui tourne et scintille, et des étincelles qui montent de l'intérieur.
 * Le rayon reste exactement celui des dégâts : seul le dessin change.
 */
export interface AuraLook {
  /** Braises : claire, moyenne, sombre (le scintillement passe de l'une à l'autre) */
  readonly colors: readonly [string, string, string];
  /** Opacité du disque intérieur (juste assez pour voir la zone) */
  readonly fillAlpha: number;
  /** px entre deux braises sur le bord (leur nombre suit le rayon) */
  readonly emberSpacing: number;
  /** px, côté d'une braise */
  readonly emberSize: number;
  /**
   * px : une braise sur deux est rentrée d'autant vers l'intérieur (anneau sur 2 rangs).
   * 0 = un seul rang, anneau fin.
   */
  readonly emberInset: number;
  /** rad/s, rotation de l'anneau (négatif = sens inverse) */
  readonly spin: number;
  /**
   * Étincelles émises par seconde, couleur, vitesse de départ vers le haut (px/s : le freinage
   * des particules la fait vite tomber, elles montent d'environ vitesse / 5 px), durée, taille
   */
  readonly sparksPerSecond: number;
  readonly sparkColor: string;
  readonly sparkRise: number;
  readonly sparkLife: number;
  readonly sparkSize: number;
  /** Sol en braise et traînées de feu (weapons/emberFloor.ts) à la place du disque et de l'anneau */
  readonly emberFloor?: true;
  /** Aura de givre et Zéro absolu : sol gelé (weapons/frostFloor.ts) */
  readonly frostFloor?: true;
}

/**
 * Aura ardente sans mutation (0.6), choisie sur `tools/vfx/aura-preview.html` (mix B + D) : sol
 * fissuré sous la horde, et des traînées de feu qui tournent sur le bord. Une fissure s'allume
 * quand une traînée passe devant elle. Angles en rad, longueurs en px.
 */
export const EMBER_FLOOR_LOOK = {
  /** Un pixel d'art = 2 px, comme les sprites */
  pixel: 2,
  /** Du plus chaud au plus froid */
  colors: ['#fff0a8', '#ffb347', '#ff6a2a', '#b8321a', '#6a1c14'],
  fill: 'rgba(120, 30, 12, 0.16)',
  /** Une fissure tous les `crackEvery` px de rayon ; elle commence à `crackStart` px du joueur, au moins */
  crackEvery: 16,
  crackStart: 22,
  comets: 3,
  /** rad/s, et longueur d'une traînée */
  spin: 2.2,
  trail: 1.7,
  /** Pixels d'épaisseur en tête de traînée */
  thickness: 5,
  /** Points du bord entre les traînées : un tous les `edgeGap` px */
  edgeGap: 6,
} as const;

/** Aura de givre et Zéro absolu (2026-12-26) : discrets au centre, on doit lire la horde dessus */
export const FROST_LOOK = {
  pixel: 2,
  fill: 'rgba(110, 180, 240, 0.07)',
  deep: 'rgba(40, 90, 190, 0.2)',
  frost: 'rgba(160, 215, 250, 0.26)',
  edge: 'rgba(225, 246, 255, 0.95)',
  stem: 'rgba(214, 242, 255, 0.62)',
  barb: 'rgba(150, 210, 250, 0.45)',
  wind: '#d8f2ff',
  glint: '#ffffff',
  flake: '#f2fbff',
  /** Pics de glace (contour, face sombre, face claire, pointe) : presque blancs, sinon on les prend pour des gemmes d'XP bleues */
  crystal: ['#3a5270', '#9dbad2', '#dcedf7', '#ffffff'],
  /** Pixels d'art : largeur du gel serré contre le bord, écart entre deux fougères */
  band: 16,
  fernEvery: 17,
  gusts: 4,
  /** rad/s, et longueur d'un filet de vent (rad) */
  spin: 0.9,
  gustLength: 1.1,
  /** s : un éclat de froid court le long du cristal du Zéro absolu */
  pulse: 1.6,
  /** px */
  icicleEvery: 34,
  flakeEvery: 7,
} as const;

/**
 * Par id d'arme ou de mutation (la mutation remplace l'apparence de l'arme).
 * 0.1.1 : anneau fin (braises 6 → 4 px sur un seul rang), disque et étincelles divisés par 2.
 * Retour de testeur : l'aura cachait les petits monstres. Le rayon des dégâts ne change pas.
 */
export const AURA_LOOKS: Readonly<Record<string, AuraLook | undefined>> = {
  burningAura: {
    colors: ['#ffd27a', '#ff7a3d', '#b8402a'],
    fillAlpha: 0.03,
    emberSpacing: 8,
    emberSize: 4,
    emberInset: 0,
    spin: 0.5,
    sparksPerSecond: 6,
    sparkColor: '#ffb347',
    sparkRise: 170,
    sparkLife: 0.7,
    sparkSize: 4,
    emberFloor: true,
  },
  // Aura de givre : bleu glacé, tourne lentement, flocons qui montent à peine et durent
  frostAura: {
    colors: ['#e8f8ff', '#8fd8ff', '#3a78b8'],
    fillAlpha: 0.05,
    emberSpacing: 8,
    emberSize: 4,
    emberInset: 0,
    spin: -0.2,
    sparksPerSecond: 0, // ses flocons sont dessinés par frostFloor.ts
    sparkColor: '#d8f4ff',
    sparkRise: 60,
    sparkLife: 1.3,
    sparkSize: 4,
    frostFloor: true,
  },
  // Fournaise : rouge profond, braises vives ; le souffle lui-même est dessiné à part (AURA_PULSE)
  furnace: {
    colors: ['#ffe08a', '#ff5a1f', '#9a2414'],
    fillAlpha: 0.03,
    emberSpacing: 7,
    emberSize: 4,
    emberInset: 0,
    spin: 0.8,
    sparksPerSecond: 0, // rien de permanent : seulement l'onde et ses flammes
    sparkColor: '#ff8a3d',
    sparkRise: 220,
    sparkLife: 0.6,
    sparkSize: 4,
  },
};

/**
 * Onde de la Fournaise (retour de jeu : l'explosion violette « bizarre », on ne voyait pas le
 * feu). Rien de permanent autour du joueur : l'anneau de braises suit le front de l'onde (voir
 * `pulse` dans weapons.ts), puis s'éteint en `fade` s ; des flammes jaillissent de sa portée.
 */
export const AURA_PULSE = {
  /** s : l'anneau de l'onde s'éteint en ce temps une fois sa portée atteinte */
  fade: 0.15,
  flames: 46,
  flameColors: ['#fff0a8', '#ffb347', '#ff5a1f', '#c8321a'],
  flameRise: 240,
  flameSpread: 40,
  flameLife: 0.55,
  flameSize: 6,
} as const;

/**
 * Anneau de flammes du Cœur de soleil : 2 rangs de braises (bord intérieur et extérieur de la
 * bande qui brûle), qui tournent lentement ; il s'éteint pendant ses `fade` dernières secondes.
 */
export const SUN_RING_LOOK: AuraLook & { readonly fade: number; readonly bandAlpha: number } = {
  colors: ['#fff0a8', '#ff8a2a', '#b8321a'],
  fillAlpha: 0,
  emberSpacing: 10,
  emberSize: 4,
  emberInset: 0,
  spin: 0.5,
  sparksPerSecond: 0,
  sparkColor: '#ffb347',
  sparkRise: 0,
  sparkLife: 0,
  sparkSize: 0,
  fade: 0.5,
  /** Opacité de la bande orangée entre les 2 rangs */
  bandAlpha: 0.14,
};

/** Anneau de braises du souffle : plus gros et plus vif que l'anneau de l'aura. */
export const AURA_PULSE_RING: AuraLook = {
  colors: ['#fff6c8', '#ffb347', '#ff5a1f'],
  fillAlpha: 0,
  emberSpacing: 9,
  emberSize: 6,
  emberInset: 6,
  spin: 0,
  sparksPerSecond: 0,
  sparkColor: '#ffb347',
  sparkRise: 0,
  sparkLife: 0,
  sparkSize: 0,
};

/**
 * Contour rouge quand les PV sont bas (part des PV max : les PV max vont de 100 à ~200, un seuil
 * fixe arriverait trop tard). Pulsation plus rapide sous `critical`.
 */
export const LOW_HP = { warn: 0.2, critical: 0.1 } as const;

/**
 * Mort du joueur (demandé le 2026-11-27, « comme dans Vampire Survivors ») : tout se fige, le perso
 * reste un instant (`hold` s), puis rétrécit jusqu'à disparaître (`shrink` s), posé sur ses pieds ;
 * l'écran de fin arrive après `duration` s. Volontairement court : « le reste c'est long ».
 */
export const PLAYER_DEATH = { hold: 0.15, shrink: 0.6, duration: 0.9 } as const;

/**
 * Nombres de dégâts d'un coup réduit par la résistance de l'ennemi : gris au lieu de blanc, à
 * partir de `minReduction` seulement (le basique résiste de 9 % à tout : sans seuil, presque
 * tous les nombres seraient gris et le repère ne voudrait plus rien dire).
 */
export const RESISTED_NUMBERS = { minReduction: 0.15, color: '#9a9a9a' } as const;

/**
 * Nombres des enchantements. Critique : plus gros, rouges, qui grossissent d'un coup
 * (×`pop`) puis reviennent à leur taille en `popTime` s, et restent `lifetimeMult` fois plus
 * longtemps. Écho : petits, violets (la couleur des enchantements), juste à côté du coup.
 */
export const PROC_NUMBERS = {
  crit: {
    color: '#ff6a55',
    font: '24px DungeonMode, monospace',
    suffix: '',
    pop: 1.5,
    popTime: 0.12,
    lifetimeMult: 1.4,
  },
  echo: { color: '#c4a2ef', font: '12px DungeonMode, monospace', offsetX: 10, offsetY: 8 },
} as const;

/** Trauma ajouté par événement ; `cap` : ce choc seul ne monte pas au-dessus. */
/**
 * Sablier (objet rare) : voile bleu sur le monde pendant l'arrêt du temps (le joueur, dessiné
 * par-dessus, garde ses couleurs) ; il s'efface pendant les dernières `fadeOut` s.
 */
export const TIME_STOP_LOOK = {
  color: '#2a5d9f',
  alpha: 0.3,
  fadeOut: 0.6,
} as const;

export const SHAKE_EVENTS = {
  /** Plafonné : au milieu de la horde, l'écran ne doit pas trembler en continu */
  playerHit: { amount: 0.15, cap: 0.4 },
  bossCharge: { amount: 0.3, cap: 1 },
  eliteKill: { amount: 0.4, cap: 1 },
  bossKill: { amount: 0.7, cap: 1 },
  /** Souffle de la Fournaise : toutes les 1,5 s, donc léger */
  auraPulse: { amount: 0.08, cap: 0.25 },
  /** À peine : il y en a beaucoup avec le Trait éclaté */
  explosion: { amount: 0.04, cap: 0.2 },
  /** Mine : plus fort qu'une explosion du Trait, plafonné pour une réaction en chaîne */
  mineBlast: { amount: 0.12, cap: 0.35 },
  /** Ogive : une toutes les ~10 s au plus, elle doit secouer */
  ogive: { amount: 0.6, cap: 1 },
  /** Baliste : un carreau toutes les ~2 s, une secousse moyenne */
  ballista: { amount: 0.25, cap: 0.5 },
  /** Marteau sismique : toutes les ~1,5 s, donc léger ; Gouffre qui se referme : plus fort */
  hammer: { amount: 0.1, cap: 0.25 },
  quake: { amount: 0.18, cap: 0.4 },
  chasm: { amount: 0.25, cap: 0.5 },
  /** Comète : toutes les 4 s */
  comet: { amount: 0.35, cap: 0.6 },
  zenith: { amount: 0.25, cap: 0.5 },
  reaper: { amount: 0.35, cap: 0.6 },
  /** Rituel de la crypte : à chaque update, un peu plus que ce qui s'éteint (tremblement continu) */
  ritual: { amount: 0.035, cap: 0.4 },
} as const;

/**
 * Annonce de la charge d'un boss, en pixels carrés comme les braises de l'aura (retour de jeu :
 * la bande rouge lisse « ne fait pas DA »). Chevrons qui s'allument du boss vers le bout pendant
 * l'annonce, bords en pointillés (largeur touchée), fissure au point d'arrivée.
 */
export const CHARGE_TELEGRAPH = {
  /** Claire (chevron allumé), moyenne (bords), sombre (chevron éteint, fissure) */
  colors: ['#ffd2c4', '#ff3b3b', '#7a1414'],
  /** px : taille d'un pixel d'annonce (calé sur une grille de 2 px) */
  pixel: 4,
  /** px entre deux chevrons */
  chevronSpacing: 30,
  /** Longueur d'une branche du chevron, en part du rayon du boss */
  chevronArm: 0.45,
  /** px : taille d'un point des bords, et entre deux points */
  edgePixel: 6,
  edgeSpacing: 11,
  edgeAlpha: 1,
  /** Hz : clignotement des chevrons allumés, du début à la fin de l'annonce */
  blinkStart: 3,
  blinkEnd: 12,
  /** Fissure au point d'arrivée : cases (en pixels d'annonce) x, y à la suite, autour du centre */
  crack: [
    0, 0, 1, -1, 2, -1, 3, -2, 4, -2, -1, 1, -2, 1, -2, 2, -3, 3, 1, 1, 1, 2, 2, 3, -1, -1, -1, -2,
    -2, -3, 3, 0, 4, 1,
  ],
} as const;

/** Annonce de l'invocation : anneau de braises violettes qui se resserre sur le cercle d'apparition. */
export const SUMMON_TELEGRAPH = {
  /** Rayon de départ, en multiple du cercle d'apparition des sbires */
  startScale: 1.8,
  /** Opacité au début de l'annonce (monte à 1 à la fin) */
  startAlpha: 0.6,
  look: {
    colors: ['#f0d0ff', '#b14cff', '#5a1a8a'],
    fillAlpha: 0,
    emberSpacing: 11,
    emberSize: 6,
    emberInset: 4,
    spin: -1.2,
    sparksPerSecond: 0,
    sparkColor: '#b14cff',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  } satisfies AuraLook,
} as const;

/**
 * Regard du boss à l'œil : pointillés rouges pendant la visée (ils suivent le joueur), figés et
 * clignotants pendant le verrou, puis rayon en 3 couches qui scintille pendant le tir.
 */
export const GAZE_LOOK = {
  /** Clair (verrou), moyen (visée) */
  colors: ['#ffd2c4', '#ff3b3b'],
  /** px : taille d'un point des pointillés */
  pixel: 6,
  /** Points des bords de la bande */
  edgePixel: 4,
  dotSpacing: 14,
  aimAlpha: 0.9,
  /** Bande de la vraie largeur du rayon : pendant la visée, puis pendant le verrou */
  bandAlpha: [0.14, 0.3],
  /** Hz : clignotement pendant le verrou */
  lockBlink: 8,
  /** Couches du rayon, de l'extérieur au cœur (largeur en part de celle du rayon) */
  beam: [
    { color: '#7a1414', width: 1, alpha: 0.85 },
    { color: '#ff3b3b', width: 0.65, alpha: 1 },
    { color: '#ffd2c4', width: 0.3, alpha: 1 },
  ],
  /** rad/s du scintillement du rayon */
  flickerSpeed: 40,
} as const;

/**
 * Mèche du Kamikaze : la zone qui va exploser (anneau rouge fixe, au rayon de l'explosion) et un
 * 2e anneau qui part du Kamikaze et grandit jusqu'au bord : quand il l'atteint, ça explose.
 * Le Kamikaze clignote en blanc de plus en plus vite.
 */
export const FUSE_TELEGRAPH = {
  /** Opacité de l'anneau fixe au début de la mèche (monte à 1 à la fin) */
  startAlpha: 0.5,
  /** Disque très léger sous les anneaux : la zone reste lisible */
  fillAlpha: 0.1,
  fillColor: '#ff3b3b',
  /** Hz : clignotement blanc du Kamikaze, du début à la fin de la mèche */
  blinkStart: 4,
  blinkEnd: 16,
  look: {
    colors: ['#ffd2c4', '#ff3b3b', '#7a1414'],
    fillAlpha: 0,
    emberSpacing: 9,
    emberSize: 4,
    emberInset: 0,
    spin: 1.5,
    sparksPerSecond: 0,
    sparkColor: '#ff3b3b',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  } satisfies AuraLook,
} as const;

/**
 * Zones annoncées des boss (retour de jeu : « un peu plus visibles ») : contour sombre et épais
 * sous l'anneau, et un fond qui se remplit jusqu'au coup. Opacités du début à la fin de l'annonce.
 */
export const DANGER_ZONE = {
  fill: [0.16, 0.32],
  outline: '#14060a',
  outlineWidth: 10,
  outlineAlpha: 0.6,
} as const;

/**
 * Écrasement du boss à l'œil : disque très léger, anneau fixe au bord du cercle et 2e anneau qui
 * grandit jusqu'au bord au moment du coup (comme la mèche du Kamikaze), en rouge du regard ; au
 * coup, anneau de choc.
 */
export const SLAM_TELEGRAPH = {
  startAlpha: 0.7,
  fillColor: '#ff3b3b',
  shockColor: '#ff6a5a',
  look: { ...FUSE_TELEGRAPH.look, emberSize: 6, emberSpacing: 11 },
} as const;

/**
 * Barres de PV dans le monde : cadre `bar-body` et remplissage `bar-red` du pack Dark Ages (comme
 * la barre du HUD), rectangles en secours. Élites, et le joueur seulement s'il est blessé (le boss a
 * sa grande barre dans le HUD : retour de jeu, une seule barre suffit).
 */
export const HP_BARS = {
  /** `scale` : agrandissement des pixels du pack (×2 comme les sprites) ; `offset` : px d'écart */
  elite: { width: 100, scale: 2, offset: 6 },
  /** Boucliers des résistances à gauche de la barre des élites : taille (px) et écart */
  resistIcon: { size: 16, gap: 4 },
  player: { width: 44, scale: 1, offset: 6 },
  /**
   * Traînée : la part perdue reste claire `hold` s, puis fond vers les PV ; vitesse = `rate` × l'écart
   * par seconde, au moins `minRate` × PV max par seconde (elle finit toujours par rattraper).
   */
  trail: { hold: 0.35, rate: 4, minRate: 0.15, color: '#ffe3a3' },
  /** Secours sans le pack (tests, pack absent) */
  fallback: { background: '#1a1a1a', fill: '#e5484d', outline: '#000', height: 5 },
} as const;

/** Apparence d'une boule des Orbes runiques (weapons/orbArt.ts) */
export interface OrbSkin {
  /** Matière : pierre à rune, sphère à sceau, bandes, continents, cratères, foudre */
  readonly matter: 'rune' | 'sigil' | 'bands' | 'land' | 'craters' | 'spark';
  /** De l'ombre à la lumière */
  readonly tones: readonly string[];
  /** Contour, lumière (rune, fissures, traînée), queue de la traînée */
  readonly edge: string;
  readonly light: string;
  readonly edgeGlow: string;
  /** Anneau de planète : bords, milieu */
  readonly ring?: readonly [string, string];
  /** Images par s (elle tourne sur elle-même) */
  readonly fps: number;
  /** Longueur de la traînée, en rayons de la boule */
  readonly trail: number;
}

const RUNE_ORB: OrbSkin = {
  matter: 'rune',
  tones: ['#3a1a66', '#5b2c9a', '#8246cc', '#a96cf0'],
  edge: '#241040',
  light: '#f6e6ff',
  edgeGlow: '#a45cf0',
  fps: 0,
  trail: 4.5,
};

const PLANET = {
  matter: 'bands',
  light: '#ffe7a8',
  edgeGlow: '#c98a3a',
  fps: 5,
  trail: 1.8,
} as const;

export const ORB_LOOKS = {
  base: RUNE_ORB,
  /**
   * Orbes géants : grosses sphères d'améthyste gravées d'un sceau. Une seule face, la même pour
   * toutes et à tout instant (retour de jeu : en tournant, elles changeaient sans arrêt de dessin).
   */
  giant: {
    matter: 'sigil',
    tones: ['#34104e', '#5c1e86', '#8a34bc', '#bd62e8'],
    edge: '#1e0830',
    light: '#ffe0ff',
    edgeGlow: '#e84cf4',
    fps: 0,
    trail: 3,
  },
  /** Tempête d'orbes : foudre bleutée */
  storm: {
    matter: 'spark',
    tones: ['#5a4ae0', '#8f8cff', '#c9dcff', '#ffffff', '#ffffff'],
    edge: '#3a2aa8',
    light: '#e6f0ff',
    edgeGlow: '#7f7bff',
    fps: 16,
    trail: 5,
  },
  /** Ceinture runique : pierres claires aux runes d'or */
  belt: {
    ...RUNE_ORB,
    tones: ['#2c1c78', '#4a34b4', '#7358e0', '#a08cff'],
    edge: '#160c48',
    light: '#ffe9a0',
    edgeGlow: '#8f78ff',
    trail: 6,
  },
  /** Système solaire : une planète par orbe, dans cet ordre */
  planets: [
    { ...PLANET, tones: ['#6a3a1c', '#a8683a', '#dba56a', '#f7dcae'], edge: '#3c1e10' },
    {
      ...PLANET,
      matter: 'land',
      tones: ['#12336e', '#1f5fb4', '#3f9ad8', '#7ed07a', '#c8f0a0'],
      edge: '#0a1c44',
    },
    {
      ...PLANET,
      tones: ['#7a5a1e', '#b88c34', '#e6c264', '#fff0b4'],
      edge: '#46320e',
      ring: ['#cfae6a', '#fff0c4'],
    },
    {
      ...PLANET,
      matter: 'craters',
      tones: ['#5a1a14', '#983222', '#cf5a34', '#f59a62'],
      edge: '#340e0c',
    },
    {
      ...PLANET,
      tones: ['#134a5c', '#23808e', '#58bcc0', '#c0f4ea'],
      edge: '#0a2a36',
      ring: ['#6ab8c0', '#d8fff8'],
    },
    {
      ...PLANET,
      matter: 'craters',
      tones: ['#3c2458', '#6a4290', '#9c70c4', '#d8b4f0'],
      edge: '#221236',
    },
  ] as readonly OrbSkin[],
  moon: {
    ...PLANET,
    matter: 'craters',
    tones: ['#5c5a66', '#8c8a92', '#c0bcb8', '#f4ecd8'],
    edge: '#34323c',
    trail: 3.5,
  },
} as const satisfies Record<string, OrbSkin | readonly OrbSkin[]>;

/** Runes gravées, 5 × 5 pixels */
export const ORB_RUNES: readonly (readonly string[])[] = [
  ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  ['..#..', '.###.', '#.#.#', '..#..', '..#..'],
  ['#.#..', '##...', '#.#..', '##...', '#....'],
  ['.###.', '#...#', '..#..', '#...#', '.###.'],
  ['#...#', '.#.#.', '..#..', '.###.', '..#..'],
  ['####.', '...#.', '..#..', '.#...', '.####'],
];

/** Sceau des Orbes géants, 7 × 7 pixels : symétrique, il se lit pareil dans tous les sens */
export const ORB_SIGIL: readonly string[] = [
  '...#...',
  '..###..',
  '.##.##.',
  '##.#.##',
  '.##.##.',
  '..###..',
  '...#...',
];

export const ORB_ART = {
  /** px d'écran par pixel d'une boule, et rayon peint au plus (au-delà, agrandi) */
  pixel: 2,
  maxRadius: 24,
  /** Place autour de la boule (anneau, piques), en rayons */
  margin: 1.85,
  frames: 8,
  trailStep: 5,
  trailPixel: 4,
  arcFps: 15,
  arcChance: 0.65,
  arcJitter: 46,
  sun: { rays: 16, inner: 24, outer: 58, pixel: 4, colors: ['#fff3b4', '#ffc24a', '#f0782a'] },
  /** Runes de la Ceinture : une tous les `gap` px */
  band: { gap: 78, pixel: 4 },
  /** Orbites en pointillés : écart, opacité */
  orbitGap: 16,
  orbitAlpha: 0.35,
};

/**
 * Trait arcanique, une direction artistique par forme de l'arme (2026-12-26) : éclat de cristal
 * qui sème des runes ; Trait éclaté : cristal fêlé prêt à
 * éclater ; Feu d'artifice : une vraie fusée. Le Trait perçant et la Lance du néant : LANCE_LOOKS.
 * Couleurs du plus sombre (contour) au plus clair.
 */
export const BOLT_LOOKS = {
  arcane: { colors: ['#10204a', '#2f62d8', '#5ab0ff', '#e8f6ff'], turns: 32, frames: 1 },
  burst: { colors: ['#3a1040', '#b8429a', '#ff8fd6', '#fff0c8'], turns: 1, frames: 3 },
  rocket: { colors: ['#2a1210', '#c8322e', '#f4e2c0', '#ffc83a'], turns: 32, frames: 1 },
} as const satisfies Record<
  string,
  { colors: readonly [string, string, string, string]; turns: number; frames: number }
>;
export type BoltLookName = keyof typeof BOLT_LOOKS;

/** Forme de l'arme (mutation, sinon arme) → son dessin ; absente : disque à la couleur de l'arme */
export const BOLT_LOOK_OF: Readonly<Record<string, BoltLookName>> = {
  arcaneBolt: 'arcane',
  burstBolt: 'burst',
};

export const BOLT_ART = {
  /** Pixels d'art entre le centre et le bord de la zone de contact */
  radius: 3,
  /** Demi-côté de l'image peinte (pixels d'art) */
  half: 14,
  /** Images par seconde (cristal qui palpite) */
  fps: 16,
  /** px : côté d'un pixel de traînée */
  pixel: 2,
  /** px : une rune tous les…, visible sur… derrière le Trait arcanique */
  runeEvery: 34,
  runeTrail: 100,
  /** px : longueur des autres traînées */
  trail: 46,
  rocketTrail: 70,
  sparkTrail: 26,
} as const;

/** Explosions du Trait éclaté (éclats de cristal) et du Feu d'artifice (bouquet), dessinées */
export const BURST_LOOKS = {
  shards: { life: 0.42, count: 12, colors: ['#8a2c86', '#ff8fd6', '#fff0c8'] },
  /** Zéro absolu : un gelé éclate */
  ice: { life: 0.42, count: 12, colors: ['#3f7fc4', '#9fdcff', '#ffffff'] },
  bloom: { life: 0.55, count: 14, colors: ['', '', '#ffffff'] },
} as const;
export type BurstLookName = keyof typeof BURST_LOOKS;

/**
 * Losanges allongés, dessinés par le code : la Lance du néant, et le Trait perçant qui la
 * précède, plus petit et bleu (2026-12-26 ; un foret avait été essayé : pas aimé).
 */
export const LANCE_LOOKS = {
  void: {
    /** Demi-longueur et demi-largeur de la lance, en rayons du projectile (zone de contact) */
    length: 4,
    width: 1.5,
    outer: '#3a1060',
    core: '#f4eaff',
    /** Traînée : nombre de losanges, écart (en demi-longueurs) et opacité du premier */
    trail: 3,
    trailGap: 1.1,
    trailAlpha: 0.6,
  },
  piercing: {
    length: 4.2,
    width: 1.1,
    outer: '#2c7be0',
    core: '#f2fbff',
    trail: 4,
    trailGap: 0.8,
    trailAlpha: 0.55,
  },
} as const;

/**
 * Éclair en chaîne : chaque saut est un trait brisé qui s'efface en `life` s. `jag` : écart
 * maximal (px) des coudes de part et d'autre de la ligne droite ; `segments` : coudes par saut.
 */
export const CHAIN_LOOK = {
  life: 0.2,
  jag: 7,
  segments: 4,
  outerWidth: 3,
  innerWidth: 1,
  innerColor: '#ffffff',
} as const;

/** Braises de feu (couleurs : clair, moyen, sombre) de la Bête de feu */
const BEAST_FIRE_COLORS = ['#fff1a8', '#ff8a2a', '#8a2a10'] as const;

/**
 * Bond de la Bête de feu : disque très léger sur la zone d'impact, anneau fixe à son bord, et un
 * 2e anneau qui grandit jusqu'au bord à l'impact (comme la mèche du Kamikaze, en orange). En l'air,
 * elle monte de `leap.height` px au sommet ; son ombre reste au sol.
 */
export const LEAP_TELEGRAPH = {
  startAlpha: 0.7,
  fillColor: '#ff6a1a',
  /** Ombre au sol pendant le saut : opacité, largeur et hauteur (× rayon de la hitbox) */
  shadowAlpha: 0.35,
  shadowWidth: 1,
  shadowHeight: 0.35,
  look: {
    colors: BEAST_FIRE_COLORS,
    fillAlpha: 0,
    emberSpacing: 11,
    emberSize: 6,
    emberInset: 0,
    spin: 1.5,
    sparksPerSecond: 0,
    sparkColor: '#ff8a2a',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  } satisfies AuraLook,
} as const;

/**
 * Souffle de la Bête de feu, annonce : bords du cône et arc du bout en pointillés de braises
 * (carrés de `pixel` px tous les `dotSpacing` px), qui suivent le joueur pendant la visée puis se
 * figent et clignotent (`lockBlink` Hz) ; disque très léger dans le cône. Pendant le souffle :
 * cône teinté (la zone qui brûle) sous les flammes du pack.
 */
export const BREATH_LOOK = {
  colors: BEAST_FIRE_COLORS,
  pixel: 6,
  dotSpacing: 13,
  aimAlpha: 0.95,
  lockBlink: 8,
  fillColor: '#ff6a1a',
  /** Cône pendant la visée, puis pendant le verrou */
  aimFillAlpha: [0.16, 0.3],
  // Cône teinté pendant le souffle, seulement sans les effets du pack
  fireFillAlpha: 0.18,
} as const;

/** Flèches au bord de l'écran (portail du duel, bâtiments de la quête) */
export const EDGE_ARROW = {
  margin: 36,
  /** Plus grande en haut et en bas : le HUD (PV, timer, ulti) cacherait la flèche */
  marginY: 104,
  size: 14,
  labelGap: 22,
  font: '12px DungeonMode, monospace',
} as const;

/** Crypte (data/crypt.ts) : pierre noire et rouge, pour la distinguer du donjon de loin */
export const CRYPT_LOOK = {
  top: '#1c1620',
  rim: '#6a4a52',
  rimWidth: 4,
  /** Voile sur les briques du pack */
  wash: 'rgba(22, 4, 18, 0.45)',
  floorTint: 'rgba(40, 8, 24, 0.45)',
  ritualFloor: '#1a1018',
  shadow: 'rgba(0, 0, 0, 0.45)',
  shadowHeight: 14,
  gable: '#2a1c26',
  slateLight: ['#3a2a36', '#443040', '#4e2a34'],
  slateDark: ['#281c28', '#302230', '#3a1e28'],
  slateJoint: '#140e16',
  spike: '#a8283a',
  carpet: '#7a1624',
  carpetDark: '#5a0e18',
  carpetEdge: '#b8893c',
  statue: '#8a8490',
  tomb: '#4a434e',
  tombLight: '#6a6270',
  bloodColor: '#8a1420',
  bloodDark: '#560c16',
  /** Taches : x, y (cases), rayon (px) */
  blood: [
    [-3.4, 1.2, 18],
    [2.8, -3.2, 22],
    [4, 0, 12],
    [-2.6, -4, 12],
  ],
  runeOff: '#4a1c26',
  runeLit: '#ffd0a0',
  runes: [
    ['#.#', '#.#', '###', '.#.', '.#.'],
    ['.#.', '###', '.#.', '#.#', '#.#'],
    ['##.', '#.#', '##.', '#..', '#..'],
    ['#..', '##.', '#.#', '##.', '#..'],
    ['###', '..#', '.#.', '#..', '###'],
    ['#.#', '.#.', '.#.', '.#.', '#.#'],
    ['.#.', '#.#', '.#.', '.#.', '###'],
    ['###', '#..', '##.', '#..', '#..'],
    ['..#', '.##', '#.#', '.##', '..#'],
    ['###', '.#.', '.#.', '#.#', '#.#'],
  ],
  /** px entre la salle et le seuil : le toit s'efface en les franchissant */
  roofFade: 128,
  frameTime: 0.16,
} as const;

/** Rituel : l'écran rougit pendant qu'on tient, puis un flash */
export const RITUAL_LOOK = {
  color: '#c81e2c',
  veil: 0.28,
  /** s du flash final */
  flash: 1,
} as const;

/** L'autre monde : l'île qui s'effondre, les annonces du Prince des démons */
export const ABYSS_LOOK = {
  embers: 90,
  /** s de chute de l'anneau perdu */
  fall: 1.6,
  lostColor: '#ff2a1c',
  lostAlpha: 0.3,
  /** ms par image pour peindre l'île pendant le rituel */
  prepareBudget: 4,
  edge: {
    colors: ['#ffe0a0', '#ff6a2a', '#8a1a10'],
    fillAlpha: 0,
    emberSpacing: 10,
    emberSize: 6,
    emberInset: 6,
    spin: 0.3,
    sparksPerSecond: 0,
    sparkColor: '#ff6a2a',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  },
} as const satisfies { edge: AuraLook } & Record<string, unknown>;

export const PRINCE_LOOK = {
  danger: '#ff3a2c',
  slash: '#ff9a80',
  slashFor: 0.3,
  flameStep: 44,
  eclipseRadius: 60,
  look: {
    colors: ['#ffd0a0', '#ff3a4c', '#6a0a1a'],
    fillAlpha: 0,
    emberSpacing: 11,
    emberSize: 6,
    emberInset: 5,
    spin: 1.2,
    sparksPerSecond: 0,
    sparkColor: '#ff6a2a',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  },
} as const satisfies { look: AuraLook } & Record<string, unknown>;

/** Les 6 sorts du Prince ajoutés en 0.6.3 (scenes/game/princeSpells.ts) : feu ou vide violet */
export const SPELL_LOOK = {
  hot: '#ffb060',
  safe: '#9ff0d8',
  edge: '#120810',
  steel: '#b9b2c4',
  steelDark: '#5c5468',
  void: '#7a2be0',
  voidLight: '#d6a4ff',
  voidDark: '#1c0a30',
  deadEye: '#17101c',
  /** s */
  shatterFor: 0.4,
  implodeFor: 0.5,
  smiteFor: 0.5,
  /** Part de l'annonce des Reflets où les griffes du vrai se dévoilent */
  revealAt: 0.5,
  /** Flammes du mur et du Jugement : couleur, hauteur et largeur (px), de l'arrière vers l'avant */
  wallFlames: [
    ['#8a1a10', 76, 16],
    ['#ff5a1e', 52, 12],
    ['#ffd884', 26, 8],
  ],
  ring: {
    colors: ['#f0d8ff', '#9a48ff', '#3c1470'],
    fillAlpha: 0,
    emberSpacing: 11,
    emberSize: 6,
    emberInset: 5,
    spin: -1.2,
    sparksPerSecond: 0,
    sparkColor: '#9a48ff',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  },
} as const satisfies { ring: AuraLook } & Record<string, unknown>;

/** Bâtiments de la quête du cran IV */
export const QUEST_LOOK = {
  /** Pixels du pack × 2, comme les persos et le sol */
  scale: 2,
  /** px : plus loin que ça de l'écran, un bâtiment n'est pas dessiné */
  reach: 220,
  /** La même chose pour la crypte, bien plus grande (allée comprise) */
  cryptReach: 480,
  /** px du nom au-dessus du bas du mur */
  nameUp: 190,
  cryptNameUp: 410,
  /** px de son centre : on la voit déjà, sa flèche s'efface */
  cryptArrowFrom: 480,
  frameTime: 0.16,
  /** Consigne ou état du défi en cours : px au-dessus du bas de l'écran (en haut, les flèches et le timer) */
  textBottom: 52,
  textFont: '16px DungeonMode, monospace',
  textColor: '#fff2d0',
  messageColor: '#ffd54f',
  /** s d'affichage de « Défi réussi » */
  messageFor: 3.5,
  /** Clé trouvée : montrée au-dessus de la tête, s */
  keyFor: 3.5,
  keyColor: '#ffd54f',
  keyShade: '#1a1018',
  keyBits: ['.###.......', '#...#......', '#...#######', '#...#...#.#', '.###....#.#'],
  slabNext: '#ffd54f',
  slabRest: '#a04a3c',
  /** s pendant lesquelles les flèches portent le nom des bâtiments */
  namedFor: 15,
} as const;

/**
 * Donjon du duel : portail (disque sombre, 2 anneaux de braises violettes qui tournent en sens
 * inverse et respirent ; clignote ses `blinkLast` dernières s), flèche au bord de l'écran quand il
 * est hors champ (`arrowMargin` px du bord, triangle de `arrowSize` px) ; arène : nuit au-delà du
 * mur, mur épais, cercles rituels rouges au sol.
 */
export const DUEL_LOOK = {
  /** Porte debout, par-dessus la horde : demi-largeur et demi-hauteur, taille d'un pixel (px) */
  gate: { halfW: 56, halfH: 84, pixel: 4, alpha: 0.92, spin: 2.2, arms: 3 },
  /** Du fond au plus clair, puis le bord et le contour */
  gateColors: ['#12061f', '#3a1470', '#7a35d8', '#cf9bff'],
  gateRim: ['#f4e2ff', '#b14cff'],
  gateOutline: '#0a0410',
  gateFont: '16px DungeonMode, monospace',
  /** Cercle au sol autour d'elle (px), et étincelles qui en montent (nombre, hauteur) */
  gateGround: 84,
  gateSparks: 16,
  gateSparkRise: 150,
  blinkLast: 10,
  arrowColor: '#b14cff',
  outside: '#07040a',
  wallWidth: 18,
  wallColor: '#2a1a24',
  wallRim: '#5a2a3a',
  ritualRadii: [70, 150, 240],
  ritualAlpha: 0.35,
  portalLook: {
    colors: ['#f0d0ff', '#b14cff', '#5a1a8a'],
    fillAlpha: 0,
    emberSpacing: 11,
    emberSize: 6,
    emberInset: 4,
    spin: 2,
    sparksPerSecond: 0,
    sparkColor: '#b14cff',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  } satisfies AuraLook,
  ritualLook: {
    colors: ['#ff9a8a', '#c8323c', '#5a0e18'],
    fillAlpha: 0,
    emberSpacing: 10,
    emberSize: 4,
    emberInset: 0,
    spin: 0.15,
    sparksPerSecond: 0,
    sparkColor: '#c8323c',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  } satisfies AuraLook,
} as const;

/**
 * Pluie de lames du Champion : cercles marqués sous le joueur, comme le bond de la Bête de feu
 * mais en rouge acier (disque léger, anneau fixe, anneau qui grandit jusqu'au bord à l'impact).
 */
export const BLADE_RAIN_LOOK = {
  startAlpha: 0.7,
  fillColor: '#d8323c',
  look: {
    colors: ['#ffe0d0', '#d8323c', '#5a0e18'],
    fillAlpha: 0,
    emberSpacing: 11,
    emberSize: 6,
    emberInset: 0,
    spin: -1.5,
    sparksPerSecond: 0,
    sparkColor: '#d8323c',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  } satisfies AuraLook,
} as const;

/**
 * Arrivée des cartes de super mutation (récompense du duel, 0.4 bloc E, étape 3) : la carte n
 * commence son animation à `start + n × stagger` s et dure `duration` s ; elle est révélée
 * (retournée ou posée) à la moitié, avec le son `card-reveal`. Le choix est bloqué jusqu'à la
 * fin de la dernière : à la fin du duel on clique encore, il ne faut pas choisir sans avoir lu.
 * Le CSS lit ces durées (variables posées par LevelUpOverlay) : une seule source.
 */
export const SUPER_CARD_ARRIVAL = {
  start: 0.45,
  stagger: 0.25,
  duration: 0.5,
  /** Le titre « DUEL GAGNÉ » tombe et claque juste avant la première carte */
  titleLead: 0.15,
  /** Après le choix : la carte choisie s'allume, les autres tombent, puis retour dans le monde */
  outro: 0.3,
} as const;

/** Fin de l'arrivée de `count` cartes, en s depuis l'ouverture de l'écran. */
export function superCardsArrivalEnd(count: number): number {
  const { start, stagger, duration } = SUPER_CARD_ARRIVAL;
  return start + Math.max(0, count - 1) * stagger + duration;
}

/** Moment où la carte `index` est révélée (moitié de son animation). */
export function superCardRevealAt(index: number): number {
  const { start, stagger, duration } = SUPER_CARD_ARRIVAL;
  return start + index * stagger + duration / 2;
}

/**
 * Jugement (super mutation de l'Orage) : arcs entre zones (éclair des ricochets étiré, en
 * boucle, `speed` × sa vitesse) et nuage pixel au-dessus du joueur.
 */
export const JUDGEMENT_LOOK = {
  alpha: 0.9,
  speed: 0.8,
  thickness: 0.7,
  cloud: {
    /** px : demi-largeur et demi-hauteur de la zone où l'on dessine le nuage */
    halfWidth: 72,
    halfHeight: 36,
    /** px : taille d'un carré */
    pixel: 4,
    /** Bosses du nuage : x, y (px, depuis son centre), rayon */
    puffs: [
      [-40, 8, 20],
      [-16, -6, 26],
      [14, -12, 24],
      [38, 4, 22],
      [0, 10, 22],
    ],
    outline: '#120e1c',
    under: '#2c2542',
    body: '#4a4268',
    top: '#7c73a8',
    /** Couleurs du nuage éclairé par une foudre (tout le nuage, d'un coup) */
    lit: { under: '#4a4a78', body: '#7a7cb4', top: '#b4bce8' },
    /** s : durée de l'éclair dans le nuage après une foudre */
    flash: 0.1,
    shadowAlpha: 0.18,
  },
} as const;

/**
 * Ciel de flèches (super mutation de la Volée) : flèches du pack ×`scale` (en plus de leur
 * échelle normale), ombre en chute, flèches plantées (`buried` px dans le sol, penchées de
 * `tilt` rad par cran, sur 7 crans), fondu des `fadeOut` dernières s.
 */
export const RAIN_LOOK = {
  scale: 1.5,
  shadowRadius: 7,
  shadowAlpha: 0.35,
  buried: 5,
  tilt: 0.07,
  fadeOut: 0.25,
} as const;

/**
 * Ogive (super mutation des Mines) : anneau de danger rouge en pointillés à sa vraie portée (il
 * grandit pendant l'armement), lumière qui clignote de plus en plus vite jusqu'à l'explosion
 * automatique, anneau de choc ; tapis de flammes : un patch au centre, `rings` couronnes de
 * patchs (× rayon du tapis : distance, taille de chaque patch, nombre).
 */
export const OGIVE_LOOK = {
  ringColor: '#ff3b30',
  ringAlpha: 0.55,
  /** Hz du clignotement : du début à la fin de l'attente */
  blinkHz: [3, 14],
  shockColor: '#ff7a3a',
  centerPatch: 0.34,
  rings: [
    { distance: 0.45, patch: 0.3, count: 6 },
    { distance: 0.78, patch: 0.26, count: 9 },
  ],
} as const;

/**
 * Forêt vivante : lianes aux pieds d'un ennemi enraciné (carrés de `pixel` px, `height` carrés
 * de haut, écartées de `spread` × son rayon, `minSpread` px au moins).
 */
export const ROOT_LOOK = {
  pixel: 3,
  height: 5,
  spread: 0.8,
  minSpread: 7,
  dark: '#2f5a1f',
  light: '#4f8f2f',
  tip: '#8fd14f',
} as const;

/** Coup d'estoc (systems/thrustArt.ts) ; durées en s, tailles en px */
export interface ThrustLook {
  readonly pixel: number;
  readonly life: number;
  /** La lance atteint le bout de la portée, puis reste entière jusqu'à `hold` */
  readonly lunge: number;
  readonly hold: number;
  /** Distance du joueur où elle commence, et demi-épaisseur */
  readonly start: number;
  readonly width: number;
  /** Du bord vers le cœur */
  readonly lance: readonly string[];
  /** Ondes en V : où (part de la portée), couleur, durée, recul des bords par px de côté */
  readonly waves: readonly number[];
  readonly wave: string;
  readonly waveTime: number;
  /** Épaisseur à la pointe, en pixels */
  readonly waveWidth: number;
  readonly sweepBack: number;
  readonly streaks: number;
  /** Étoile du bout : branches, éclats */
  readonly impact: number;
  readonly impactTime: number;
  readonly shards: number;
  /** Halos traversés (Percée céleste) : où, rayon max */
  readonly halos: readonly number[];
  readonly haloTime: number;
  readonly haloMax: number;
  readonly haloFront: string;
  readonly haloBack: string;
  readonly stars: number;
}

const ESTOC: ThrustLook = {
  pixel: 4,
  life: 0.36,
  lunge: 0.09,
  hold: 0.15,
  start: 34,
  width: 22,
  lance: ['#c8782a', '#ffd98a', '#ffffff'],
  waves: [0.42, 0.7, 1],
  wave: '#ffe7b0',
  waveTime: 0.24,
  waveWidth: 6,
  sweepBack: 0.7,
  streaks: 10,
  impact: 60,
  impactTime: 0.2,
  shards: 10,
  halos: [],
  haloTime: 0,
  haloMax: 0,
  haloFront: '',
  haloBack: '',
  stars: 0,
};

export type ThrustLookName = 'estoc' | 'celestial' | 'rebound';

export const THRUST_LOOKS: Readonly<Record<ThrustLookName, ThrustLook>> = {
  estoc: ESTOC,
  /** Percée céleste : lance de lumière bleu ciel et or, qui traverse des halos */
  celestial: {
    ...ESTOC,
    life: 0.55,
    lunge: 0.13,
    hold: 0.24,
    width: 24,
    lance: ['#3f7fd8', '#8fd0ff', '#ffe9a0', '#ffffff'],
    waves: [0.97],
    wave: '#bfe6ff',
    waveTime: 0.3,
    sweepBack: 0.4,
    streaks: 16,
    impact: 80,
    impactTime: 0.3,
    shards: 16,
    halos: [0.18, 0.38, 0.6, 0.82],
    haloTime: 0.36,
    haloMax: 110,
    haloFront: '#ffe9a0',
    haloBack: '#c99a3a',
    stars: 22,
  },
  /** Ses rebonds : la même lumière, courte et sans halo (jusqu'à 5 par coup) */
  rebound: {
    ...ESTOC,
    start: 0,
    width: 14,
    lance: ['#3f7fd8', '#8fd0ff', '#ffffff'],
    waves: [0.97],
    wave: '#bfe6ff',
    waveWidth: 4,
    streaks: 4,
    impact: 36,
    shards: 6,
  },
};

/** Baliste (super mutation de la Flèche lourde) : anneau de choc de l'explosion du carreau */
export const BALLISTA_LOOK = {
  shockColor: '#e8d2a8',
};

/** Ouragan d'acier : tornade dessinée par le code sans le pack (arcs qui tournent, rad/s) */
export const QUAKE_LOOK = {
  /** Front en carrés de `pixel` px, un tous les `step` px : rang de devant, rang de derrière */
  colors: ['#ffe9b8', '#a86a34'],
  pixel: 6,
  step: 8,
  /** s pour effacer le bord une fois au bout */
  ringFade: 0.15,
  /** Sans le pack : pavés qui sautent (px, s) */
  block: 14,
  jump: 14,
  life: 0.45,
};

/** Couleurs d'une crevasse, du plus sombre au plus clair pour `depth` (le fond) */
export interface RiftPalette {
  readonly depth: readonly [string, string, string, string, string];
  /** Chaleur du bord du fond, et ce que le milieu y ajoute (0 à 1 : quelle couleur de `depth`) */
  readonly heat: number;
  readonly core: number;
  /** `core` une fois la fente ouverte depuis `coolTime` s : plus sombre, la horde se lit dessus */
  readonly coolCore: number;
  /** Paroi visible en haut de la fente, du bord vers le fond */
  readonly wall: readonly [string, string, string];
  /** Dalles soulevées : claire, normale, ombre */
  readonly stone: readonly [string, string, string];
  /** Sol autour */
  readonly glow: string;
  /** Jets et braises, de la base à la pointe ; les 2 premières servent au front de l'onde */
  readonly jet: readonly [string, string, string];
}

/** Faille : fente pleine de lave */
export const LAVA_RIFT: RiftPalette = {
  depth: ['#3d0f08', '#8a2410', '#cf4c16', '#f0913a', '#ffe0a0'],
  heat: 0.12,
  core: 0.5,
  coolCore: 0.08,
  wall: ['#a5603a', '#6b341f', '#3a160e'],
  stone: ['#d9a878', '#8f6246', '#4c3026'],
  glow: '#ff6a1f',
  jet: ['#fff3b4', '#ffae34', '#e0480f'],
};

/** Gouffre : un vide sans fond, traversé d'éclairs violets */
export const ABYSS_RIFT: RiftPalette = {
  depth: ['#07030f', '#130a2b', '#34186c', '#8145e8', '#e4d2ff'],
  heat: 0.3,
  core: -0.15,
  coolCore: -0.2,
  wall: ['#8f7cc0', '#4b3a7d', '#1d1238'],
  stone: ['#b9aecf', '#6d6288', '#37304c'],
  glow: '#7b3fe0',
  jet: ['#e4d2ff', '#a06bff', '#5a26b8'],
};

/** Séisme : pierre ocre, lumière dorée */
export const QUAKE_CRATER: RiftPalette = {
  depth: ['#3a2210', '#7d4a18', '#c98422', '#ffc84e', '#fff6cf'],
  heat: 0,
  core: 0,
  coolCore: 0,
  wall: ['#8a6a44', '#5a4128', '#2c1d10'],
  stone: ['#d2b182', '#80684a', '#3f3022'],
  glow: '#ffb03a',
  jet: ['#fff6cf', '#ffc84e', '#b8741e'],
};

/** Cataclysme : énergie turquoise sous la roche (froide, les démons rouges se lisent dessus) */
export const CATACLYSM_CRATER: RiftPalette = {
  depth: ['#04262c', '#0a5a62', '#16a5a0', '#5cf0d8', '#eafff8'],
  heat: 0,
  core: 0,
  coolCore: 0,
  wall: ['#6f8f95', '#3c5a63', '#152a30'],
  stone: ['#a9c2c4', '#566f76', '#263a42'],
  glow: '#25d6c4',
  jet: ['#eafff8', '#5cf0d8', '#128a8c'],
};

/** Cratère du Séisme et du Cataclysme (weapons/quakeArt.ts) */
export const QUAKE_ART = {
  /** Rayon du 1er cercle, en pixels d'art (220 px à l'écran : pixels de 4) */
  artRadius: 55,
  /** px d'art entre deux centres de dalle */
  slab: 11,
  /** s après l'arrivée du front : brûlant, puis refroidi, puis effacé */
  hotTime: 0.12,
  linger: 0.9,
  fadeTime: 0.45,
  /** Blocs qui se dressent : un cercle tous les `ringEvery` px, un bloc tous les `every` px */
  blocks: { ringEvery: 55, every: 34, width: 20, height: 40, time: 0.4 },
  jets: { every: 55, height: 64, time: 0.4 },
};

/** Crevasse (weapons/riftArt.ts) : `zoneHeight` px d'art = la largeur de la fente. */
export const RIFT_LOOK = {
  /** Taille de l'image par rapport à la zone : la fente visible en couvre environ les trois quarts */
  share: 1.2,
  /** Une fois refroidie, elle laisse voir le sol */
  coolAlpha: 0.8,
  art: { width: 320, height: 40, zoneHeight: 28 },
  /** px d'art par tranche copiée */
  slice: 5,
  frames: 8,
  fps: 10,
  /** s : un point s'ouvre, reste chauffé à blanc, puis la fente se referme (éclair à la fin) */
  openTime: 0.09,
  hotTime: 0.07,
  coolTime: 0.35,
  closeTime: 0.3,
  flashTime: 0.09,
  /** Part d'ouverture en plus au moment où ça craque */
  pop: 0.35,
  /** Taille d'un pixel des jets et des braises */
  pixel: 4,
  /** Un jet tous les `jetEvery` px */
  jetEvery: 60,
  jetTime: 0.35,
  jetHeight: 34,
  emberRate: 0.7,
  emberRise: 30,
  dustRate: 1.4,
};

/**
 * Bouclier de Garde autour du joueur : `dots` carrés dorés qui tournent quand il est prêt ; plus
 * gros et plus vifs pendant l'instant d'invincibilité après un blocage.
 */
export const GUARD_LOOK = {
  radius: 30,
  dots: 12,
  size: 4,
  color: '#ffd76a',
  alpha: 0.6,
  spin: 0.8,
  protectSize: 6,
  protectRadius: 36,
  blockSize: 150,
};

/** Ogive éveillée : aspiration, `arms` bras en spirale de `dots` carrés vers la bombe */
export const IMPLODE_LOOK = {
  arms: 10,
  dots: 6,
  size: 10,
  /** rad parcourus autour du centre pendant le trajet */
  twist: 1.6,
  colors: ['#ffd36b', '#ff7a3a', '#ff3b30'],
};

/** Relique d'une arme rare : halo de points au sol, étincelles, icône qui flotte */
export const RELIC_LOOK = {
  light: '#ffe27a',
  dark: '#e0409c',
  /** s cachée : la colonne de lumière (ou l'explosion d'ombre) d'abord */
  hidden: 0.35,
  beamSize: 200,
  shadowSize: 300,
  /**
   * Grand rayon du ciel jusqu'à la relique (retour de jeu : « big, pour bien voir ») : il s'ouvre,
   * reste plein, puis se resserre en un trait fin qui la signale tant qu'elle est au sol.
   */
  pillar: {
    /** px au plus large, puis en trait fin */
    width: 150,
    thin: 10,
    /** s : ouverture, plein, resserrement */
    open: 0.12,
    hold: 1,
    close: 0.5,
    /** px d'une marche des bords (pixels nets, pas de flou) */
    step: 8,
    /** Du bord au cœur : part de la largeur, opacité */
    bands: [
      { share: 1, alpha: 0.25 },
      { share: 0.66, alpha: 0.45 },
      { share: 0.34, alpha: 0.9 },
    ],
    thinAlpha: 0.5,
    lightCore: '#fffbe6',
    darkCore: '#ffd0ec',
  },
  dots: 20,
  dot: 4,
  ringX: 34,
  ringY: 13,
  spin: 0.8,
  sparks: 8,
  rise: 60,
  float: 30,
  icon: 48,
} as const;

/** Ceinture runique éveillée : traits qui traversent l'écran */
export const BELT_BOLT_LOOK = { length: 60, width: 12, core: '#ffffff' };

/** Forêt vivante éveillée : épines qui partent d'une ronce, tout autour */
export const THORN_LOOK = {
  count: 18,
  length: 26,
  width: 9,
  dark: '#1f3d14',
  light: '#b6f06a',
};

/** Bowling de glace : traînée de carrés derrière un ennemi lancé */
export const ICE_SLIDE_LOOK = {
  steps: 7,
  /** s de trajet entre deux carrés */
  gap: 0.022,
  size: 0.9,
  colors: ['#ffffff', '#c8efff', '#7cc8f0'],
  alpha: 0.75,
};

/** Fléau : chaîne souple, et effet des coups forts */
export const FLAIL_LOOK = {
  /**
   * Chaîne souple : part de vitesse gardée par update (le reste : frottement au sol), passes pour
   * tenir la longueur des maillons, et mou au plus (1.12 = 12 % plus longue que la ligne droite)
   */
  ropeKeep: 0.9,
  ropePasses: 8,
  ropeSlack: 1.12,
  /** px : la chaîne commence au bord du perso */
  chainStart: 14,
  /** Largeur de l'effet d'un coup fort (× rayon de la boule), et s entre deux pour une boule */
  fxSize: 3.2,
  fxGap: 0.2,
};

/** Apparence d'une forme du Fléau (dessin : weapons/flailArt.ts) */
export interface FlailSkin {
  readonly head: 'spikes' | 'iron' | 'molten' | 'beast';
  /** Tête vivante (FLAIL_HEADS) : elle regarde là où elle frappe et ouvre la gueule */
  readonly beast?: 'hydra' | 'hound';
  /** Corps de la boule, du sombre au clair */
  readonly tones: readonly string[];
  /** Piques et bandes de métal, du sombre au clair */
  readonly steel: readonly string[];
  readonly edge: string;
  readonly light: string;
  /** Rainure magique, rouille ou lave */
  readonly glow: string;
  /** Couleurs des lettres de FLAIL_HEADS */
  readonly palette?: Readonly<Record<string, string>>;
  readonly chain: {
    /** px : côté d'un maillon, et écart entre deux */
    readonly size: number;
    readonly gap: number;
    readonly colors: readonly [string, string];
    /** Derniers maillons, chauffés par la boule */
    readonly hot?: readonly string[];
    /**
     * Cou de l'Hydre : contour, épaisseur au départ (× `size`), et px où il commence (plus loin que
     * les chaînes : 9 cous cachaient le perso)
     */
    readonly neck?: { readonly edge: string; readonly base: number; readonly start: number };
  };
  readonly trail: {
    /** Longueur (rayons de la boule), largeur, tremblement, opacité */
    readonly length: number;
    readonly width: number;
    readonly jitter: number;
    readonly alpha: number;
    readonly colors: readonly string[];
    /** Toujours visible ; sinon seulement quand la boule va vite */
    readonly always?: true;
  };
}

const FLAIL_STEEL = ['#4b5270', '#7681a3', '#aab4d0', '#eef3ff'];

export const FLAIL_SKINS = {
  /** Fléau : boule d'acier à piques, une rainure de magie violette autour */
  base: {
    head: 'spikes',
    tones: ['#2b2d45', '#454a6b', '#666f94', '#98a3c6'],
    steel: FLAIL_STEEL,
    edge: '#13111f',
    light: '#eef3ff',
    glow: '#a986ff',
    chain: { size: 6, gap: 9, colors: ['#c9d2e6', '#5d6484'] },
    trail: {
      length: 4,
      width: 0.8,
      jitter: 0,
      alpha: 0.5,
      colors: ['#eef3ff', '#a986ff', '#5a3fb0'],
    },
  },
  /** Boule de démolition : fonte rivetée et rouillée, grosse chaîne, poussière de chantier */
  wreckingBall: {
    head: 'iron',
    tones: ['#22242c', '#3a3d49', '#5a5f6e', '#8d93a3'],
    steel: ['#2c2e38', '#6d7280', '#9aa0ae', '#e3e6ee'],
    edge: '#0f1015',
    light: '#c3c8d4',
    glow: '#9a5230',
    chain: { size: 10, gap: 13, colors: ['#8d93a3', '#4a4e5c'] },
    trail: {
      length: 2.6,
      width: 1,
      jitter: 0.9,
      alpha: 0.4,
      colors: ['#b8a48a', '#8a7660', '#5c5044'],
    },
  },
  /** Comète : roche en fusion, flammes derrière elle, chaîne chauffée à blanc près de la boule */
  comet: {
    head: 'molten',
    tones: ['#2a1016', '#45191a', '#6b2a1e', '#8f3c22'],
    steel: FLAIL_STEEL,
    edge: '#1a080c',
    light: '#fff0a0',
    glow: '#ff7a1f',
    chain: {
      size: 10,
      gap: 13,
      colors: ['#8a7f86', '#4c434c'],
      hot: ['#8f3c22', '#d9501c', '#ff9a2e', '#ffe08a'],
    },
    trail: {
      length: 4.2,
      width: 1.15,
      jitter: 0.7,
      alpha: 0.75,
      colors: ['#fff0a0', '#ffb53a', '#ff7a1f', '#c2381a', '#6b1c1c'],
      always: true,
    },
  },
  /** Fléau à trois têtes : Cerbère, trois molosses noirs aux yeux de braise, collier de fer */
  threeHeads: {
    head: 'beast',
    beast: 'hound',
    tones: [],
    steel: FLAIL_STEEL,
    edge: '#0d0914',
    light: '#ff9ae6',
    glow: '#e04fc4',
    palette: {
      k: '#0d0914',
      g: '#5b4482',
      h: '#9a7bd0',
      d: '#3a2b58',
      y: '#ff5fd0',
      n: '#0d0914',
      r: '#7d1238',
      w: '#fff6e0',
      t: '#ff7a9c',
      c: '#9aa3bd',
    },
    chain: { size: 8, gap: 11, colors: ['#b9c0d6', '#4d5470'] },
    trail: {
      length: 3.6,
      width: 0.7,
      jitter: 0.3,
      alpha: 0.5,
      colors: ['#ffd0f2', '#e04fc4', '#5a2468'],
    },
  },
  /** Hydre : têtes de serpent au bout de longs cous d'écailles */
  hydra: {
    head: 'beast',
    beast: 'hydra',
    tones: [],
    steel: FLAIL_STEEL,
    edge: '#0c2119',
    light: '#b8f28a',
    glow: '#4fbf6a',
    palette: {
      k: '#0c2119',
      g: '#2f9458',
      h: '#7ad66f',
      d: '#1d6644',
      y: '#ffe45c',
      r: '#8a1f3c',
      w: '#fff6e0',
      t: '#ff6f8f',
    },
    chain: {
      size: 10,
      gap: 5,
      colors: ['#2f9458', '#1d6644'],
      neck: { edge: '#0c2119', base: 1.2, start: 34 },
    },
    trail: {
      length: 2.6,
      width: 0.45,
      jitter: 0.9,
      alpha: 0.5,
      colors: ['#b8f28a', '#4fbf6a', '#1d6644'],
    },
  },
} as const satisfies Record<string, FlailSkin>;

export const FLAIL_ART = {
  /** Rayon du corps dans la grille (= la hitbox), et place autour (piques, crocs) en rayons */
  body: 11,
  margin: 1.75,
  spikes: { count: 8, reach: 1.42, width: 0.62 },
  /** Taille du dessin des têtes vivantes (gueule et collerette dépassent de la hitbox) */
  beastScale: 0.85,
  /** Têtes vivantes : directions peintes (une image tous les 11°) */
  turns: 32,
  trailPixel: 4,
  trailStep: 6,
  /** Elles claquent des mâchoires de temps en temps (Hz, part du temps gueule ouverte) */
  snapRate: 1.4,
  snapOpen: 0.35,
};

/** Têtes dessinées en lettres (couleurs : `palette`), vues de dessus, tournées vers la droite. */
export const FLAIL_HEADS = {
  hound: {
    closed: [
      '......kk...........',
      '...kkkhk...........',
      '..khhhkk...........',
      '.cckhhggkkk........',
      'cwkghggyyggkkkkkk..',
      'cckhhggkyyghhhggnk.',
      'cwkhhhgggggghhhgnk.',
      'cckhhggkyyghhhggnk.',
      'cwkghggyyggkkkkkk..',
      '.cckhhggkkk........',
      '..khhhkk...........',
      '...kkkhk...........',
      '......kk...........',
    ],
    open: [
      '......kk...........',
      '...kkkhk..kkkkk....',
      '..khhhkkkkghhhnk...',
      '.cckhhgggggggwkw...',
      'cwkghggyyggkwkk....',
      'cckhhggkyygkrrrk...',
      'cwkhhhggggkrrtttttk',
      'cckhhggkyygkrrrk...',
      'cwkghggyyggkwkk....',
      '.cckhhgggggggwkw...',
      '..khhhkkkkghhhnk...',
      '...kkkhk..kkkkk....',
      '......kk...........',
    ],
  },
  hydra: {
    closed: [
      '..kk................',
      '..kgkk..............',
      '...kggkkkkk.........',
      '..kkgggggggkkk......',
      '.kggghggyyggggkkk...',
      '.kgghhggykgggggddkk.',
      '.kgghhhggggggggggdk.',
      '.kgghhhhggggggggggk.',
      '.kgghhhggggggggggdk.',
      '.kgghhggykgggggddkk.',
      '.kggghggyyggggkkk...',
      '..kkgggggggkkk......',
      '...kggkkkkk.........',
      '..kgkk..............',
      '..kk................',
    ],
    open: [
      '..kk................',
      '..kgkk....kkkkkk....',
      '...kggkkkkggggddkk..',
      '..kkgggggggggggkwk..',
      '.kggghggyygggkkwk...',
      '.kgghhggykggkrrk....',
      '.kgghhhggggkrrr.....',
      '.kgghhhhggkrrtttttt.',
      '.kgghhhggggkrrr.....',
      '.kgghhggykggkrrk....',
      '.kggghggyygggkkwk...',
      '..kkgggggggggggkwk..',
      '...kggkkkkggggddkk..',
      '..kgkk....kkkkkk....',
      '..kk................',
    ],
  },
} as const;

/** Rayon prismatique : largeurs en px (la charge épaissit le rayon principal), grains qui filent */
export const BEAM_LOOK = {
  /** px : largeur d'une division (son halo est deux fois plus large) */
  splitWidth: 8,
  /** s : le rayon qui vient de tuer reste visible, de plus en plus fin */
  traceTime: 0.25,
  /** Part de la largeur prise par le corps à pleine charge, et part du corps sans charge */
  body: 0.7,
  rest: 0.45,
  core: '#ffffff',
  glowAlpha: 0.35,
  grain: 4,
  grainGap: 46,
  grainSpeed: 420,
  /** px : le rayon part du bord du perso */
  start: 16,
  /**
   * Bords des rayons principaux, tracés par tranches de `slice` px : ils s'évasent sur `flare` px
   * en partant du perso, ondulent (`wave`, part de la largeur) et finissent en pointe sur `tip` px,
   * ajoutés après la portée pour que la pointe ne cache pas une zone qui brûle.
   */
  slice: 6,
  flare: 70,
  tip: 70,
  wave: 0.16,
  waveSpeed: 13,
  /** Rubans de couleur torsadés autour d'un rayon d'au moins `from` px de large (Focalisé) */
  ribbons: { from: 40, size: 5, turn: 0.045, speed: 9 },
  /** Couleurs de l'arc-en-ciel : une par division, l'une après l'autre */
  prism: [
    '#ff4d6d',
    '#ff8c3a',
    '#ffd23a',
    '#9dff5a',
    '#3affb0',
    '#4ad8ff',
    '#5a8cff',
    '#a86bff',
    '#ff6be0',
  ],
};

/**
 * Coup d'épée et Tourbillon : une lame vive au bord de la portée et un voile léger qui rentre vers
 * le joueur ; elle balaie l'arc puis s'efface. On doit voir la horde à travers (retours de jeu du
 * 2026-12-26 : l'ancienne lame du pack cachait tout, le bord seul « on ne voit que les extrémités »).
 */
export const SLASH_LOOK = {
  /** s : balayage de l'arc, puis effacement de la traînée */
  sweep: 0.16,
  fade: 0.14,
  pixel: 4,
  /** px : épaisseur au plus large ; rad : longueur de la traînée derrière la pointe */
  thickness: 18,
  trail: 2.2,
  /** Voile : part de la portée qu'il couvre depuis le bord, opacité, taille des pixels */
  veil: { share: 0.6, alpha: 0.2, pixel: 8 },
  /** De la pointe à la queue : part de la traînée où finit la bande, opacité, blanc ou couleur */
  bands: [
    { until: 0.3, alpha: 0.85, white: true },
    { until: 0.65, alpha: 0.55, white: false },
    { until: 1, alpha: 0.3, white: false },
  ],
} as const;

/** Faux des âmes : croissant en pixels ; `sweep` s pour balayer l'arc, puis `fade` s pour s'effacer */
export const SCYTHE_LOOK = {
  sweep: 0.12,
  fade: 0.2,
  /** Part de la portée, au milieu du coup */
  thickness: 0.3,
  pixel: 4,
  /** Portée à partir de laquelle les pixels grossissent (faux géante : bien moins de carrés) */
  bigFrom: 220,
  bigPixel: 8,
  /** Du bord extérieur vers l'intérieur */
  colors: ['#f3e6ff', '#c9a0ff', '#8a4bd8', '#4a2a80'],
};

/** Âme : petit fantôme (`#` contour, `w` corps, `o` ombre à la couleur de l'arme) et sa traînée */
export const SOUL_LOOK = {
  pixel: 2,
  art: [
    '..####..',
    '.#wwww#.',
    '#wwwwww#',
    '#w#ww#w#',
    '#w#ww#w#',
    '#owwwwo#',
    '#oowwoo#',
    '#o#oo#o#',
    '.#.##.#.',
  ],
  outline: '#2a1440',
  body: '#f6ecff',
  trail: 4,
  trailTime: 0.09,
  trailSize: 10,
  fadeOut: 0.4,
  margin: 24,
};

export const TORNADO_LOOK = {
  color: '#d8ecff',
  spin: 9,
};

/**
 * Nova solaire (ulti du Pyromancien), choisie le 2026-12-23 sur `tools/vfx/solar-nova-preview.html` :
 * l'Éclipse (nuit et soleil noir) avec les bords de feu de l'Éruption. Longueurs en px, durées en s.
 * Le front lui-même (`frontWidth`, blanc) est toujours exactement là où l'onde touche.
 */
export const SOLAR_NOVA_LOOK = {
  /** Taille d'un pixel de l'effet */
  pixel: 4,
  /** Du pied à la pointe d'une flamme */
  flameColors: ['#fff8d8', '#ffd84a', '#ff8f1f', '#d93a16', '#7a1a12'],
  /** Nuit derrière le front : opaque dans le soleil noir, le sol se voit encore ailleurs */
  nightColor: '#0d0716',
  nightAlpha: 0.62,
  frontWidth: 6,
  /** Langues de feu : longueur minimum, et en plus pour les plus grandes */
  out: { base: 18, amp: 130 },
  back: { base: 16, amp: 170 },
  /** Départ : ce que gagnent les flammes et la couronne du soleil, perdu en `time` s */
  burst: { start: 0.05, time: 0.3, base: 14, amp: 70, spike: 170 },
  /**
   * Soleil noir sous le joueur : `chargeRadius` → `radius` en `chargeTime` s, rebond de `bounce`,
   * fermeture pendant les `closeTime` dernières s du retour ; bord blanc `rim`, flammes autour.
   */
  core: {
    chargeRadius: 92,
    chargeTime: 0.08,
    radius: 44,
    bounce: 18,
    bounceTime: 0.12,
    closeTime: 0.06,
    rim: 6,
    corona: 12,
    spike: 60,
  },
  /** Couronne au bout de l'onde : flammes en part de l'épaisseur de la bande qui brûle */
  ring: { base: 0.8, amp: 0.85, rise: 0.12, fade: 0.5 },
  embers: { count: 70, trailOut: 90, trailBack: 200, lift: 34 },
} as const;
