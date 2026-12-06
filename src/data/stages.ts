import { ENEMY_TYPES } from './enemies';
import type { MusicName } from './audio';
import { FLOOR } from './sprites';
import type { BonusWaveDef, BossSpawn, EliteSpawn, WaveDef } from './waves';

// Niveaux (« stages ») : tout ce qui fait le déroulement d'un niveau, rangé au même endroit.
// Un 2e niveau (après la 1.0) ou le niveau de 30 min (0.4) = une nouvelle entrée, sans toucher
// aux systèmes. Les règles communes (sans fin, capacités des boss) restent dans waves.ts.

/** Sol d'un niveau : dalles tirées au hasard (même forme que FLOOR, data/sprites.ts). */
export type FloorDef = typeof FLOOR;

export interface StageDef {
  readonly id: string;
  /** s : survivre jusque-là (et tuer le dernier boss) = victoire */
  readonly duration: number;
  /** Triées par `start` ; la dernière dure jusqu'à la fin (et sert de base au sans fin) */
  readonly waves: readonly WaveDef[];
  /** Rushs, en plus de la vague normale */
  readonly bonusWaves: readonly BonusWaveDef[];
  /** Mini-boss, triés par instant */
  readonly elites: readonly EliteSpawn[];
  /** Boss, triés par instant ; le dernier sert de modèle aux boss du sans fin */
  readonly bosses: readonly BossSpawn[];
  /** s : ouverture du portail du donjon du duel (absent : pas de duel) */
  readonly duelAt?: number;
  readonly floor: FloorDef;
  readonly music: { readonly run: MusicName; readonly boss: MusicName };
}

// ------------------------------------------------------------------ Donjon (le niveau de 20 min)

const {
  basic,
  fast,
  tank,
  armored,
  charger,
  shaman,
  kamikaze,
  splitter,
  swarm,
  fireBeast,
  eyeBoss,
} = ENEMY_TYPES;

/** Les 2 premières minutes : basiques et rapides, sans tanks */
const OPENING_WEIGHTS: WaveDef['weights'] = [
  [basic, 4],
  [fast, 6],
];

/** Triées par `start` croissant. La dernière vague dure jusqu'à la fin de la partie. */
const DUNGEON_WAVES: readonly WaveDef[] = [
  // 0:00 – 0:30 : ouverture calme (retour de jeu 2026-11-18 : trop de monde d'entrée)
  {
    start: 0,
    perSecond: 0.8,
    weights: OPENING_WEIGHTS,
    hpMult: 1,
    speedMult: 1,
  },
  // 0:30 – 2:00 : pas de tanks, le temps d'obtenir une 2e arme
  {
    start: 30,
    perSecond: 1.5,
    weights: OPENING_WEIGHTS,
    hpMult: 1,
    speedMult: 1,
  },
  // 2:00 – 4:00 : les tanks arrivent
  // Calendrier revu le 2026-12-06 (« ok reco ») : un nouvel ennemi à la fois, rare à son arrivée,
  // du plus simple au plus dur ; le tank passe de 2:00 à 4:00, Blindé et Chargeur à 10:00. Chamans
  // et Kamikazes ne sont pas dans les vagues : ils viennent par fenêtres d'une minute (plus bas).
  // Densités et PV des vagues inchangés.
  // 2:00 – 4:00 : arrivée de l'Essaim (en paquets : 1 = un paquet), pas encore de tanks
  {
    start: 120,
    perSecond: 2.5,
    weights: [
      [basic, 55],
      [fast, 44],
      [swarm, 1],
    ],
    hpMult: 1.2,
    speedMult: 1,
  },
  // 4:00 – 6:00 : arrivée du tank (8 % au lieu de 20 %)
  {
    start: 240,
    perSecond: 3.5,
    weights: [
      [basic, 55],
      [fast, 35],
      [tank, 8],
      [swarm, 1.5],
    ],
    hpMult: 1.5,
    speedMult: 1,
  },
  {
    start: 360,
    perSecond: 7, // 9 → 7 (0.1.1) : marche moins brutale après 3,5/s (avec le rush : 16 → 11/s)
    weights: [
      [basic, 42],
      [fast, 40],
      [tank, 15],
      [swarm, 1.5],
    ],
    hpMult: 2.5, // était 2 : trop facile avec des armes mutées
    speedMult: 1.25, // était 1,15
  },
  // 7:30 – 8:00 : arrivée du Diviseur (même vague que 6:00, Diviseur en plus)
  {
    start: 450,
    perSecond: 7,
    weights: [
      [basic, 42],
      [fast, 40],
      [tank, 13],
      [splitter, 3],
      [swarm, 1.5],
    ],
    hpMult: 2.5,
    speedMult: 1.25,
  },
  {
    start: 480,
    perSecond: 16,
    weights: [
      [basic, 40],
      [fast, 46],
      [tank, 8],
      [splitter, 5],
      [swarm, 1.5],
    ],
    hpMult: 3.5, // était 2,5
    speedMult: 1.45, // était 1,3
  },
  // 10:00 – 20:00 : chaque ennemi déjà présenté reste ; un peu moins de tanky (tank, Blindé,
  // Chargeur) et un peu plus des autres qu'avant le 2026-12-06. Blindé et Chargeur arrivent rares.
  {
    start: 600,
    perSecond: 5, // 6 → 5
    weights: [
      [basic, 42],
      [fast, 28],
      [tank, 16],
      [armored, 4],
      [charger, 1.5],
      [splitter, 5],
      [swarm, 0.6],
    ],
    hpMult: 4,
    speedMult: 1.45,
  },
  {
    start: 660,
    perSecond: 7, // 9 → 7
    weights: [
      [basic, 42],
      [fast, 28],
      [tank, 12],
      [armored, 6],
      [charger, 1.5],
      [splitter, 5],
      [swarm, 0.6],
    ],
    hpMult: 4.5,
    speedMult: 1.45,
  },
  // 12:30 – 14:00 : respiration pendant la Bête de feu (pas de Chargeur)
  {
    start: 750,
    perSecond: 5, // 6 → 5
    weights: [
      [basic, 45],
      [fast, 32],
      [tank, 12],
      [armored, 5],
      [splitter, 4],
      [swarm, 0.5],
    ],
    hpMult: 7, // ×1,4 le 2026-12-04 (était 5 : « broken » après 13:00)
    speedMult: 1.45,
  },
  {
    start: 840,
    perSecond: 8, // 11 → 8
    weights: [
      [basic, 38],
      [fast, 29],
      [tank, 8],
      [armored, 6.5],
      [charger, 1.5],
      [splitter, 6],
      [swarm, 0.7],
    ],
    hpMult: 7.7, // ×1,4 le 2026-12-04 (était 5,5 : « broken » après 13:00)
    speedMult: 1.5,
  },
  {
    start: 900,
    perSecond: 9, // 12 → 9
    weights: [
      [basic, 35],
      [fast, 29],
      [tank, 8],
      [armored, 6.5],
      [charger, 1.5],
      [splitter, 7],
      [swarm, 0.8],
    ],
    hpMult: 8.4, // ×1,4 le 2026-12-04 (était 6 : « broken » après 13:00)
    speedMult: 1.55,
  },
  {
    start: 1020,
    perSecond: 11, // 16 → 11
    weights: [
      [basic, 34],
      [fast, 34],
      [tank, 6.5],
      [armored, 5.5],
      [charger, 1.5],
      [splitter, 7],
      [swarm, 0.8],
    ],
    hpMult: 9.8, // ×1,4 le 2026-12-04 (était 7 : « broken » après 13:00)
    speedMult: 1.6,
  },
  {
    start: 1110,
    perSecond: 14, // 20 → 14
    weights: [
      [fast, 38],
      [basic, 32],
      [splitter, 8],
      [armored, 5],
      [tank, 4],
      [charger, 3],
      [swarm, 0.8],
    ],
    hpMult: 11.2, // ×1,4 le 2026-12-04 (était 8 : « broken » après 13:00)
    speedMult: 1.65,
  },
];

/**
 * En plus de la vague en cours : rushs (déferlantes courtes, réduits le 2026-12-06 : « moins de
 * grosses vagues ») et fenêtres d'une minute des Chamans et des Kamikazes (2026-12-06 : présents en
 * continu, ils devenaient pénibles ; ils viennent par moments, chacun son tour).
 */
const DUNGEON_BONUS_WAVES: readonly BonusWaveDef[] = [
  { start: 120, end: 150, type: fast, perSecond: 3 }, // rush 5 → 3/s (≈ 90)
  { start: 240, end: 300, type: shaman, perSecond: 0.2 }, // 4:00 – 5:00 : arrivée (≈ 12)
  { start: 360, end: 390, type: basic, perSecond: 2.5 }, // rush 4 → 2,5/s (≈ 75)
  { start: 480, end: 540, type: kamikaze, perSecond: 0.2 }, // 8:00 – 9:00 : arrivée (≈ 12)
  { start: 630, end: 690, type: shaman, perSecond: 0.35 }, // 10:30 – 11:30 (élite à 11:00)
  { start: 690, end: 720, type: swarm, perSecond: 1 / 6 }, // rush 1/4 → 1/6 (≈ 5 paquets)
  { start: 780, end: 840, type: kamikaze, perSecond: 0.3 }, // 13:00 – 14:00
  { start: 840, end: 900, type: shaman, perSecond: 0.4 }, // 14:00 – 15:00
  { start: 960, end: 1020, type: kamikaze, perSecond: 0.45 }, // 16:00 – 17:00 (à la place du rush)
  { start: 1050, end: 1110, type: shaman, perSecond: 0.5 }, // 17:30 – 18:30
  { start: 1140, end: 1200, type: kamikaze, perSecond: 0.5 }, // 19:00 – 20:00 (rush de Chargeurs retiré)
];

/** Mini-boss : PV et vitesse de la vague en cours. */
const DUNGEON_ELITES: readonly EliteSpawn[] = [
  { time: 180, type: ENEMY_TYPES.fastElite }, // 3:00
  { time: 420, type: ENEMY_TYPES.basicElite }, // 7:00
  // Une élite par nouvel ennemi, aucune pendant la Bête de feu ni le duel
  { time: 660, type: ENEMY_TYPES.shamanElite }, // 11:00
  { time: 840, type: ENEMY_TYPES.chargerElite }, // 14:00
  { time: 1020, type: ENEMY_TYPES.kamikazeElite }, // 17:00
  { time: 1110, type: ENEMY_TYPES.splitterElite }, // 18:30
];

/**
 * Boss de la partie, triés par instant. Retour de jeu : à 1000 PV ils mouraient trop vite face
 * à des armes mutées → 3000 PV à 5:00, 8000 PV (et +20 % de vitesse) à 9:00. Puis −20 % sur
 * les deux (2400 et 6400 PV) avec 4 passifs max. Enfin 3000 et 9000 PV : depuis que chaque orbe
 * frappe (délai par orbe), le boss fondait.
 */
const DUNGEON_BOSSES: readonly BossSpawn[] = [
  { time: 300, type: ENEMY_TYPES.boss, summons: false, hpMult: 3, speedMult: 1 },
  // 9:00 (2026-11-21, « il faut de la pression ») : marche ×1,2 → ×2 (140 px/s, toi 200),
  // annonce de la charge 0,8 → 0,5 s, charge gardée à ~295 px (calculée sur l'ancienne vitesse).
  // Armure 30 / 30 → 60 / 60 (2026-11-27, demandé) : −38 % au lieu de −23 % sans pénétration.
  {
    time: 540,
    type: ENEMY_TYPES.boss,
    summons: true,
    hpMult: 9,
    speedMult: 2,
    chargeWindup: 0.5,
    dashSpeedMult: 1.2,
    resistances: { physical: 60, magical: 60 },
  },
  // 12:30 : la Bête de feu (ses attaques sont les siennes : ni charge ni invocation communes)
  { time: 750, type: fireBeast, summons: false, hpMult: 1, speedMult: 1 },
  // 20:00 : l'Œil, boss de fin (la victoire demande de le tuer ; sinon prolongations)
  { time: 1200, type: eyeBoss, summons: false, hpMult: 1, speedMult: 1 },
];

/**
 * Le donjon des démons : le seul niveau pour l'instant. 20 min (0.4) : boss à 5:00, 9:00, Bête de
 * feu à 12:30, portail du duel à 15:00, l'Œil à 20:00.
 */
export const DUNGEON: StageDef = {
  id: 'dungeon',
  duration: 1200,
  duelAt: 900,
  waves: DUNGEON_WAVES,
  bonusWaves: DUNGEON_BONUS_WAVES,
  elites: DUNGEON_ELITES,
  bosses: DUNGEON_BOSSES,
  floor: FLOOR,
  music: { run: 'run', boss: 'boss' },
};

/** Niveau joué quand rien n'en choisit un autre */
export const DEFAULT_STAGE = DUNGEON;
