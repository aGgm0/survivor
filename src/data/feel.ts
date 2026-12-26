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
    sparksPerSecond: 8,
    sparkColor: '#d8f4ff',
    sparkRise: 60,
    sparkLife: 1.3,
    sparkSize: 4,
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
  /** px entre deux points des bords */
  edgeSpacing: 10,
  edgeAlpha: 0.7,
  /** Bande très légère sous les pixels : la zone reste lisible entre deux clignotements */
  fillAlpha: 0.08,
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
  startAlpha: 0.35,
  look: {
    colors: ['#f0d0ff', '#b14cff', '#5a1a8a'],
    fillAlpha: 0,
    emberSpacing: 9,
    emberSize: 4,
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
  pixel: 4,
  dotSpacing: 12,
  aimAlpha: 0.7,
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
 * Écrasement du boss à l'œil : disque très léger, anneau fixe au bord du cercle et 2e anneau qui
 * grandit jusqu'au bord au moment du coup (comme la mèche du Kamikaze), en rouge du regard ; au
 * coup, anneau de choc.
 */
export const SLAM_TELEGRAPH = {
  startAlpha: 0.5,
  fillAlpha: 0.14,
  fillColor: '#ff3b3b',
  shockColor: '#ff6a5a',
  look: FUSE_TELEGRAPH.look,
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

/** Ceinture runique : anneau de carrés à l'orbite du moment, pendant qu'elle est déployée */
export const BELT_RING = { gap: 24, size: 4, alpha: 0.6 } as const;

/** Étincelles du Feu d'artifice : traînée de carrés derrière elles, cœur blanc */
export const SPARK_LOOK = {
  /** Nombre de carrés de traînée */
  trail: 4,
  /** px : longueur de la traînée */
  trailLength: 22,
  trailAlpha: 0.7,
  core: '#ffffff',
  /** px : côté du cœur blanc */
  coreSize: 2,
} as const;

/** Lance du néant (super mutation du Trait perçant), dessinée par le code */
export const LANCE_LOOK = {
  /** Demi-longueur et demi-largeur de la lance, en rayons du projectile (zone de contact) */
  length: 4,
  width: 1.5,
  outer: '#3a1060',
  core: '#f4eaff',
  /** Traînée : nombre de losanges, écart (en demi-longueurs) et opacité du premier */
  trail: 3,
  trailGap: 1.1,
  trailAlpha: 0.6,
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
  startAlpha: 0.5,
  fillAlpha: 0.12,
  fillColor: '#ff6a1a',
  /** Ombre au sol pendant le saut : opacité, largeur et hauteur (× rayon de la hitbox) */
  shadowAlpha: 0.35,
  shadowWidth: 1,
  shadowHeight: 0.35,
  look: {
    colors: BEAST_FIRE_COLORS,
    fillAlpha: 0,
    emberSpacing: 9,
    emberSize: 4,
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
  pixel: 4,
  dotSpacing: 12,
  aimAlpha: 0.75,
  lockBlink: 8,
  fillColor: '#ff6a1a',
  aimFillAlpha: 0.06,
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
    emberSpacing: 9,
    emberSize: 4,
    emberInset: 5,
    spin: 1.2,
    sparksPerSecond: 0,
    sparkColor: '#ff6a2a',
    sparkRise: 0,
    sparkLife: 0,
    sparkSize: 0,
  },
} as const satisfies { look: AuraLook } & Record<string, unknown>;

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
  portalCore: '#120a18',
  portalPulse: 0.12,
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
    emberSpacing: 8,
    emberSize: 4,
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
  startAlpha: 0.5,
  fillAlpha: 0.12,
  fillColor: '#d8323c',
  look: {
    colors: ['#ffe0d0', '#d8323c', '#5a0e18'],
    fillAlpha: 0,
    emberSpacing: 9,
    emberSize: 4,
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

/** Percée céleste (super mutation de l'Estoc) : couleur des ricochets (le coup principal garde celle de l'arme) */
export const CELESTIAL_LOOK = {
  reboundColor: '#fff3c4',
} as const;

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
  depth: ['#5a1206', '#b32a0c', '#ee5f16', '#ffae34', '#fff3b4'],
  heat: 0.12,
  core: 0.6,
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

/** Crevasse (weapons/riftArt.ts) : `zoneHeight` px d'art = la largeur de la zone qui blesse. */
export const RIFT_LOOK = {
  art: { width: 320, height: 40, zoneHeight: 28 },
  /** px d'art par tranche copiée */
  slice: 5,
  frames: 8,
  fps: 10,
  /** s : un point s'ouvre, reste chauffé à blanc, puis la fente se referme (éclair à la fin) */
  openTime: 0.09,
  hotTime: 0.12,
  coolTime: 0.55,
  closeTime: 0.3,
  flashTime: 0.09,
  /** Part d'ouverture en plus au moment où ça craque */
  pop: 0.35,
  /** Taille d'un pixel des jets et des braises */
  pixel: 4,
  /** Un jet tous les `jetEvery` px */
  jetEvery: 30,
  jetTime: 0.45,
  jetHeight: 74,
  emberRate: 0.9,
  emberRise: 46,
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

/** Fléau : chaîne en maillons carrés, traînée des boules rapides, effet des coups forts */
export const FLAIL_LOOK = {
  link: 6,
  linkGap: 9,
  linkColors: ['#c9d2e6', '#5d6484'],
  /**
   * Chaîne souple : part de vitesse gardée par update (le reste : frottement au sol), passes pour
   * tenir la longueur des maillons, et mou au plus (1.12 = 12 % plus longue que la ligne droite)
   */
  ropeKeep: 0.9,
  ropePasses: 8,
  ropeSlack: 1.12,
  /** px : la chaîne commence au bord du perso */
  chainStart: 14,
  trailSteps: 6,
  trailTime: 0.09,
  trailAlpha: 0.45,
  /** Largeur de l'effet d'un coup fort (× rayon de la boule), et s entre deux pour une boule */
  fxSize: 3.2,
  fxGap: 0.2,
};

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
