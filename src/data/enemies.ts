// Types d'ennemis (voir CLAUDE.md § 5.5). Leur fréquence d'apparition est dans waves.ts.
import type { ResistType } from './combat';

/** Résistance à chaque type de dégâts (absent = 0) */
export type Resistances = Readonly<Partial<Record<ResistType, number>>>;

/** Projectile lancé par un ennemi (Chaman ; les boss du bloc C en auront d'autres) */
export interface EnemyShotDef {
  /** px/s */
  readonly speed: number;
  /** px (collision avec le joueur et dessin) */
  readonly radius: number;
  readonly damage: number;
  /** Type du coup (résistances du joueur) : sort magique, ou lame physique du Champion */
  readonly damageType: ResistType;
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
  /** Rafale : `count` tirs à `gap` s d'écart après l'annonce (Chaman élite) ; absent = 1 tir */
  readonly burst?: { readonly count: number; readonly gap: number };
  /** Éventail (Champion) : chaque tir est `count` projectiles étalés sur `spread` degrés */
  readonly fan?: { readonly count: number; readonly spread: number };
}

/**
 * Pluie de lames (Champion) : toutes les `interval` s, `count` cercles de `radius` px marqués
 * l'un après l'autre sous le joueur (`gap` s d'écart) ; chacun frappe `delay` s après avoir été
 * marqué : `damage` au joueur qui le chevauche. Il faut bouger sans arrêt.
 */
export interface BladeRainDef {
  readonly interval: number;
  readonly firstDelay: number;
  readonly count: number;
  readonly gap: number;
  readonly delay: number;
  readonly radius: number;
  readonly damage: number;
}

/**
 * Phase 2 (Champion) : sous `below` des PV max, délais de toutes ses attaques × `rate`, fentes
 * par `chain`, éventail de `fanCount` lames.
 */
export interface Phase2Def {
  readonly below: number;
  readonly rate: number;
  readonly chain: number;
  readonly fanCount: number;
}

/**
 * Regard (boss à l'œil) : toutes les `interval` s (jamais pendant une charge), il s'arrête ;
 * une ligne rouge part de l'œil (en `origin` px du centre) et suit le joueur pendant `aim` s, se
 * fige et clignote `lock` s, puis un rayon de `length` × `width` px brûle `fire` s : `damage` au
 * joueur s'il le touche, une seule fois par tir.
 */
export interface GazeDef {
  readonly interval: number;
  /** s avant le 1er regard, après l'apparition */
  readonly firstDelay: number;
  readonly aim: number;
  readonly lock: number;
  readonly fire: number;
  readonly length: number;
  readonly width: number;
  readonly damage: number;
  readonly origin: { readonly x: number; readonly y: number };
  /**
   * Rage : sous `below` de ses PV max, le regard tire `beams` rayons en éventail (`spreadDeg`
   * entre deux rayons, celui du milieu sur le joueur). Fixé au début de la visée.
   */
  readonly rage?: { readonly below: number; readonly beams: number; readonly spreadDeg: number };
}

/**
 * Écrasement (boss à l'œil, 2026-12-04) : quand le joueur est à moins de `triggerRange` px de son
 * centre (au plus toutes les `interval` s, jamais pendant une charge ni un regard), il s'arrête
 * `windup` s ; un cercle de `radius` px autour de lui annonce le coup, puis `damage` au joueur
 * s'il touche le cercle. Rage : sous `below` de ses PV max, un 2e écrasement `delay` s plus tard,
 * sur un cercle de `radius` px.
 */
export interface SlamDef {
  readonly triggerRange: number;
  readonly interval: number;
  /** s avant le 1er écrasement, après l'apparition */
  readonly firstDelay: number;
  readonly windup: number;
  readonly radius: number;
  readonly damage: number;
  readonly rage?: { readonly below: number; readonly delay: number; readonly radius: number };
}

/** Flammes laissées au sol (Kamikaze élite) : brûlent le joueur qui est dedans. */
export interface GroundFireDef {
  /** px */
  readonly radius: number;
  /** s */
  readonly duration: number;
  /** s entre deux brûlures */
  readonly tick: number;
  readonly damage: number;
}

/**
 * Traînée (Bête de feu) : en marchant, une flamme au sol sous ses pattes toutes les `every` s.
 * Pas pendant un bond ni une annonce (elle ne marche pas).
 */
export interface TrailDef {
  readonly every: number;
  readonly fire: GroundFireDef;
}

/**
 * Bond (Bête de feu) : toutes les `interval` s, si le joueur est à moins de `triggerRange` px, un
 * cercle de `radius` px est marqué sous lui (position figée). Elle se ramasse `crouch` s sur place,
 * puis saute et retombe au centre du cercle à la fin de l'annonce (`windup` s en tout) : `damage`
 * au joueur s'il chevauche le cercle, puis une flaque de feu (`puddle`). En l'air, elle passe
 * au-dessus de tout : ni touchée, ni au contact du joueur.
 */
export interface LeapDef {
  readonly interval: number;
  /** s avant le 1er bond, après l'apparition */
  readonly firstDelay: number;
  readonly triggerRange: number;
  readonly windup: number;
  readonly crouch: number;
  readonly radius: number;
  readonly damage: number;
  /** px : hauteur du saut au sommet (dessin seul) */
  readonly height: number;
  readonly puddle: GroundFireDef;
}

/**
 * Souffle de feu (Bête de feu) : toutes les `interval` s (jamais pendant un bond), elle se cabre ;
 * un cône de `length` px et `angle` degrés part de sa gueule (à `mouth.forward` px devant son
 * centre, `mouth.up` px plus haut). Il suit le joueur `aim` s, se fige et clignote `lock` s, puis
 * elle souffle `duration` s, immobile : le cône pivote vers le joueur à `turnSpeed` degrés/s au
 * plus ; `damage` toutes les `tick` s au joueur dedans. Enragée (sous `rage.below` des PV max) :
 * cône plus large, balayage plus rapide, et `rage.flames` flammes au sol laissées le long du cône
 * à la fin.
 */
export interface BreathDef {
  readonly interval: number;
  /** s avant le 1er souffle, après l'apparition */
  readonly firstDelay: number;
  readonly aim: number;
  readonly lock: number;
  readonly duration: number;
  readonly length: number;
  readonly angle: number;
  readonly turnSpeed: number;
  readonly tick: number;
  readonly damage: number;
  readonly mouth: { readonly forward: number; readonly up: number };
  readonly rage: {
    readonly below: number;
    readonly angle: number;
    readonly turnSpeed: number;
    readonly flames: number;
    readonly fire: GroundFireDef;
  };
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
   * Plafond du multiplicateur de vitesse des vagues et du sans fin (absent : pas de plafond).
   * Kamikaze : à ×1,65 il courait à 280 px/s, impossible à voir venir (retour du 2026-12-04).
   */
  readonly maxSpeedMult?: number;
  /**
   * Kamikaze : à `triggerRange` px du joueur (de centre à centre), il s'arrête et allume sa mèche ;
   * `fuse` s plus tard, il explose et meurt (sans XP ni kill). Le joueur est touché si son corps
   * chevauche le cercle de `radius` px (annoncé pendant la mèche). Mèche allumée, il est
   * intouchable (Enemy.untouchable) : il explose forcément ; tué avant, il n'explose pas.
   */
  readonly explodes?: {
    readonly triggerRange: number;
    readonly fuse: number;
    readonly radius: number;
    readonly damage: number;
    /** Flammes laissées au sol après l'explosion (Kamikaze élite) */
    readonly fire?: GroundFireDef;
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
    /** Charges enchaînées d'affilée (Chargeur élite) ; absent = 1 */
    readonly chain?: number;
  };
  /**
   * À sa mort, se coupe en `count` ennemis `into` (id d'un type), lancés vers l'extérieur à
   * `burst` px/s, avec les multiplicateurs de sa vague (Diviseur).
   */
  readonly splits?: { readonly into: string; readonly count: number; readonly burst: number };
  /**
   * S'enfuit au lieu d'attaquer (Mimique) : court `run` s, souffle `rest` s, et reste à moins de
   * `leash` px environ de l'endroit où il est apparu.
   */
  readonly flees?: { readonly run: number; readonly rest: number; readonly leash: number };
  /** Lanceur de sorts à distance (Chaman) */
  readonly caster?: CasterDef;
  /** Regard (boss à l'œil) : rayon annoncé qui part de l'œil */
  readonly gaze?: GazeDef;
  /** Écrasement au corps à corps (boss à l'œil) : cercle annoncé autour de lui */
  readonly slam?: SlamDef;
  /**
   * Boss sans la charge ni l'invocation communes (BOSS_ABILITIES) : il n'a que les siennes
   * (Bête de feu : bond et souffle de feu).
   */
  readonly ownAbilities?: boolean;
  /** Traînée de flammes au sol en marchant (Bête de feu) */
  readonly trail?: TrailDef;
  /** Bond sur le joueur (Bête de feu) */
  readonly leap?: LeapDef;
  /** Souffle de feu en cône qui balaie (Bête de feu) */
  readonly breath?: BreathDef;
  /** Pluie de lames (Champion) */
  readonly bladeRain?: BladeRainDef;
  /** Phase 2 sous un seuil de PV (Champion) */
  readonly phase2?: Phase2Def;
  /** Ennemi de la 0.4 (blocs B et C) : seulement par le menu de test tant qu'il n'est pas dans les vagues */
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
   * Mimique (0.5.2, défi de la Tanière) : un coffre qui s'enfuit, un peu plus vite que le joueur,
   * mais il s'arrête souffler. Jamais dans les vagues.
   */
  mimic: {
    id: 'mimic',
    hp: 300,
    speed: 215,
    contactDamage: 0,
    xp: 10,
    radius: 16,
    color: '#c8863c',
    knockbackFactor: 0.3,
    // Rattrapable même en fin de partie : la vitesse des vagues ne s'applique pas
    maxSpeedMult: 1,
    slowResist: 0.5,
    goldChance: 1,
    // Sinon la horde, qui vient en face, l'arrêterait
    shoves: true,
    flees: { run: 3, rest: 1, leash: 900 },
  },
  /** Mimique des coffres scellés (0.5.2) : celle-là ne fuit pas, elle mord. */
  mimicBiter: {
    id: 'mimicBiter',
    hp: 250,
    speed: 160,
    contactDamage: 15,
    xp: 8,
    radius: 16,
    color: '#c8863c',
    knockbackFactor: 0.4,
    maxSpeedMult: 1.1,
    goldChance: 1,
    shoves: true,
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
    // Retour de jeu (2026-11-29) : mèche à 100 px (il explose avant de toucher le joueur), et
    // intouchable une fois la mèche allumée (Enemy.untouchable) : il explose forcément. Portée
    // 80 → 120 : un joueur immobile (100 < 120 + 16) est toujours touché ; il faut faire ~36 px.
    // Retour du 2026-12-04 (« indodgeable » en fin de partie) : mèche 0,7 → 1 s, et vitesse des
    // vagues plafonnée à ×1,2 (≈ 205 px/s, à peine plus que le joueur).
    explodes: { triggerRange: 100, fuse: 1, radius: 120, damage: 25 },
    maxSpeedMult: 1.2,
    preview: true,
  },
  /**
   * Chargeur (0.4, bloc B, fiche validée le 2026-11-28) : démon trapu à cornes de taureau qui
   * charge de loin (annoncé) : il faut s'écarter sur le côté. Armure physique 35, magique 20.
   * Pas encore dans les vagues.
   */
  charger: {
    id: 'charger',
    // 60 → 160 PV, résistances 35 / 20 → 55 / 40, recul 60 → 40 % (2026-12-02, retour de jeu :
    // « après 11 min c'est chaud ») : moins nombreux mais plus solides, une menace qu'on vise
    hp: 160,
    speed: 95,
    contactDamage: 10,
    xp: 7, // 3 → 7 : il encaisse comme un Blindé (6), il rapporte un peu plus
    // 15 → 20 : sprite affiché ×2 (taille du tank, choix du 2026-11-29), hitbox un peu plus petite
    radius: 20,
    color: '#c0392b',
    resistances: { physical: 55, magical: 40 },
    knockbackFactor: 0.4, // en marche ; aucun recul pendant l'annonce et la charge
    goldChance: 0.03,
    // ≈ 250 px de charge (comme le boss de 5:00), annonce un peu plus courte que la sienne
    // 2026-12-02 (« nerf ») : annonce 0,6 → 0,8 s, 450 → 380 px/s, même distance (≈ 250 px)
    charges: {
      triggerRange: 260,
      windup: 0.8,
      speed: 380,
      duration: 0.65,
      interval: 4,
      damage: 20,
    },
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
      shot: {
        speed: 180,
        radius: 8,
        damage: 12,
        damageType: 'magical',
        life: 3,
        colors: ['#2a1040', '#b14cff', '#f0d0ff'],
      },
    },
    preview: true,
  },
  /**
   * Élites des nouveaux ennemis (0.4, bloc B, fiches validées le 2026-11-29) : comme les élites
   * actuelles (×3 dorées, anneau, barre de PV, insensibles au ralentissement, recul réduit, XP ×20,
   * +or et nourriture), chacune avec sa capacité boostée. Pas encore dans les vagues.
   */
  /** Chaman élite : 2 grosses boules d'affilée, plus rapides */
  shamanElite: {
    id: 'shamanElite',
    elite: true,
    big: true,
    hp: 500,
    speed: 85,
    contactDamage: 15,
    xp: 20,
    radius: 22,
    color: '#b14cff',
    resistances: { magical: 30 },
    knockbackFactor: 0.3,
    slowResist: 1,
    caster: {
      keepMin: 240,
      keepMax: 320,
      retreatSpeed: 60,
      castRange: 400,
      interval: 3,
      windup: 0.5,
      // Bout du bâton sur le sprite ×3
      orb: { x: 24, y: -38 },
      // Rayon ×3 ; vitesse ×2 (×3 = 540 px/s serait presque impossible à esquiver)
      shot: {
        speed: 360,
        radius: 24,
        damage: 20,
        damageType: 'magical',
        life: 2,
        colors: ['#2a1040', '#b14cff', '#f0d0ff'],
      },
      burst: { count: 2, gap: 0.3 },
    },
    preview: true,
  },
  /** Chargeur élite : 2 charges enchaînées, annonce et charge 2 fois plus rapides */
  chargerElite: {
    id: 'chargerElite',
    elite: true,
    big: true,
    hp: 1200,
    speed: 95,
    contactDamage: 20,
    xp: 20,
    radius: 30,
    color: '#c0392b',
    resistances: { physical: 35, magical: 20 },
    knockbackFactor: 0.3,
    slowResist: 1,
    // Même distance que le Chargeur (≈ 250 px). 900 px/s (×2) → 700 (2026-11-29 : « un peu trop
    // rapide ») → 500 (2026-12-02 : « ridicule ») → 420, annonce 0,3 → 0,4 s (2026-12-02, nerf
    // des Chargeurs) : il reste dangereux par ses 2 charges enchaînées et son annonce courte
    charges: {
      triggerRange: 260,
      windup: 0.4,
      speed: 420,
      duration: 0.59,
      interval: 4,
      damage: 35,
      chain: 2,
    },
    preview: true,
  },
  /** Kamikaze élite : explose collé au joueur, très grand cercle, flammes au sol */
  kamikazeElite: {
    id: 'kamikazeElite',
    elite: true,
    big: true,
    hp: 400,
    speed: 170,
    contactDamage: 0,
    xp: 20,
    radius: 20,
    color: '#ff9a2a',
    resistances: { physical: 25, magical: 25 },
    knockbackFactor: 0.3,
    slowResist: 1,
    shoves: true,
    // Mèche à 100 px et intouchable une fois allumée, comme le Kamikaze (retour du 2026-11-29) :
    // il faut courir ~76 px pour sortir du cercle de 160 px pendant la mèche de 1 s
    explodes: {
      triggerRange: 100,
      fuse: 1,
      radius: 160,
      damage: 45,
      fire: { radius: 160, duration: 3, tick: 0.5, damage: 5 },
    },
    maxSpeedMult: 1.2, // comme le Kamikaze (2026-12-04)
    preview: true,
  },
  /** Diviseur élite : se coupe en 6 Diviseurs normaux (12 petits en tout) */
  splitterElite: {
    id: 'splitterElite',
    elite: true,
    big: true,
    hp: 1000,
    speed: 70,
    contactDamage: 25,
    xp: 20,
    radius: 32,
    color: '#d45aa0',
    resistances: { physical: 10, magical: 10 },
    knockbackFactor: 0.3,
    slowResist: 1,
    splits: { into: 'splitter', count: 6, burst: 150 },
    preview: true,
  },
  /**
   * Boss à l'œil (0.4, bloc C, fiche validée le 2026-12-01) : boss de fin (20:00) du niveau de 20 min,
   * design de l'utilisateur. Charge (pose enragée) et regard. Pas d'invocation : le combat reste
   * lisible. Pas encore dans le niveau (menu de test seulement).
   */
  eyeBoss: {
    id: 'eyeBoss',
    boss: true,
    big: true,
    // Boss de fin : 6 000 → 20 000 (2026-12-02) → 45 000 (2026-12-04, « rends l'Œil plus
    // puissant » : il tombait trop vite face aux builds de 20:00)
    hp: 45000,
    speed: 130, // 100 avant le 2026-12-04 (« buff sa vitesse ») ; joueur 200, boss de 9:00 140
    contactDamage: 30,
    xp: 50,
    radius: 40,
    color: '#52427c',
    knockbackImmune: true,
    slowResist: 1,
    resistances: { physical: 60, magical: 60 }, // comme le boss de 9:00 (30 / 30 avant le 2026-12-04)
    // Charge des boss, avec ses propres réglages : ≈ 280 px, coup de 20 (comme son contact)
    charges: {
      triggerRange: 500,
      windup: 0.6, // 0,7 avant le 2026-12-04
      speed: 400,
      duration: 0.7,
      interval: 5, // 6 avant le 2026-12-04
      damage: 30,
    },
    // Rayon plus long et plus large que prévu (« le tir plus long, un peu plus large », 2026-12-01)
    gaze: {
      interval: 6, // 8 avant le 2026-12-04
      firstDelay: 4,
      aim: 1,
      lock: 0.4,
      fire: 1.2,
      length: 600,
      width: 40,
      damage: 30, // 20 avant le 2026-12-04
      // Centre de l'œil sur le sprite ×3 : au-dessus du centre de la hitbox
      origin: { x: 0, y: -48 },
      // Rage sous 50 % des PV (2026-12-04) : 3 rayons à 25° d'écart
      rage: { below: 0.5, beams: 3, spreadDeg: 25 },
    },
    // Écrasement (2026-12-04, à la place de l'invocation proposée) : punit qui reste collé à lui ;
    // à 100 px du centre, ≈ 0,4 s de marche pour sortir du cercle. Rage : 2e coup plus large.
    slam: {
      triggerRange: 140,
      interval: 4,
      firstDelay: 2,
      windup: 0.6,
      radius: 160,
      damage: 35,
      rage: { below: 0.5, delay: 0.4, radius: 220 },
    },
    preview: true,
  },
  /**
   * Bête de feu (0.4, bloc C, fiche validée le 2026-12-01) : boss vers 12:30 (placement à
   * confirmer). Traînée de flammes, bond, souffle de feu en cône qui balaie (à la place de
   * l'anneau de feu, le 2026-12-01) ; enragée sous 50 % des PV. Pas encore dans le niveau (menu de
   * test seulement).
   */
  fireBeast: {
    id: 'fireBeast',
    boss: true,
    big: true,
    hp: 12000, // provisoire : réglé au bloc D
    speed: 90,
    contactDamage: 25,
    xp: 50,
    radius: 44,
    color: '#e0602a',
    knockbackImmune: true,
    slowResist: 1,
    resistances: { physical: 40, magical: 60 },
    ownAbilities: true,
    trail: { every: 0.4, fire: { radius: 30, duration: 3, tick: 0.5, damage: 5 } },
    leap: {
      interval: 9,
      firstDelay: 5,
      triggerRange: 450,
      windup: 0.9,
      crouch: 0.3,
      radius: 100,
      damage: 25,
      height: 90,
      puddle: { radius: 80, duration: 4, tick: 0.5, damage: 5 },
    },
    // Cône de 300 px sur 50° : 8 toutes les 0,3 s (≈ 27/s), balaie vers le joueur à 35°/s
    breath: {
      interval: 7,
      firstDelay: 3,
      aim: 0.5,
      lock: 0.3,
      duration: 1.5,
      length: 300,
      angle: 50,
      turnSpeed: 35,
      tick: 0.3,
      damage: 8,
      // Gueule sur le sprite ×3 : devant le centre de la hitbox et plus haut
      mouth: { forward: 40, up: 34 },
      rage: {
        below: 0.5,
        angle: 70,
        turnSpeed: 50,
        flames: 3,
        fire: { radius: 40, duration: 3, tick: 0.5, damage: 5 },
      },
    },
    preview: true,
  },
  /**
   * Champion du donjon du duel (0.4, bloc C, fiche validée le 2026-12-01) : démon chevalier, seul
   * dans l'arène. Fentes (charges enchaînées), éventail de lames (projectiles), pluie de lames
   * (cercles sous le joueur) ; phase 2 sous 50 % des PV. N'apparaît que dans l'arène.
   */
  champion: {
    id: 'champion',
    boss: true,
    big: true,
    hp: 25000, // à régler à l'essai
    speed: 130,
    contactDamage: 25,
    xp: 0, // la récompense du duel est la super mutation
    radius: 32,
    color: '#8a1c2a',
    knockbackImmune: true,
    slowResist: 1,
    resistances: { physical: 40, magical: 40 },
    ownAbilities: true,
    // Fentes : 3 charges courtes (≈ 200 px), 0,4 s d'annonce chacune
    charges: {
      triggerRange: 450,
      windup: 0.4,
      speed: 500,
      duration: 0.4,
      interval: 6,
      damage: 25,
      chain: 3,
    },
    // Éventail de lames : avance toujours (keepMax 0) ; 7 lames sur 60°, 2 salves à 0,4 s
    caster: {
      keepMin: 0,
      keepMax: 0,
      retreatSpeed: 0,
      castRange: 700,
      interval: 5,
      windup: 0.4,
      // Bout de l'épée levée, sur le sprite ×3
      orb: { x: 30, y: -70 },
      shot: {
        speed: 280,
        radius: 7,
        damage: 15,
        damageType: 'physical',
        life: 3,
        colors: ['#3a0a10', '#d8323c', '#ffd8a8'],
      },
      burst: { count: 2, gap: 0.4 },
      fan: { count: 7, spread: 60 },
    },
    bladeRain: {
      interval: 9,
      firstDelay: 4,
      count: 4,
      gap: 0.25,
      delay: 0.9,
      radius: 70,
      damage: 20,
    },
    phase2: { below: 0.5, rate: 0.7, chain: 4, fanCount: 9 },
    preview: true,
  },
  /**
   * Prince des démons, boss secret du cran IV (0.5.2) : dans l'autre monde. Ses attaques sont dans
   * data/abyss.ts.
   */
  demonPrince: {
    id: 'demonPrince',
    boss: true,
    big: true,
    hp: 110000, // 80 000 et 150 avant la 0.6.3
    speed: 165,
    contactDamage: 35,
    xp: 0, // la récompense est l'or et l'apparence
    radius: 52,
    color: '#a01428',
    knockbackImmune: true,
    slowResist: 1,
    resistances: { physical: 60, magical: 60 },
    ownAbilities: true,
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

/**
 * Résistances par palier de temps (validé le 2026-11-29) : à chaque palier (0-10, 10-20, 20-30 min,
 * le dernier gardé ensuite), +10 aux résistances que le type a DÉJÀ, jamais aux autres, plafond 70.
 * Le type garde son identité (le tank reste « anti-magie ») et la pénétration reste un choix.
 * Les boss ont leurs propres résistances (`resistances` de leur apparition).
 */
export const RESIST_TIERS = { every: 600, bonus: 10, cap: 70, count: 3 } as const;

/** Palier de résistances d'un ennemi qui apparaît à `now` (s de partie). */
export function resistTierAt(now: number): number {
  return Math.min(RESIST_TIERS.count - 1, Math.floor(now / RESIST_TIERS.every));
}

function tiered(base: Resistances | undefined, tier: number): Resistances | undefined {
  if (!base || tier === 0) return base;
  const out: Partial<Record<ResistType, number>> = {};
  for (const key of Object.keys(base) as ResistType[]) {
    const v = base[key] ?? 0;
    out[key] = v > 0 ? Math.max(v, Math.min(RESIST_TIERS.cap, v + RESIST_TIERS.bonus * tier)) : v;
  }
  return out;
}

/** Résistances de chaque type à chaque palier, calculées une fois : rien n'est créé en jeu. */
const TIERED: ReadonlyMap<EnemyType, readonly (Resistances | undefined)[]> = new Map(
  ENEMY_TYPE_LIST.map((t) => [
    t,
    // Les boss ont leurs propres résistances : pas de palier
    Array.from({ length: RESIST_TIERS.count }, (_, k) => tiered(t.resistances, t.boss ? 0 : k)),
  ]),
);

/** Résistances d'un type au palier `tier`. */
export function tieredResistances(type: EnemyType, tier: number): Resistances | undefined {
  return TIERED.get(type)?.[Math.min(tier, RESIST_TIERS.count - 1)] ?? type.resistances;
}
