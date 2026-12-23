// L'autre monde du boss secret (cran IV, 0.5.2) : une île qui flotte dans un vide rouge, et les
// attaques du Prince des démons (fiche validée le 2026-12-23, CLAUDE.md § 9).
import type { EnemyShotDef } from './enemies';

/**
 * L'île est très loin du reste du monde, comme l'arène du duel (à l'opposé). Son bord est un mur.
 * Elle rétrécit à chaque phase du boss (`radii`).
 */
export const ABYSS = {
  x: -1_000_000,
  y: 0,
  radii: [620, 500, 380],
  playerStart: { x: 0, y: 300 },
  bossStart: { x: 0, y: -160 },
  /** s : le bord tremble et se referme, le boss est intouchable */
  collapse: 2.5,
  /** s entre la mort du boss et le retour dans le monde */
  leaveAfter: 3,
  /** Récompense (la Fortune et la malédiction s'y ajoutent) */
  gold: 500,
} as const;

export const PRINCE = {
  /** Part des PV sous laquelle commencent les phases 2 et 3 */
  phases: [2 / 3, 1 / 3],
  /** s avant sa première attaque, et de répit entre deux attaques */
  firstAttack: 2,
  rest: 0.6,
  /** Phase 3 : tous ses délais × ce facteur */
  lastPhaseRate: 0.75,
  /** Demi-cercle devant lui, vers le joueur (direction figée à l'annonce), puis `recover` s sur place */
  claws: { interval: 3, triggerRange: 170, windup: 0.5, range: 180, damage: 35, recover: 0.3 },
  /** Anneaux de boules : chacun est décalé, on passe entre deux boules */
  orbs: {
    interval: 6,
    windup: 0.5,
    rings: 3,
    gap: 0.5,
    count: 12,
    shot: {
      speed: 190,
      radius: 9,
      damage: 20,
      damageType: 'magical',
      life: 7,
      colors: ['#2a0610', '#d8263c', '#ffc890'],
    } satisfies EnemyShotDef,
  },
  /** Phase 2 : fissures de lui jusqu'au bord, une vers le joueur ; puis elles brûlent */
  rifts: {
    interval: 8,
    count: 5,
    windup: 0.9,
    width: 40,
    damage: 25,
    burn: 3,
    tick: 0.5,
    burnDamage: 8,
  },
  /** Phase 3 : il disparaît, un cercle annonce où il revient (dans le dos), puis Griffes */
  eclipse: { interval: 9, windup: 0.7, behind: 90 },
} as const;
