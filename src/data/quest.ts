// Quête du cran IV (0.5.2) : une crypte, 3 sanctuaires (défis), une clé, le boss secret.
// Étape 1 : les bâtiments et leur place. Fiche dans CLAUDE.md § 9.

export type SiteId = 'crypt' | 'fountains' | 'slabs' | 'lair';

export const QUEST = {
  /** Cran de malédiction à partir duquel la crypte apparaît */
  curse: 4,
  /** s (temps de partie) : la crypte et les sanctuaires apparaissent */
  at: 360,
  /**
   * s : au cran IV, la victoire (et le sans fin) attend cette heure et la mort du Prince. Entre les
   * deux, les vagues restent celles de 20:00 : de quoi essayer l'Éveil qu'il vient de donner.
   */
  endAt: 1500,
  /** px entre le joueur et la crypte à ce moment-là */
  cryptDistance: 1500,
  /** px entre la crypte et chaque sanctuaire, dans 3 directions à 120° */
  shrineDistance: 2000,
} as const;

/** Les 3 défis (fiche validée le 2026-12-23) : ils font courir d'un bout à l'autre de la carte */
export const CHALLENGES = {
  /** px devant un sanctuaire : la consigne s'affiche */
  hintDistance: 420,
  /** s après un échec avant de pouvoir recommencer */
  retryDelay: 3,
  fountains: {
    /** px entre la fontaine bleue et la fontaine de sang */
    distance: 1800,
    /** px autour du bassin */
    reach: 70,
    /** L'eau en doses de 10 % : un coup reçu en renverse une, il en faut 5 à l'arrivée */
    doses: 10,
    needed: 5,
    /** s entre deux doses renversées : au cœur de la horde, tout partirait en une demi-seconde */
    spillDelay: 0.5,
    speedMult: 0.85,
  },
  slabs: {
    count: 6,
    stepMin: 500,
    stepMax: 700,
    /** rad : chaque dalle tourne d'un côté puis de l'autre, le chemin zigzague */
    turnMin: 0.35,
    turnMax: 1,
    time: 35,
    radius: 34,
  },
  lair: {
    /** px du coffre : il se réveille et s'enfuit */
    wakeDistance: 110,
    time: 60,
  },
} as const;

/** Coffres scellés, une fois les 3 défis réussis : la clé dans un, une Mimique dans les autres */
export const KEY_CHESTS = {
  count: 4,
  /** px autour de la crypte */
  distance: 1200,
  /** px : on l'ouvre en s'en approchant */
  reach: 44,
  /** s avant la 1re morsure de la Mimique : elle surgit sous les pieds du joueur */
  biteDelay: 0.6,
} as const;

export type ShrineId = Exclude<SiteId, 'crypt'>;

export const SHRINES: readonly ShrineId[] = ['fountains', 'slabs', 'lair'];

/**
 * Tuile d'un bâtiment : nom dans le pack 0x72 (animé s'il a plusieurs images), coin haut gauche
 * en pixels du pack, depuis le milieu du bas du mur (la position du bâtiment).
 */
export type BuildingTile = readonly [name: string, x: number, y: number];

export interface SiteDef {
  /** px du nom au-dessus de sa position ; absent : celui des bâtiments (QUEST_LOOK.nameUp) */
  readonly nameUp?: number;
  readonly name: string;
  /** Couleur de sa flèche et de son nom */
  readonly color: string;
  readonly tiles: readonly BuildingTile[];
}

/** Pan de mur de `n` tuiles de large, centré : un couronnement, puis 2 rangées posées sur y = 0 */
function wall(n: number): BuildingTile[] {
  const line = (l: string, m: string, r: string, y: number): BuildingTile[] =>
    Array.from({ length: n }, (_, i) => [i === 0 ? l : i === n - 1 ? r : m, (i - n / 2) * 16, y]);
  return [
    ...line('wall_top_left', 'wall_top_mid', 'wall_top_right', -48),
    ...line('wall_left', 'wall_mid', 'wall_right', -32),
    ...line('wall_left', 'wall_mid', 'wall_right', -16),
  ];
}

function fountain(color: 'blue' | 'red'): BuildingTile[] {
  return [
    ...wall(5),
    ['wall_fountain_top_2', -8, -48],
    [`wall_fountain_mid_${color}_anim`, -8, -32],
    [`wall_fountain_basin_${color}_anim`, -8, -16],
    [`wall_banner_${color}`, -24, -32],
    [`wall_banner_${color}`, 8, -32],
    ['column', -52, -40],
    ['column', 36, -40],
  ];
}

/** L'autre bout du défi des Fontaines ; purifiée, elle devient bleue */
export const BLOOD_FOUNTAIN = {
  name: 'Fontaine de sang',
  color: '#ff4a5c',
  tiles: fountain('red'),
} as const satisfies SiteDef;

/** Décor d'un coffre scellé ; le coffre lui-même est au milieu (questRender) */
export const SEALED_CHEST: SiteDef = {
  name: 'Coffre scellé',
  color: '#ffd54f',
  nameUp: 84,
  tiles: [
    ['column', -40, -36],
    ['column', 24, -36],
    ['skull', -26, 10],
  ],
};

/** Milieu de la 1re dalle et du coffre, depuis la position de leur sanctuaire (px) */
export const SLAB_OFFSET_Y = -64;
export const CHEST_OFFSET_Y = 40;

/** Choisis sur la planche tools/sprites/buildings-preview.html */
export const SITES: Readonly<Record<SiteId, SiteDef>> = {
  crypt: {
    name: 'Crypte',
    color: '#e8c25a',
    tiles: [], // un vrai bâtiment : data/crypt.ts
  },
  fountains: { name: 'Fontaine', color: '#5fb4ff', tiles: fountain('blue') },
  slabs: {
    name: 'Dalles',
    color: '#ff7a5c',
    tiles: [
      ['column', -32, -88],
      ['column', 16, -88],
      ['column', -32, -48],
      ['column', 16, -48],
      // La 1re dalle est au milieu (questRender)
    ],
  },
  lair: {
    name: 'Tanière',
    color: '#7ddc5a',
    tiles: [
      ...wall(6),
      ['wall_hole_1', -32, -32],
      ['wall_hole_2', 16, -16],
      ['wall_goo', -8, -32],
      ['wall_goo_base', -8, -16],
      // Le coffre est devant (questRender) : il part en courant
      ['skull', -36, 16],
      ['skull', 20, 16],
    ],
  },
};
