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
  rest: 0.45,
  /** Phase 3 : tous ses délais × ce facteur */
  lastPhaseRate: 0.75,
  /**
   * À 0 PV, une seule fois (0.6.3) : il se relève en `duration` s, intouchable, avec `hp` de ses PV
   * max ; dégâts × `damageMult`, délais et répit × `rate` jusqu'à la fin. Les annonces ne
   * raccourcissent pas : tout reste esquivable.
   */
  rebirth: { duration: 2.5, hp: 0.5, damageMult: 1.5, rate: 0.45 },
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

  // ---- 6 sorts de plus (0.6.3, fiche validée le 2026-12-26)

  /** Harpon : une chaîne droit devant ; touché, le joueur est tiré jusqu'à lui, puis Griffes */
  harpoon: {
    interval: 9,
    windup: 0.6,
    minRange: 200,
    range: 560,
    width: 26,
    damage: 15,
    /** px/s, et px du boss où la chaîne lâche */
    pullSpeed: 1100,
    pullTo: 110,
    /** s : la chaîne reste dessinée après un tir raté */
    linger: 0.35,
  },
  /**
   * Mur de l'abîme : il balaie l'île d'un bord à l'autre, avec un seul trou. Il avance tout seul,
   * le Prince continue de se battre. `gapShift` : px entre le joueur et le trou.
   */
  wall: {
    interval: 13,
    windup: 1,
    speed: 280,
    thickness: 44,
    gap: 150,
    gapShift: 170,
    damage: 30,
  },
  /** Phase 2. Faux du vide : 2 lames jusqu'au bord tournent autour de lui ; courir avec, près de lui */
  scythes: {
    interval: 15,
    windup: 0.9,
    duration: 4,
    arms: 2,
    /** rad/s */
    spin: 0.9,
    width: 34,
    tick: 0.3,
    damage: 12,
  },
  /**
   * Phase 2. Reflets : 3 Princes autour du joueur, qui lèvent tous les griffes. Le vrai griffe aussi
   * loin que d'habitude ; les faux n'explosent que sur `radius` : c'est de lui qu'il faut s'éloigner.
   */
  mirrors: { interval: 17, windup: 1.1, count: 3, distance: 190, radius: 120, damage: 20 },
  /** Phase 3. Trou noir au milieu de l'île : il aspire (px/s), puis explose */
  blackHole: { interval: 18, windup: 0.8, duration: 3, pull: 130, radius: 220, damage: 40 },
  /** Phase 3. Jugement : une part de l'île sur deux brûle, puis les autres */
  judgment: { interval: 14, windup: 1.1, slices: 8, damage: 30 },
} as const;
