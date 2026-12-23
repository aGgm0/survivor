// La crypte (cran IV, 0.5.2) : un petit mausolée fermé. La clé ouvre sa porte ; dedans, un rituel
// mène à l'autre monde, contre le boss secret. Mesures en cases de 16 pixels du pack (32 px en
// jeu), depuis le centre du bâtiment. Place et apparition : data/quest.ts.

/**
 * Bloc de mur vu d'en haut : `top` rangées de dessus, puis `face` rangées de façade. C'est la
 * façade qui donne la hauteur : plus elle est haute, plus le bloc paraît grand.
 */
export interface WallBlock {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly top: number;
  readonly face: number;
}

/** Rectangle en cases */
export interface CellRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Décor de la crypte : nom dans le pack (animé s'il a plusieurs images), coin haut gauche */
export type CryptProp = readonly [name: string, x: number, y: number];

/** Du fond vers l'avant : un bloc cache le bas de celui de derrière. */
const WALLS: readonly WallBlock[] = [
  { x: -7, y: -9, w: 14, top: 1, face: 3 }, // fond
  { x: -7, y: -8, w: 1, top: 11, face: 0 }, // côtés
  { x: 6, y: -8, w: 1, top: 11, face: 0 },
  { x: -5, y: 3, w: 4, top: 1, face: 3 }, // devant, de part et d'autre de la porte
  { x: 1, y: 3, w: 4, top: 1, face: 3 },
];

/** Tours de devant : par-dessus le toit, donc peintes à part */
const TOWERS: readonly WallBlock[] = [
  { x: -8, y: 2, w: 3, top: 2, face: 4 },
  { x: 5, y: 2, w: 3, top: 2, face: 4 },
];

/** Pieds des statues : milieu, bas */
const STATUES: readonly (readonly [number, number])[] = [
  [-4.6, -2.6],
  [4.6, -2.6],
  [-4.6, 1.9],
  [4.6, 1.9],
];

export const CRYPT = {
  /** px en jeu d'une case */
  cell: 32,
  walls: WALLS,
  towers: TOWERS,
  statues: STATUES,
  /** Tout le bâtiment : fermé, rien ne tombe dessous (une gemme y serait perdue) */
  footprint: { x: -8, y: -9, w: 16, h: 17 } as CellRect,
  /** Passage de la porte : plein tant qu'elle est fermée */
  door: { x: -1, y: 3, w: 2, h: 4 } as CellRect,
  room: { x: -6, y: -5, w: 12, h: 8 } as CellRect,
  props: [
    ...[-5, 4].flatMap((x): CryptProp[] => [
      ['wall_fountain_top_2', x, -8],
      ['wall_fountain_mid_red_anim', x, -7],
      ['wall_fountain_basin_red_anim', x, -6],
    ]),
    ...[-3, -1.5, 0.5, 2].map((x): CryptProp => ['wall_banner_red', x, -7]),
    ['skull', -3, -4],
    ['skull', 2.5, -4.5],
    ['skull', -5, 0],
    ['skull', 3, 1.5],
  ] as readonly CryptProp[],
  /** Bannières de la façade et des tours */
  banners: [
    [-4, 5],
    [3, 5],
    [-7, 5],
    [6, 5],
  ] as readonly (readonly [number, number])[],
  /** Torches de part et d'autre de la porte (pied de la flamme) */
  torches: [
    [-2.4, 5.3],
    [2.4, 5.3],
  ] as readonly (readonly [number, number])[],
  /** Tombes devant et sur les côtés (décor) : milieu, bas */
  tombs: [
    [-4, 10],
    [-6.5, 11.2],
    [-4.4, 13],
    [-9.6, 9.4],
    [-10, 4],
    [-9.8, -1],
    [4, 10],
    [6.5, 11.2],
    [4.4, 13],
    [9.6, 9.4],
    [10, 4],
    [9.8, -1],
  ] as readonly (readonly [number, number])[],
  /** Cercle du rituel : milieu (cases), rayon (px) et s à y rester sans en sortir */
  ritual: { y: -1, radius: 72, hold: 5 },
} as const;
