// Types d'ennemis (voir CLAUDE.md § 5.5). Leur fréquence d'apparition est dans waves.ts.
import type { DamageType } from './combat';

/** Résistance à chaque type de dégâts (absent = 0) */
export type Resistances = Readonly<Partial<Record<DamageType, number>>>;

/** Projectile lancé par un ennemi (Chaman ; les boss du bloc C en auront d'autres) */
export interface EnemyShotDef {
  /** px/s */
  readonly speed: number;
  /** px (collision avec le joueur et dessin) */
  readonly radius: number;
  readonly damage: number;
  /** s avant de disparaître */
  readonly life: number;
  /** Couleurs : contour sombre, corps, cœur clair */
  readonly colors: readonly [string, string, string];
}

/**
 * Lanceur de sorts (Chaman) : garde ses distances (avance au-delà de `keepMax` px, recule à
 * `retreatSpeed` sous `keepMin`, reste sur place entre les deux) ; toutes les `interval` s, si le
 * joueur est à moins de `castRange` px, il s'arrête `windup` s (orbe qui grossit au bout du bâton,
 * en `orb` px du centre, côté joueur) puis lance `shot` vers la position du joueur.
 */
export interface CasterDef {
  readonly keepMin: number;
  readonly keepMax: number;
  readonly retreatSpeed: number;
  readonly castRange: number;
  readonly interval: number;
  readonly windup: number;
  readonly orb: { readonly x: number; readonly y: number };
  readonly shot: EnemyShotDef;
}

export interface EnemyType {
  readonly id: string;
  readonly hp: number;
  /** px/s */
  readonly speed: number;
  /** dégâts infligés au joueur au contact */
  readonly contactDamage: number;
  /** XP lâchée à la mort */
  readonly xp: number;
  /** px, taille (affichage et hitbox) */
  readonly radius: number;
  readonly color: string;
  /** Vrai : aucune arme ne le fait reculer (boss) */
  readonly knockbackImmune?: boolean;
  /**
   * Résistance à chaque type de dégâts (armure physique, résistance magique), réduite par la
   * pénétration de l'arme : voir `resistReduction` dans combat.ts. Absent = 0.
   */
  readonly resistances?: Resistances;
  /** Part des ralentissements ignorée (0,85 = ne subit que 15 % du ralentissement). Absent = 0 */
  readonly slowResist?: number;
  /**
   * Objet du décor (mobilier) : immobile, inoffensif, ignoré par la visée automatique, ne compte
   * ni comme kill ni dans le damage meter ; une fois cassé, il lâche de l'or ou de la nourriture.
   */
  readonly prop?: boolean;
  /** Mini-boss (élite) : anneau doré, barre de PV, +or à sa mort */
  readonly elite?: boolean;
  /**
   * Boss : capacités, grande barre de PV, musique du boss, victoire seulement une fois mort.
   * Un champ plutôt qu'un seul type « le boss » : la 0.4 en aura 3 différents.
   */
  readonly boss?: boolean;
  /** Gros ennemi (tank, élites, boss) : certaines armes leur font plus de dégâts (Fournaise) */
  readonly big?: boolean;
  /**
   * Recul imposé (× la force de l'arme), à la place du calcul par la masse. Sert aux élites :
   * plus gros, ils reculeraient beaucoup moins qu'on ne le veut. Absent = calcul par la masse.
   */
  readonly knockbackFactor?: number;
  /**
   * Chance (0 à 1) de lâcher une gemme verte « boostée » à la place de la normale, qui vaut
   * `xpMult` fois plus d'XP. Absent = jamais.
   */
  readonly bonusGem?: { readonly chance: number; readonly xpMult: number };
  /**
   * Chance (0 à 1) de lâcher une pièce d'or à sa mort (2026-11-21 : remplir la Boutique en ~25
   * parties complètes). Absent = jamais (les élites et les boss donnent leur or directement).
   */
  readonly goldChance?: number;
  /**
   * Apparaît en paquet : entre `min` et `max` à la fois, au même endroit du cercle de spawn,
   * éparpillés dans un rayon de `spread` px. Absent = un par un.
   */
  readonly pack?: { readonly min: number; readonly max: number; readonly spread: number };
  /**
   * Bouscule la horde pour atteindre le joueur : il traverse les autres ennemis en les écartant,
   * sauf les élites et les boss (qui le bloquent normalement). Essaim.
   */
  readonly shoves?: boolean;
  /**
   * Kamikaze : à `triggerRange` px du joueur (de centre à centre), il s'arrête et allume sa mèche ;
   * `fuse` s plus tard, il explose et meurt (sans XP ni kill). Le joueur est touché si son corps
   * chevauche le cercle de `radius` px (annoncé pendant la mèche). Tué avant : pas d'explosion.
   */
  readonly explodes?: {
    readonly triggerRange: number;
    readonly fuse: number;
    readonly radius: number;
    readonly damage: number;
  };
  /**
   * Charge (Chargeur) : à `triggerRange` px du joueur, il s'arrête `windup` s (charge annoncée par
   * les chevrons du boss), puis fonce tout droit à `speed` px/s pendant `duration` s, à travers la
   * horde ; s'il touche le joueur pendant la charge, il fait `damage` au lieu de ses dégâts de
   * contact. Une charge toutes les `interval` s au plus.
   */
  readonly charges?: {
    readonly triggerRange: number;
    readonly windup: number;
    readonly speed: number;
    readonly duration: number;
    readonly interval: number;
    readonly damage: number;
  };
  /**
   * À sa mort, se coupe en `count` ennemis `into` (id d'un type), lancés vers l'extérieur à
   * `burst` px/s, avec les multiplicateurs de sa vague (Diviseur).
   */
  readonly splits?: { readonly into: string; readonly count: number; readonly burst: number };
  /** Lanceur de sorts à distance (Chaman) */
  readonly caster?: CasterDef;
  /** Ennemi de la 0.4 (bloc B) : seulement par le menu de test tant qu'il n'est pas dans les vagues */
  readonly preview?: boolean;
}

export const ENEMY_TYPES = {
  basic: {
    id: 'basic',
    hp: 23, // 20 → 23 : léger buff (toujours 2 coups de Trait arcanique à 14)
    speed: 88, // 80 → 88 : léger buff
    contactDamage: 5,
    xp: 1,
    radius: 14,
    color: '#d9534f',
    // 0.3 : −9 % contre tout (léger buff) ; toujours 2 coups de Trait (18 + 18 pour 23 PV).
    resistances: { physical: 10, magical: 10 },
    // Retour de jeu (2026-11-18) : XP trop lente. Une gemme sur deux vaut double (≈ +20 % d'XP
    // au total), plutôt qu'un +50 % général : ça récompense de tuer les basiques.
    bonusGem: { chance: 0.5, xpMult: 2 },
    goldChance: 0.02, // 4 → 2 % : or −50 %
  },
  fast: {
    id: 'fast',
    hp: 5,
    speed: 135, // 150 → 135 : retour de jeu
    contactDamage: 3,
    xp: 1,
    radius: 10,
    color: '#f0ad4e',
    goldChance: 0.02, // 4 → 2 % : or −50 %
  },
  tank: {
    id: 'tank',
    big: true,
    hp: 90, // 60 → 66 → 90 : gros buff (retour de jeu)
    speed: 72, // 50 → 60 → 72 : gros buff
    contactDamage: 10,
    xp: 5,
    radius: 24,
    color: '#5cb85c',
    goldChance: 0.075, // 15 → 7,5 % (or −50 %) ; plus dur à tuer : plus souvent de l'or
    // 0.3 : −33 % contre la magie. L'Épée (physique) devient l'arme anti-tank.
    resistances: { magical: 50 },
  },
  /** N'apparaît qu'aux instants prévus par le niveau (`bosses`, data/stages.ts), jamais dans le tirage. */
  boss: {
    id: 'boss',
    boss: true,
    big: true,
    hp: 1000,
    speed: 70,
    contactDamage: 20,
    xp: 50,
    radius: 48,
    color: '#8e2de2',
    knockbackImmune: true, // demandé : le boss avance quoi qu'il arrive
    resistances: { physical: 30, magical: 30 }, // −23 % contre tout : la pénétration compte
    // 0,85 → 1 (2026-11-23) : insensible au ralentissement, comme les élites (retour de jeu)
    slowResist: 1,
  },
  /** Mini-boss de 3:00 : un rapide très boosté (PV ×60, dégâts ×4, taille ×1,8). */
  fastElite: {
    id: 'fastElite',
    big: true,
    hp: 300,
    speed: 135,
    contactDamage: 12,
    xp: 20,
    radius: 18,
    color: '#f0ad4e',
    // 25 % du recul d'un rapide normal (1,5, le plafond des ennemis légers) : 0,75 → 0,375,
    // −50 % (retour de jeu du 2026-11-23)
    knockbackFactor: 0.375,
    slowResist: 1, // insensible au ralentissement (retour de jeu du 2026-11-23)
    resistances: { magical: 40 }, // −29 % contre la magie
    elite: true,
  },
  /** Mini-boss de 7:00 : un basique très boosté (PV ×50, dégâts ×4, taille ×1,8, vitesse ×1,1). */
  basicElite: {
    id: 'basicElite',
    big: true,
    hp: 1150,
    speed: 97,
    contactDamage: 20,
    xp: 20,
    radius: 25,
    color: '#d9534f',
    // 25 % du recul d'un basique normal (1, l'ennemi de référence) : 0,5 → 0,25, −50 %
    // (retour de jeu du 2026-11-23)
    knockbackFactor: 0.25,
    slowResist: 1, // insensible au ralentissement (retour de jeu du 2026-11-23)
    resistances: { physical: 50 }, // −33 % contre le physique
    elite: true,
  },
  /**
   * Essaim (0.4, bloc B, fiche validée le 2026-11-27) : petits démons violets ailés, en paquet de
   * 12 à 15, plus rapides que le joueur, qui bousculent la horde. Seuls, presque rien ; un paquet
   * qui arrive au contact fait ~25-30 dégâts. Les armes de zone les rasent. Pas encore dans les
   * vagues (bloc D).
   */
  swarm: {
    id: 'swarm',
    hp: 3, // n'importe quel coup le tue
    speed: 220, // 200 → 220 (2026-11-27, « un peu plus rapide ») : plus rapide que le joueur (200)
    contactDamage: 2,
    xp: 0.4, // ~4 par paquet
    radius: 7,
    color: '#8a4cd0',
    // Pas d'or : en paquet, il en ferait pleuvoir
    // 8-10 → 12-15 (2026-11-27, « plus d'essaims dans le groupe ») ; un peu plus large
    pack: { min: 12, max: 15, spread: 48 },
    // Retour du 2026-11-27 : il bouscule tout pour arriver jusqu'à toi, sauf élites et boss
    shoves: true,
    preview: true,
  },
  /**
   * Blindé (0.4, bloc B, fiche validée le 2026-11-27) : l'inverse du tank. Lent et costaud,
   * armure physique : −33 % contre l'Arc, la Hache, les Chausse-trapes et l'Épée ; la magie le fait
   * fondre. Avec des tanks dans la horde, il faut les deux types d'armes. Pas encore dans les vagues.
   */
  armored: {
    id: 'armored',
    big: true, // la Fournaise lui fait ×1,4
    hp: 110,
    speed: 72, // 60 → 72 (2026-11-27, « lent de ouf ») : comme le tank
    contactDamage: 10,
    xp: 6,
    radius: 22, // 18 → 22 : corpulence du tank (2026-11-27), un peu moins large que lui (24)
    color: '#8a8f9c',
    resistances: { physical: 50 },
    // Recul imposé (comme les élites) : le calcul par la masse lui en laisserait ~60 %
    knockbackFactor: 0.3,
    goldChance: 0.075, // comme le tank
    preview: true,
  },
  /**
   * Kamikaze (0.4, bloc B, fiche validée le 2026-11-28) : fonce à travers la horde, s'arrête près
   * du joueur et explose après une mèche annoncée. Assez solide et rapide pour arriver jusqu'au
   * joueur (retour : « sinon il finira comme un basique ») ; le tuer pendant la mèche annule
   * l'explosion. Pas encore dans les vagues.
   */
  kamikaze: {
    id: 'kamikaze',
    hp: 50, // 20 → 50 : 3 coups de Trait, il encaisse le premier tir
    speed: 170, // presque le joueur (200) : on ne le distance presque pas
    contactDamage: 0, // il ne frappe pas : il explose
    xp: 2,
    radius: 11,
    color: '#ff9a2a',
    resistances: { physical: 25, magical: 25 }, // −20 % contre tout (demandé le 2026-11-28)
    knockbackFactor: 0.5, // les armes qui repoussent ne le tiennent pas à distance
    shoves: true, // il traverse la horde comme l'Essaim (sinon bloqué derrière les tanks)
    goldChance: 0.02,
    // Déclenchement (90) < portée (80) + rayon du joueur (16) : immobile, le joueur est touché.
    explodes: { triggerRange: 90, fuse: 0.7, radius: 80, damage: 25 },
    preview: true,
  },
  /**
   * Chargeur (0.4, bloc B, fiche validée le 2026-11-28) : démon trapu à cornes de taureau qui
   * charge de loin (annoncé) : il faut s'écarter sur le côté. Armure physique 35, magique 20.
   * Pas encore dans les vagues.
   */
  charger: {
    id: 'charger',
    hp: 60,
    speed: 95,
    contactDamage: 10,
    xp: 3,
    // 15 → 20 : sprite affiché ×2 (taille du tank, choix du 2026-11-29), hitbox un peu plus petite
    radius: 20,
    color: '#c0392b',
    resistances: { physical: 35, magical: 20 },
    knockbackFactor: 0.6, // en marche ; aucun recul pendant l'annonce et la charge
    goldChance: 0.03,
    // ≈ 250 px de charge (comme le boss de 5:00), annonce un peu plus courte que la sienne
    charges: { triggerRange: 260, windup: 0.6, speed: 450, duration: 0.55, interval: 4, damage: 20 },
    preview: true,
  },
  /**
   * Diviseur (0.4, bloc B, fiche validée le 2026-11-29) : siamois à deux têtes qui se sépare en 2
   * petits démons à sa mort. Punit les armes à un seul gros coup (les dégâts en trop sont perdus).
   * Pas encore dans les vagues.
   */
  splitter: {
    id: 'splitter',
    hp: 70,
    speed: 80,
    contactDamage: 8,
    xp: 2,
    radius: 18,
    color: '#d45aa0',
    resistances: { physical: 10, magical: 10 },
    goldChance: 0.03,
    splits: { into: 'splitterChild', count: 2, burst: 150 },
    preview: true,
  },
  /**
   * Enfant du Diviseur : n'apparaît qu'à la mort d'un Diviseur (ni dans les vagues, ni dans le
   * menu de test), ne se divise pas.
   */
  splitterChild: {
    id: 'splitterChild',
    hp: 20,
    speed: 115,
    contactDamage: 4,
    xp: 1,
    radius: 10,
    color: '#d45aa0',
    resistances: { physical: 10, magical: 10 },
  },
  /**
   * Chaman (0.4, bloc B, fiche validée le 2026-11-29) : reste à distance et lance une boule lente
   * et annoncée vers le joueur ; il faut aller le chercher (résistance magique : armes physiques).
   * Pas encore dans les vagues.
   */
  shaman: {
    id: 'shaman',
    hp: 40,
    speed: 85,
    contactDamage: 5,
    xp: 3,
    radius: 13,
    color: '#b14cff',
    resistances: { magical: 30 },
    goldChance: 0.03,
    caster: {
      keepMin: 240,
      keepMax: 320,
      retreatSpeed: 60, // moins vite que le joueur : on peut le rattraper
      castRange: 400,
      interval: 3,
      windup: 0.5,
      // Bout du bâton sur le sprite ×2 (tools/sprites/shaman-demon.mjs) : 16 px devant, 27 au-dessus
      orb: { x: 16, y: -27 },
      shot: { speed: 180, radius: 8, damage: 12, life: 3, colors: ['#2a1040', '#b14cff', '#f0d0ff'] },
    },
    preview: true,
  },
  /** Mobilier cassable (voir data/furniture.ts) : apparaît hors écran, ne bouge pas. */
  crate: {
    id: 'crate',
    hp: 10, // un seul coup de presque n'importe quelle arme
    speed: 0,
    contactDamage: 0,
    xp: 0,
    radius: 14,
    color: '#8d6e63',
    knockbackImmune: true,
    prop: true,
  },
} as const satisfies Record<string, EnemyType>;

/** Liste pratique pour itérer sur tous les types (ex. dessin groupé par couleur). */
export const ENEMY_TYPE_LIST: readonly EnemyType[] = Object.values(ENEMY_TYPES);

/** Type d'ennemi par id (ex. les petits d'un Diviseur), sans parcourir la liste en jeu. */
export const ENEMY_BY_ID: ReadonlyMap<string, EnemyType> = new Map(
  ENEMY_TYPE_LIST.map((t) => [t.id, t]),
);
