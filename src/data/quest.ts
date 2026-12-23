// Quête du cran IV (0.5.2) : une crypte, 3 sanctuaires (défis), une clé, le boss secret.
// Étape 1 : les bâtiments et leur place. Fiche dans CLAUDE.md § 9.

export type SiteId = 'crypt' | 'fountains' | 'slabs' | 'lair';

export const QUEST = {
  /** Cran de malédiction à partir duquel la crypte apparaît */
  curse: 4,
  /** s (temps de partie) : la crypte et les sanctuaires apparaissent */
  at: 360,
  /** px entre le joueur et la crypte à ce moment-là */
  cryptDistance: 1500,
  /** px entre la crypte et chaque sanctuaire, dans 3 directions à 120° */
  shrineDistance: 2000,
} as const;

export const SHRINES: readonly SiteId[] = ['fountains', 'slabs', 'lair'];

/**
 * Tuile d'un bâtiment : nom dans le pack 0x72 (animé s'il a plusieurs images), coin haut gauche
 * en pixels du pack, depuis le milieu du bas du mur (la position du bâtiment).
 */
export type BuildingTile = readonly [name: string, x: number, y: number];

export interface SiteDef {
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

/** Choisis sur la planche tools/sprites/buildings-preview.html */
export const SITES: Readonly<Record<SiteId, SiteDef>> = {
  crypt: {
    name: 'Crypte',
    color: '#e8c25a',
    tiles: [], // un vrai bâtiment : data/crypt.ts
  },
  fountains: {
    name: 'Fontaine',
    color: '#5fb4ff',
    tiles: [
      ...wall(5),
      ['wall_fountain_top_2', -8, -48],
      ['wall_fountain_mid_blue_anim', -8, -32],
      ['wall_fountain_basin_blue_anim', -8, -16],
      ['wall_banner_blue', -24, -32],
      ['wall_banner_blue', 8, -32],
      ['column', -52, -40],
      ['column', 36, -40],
    ],
  },
  slabs: {
    name: 'Dalles',
    color: '#ff7a5c',
    tiles: [
      ['column', -32, -88],
      ['column', 16, -88],
      ['column', -32, -48],
      ['column', 16, -48],
      ['button_red_up', -8, -40],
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
      ['chest_mimic_open_anim', -8, 12],
      ['skull', -36, 16],
      ['skull', 20, 16],
    ],
  },
};
