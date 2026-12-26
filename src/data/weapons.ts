import type { DamageType } from './combat';
import type { EnchantEffect } from './enchantments';
import type { OneShotName } from './sprites';

/** Baliste : ennemis embrochés au plus par carreau (tableau fixe de chaque projectile) */
export const MAX_SKEWERED = 8;

/** Marteau sismique : ondes et crevasses au plus en même temps (tableau fixe de l'arme) */
export const MAX_QUAKES = 48; // 24 → 48 : Duplicateur, Hâte et Gouffre éveillé (3 crevasses et 6 petites par coup)

/** Fléau : boules au plus (tableau fixe de l'arme), et valeurs par boule (src/weapons/flail.ts) */
export const MAX_FLAIL_HEADS = 12;
export const FLAIL_STRIDE = 7;
/** Points de la chaîne d'une boule entre le joueur et elle, et valeurs par point (x, y, précédents) */
export const FLAIL_ROPE_NODES = 8;
export const FLAIL_ROPE_STRIDE = 4;

// Armes (voir CLAUDE.md § 5.4). Data-driven : ajouter une arme = ajouter une entrée ici.
// Trois comportements (`kind`) : projectile, aura, orbite. Chacun a ses propres réglages.

/** Ce qu'apporte un niveau d'arme (les bonus s'additionnent niveau après niveau). */
export interface WeaponLevelBonus {
  /** Texte affiché sur l'écran de level up */
  readonly description: string;
  /** Dégâts ajoutés à chaque coup */
  readonly damage?: number;
  /** Projectiles supplémentaires par tir (projectile) ou orbes en plus (orbite) */
  readonly count?: number;
  /** Variation du cooldown en fraction (-0.2 = 20 % plus rapide) */
  readonly cooldownPct?: number;
  /** px ajoutés au rayon (aura) ou à la demi-largeur (onde de choc) */
  readonly radius?: number;
  /** px ajoutés à la distance joueur → orbes (orbite) */
  readonly orbitDistance?: number;
  /** Degrés ajoutés à l'angle du coup (mêlée) */
  readonly arcDeg?: number;
  /** px ajoutés à la portée du coup (mêlée) */
  readonly range?: number;
  /** Sauts en plus (éclair en chaîne) */
  readonly jumps?: number;
  /** s de durée en plus (zones au sol) */
  readonly duration?: number;
  /** Vitesse en plus, en fraction (fléau) */
  readonly speedPct?: number;
  /** Chances de critique en plus (0 à 1) */
  readonly critChance?: number;
}

/**
 * Une mutation : variante définitive d'une arme arrivée au niveau max (choix entre 2).
 * Les multiplicateurs s'appliquent aux stats du niveau 5 ; les champs absents ne changent rien.
 */
/**
 * Super mutation d'une mutation (récompense du donjon du duel, 0.4 bloc E) : nom et stats de sa
 * carte, et ses effets une fois codée. Tant que `coded` est absent, la récompense reste le ×2
 * dégâts provisoire (`DUEL_REWARD`).
 */
export interface AwakeningDef {
  /** Stats de la carte, séparées par « · » */
  readonly description: string;
  /**
   * Guillotine : chaque exécution relance une hache depuis le mort vers l'ennemi le plus proche
   * (à `range` px au plus), `chain` fois à la suite au plus.
   */
  readonly rethrow?: { readonly chain: number; readonly range: number };
  /** Lance du néant : demi-tour en fin de course, elle retraverse tout avec son bonus de dégâts */
  readonly turnBack?: true;
  /** Surcharge : la chaîne arrivée au dernier saut explose (px, × les dégâts de l'arme) */
  readonly overloadBlast?: { readonly radius: number; readonly damageMult: number };
  /** Forêt vivante : une ronce qui disparaît éclate en épines (px depuis son bord) */
  readonly thorns?: {
    readonly reach: number;
    readonly damageMult: number;
    readonly knockbackMult: number;
    /** s de vol des épines (dessin : les dégâts tombent au départ) */
    readonly flight: number;
  };
  /** Jugement : toutes les `every` foudres du nuage, la foudre frappe toutes les zones à la fois */
  readonly stormBurst?: { readonly every: number; readonly damageMult: number };
  /** Cœur de soleil : quand l'onde est revenue, une 2e repart aussitôt */
  readonly echoWave?: { readonly damageMult: number };
  /** Ceinture runique : au bord, chaque orbe tire un trait qui traverse l'écran */
  readonly beltBolts?: {
    readonly speed: number;
    readonly damageMult: number;
    readonly pierce: number;
    readonly radius: number;
  };
  /**
   * Hydre (toutes ses têtes poussées) et Système solaire : chaque boule ou lune se jette sur un ennemi à `range` px (`out` s
   * d'aller, `back` s de retour) et y explose ; les têtes en plus disparaissent ensuite.
   */
  readonly rush?: {
    /** s au moins entre deux ruées */
    readonly gap: number;
    readonly range: number;
    readonly out: number;
    readonly back: number;
    readonly radius: number;
    readonly damageMult: number;
    readonly knockbackMult: number;
    /** Effet du pack à l'arrivée */
    readonly fx: OneShotName;
  };
  /** Ouragan d'acier : deux tornades qui se touchent fusionnent en une géante (qui avale les autres) */
  readonly merge?: {
    /** px/s : deux tornades ordinaires se rapprochent (à l'arrêt, elles partent trop espacées) */
    readonly attract: number;
    readonly attractRange: number;
    readonly radiusMult: number;
    readonly damageMult: number;
    readonly duration: number;
  };
  /** Percée céleste : un coup qui tue `kills` ennemis fait partir le suivant `delay` s après */
  readonly followUp?: { readonly kills: number; readonly delay: number; readonly gap: number };
  /** Cataclysme : les cercles se referment, du plus grand au plus petit, et touchent de nouveau */
  readonly ringsReturn?: { readonly damageMult: number; readonly gap: number };
  /** Gouffre : en se refermant, la crevasse en ouvre une petite de chaque côté */
  readonly sideRifts?: { readonly lengthMult: number; readonly widthMult: number };
  /** Comète : l'impact laisse un cratère en feu */
  readonly crater?: {
    readonly duration: number;
    readonly radiusMult: number;
    readonly damageMult: number;
    readonly tick: number;
  };
  /** Aurore : un ennemi tué par le rayon éclate en lumière (`max` éclats par brûlure) */
  readonly lightBurst?: {
    readonly radius: number;
    readonly damageMult: number;
    readonly max: number;
  };
  /** Zénith : la colonne reste, suit l'ennemi le plus proche d'elle et frappe à chaque `tick` */
  readonly column?: {
    readonly stay: number;
    readonly speed: number;
    readonly tick: number;
    readonly damageMult: number;
    readonly range: number;
  };
  /** La Faucheuse : les tués de la faux géante libèrent des âmes, pas comptées pour la suivante */
  readonly reaperSouls?: true;
  /** Armée des morts : une âme se sacrifie pour bloquer un coup (même bouclier que Garde) */
  readonly soulGuard?: Extract<EnchantEffect, { kind: 'guard' }>;
  /**
   * Feu d'artifice : un ennemi tué par une étincelle en relance une (comme celles de la 1re
   * gerbe, sans gerbe à elle), `max` par trait au plus
   */
  readonly sparkChain?: { readonly max: number; readonly color: string };
  /** Baliste : l'explosion lance des flèches en étoile, qui traversent */
  readonly starArrows?: {
    /** s de vol du carreau : plus court, sinon l'étoile éclate hors de l'écran */
    readonly flight: number;
    readonly count: number;
    readonly damageMult: number;
    readonly speed: number;
    readonly lifetime: number;
    readonly pierce: number;
  };
  /** Ciel de flèches : `delay` s après la dernière, les flèches plantées reviennent au joueur */
  readonly recall?: {
    readonly delay: number;
    /** s : une flèche reste plantée au plus ce temps en attendant de repartir */
    readonly hold: number;
    readonly speed: number;
    readonly damageMult: number;
    readonly pierce: number;
  };
  /** Ogive : pendant `duration` s avant d'exploser, elle aspire (px/s ; élites × `eliteMult`) */
  readonly implode?: {
    readonly duration: number;
    readonly speed: number;
    readonly eliteMult: number;
  };
  /** Tempête de fer : des haches tournent en permanence autour du joueur */
  readonly guardAxes?: {
    readonly count: number;
    readonly distance: number;
    /** rad/s */
    readonly spin: number;
    readonly damageMult: number;
    readonly knockbackMult: number;
    /** s avant de pouvoir retoucher le même ennemi (une horloge pour toutes) */
    readonly rehit: number;
  };
  /** Zéro absolu : marcher dans un ennemi gelé le lance (voir systems/IceBowlSystem.ts) */
  readonly bowling?: {
    /** px/s et s de glissade */
    readonly speed: number;
    readonly duration: number;
    /** Part de la direction du choc dans celle du lancer (le reste : direction de marche) */
    readonly angle: number;
    /** Zone qui touche, × son rayon */
    readonly radiusMult: number;
    readonly damageMult: number;
    /** Dégâts que le lancé prend au bout de sa course, avant d'éclater */
    readonly endMult: number;
    /** s de gel de ceux qu'il touche */
    readonly freeze: number;
    /** s avant qu'un même ennemi puisse être touché de nouveau */
    readonly rehit: number;
  };
}

export interface SuperMutationDef {
  readonly name: string;
  /** Stats de la carte, séparées par « · » */
  readonly description: string;
  /** Effet codé : remplace le ×2 provisoire */
  readonly coded?: true;
  /**
   * Éveil (0.6) : une règle en plus, prise au level up une fois l'arme au niveau max et enchantée
   * (débloqué en tuant le Prince des démons). Absent : pas encore codé, jamais proposé.
   */
  readonly awakening?: AwakeningDef;
  /** × les dégâts de l'arme mutée, en plus de l'effet */
  readonly damageMult?: number;
  /**
   * Exécution (Guillotine) : un coup qui laisse un ennemi sous `threshold` × ses PV max le tue
   * (élites : `eliteThreshold`) ; jamais les boss ni le Champion.
   */
  readonly execute?: { readonly threshold: number; readonly eliteThreshold: number };
  /** Remplace le multiplicateur de rayon de la mutation (Guillotine : ×2,5 au lieu de ×1,6) */
  readonly radiusMult?: number;
  /** Sprite du pack à la place de celui de la mutation */
  readonly sprite?: string;
  /**
   * Dessinée avec l'icône de la super mutation (pack Raven, « super-<mutation> ») : la même arme
   * sur la carte, dans le HUD et en jeu. `sprite` reste en secours si l'icône manque.
   */
  readonly iconSprite?: true;
  /** Teinte légère (multipliée) du sprite de l'arme, à la place de ses couleurs d'origine */
  readonly spriteTint?: string;
  /**
   * Surcharge (Arc continu) : la chaîne saute jusqu'à `maxJumps` fois, sans perte ; le coup n° n
   * fait (1 + `gainPerJump` × n) fois les dégâts. À partir du saut `sparksFrom` : étincelles sur
   * chaque cible et son de surcharge (une fois par chaîne).
   */
  readonly overload?: {
    readonly maxJumps: number;
    readonly gainPerJump: number;
    readonly sparksFrom: number;
  };
  /**
   * Lance du néant (Trait perçant) : traverse `pierce` ennemis ; le n-ième touché prend
   * (1 + `gainPerHit` × n) des dégâts, `maxMult` au plus. Vitesse et durée de vie multipliées
   * (portée = leur produit), zone de contact ×`radiusMult`.
   */
  /**
   * Ceinture runique (Tempête d'orbes) : un 2e anneau d'orbes qui, toutes les `period` s, sort
   * en `out` s jusqu'à un ovale de `maxX` × `maxY` px (la forme de l'écran), y reste `hold` s,
   * revient en `back` s ; les orbes normaux restent autour du joueur. Au bord, ses orbes sont
   * ×`maxOrbScale` (sinon ils sauteraient par-dessus les ennemis) et ne vont pas plus vite que
   * `maxLinearSpeed` px/s ; dégâts ×`damageMult`.
   */
  readonly belt?: {
    readonly period: number;
    readonly out: number;
    readonly hold: number;
    readonly back: number;
    readonly maxX: number;
    readonly maxY: number;
    readonly maxOrbScale: number;
    readonly maxLinearSpeed: number;
    readonly damageMult: number;
  };
  readonly moons?: {
    /** Lunes autour de chaque orbe, à `distance` px de son centre (× Taille) */
    readonly perOrb: number;
    readonly distance: number;
    /** Rayon d'une lune, en part du rayon de l'orbe */
    readonly radiusMult: number;
    /** rad/s ; négatif : sens inverse des orbes */
    readonly angularSpeed: number;
    readonly damageMult: number;
    readonly knockbackMult: number;
  };
  /**
   * Feu d'artifice (Trait éclaté) : chaque explosion lance `sparks` étincelles, sur autant de
   * générations que `generations` ; une étincelle explose au 1er ennemi touché ou en fin de vol.
   */
  readonly fireworks?: {
    readonly sparks: number;
    /** Part du recul du trait lui-même (coup et explosion), pour que la gerbe ne chasse pas la horde */
    readonly knockbackMult: number;
    readonly generations: readonly FireworkGeneration[];
  };
  /**
   * Cœur de soleil (Fournaise) : l'onde revient vers le joueur (2e coup, recul vers lui), puis
   * laisse un anneau de flammes fixe au bout de sa course
   */
  readonly sunCore?: {
    /** s pour revenir au joueur (raccourci si la Hâte rend le délai trop court) */
    readonly returnTravel: number;
    /** Part du recul de l'arme au retour, vers le joueur */
    readonly returnKnockbackMult: number;
    /** s de vie d'un anneau */
    readonly ringDuration: number;
    /** px d'épaisseur de l'anneau */
    readonly ringWidth: number;
    /** Part des dégâts de l'arme par brûlure */
    readonly ringDamageRatio: number;
    /** s entre deux brûlures d'un même ennemi (une horloge pour tous les anneaux) */
    readonly ringInterval: number;
    /** Visuel propre à la Nova solaire (weapons/solarNova.ts) ; absent : celui de la Fournaise */
    readonly look?: 'eclipse';
  };
  /**
   * Zéro absolu (Aura de givre) : au `freezeHits`-ième coup d'affilée de l'aura, l'ennemi est gelé
   * (le gel du Sablier) ; un gelé qui meurt éclate (rayon, dégâts × ceux de l'arme) et gèle ses
   * voisins `shatterFreeze` s. Ni les élites, ni les boss, ni le mobilier.
   */
  readonly absoluteZero?: {
    readonly freezeHits: number;
    readonly freezeDuration: number;
    readonly shatterRadius: number;
    readonly shatterDamageRatio: number;
    readonly shatterFreeze: number;
  };
  /**
   * Jugement (Orage) : un nuage suit le joueur et lâche `strikesPerSecond` foudres par seconde sur
   * des ennemis au hasard à moins de `range` px (pleins dégâts, chacune laisse une zone
   * électrique) ; chaque zone se relie à ses `links` voisines les plus proches à moins de
   * `linkRange` px par un arc qui frappe ce qui le touche (à `arcWidth` px près), comme une zone.
   */
  readonly judgement?: {
    readonly strikesPerSecond: number;
    readonly range: number;
    readonly linkRange: number;
    readonly links: number;
    readonly arcWidth: number;
  };
  /**
   * Ciel de flèches (Volée) : toutes les `interval` s (la Hâte compte), `arrows` flèches (+
   * `arrowsPerExtra` par niveau de Duplicateur) tombent l'une après l'autre pendant `duration` s
   * sur des ennemis au hasard à moins de `radius` px de là où était le joueur (à `aimJitter` px
   * près ; un point au hasard s'il n'y a personne). Chaque flèche tombe en `fall` s et touche
   * tous les ennemis à `impactRadius` px (× `damageRatio` les dégâts de l'arme, sans recul), puis
   * reste plantée `stuck` s. Rayons × Taille.
   */
  readonly arrowRain?: {
    readonly interval: number;
    readonly arrows: number;
    readonly arrowsPerExtra: number;
    readonly duration: number;
    readonly radius: number;
    readonly aimJitter: number;
    readonly fall: number;
    readonly fallHeight: number;
    readonly impactRadius: number;
    readonly damageRatio: number;
    readonly stuck: number;
  };
  /**
   * Ogive (Mines) : une pose sur `every`, la 1re mine est une Ogive (une seule à la fois) :
   * armement `armTime` s, explose au premier ennemi ou toute seule `autoDetonate` s après la
   * pose ; `radius` px (× Taille), × `damageMult` les dégâts de l'arme, recul × `knockbackMult` ;
   * laisse un tapis de flammes de `fire.radius` px pendant `fire.duration` s (brûlure des
   * flammes des Mines, même horloge par ennemi). Bombe dessinée × `scale`.
   */
  readonly ogive?: {
    readonly every: number;
    readonly armTime: number;
    readonly autoDetonate: number;
    readonly radius: number;
    readonly damageMult: number;
    readonly knockbackMult: number;
    readonly fire: { readonly radius: number; readonly duration: number };
    readonly scale: number;
  };
  /**
   * Forêt vivante (Champ de ronces) : un ennemi qui entre dans une ronce est enraciné
   * `rootDuration` s (immobile, il frappe encore ; × sa résistance au ralentissement : ni élites
   * ni boss), puis ne peut plus l'être pendant `rootCooldown` s. Un ennemi tué dans une ronce
   * posée fait repousser une ronce (× `growScale` de taille, `growDuration` s), qui ne fait pas
   * repousser à son tour ; `maxGrown` au plus, jamais à moins de `minGap` px du centre d'une autre.
   */
  readonly forest?: {
    readonly rootDuration: number;
    readonly rootCooldown: number;
    readonly growScale: number;
    readonly growDuration: number;
    readonly maxGrown: number;
    readonly minGap: number;
  };
  /**
   * Percée céleste (Estoc) : le coup porte à `range` px (tout l'écran). Chaque ennemi tué par un
   * estoc en relance un depuis sa place vers l'ennemi le plus proche (`reboundRange` px,
   * × `reboundDamage` des dégâts, sans recul), l'un après l'autre (`reboundGap` s) ; un ricochet
   * qui tue relance aussi, `maxRebounds` ricochets au plus par attaque.
   */
  readonly celestial?: {
    readonly range: number;
    readonly reboundRange: number;
    readonly reboundDamage: number;
    readonly maxRebounds: number;
    /** Niveaux de Duplicateur pour un ricochet de plus par attaque (arrondi en dessous) */
    readonly extraReboundEvery: number;
    readonly reboundGap: number;
  };
  /**
   * Ouragan d'acier (Tourbillon) : chaque coup lance une tornade dans la direction de marche
   * (`speed` px/s pendant `duration` s, rayon `radius` × Taille) ; elle frappe ×`damageRatio`
   * toutes les `tickInterval` s (une horloge par ennemi pour toutes) et aspire vers son centre
   * (`pull`, réduit comme le recul) ; `MAX_TORNADOES` au plus, la plus vieille remplacée.
   */
  readonly hurricane?: {
    readonly speed: number;
    readonly duration: number;
    readonly radius: number;
    readonly damageRatio: number;
    readonly tickInterval: number;
    readonly pull: number;
    readonly fadeOut: number;
    /** s au moins entre deux tornades, quelle que soit la Hâte (sinon elles font un mur) */
    readonly minGap: number;
  };
  /**
   * Tempête de fer (Haches jumelles) : `count` haches tout autour (+ Duplicateur) ; à l'aller,
   * une hache qui touche repart vers l'ennemi le plus proche pas encore touché (`range` px),
   * `bounces` fois, plus vite (`speedMult`) et en poussant moins (`knockbackMult`), puis revient.
   */
  readonly ironStorm?: {
    readonly count: number;
    readonly bounces: number;
    readonly range: number;
    readonly speedMult: number;
    readonly knockbackMult: number;
  };
  /**
   * Baliste (Flèche lourde) : un carreau géant (`count` + Duplicateur) qui embroche les ennemis
   * ordinaires (`skewerMax` au plus) et les traîne ; il explose en bout de course ou sur une
   * élite / un boss : `burstRatio` des dégâts qu'il a faits, au plus `burstCap` × un coup.
   */
  readonly ballista?: {
    readonly count: number;
    readonly damageMult: number;
    readonly cooldownMult: number;
    readonly speed: number;
    readonly lifetime: number;
    readonly radius: number;
    readonly lookScale: number;
    readonly skewerMax: number;
    readonly skewerSpacing: number;
    readonly burstRadius: number;
    readonly burstRatio: number;
    readonly burstCap: number;
    readonly releaseKnockback: number;
  };
  /**
   * Comète (Boule de démolition) : toutes les `period` s, la 1re boule se détache et tombe en
   * `fall` s sur une cible à `range` px (élites et boss d'abord), explose sur `radius` px (dégâts ×
   * `damageMult`, recul × `knockbackMult`), puis revient en `back` s.
   */
  readonly comet?: {
    readonly period: number;
    readonly range: number;
    readonly fall: number;
    readonly back: number;
    readonly radius: number;
    readonly damageMult: number;
    readonly knockbackMult: number;
  };
  /**
   * Hydre (Fléau à trois têtes) : une boule de plus tous les `kills` kills de l'arme, pendant
   * `duration` s, `maxHeads` boules au plus en tout.
   */
  readonly hydra?: {
    readonly kills: number;
    readonly duration: number;
    readonly maxHeads: number;
  };
  /**
   * Cataclysme (Séisme) : après le premier cercle, un autre toutes les `gap` s, de rayon
   * × `ringScales`, au même endroit ; ils poussent moins (`knockbackMult`), sinon chacun
   * chasserait la horde devant le suivant.
   */
  readonly cataclysm?: {
    readonly ringScales: readonly number[];
    readonly gap: number;
    readonly knockbackMult: number;
  };
  /**
   * Gouffre (Faille) : la crevasse aspire les ennemis ordinaires jusqu'à `pullRange` px de son
   * bord (`pull` px/s², réduit comme le recul), puis se referme : dégâts × `closeMult` dedans.
   */
  readonly chasm?: {
    readonly pull: number;
    readonly pullRange: number;
    readonly closeMult: number;
  };
  /** Aurore (Prisme) : chaque division se divise encore en `splits` ; toutes font `splitRatio` des dégâts */
  readonly aurora?: { readonly splits: number; readonly splitRatio: number };
  /**
   * Zénith (Focalisé) : à pleine charge, toutes les `period` s, une colonne de lumière tombe sur la
   * cible en `fall` s : rayon `radius` px (× Taille), × `damageMult` une brûlure à pleine charge.
   */
  readonly zenith?: {
    readonly period: number;
    readonly fall: number;
    readonly radius: number;
    readonly damageMult: number;
  };
  /**
   * Armée des morts (Légion) : les âmes ne s'éteignent plus ; elles tournent autour du joueur
   * (`orbit` px, `spin` rad/s, `max` au plus) et bondissent sur un ennemi à moins de `leapRange` px
   * d'elles, jamais à plus de `leash` px du joueur ; chacune frappe `strikes` fois.
   */
  readonly army?: {
    readonly max: number;
    readonly orbit: number;
    readonly spin: number;
    readonly leapRange: number;
    readonly leash: number;
    readonly strikes: number;
  };
  /**
   * La Faucheuse (Moissonneuse) : toutes les `every` âmes libérées, un coup tout autour du joueur
   * (`radius` px × Taille, dégâts × `damageMult`), `minGap` s au moins entre deux ; ceux qu'il tue
   * ne libèrent pas d'âme.
   */
  readonly reaper?: {
    readonly every: number;
    readonly radius: number;
    readonly damageMult: number;
    readonly minGap: number;
  };
  readonly lance?: {
    readonly pierce: number;
    readonly gainPerHit: number;
    readonly maxMult: number;
    readonly speedMult: number;
    readonly lifetimeMult: number;
    readonly radiusMult: number;
  };
}

/** Une génération d'étincelles du Feu d'artifice */
export interface FireworkGeneration {
  /** Décalage de la gerbe par rapport au sens du parent (45 : en X, 0 : en +) */
  readonly angleOffsetDeg: number;
  /** px/s */
  readonly speed: number;
  /** s de vol */
  readonly lifetime: number;
  /** px : rayon de l'étincelle en vol (hitbox) */
  readonly radius: number;
  /** px : rayon de son explosion (× passif Taille) */
  readonly explosionRadius: number;
  /** Part des dégâts de l'arme */
  readonly damageRatio: number;
  /** Part du recul de l'arme (0 : une gerbe touche plusieurs fois le même ennemi) */
  readonly knockbackMult: number;
  readonly color: string;
}

export interface MutationDef {
  readonly id: string;
  /** Nouveau nom de l'arme (HUD, damage meter) */
  readonly name: string;
  /** 2 lettres pour la case d'inventaire */
  readonly short: string;
  /** Texte de la carte de choix : des stats seulement, séparées par « · » (une par ligne) */
  readonly description: string;
  /** Super mutation (récompense du donjon du duel, 0.4 bloc E) */
  readonly superMutation: SuperMutationDef;
  /** Nouvelle couleur de l'arme */
  readonly color: string;
  readonly damageMult?: number;
  readonly knockbackMult?: number;
  /** Multiplicateur du délai entre deux tirs / brûlures (1,2 = 20 % plus lent) */
  readonly cooldownMult?: number;
  /** Aura : multiplicateur du rayon */
  readonly radiusMult?: number;
  /** Aura : chaque ennemi brûlé est ralenti de `amount` (0,3 = 30 %) pendant `duration` s */
  readonly slow?: { readonly amount: number; readonly duration: number };
  /**
   * Aura : toutes les `cooldown` s, une onde de feu part du joueur et s'étend jusqu'à
   * `reachMult` × le rayon de l'aura en `travel` s ; elle touche chaque ennemi une fois à son
   * passage, avec les dégâts × `bigMult` sur les gros (`big` dans enemies.ts) et × `smallMult`
   * sur les autres. Elle atteint la horde avant les autres armes (2026-11-21 : le souffle sur
   * place arrivait après elles, sur des ennemis déjà morts : 11 % du damage meter).
   */
  readonly pulse?: {
    readonly reachMult: number;
    readonly travel: number;
    readonly bigMult: number;
    readonly smallMult: number;
  };
  /**
   * Aura : chaque ennemi brûlé est empoisonné pendant `duration` s (renouvelé). Plus utilisé par
   * une arme depuis le 2026-11-21 (Aura toxique remplacée), gardé pour les enchantements.
   * Dégâts par seconde = `dpsRatio` × dégâts actuels de l'arme : niveaux et passifs comptent.
   */
  readonly poison?: { readonly dpsRatio: number; readonly duration: number };
  /** Projectile : nombre d'ennemis traversés avant de disparaître (1 = normal) */
  readonly pierce?: number;
  /** Projectile : explose à l'impact ; les ennemis autour prennent `damageRatio` × les dégâts */
  readonly explosion?: { readonly radius: number; readonly damageRatio: number };
  /** Orbite : nombre d'orbes imposé (remplace celui des niveaux) ; zones : zones par pose */
  readonly count?: number;
  /**
   * Zones : toutes posées en cercle à `ring` px du joueur, à intervalles égaux (Champ de mines,
   * ulti de la Piégeuse), au lieu de la 1re sous le joueur et des autres au hasard autour
   */
  readonly ring?: number;
  /** Orbite : multiplicateur de la taille des orbes */
  readonly orbRadiusMult?: number;
  /** Orbite : multiplicateur de la vitesse de rotation */
  readonly angularSpeedMult?: number;
  /** Orbite : multiplicateur de la distance joueur → orbes */
  readonly orbitDistanceMult?: number;
  /** Mêlée : angle du coup imposé, en degrés (360 = tout autour) */
  readonly arcDeg?: number;
  /** Pénétration ajoutée à celle de l'arme (de son type de dégâts). Absent = 0 */
  readonly penetration?: number;
  /** Boomerang, onde de choc : multiplicateur de la vitesse */
  readonly speedMult?: number;
  /**
   * Boomerang : les haches partent tout autour du joueur (régulièrement espacées, la 1re droit
   * sur la cible) au lieu d'un éventail vers la cible
   */
  readonly around?: boolean;
  /** Zone : multiplicateur de la durée des zones */
  readonly durationMult?: number;
  /**
   * Part du Duplicateur gardée (arrondi au-dessus) : Mines, ronces 0,5 = +1 mine aux niveaux 1-2, +2 aux
   * niveaux 3-4. Absent = tout le Duplicateur.
   */
  readonly extraCountMult?: number;
  /** Onde de choc, hache : niveaux de Duplicateur pour une de plus (arrondi en dessous) */
  readonly extraCountEvery?: number;
  /**
   * Zone : chaque zone devient une mine, qui explose au premier ennemi qui la touche (rayon
   * `radius` px, dégâts × `damageMult`) puis disparaît ; elle ne blesse plus en continu.
   * `armTime` : s avant qu'un ennemi puisse la déclencher. `fire` : zone de flammes laissée
   * par l'explosion (rayon px, durée s, dégâts × `damageMult` toutes les `tick` s).
   */
  readonly mine?: {
    readonly radius: number;
    readonly damageMult: number;
    readonly armTime: number;
    readonly fire: {
      readonly radius: number;
      readonly duration: number;
      readonly damageMult: number;
      readonly tick: number;
    };
  };
  /** Sprite du pack à la place de celui de l'arme (Hache du bourreau : la grande hache double) */
  readonly sprite?: string;
  /** Projectile : agrandissement du dessin seulement (flèche, impact), la hitbox ne change pas */
  readonly lookScale?: number;
  /** Chaîne : sauts en plus (s'ajoutent à ceux des niveaux) */
  readonly jumpsAdd?: number;
  /** Chaîne : perte de dégâts à chaque saut, remplace celle de l'arme (0 = aucune perte) */
  readonly falloff?: number;
  /** Chaîne : perte en plus par px de saut (Arc continu : un long saut coûte plus cher) */
  readonly falloffPerPx?: number;
  /** Chaîne : distance maximale d'un saut (px), remplace celle de l'arme */
  readonly jumpRange?: number;
  /**
   * Chaîne : en plus de la chaîne normale, `count` foudres tombent sur des ennemis tirés au
   * hasard à moins de `range` px du joueur (pleins dégâts, sans chaîne), et laissent chacune une
   * zone électrique (`field` : rayon px, durée s, dégâts × `damageMult` toutes les `tick` s).
   */
  readonly randomStrikes?: {
    readonly count: number;
    readonly range: number;
    readonly field: {
      readonly radius: number;
      readonly duration: number;
      readonly damageMult: number;
      readonly tick: number;
    };
  };
  /** Fléau : longueur de chaîne de chaque boule, l'une après l'autre (× celle de l'arme) */
  readonly chainLengths?: readonly number[];
  /** Fléau : effet des coups forts */
  readonly hitFx?: OneShotName;
  /**
   * Onde de choc : un cercle de `radius` px autour du joueur au lieu d'une ligne, ouvert en
   * `travel` s ; il étourdit (ni élites ni boss) `stun.duration` s, une fois par `stun.cooldown` s.
   */
  readonly quake?: {
    readonly radius: number;
    readonly travel: number;
    readonly stun: { readonly duration: number; readonly cooldown: number };
    /** Cercle en plus du Duplicateur : `gap` s après le précédent, dégâts × `damageMult` */
    readonly repeat: { readonly gap: number; readonly damageMult: number };
  };
  /**
   * Onde de choc : elle laisse une crevasse `duration` s, sur toute sa largeur, qui ralentit de
   * `slow` (encore `slowLinger` s après la sortie) et blesse × `damageRatio` toutes les `tick` s.
   */
  readonly crevasse?: {
    readonly duration: number;
    readonly slow: number;
    readonly slowLinger: number;
    readonly damageRatio: number;
    readonly tick: number;
  };
  /** Rayon : charge, à la place de celle de l'arme */
  readonly ramp?: BeamRamp;
  /** Rayon : nombre de rayons, chacun sur sa cible (absent : 1), et largeur (px) */
  readonly beams?: number;
  readonly beamWidth?: number;
  /** Rayon : vise d'abord les élites et les boss */
  readonly bigFirst?: true;
  /** Rayon (Focalisé) : rad/s ; il pivote vers sa cible au lieu de sauter dessus */
  readonly turnRate?: number;
  /** Faux : px, les âmes explosent en touchant */
  readonly soulBlast?: number;
  /** Mêlée, onde de choc : multiplicateur de la portée du coup */
  readonly rangeMult?: number;
  /**
   * Mêlée : coup d'estoc, long et étroit, VERS L'ENNEMI LE PLUS PROCHE (pas la direction de
   * marche : on marche en s'éloignant de la horde, le coup partait dans le vide). Sans ennemi à
   * portée, l'arme attend, prête, comme le Trait. Un ennemi est touché s'il chevauche le cône
   * (son rayon compte) : avec 30°, le test d'angle seul ratait les ennemis proches et décalés.
   */
  readonly thrust?: boolean;
}

/**
 * Familles d'armes (0.5) : Projectiles (Trait, Arc, Hache), Zones (Aura, Chausse-trapes), Mêlée
 * (Épée, Marteau), Orbites (Orbes, Fléau), Chaînes (Éclair). Un perso a un bonus sur toute une famille plutôt que
 * sur une arme : avec l'arme de départ au choix, il sert dans plus de parties.
 */
export type WeaponFamily = 'projectile' | 'zone' | 'melee' | 'orbit' | 'chain';

interface WeaponDefBase {
  readonly id: string;
  /** Nom affiché (écran d'upgrade, damage meter...) */
  readonly name: string;
  /** 2 lettres affichées dans la case de l'inventaire du HUD (en attendant de vraies icônes) */
  readonly short: string;
  /** Description courte (écran de level up quand on obtient l'arme) */
  readonly description: string;
  /** Bas de la carte de level up : comment l'arme vise ou touche (ex. « Projectile · vise le plus proche ») */
  readonly scope: string;
  /** Dégâts par coup au niveau 1 */
  readonly damage: number;
  /** Arme rare : seulement lâchée par un boss (data/rareWeapons.ts) */
  readonly rare?: true;
  /** Physique ou magique : chaque ennemi résiste plus ou moins à chacun ; Lumière, Ténèbres : armes rares */
  readonly damageType: DamageType;
  /** Famille de l'arme : les persos ont un bonus sur une famille (CharacterBonus, data/player.ts) */
  readonly family: WeaponFamily;
  /** Arme à courte portée : bonus de corps à corps (CLOSE_RANGE, data/combat.ts) */
  readonly closeRange?: boolean;
  /**
   * Critique de base : chances par ennemi touché (0 à 1) et multiplicateur. L'enchantement
   * Critique ajoute ses chances et garde le plus fort des deux multiplicateurs.
   */
  readonly crit?: { readonly chance: number; readonly mult: number };
  /**
   * Retirée de la résistance de l'ennemi au type de l'arme (voir `resistReduction`). S'ajoute à
   * celle de la mutation et à celle du joueur. Absent = 0
   */
  readonly penetration?: number;
  /**
   * px/s : vitesse donnée à l'ennemi touché, en s'éloignant (pour un ennemi de poids moyen ;
   * voir KNOCKBACK dans combat.ts). L'ennemi ralentit ensuite et revient vers le joueur.
   */
  readonly knockback: number;
  readonly color: string;
  /** Bonus des niveaux 2, 3, 4... (index 0 = niveau 2). Niveau max = longueur + 1. */
  readonly levels: readonly WeaponLevelBonus[];
  /** Les 2 variantes proposées au level up qui suit le niveau max (aucune = pas de mutation) */
  readonly mutations?: readonly [MutationDef, MutationDef];
}

/** Tire des projectiles vers l'ennemi le plus proche. */
export interface ProjectileWeaponDef extends WeaponDefBase {
  readonly kind: 'projectile';
  /** s entre deux tirs au niveau 1 */
  readonly cooldown: number;
  /** Projectiles par tir au niveau 1 */
  readonly count: number;
  /** Degrés entre deux projectiles d'un même tir (éventail centré sur la cible) */
  readonly spreadDeg: number;
  /** px/s */
  readonly projectileSpeed: number;
  /** s avant que le projectile disparaisse (portée = vitesse × durée de vie) */
  readonly projectileLifetime: number;
  /** px, taille du projectile (affichage et hitbox) */
  readonly projectileRadius: number;
  /** Ennemis traversés avant de disparaître (1 = s'arrête au premier). Une mutation le remplace. Absent = 1 */
  readonly pierce?: number;
  /** Apparence des projectiles : trait magique teint (défaut) ou flèche du pack */
  readonly look?: 'bolt' | 'arrow';
  /** Effet joué quand un projectile s'arrête (dernier ennemi traversé ou bout de course) */
  readonly impactEffect?: OneShotName;
}

/**
 * Brûle les ennemis dans un cercle autour du joueur : dès qu'un ennemi y entre, puis toutes
 * les `cooldown` secondes tant qu'il y reste (chaque ennemi a sa propre horloge).
 */
export interface AuraWeaponDef extends WeaponDefBase {
  readonly kind: 'aura';
  /** s entre deux brûlures d'un même ennemi, au niveau 1 */
  readonly cooldown: number;
  /** px, rayon au niveau 1 */
  readonly radius: number;
}

/** Des orbes tournent autour du joueur et blessent les ennemis qu'ils touchent. */
export interface OrbitWeaponDef extends WeaponDefBase {
  readonly kind: 'orbit';
  /** Orbes au niveau 1 */
  readonly count: number;
  /** px entre le joueur et le centre des orbes */
  readonly orbitDistance: number;
  /** px, taille d'un orbe (affichage et hitbox) */
  readonly orbRadius: number;
  /** radians/s : vitesse de rotation */
  readonly angularSpeed: number;
  /**
   * s avant qu'un même orbe puisse retoucher le même ennemi (sinon 8 × 60 = 480 dégâts/s).
   * Délai par orbe : 9 orbes sur un boss = 9 coups, pas un seul.
   */
  readonly rehitCooldown: number;
}

/**
 * Coup en arc devant le joueur, dans la direction où il marche (la dernière s'il est immobile).
 * Chaque ennemi dans l'arc est touché une fois par coup. `count` = coups enchaînés par attaque,
 * espacés de `comboDelay` (le Duplicateur n'en ajoute plus).
 */
export interface MeleeWeaponDef extends WeaponDefBase {
  readonly kind: 'melee';
  /** s entre deux attaques au niveau 1 */
  readonly cooldown: number;
  /** Coups enchaînés par attaque au niveau 1 */
  readonly count: number;
  /** s entre deux coups d'un même combo */
  readonly comboDelay: number;
  /** px depuis le centre du joueur */
  readonly range: number;
  /** Degrés : ouverture de l'arc au niveau 1 */
  readonly arcDeg: number;
}

/**
 * Éclair qui frappe l'ennemi le plus proche à portée, puis saute vers le plus proche voisin pas
 * encore touché, `jumps` fois, en perdant `falloff` de ses dégâts à chaque saut.
 * `count` = chaînes par décharge (le Duplicateur en ajoute) : chacune part d'une cible différente.
 */
export interface ChainWeaponDef extends WeaponDefBase {
  readonly kind: 'chain';
  /** s entre deux décharges au niveau 1 */
  readonly cooldown: number;
  /** Chaînes par décharge au niveau 1 */
  readonly count: number;
  /** px : portée de la première cible */
  readonly range: number;
  /** Sauts après la première cible, au niveau 1 */
  readonly jumps: number;
  /** px : distance maximale d'un saut */
  readonly jumpRange: number;
  /** Part des dégâts perdue à chaque saut (0,15 = −15 %) */
  readonly falloff: number;
}

/**
 * Lancée vers l'ennemi le plus proche, vole jusqu'à `range` px puis revient au joueur (qui a pu
 * bouger). Elle touche chaque ennemi une fois à l'aller et une fois au retour. `count` = armes
 * lancées à la fois, en éventail de `spreadDeg` ; `radius` = taille de la zone qui frappe (px).
 */
export interface BoomerangWeaponDef extends WeaponDefBase {
  readonly kind: 'boomerang';
  /** s entre deux lancers au niveau 1 (le lancer suivant n'attend pas le retour) */
  readonly cooldown: number;
  readonly count: number;
  readonly spreadDeg: number;
  /** px/s */
  readonly speed: number;
  /** px : distance de l'aller */
  readonly range: number;
  /** px : au retour, passé `range` px, sa vitesse double après cette distance, triple au double... */
  readonly returnBoost: number;
  /** px : rayon de la zone qui frappe (et taille du sprite) */
  readonly radius: number;
}

/**
 * Pose toutes les `cooldown` s, sous le joueur, une zone au sol de `radius` px qui dure
 * `duration` s : chaque ennemi dedans est blessé tout de suite, puis toutes les `tick` s tant
 * qu'il y reste (horloge par ennemi, comme l'Aura). `count` = zones par pose (les suivantes
 * tombent autour du joueur).
 */
export interface ZoneWeaponDef extends WeaponDefBase {
  readonly kind: 'zone';
  readonly cooldown: number;
  readonly count: number;
  readonly radius: number;
  readonly duration: number;
  readonly tick: number;
  /**
   * Grand pic final, sans mutation : `before` s avant la fin de la zone, un coup unique de
   * dégâts × `damageMult` à chaque ennemi dedans. Calé sur l'animation des pointes (voir
   * ZONE_FX) : le grand pic sort à ce moment-là.
   */
  readonly finalSpike?: { readonly damageMult: number; readonly before: number };
}

/**
 * Frappe le sol : une onde de `range` px de long et 2 × `halfWidth` de large roule vers l'ennemi
 * le plus proche et touche chaque ennemi une fois. Sans ennemi à portée, l'arme attend. (Pas la
 * direction de marche : on fuit la horde, une ligne aussi étroite partirait dans le vide.)
 */
export interface ShockwaveWeaponDef extends WeaponDefBase {
  readonly kind: 'shockwave';
  readonly cooldown: number;
  /** px : longueur de l'onde */
  readonly range: number;
  /** px : demi-largeur de l'onde (`radius` dans les bonus de niveau) */
  readonly halfWidth: number;
  /** px/s */
  readonly speed: number;
}

/**
 * Des boules au bout d'une chaîne tournent autour du joueur, moins vite en marche qu'à l'arrêt, et
 * fouettent quand il change de direction. Dégâts × vitesse de la boule.
 */
export interface FlailWeaponDef extends WeaponDefBase {
  readonly kind: 'flail';
  /** Boules au niveau 1 */
  readonly count: number;
  /** px : longueur de la chaîne (`orbitDistance` dans les bonus de niveau) */
  readonly chain: number;
  /** px : rayon de la boule (`radius` dans les bonus de niveau) */
  readonly ballRadius: number;
  /** rad/s : ronde à l'arrêt ; à cette vitesse, un coup vaut ×1 */
  readonly angularSpeed: number;
  /** s avant qu'une même boule retouche le même ennemi */
  readonly rehitCooldown: number;
  /** Part de la vitesse de l'arrêt gardée en marchant */
  readonly movingPace: number;
  /** Demi-tour : vitesse en plus (× celle de l'arrêt), et part perdue par seconde (exponentielle) */
  readonly whip: number;
  readonly whipFade: number;
  /** Ressort qui garde chaque boule à sa place dans la ronde (raideur /s², frottement /s) */
  readonly swing: { readonly stiffness: number; readonly damping: number };
  /** Part de raideur perdue d'une boule à la suivante */
  readonly softer: number;
  /** Part de la chaîne quand la boule ne tourne presque pas, et vitesse à laquelle elle se tend (/s) */
  readonly slack: number;
  readonly tighten: number;
  /** px/s au plus (sinon elle sauterait par-dessus les ennemis) */
  readonly maxSpeed: number;
  /** Multiplicateur de dégâts selon la vitesse : bornes, et seuil d'un coup fort (effet, son) */
  readonly minPower: number;
  readonly maxPower: number;
  readonly strongPower: number;
}

/**
 * Rayon continu sur l'ennemi le plus proche : une brûlure toutes les `cooldown` s, de plus en plus
 * forte tant qu'il garde la même cible, et `count` divisions vers les voisins de la cible.
 */
export interface BeamWeaponDef extends WeaponDefBase {
  readonly kind: 'beam';
  /** s entre deux brûlures au niveau 1 */
  readonly cooldown: number;
  /** Divisions au niveau 1 */
  readonly count: number;
  /** px : portée pour prendre une cible ; elle la garde jusqu'à × `keepRange` */
  readonly range: number;
  readonly keepRange: number;
  /** Divisions : px au plus entre la cible et son voisin, part des dégâts */
  readonly splitRange: number;
  readonly splitRatio: number;
  /** px : largeur du rayon ; il traverse et brûle tout ce qu'elle couvre, jusqu'au bout de sa portée */
  readonly width: number;
  /**
   * Charge : × `max` les dégâts après `time` s à brûler. Elle passe d'une cible à l'autre et ne
   * redescend (`decay` fois plus vite) que s'il n'y a plus personne à portée.
   */
  readonly ramp: BeamRamp;
  readonly decay: number;
  /** Illuminé : un ennemi touché prend `amount` de dégâts en plus, de toutes les armes, `duration` s */
  readonly light: { readonly amount: number; readonly duration: number };
}

export interface BeamRamp {
  readonly max: number;
  readonly time: number;
}

/**
 * Coup de faux vers l'ennemi le plus proche (elle attend s'il n'y a personne) ; chaque ennemi
 * qu'elle tue, et chaque coup sur une élite ou un boss, libère `count` âmes.
 */
export interface ScytheWeaponDef extends WeaponDefBase {
  readonly kind: 'scythe';
  /** s entre deux coups au niveau 1 */
  readonly cooldown: number;
  /** Âmes par mort au niveau 1 */
  readonly count: number;
  /** px depuis le centre du joueur, et ouverture du coup en degrés */
  readonly range: number;
  readonly arcDeg: number;
  readonly soul: {
    /** Une âme qui tue en libère une autre, `chain` fois de suite au plus */
    readonly chain: number;
    /** Un ennemi tué par une autre arme à moins de `range` px du joueur : `chance` d'en libérer */
    readonly any: { readonly range: number; readonly chance: number };
    /** Récolte : toutes les `every` âmes, + `gain` de dégâts jusqu'à la fin de la partie, `max` au plus */
    readonly harvest: { readonly every: number; readonly gain: number; readonly max: number };
    /** Part des dégâts et du recul de la faux */
    readonly damageRatio: number;
    readonly knockbackMult: number;
    /** px/s, px (hitbox), s de vie, px pour trouver une cible, âmes en même temps */
    readonly speed: number;
    readonly radius: number;
    readonly life: number;
    readonly range: number;
    readonly max: number;
    /** Départ : part de la vitesse, rad entre deux âmes d'un même mort, s avant de pouvoir frapper */
    readonly burst: number;
    readonly spread: number;
    readonly wake: number;
    /** Virage (/s), ralentissement près de sa place (/s), s entre deux coups d'une même âme */
    readonly turn: number;
    readonly settle: number;
    readonly rest: number;
    /** Part du Duplicateur qui donne une âme de plus par mort (arrondi au-dessus) */
    readonly extraCountMult: number;
  };
}

export type WeaponDef =
  | ProjectileWeaponDef
  | AuraWeaponDef
  | OrbitWeaponDef
  | MeleeWeaponDef
  | ChainWeaponDef
  | BoomerangWeaponDef
  | ZoneWeaponDef
  | ShockwaveWeaponDef
  | FlailWeaponDef
  | BeamWeaponDef
  | ScytheWeaponDef;

export const WEAPONS = {
  arcaneBolt: {
    kind: 'projectile',
    damageType: 'magical',
    id: 'arcaneBolt',
    family: 'projectile',
    name: 'Trait arcanique',
    short: 'TA',
    description: "Tire sur l'ennemi le plus proche",
    // 10 → 11 → 14 → 16 → 18 (2026-12-24, petit buff demandé). Un basique (23 PV) tombe en 2 coups.
    damage: 18,
    knockback: 185, // moyen, dans la direction du tir (160 → 185 avec le nerf d'Impact)
    cooldown: 1,
    count: 1,
    spreadDeg: 12,
    projectileSpeed: 450,
    projectileLifetime: 1.4,
    projectileRadius: 6,
    color: '#5ab0ff',
    scope: 'Projectile · vise le plus proche',
    levels: [
      { description: '+5 dégâts', damage: 5 },
      { description: '+1 projectile', count: 1 },
      { description: 'Délai -20 %', cooldownPct: -0.2 },
      // 2026-12-24 (demandé) : +30 % de dégâts au niveau 5 (23 → 30), puis ×1,15 pour chaque
      // mutation et encore ×1,15 pour chaque super mutation
      { description: '+7 dégâts · +1 projectile', damage: 7, count: 1 },
    ],
    mutations: [
      {
        id: 'piercingBolt',
        name: 'Trait perçant',
        short: 'Tp',
        description: 'Traverse 5 ennemis · dégâts +3,5 % · pénétration +20',
        superMutation: {
          name: 'Lance du néant',
          description:
            'Dégâts ×1,15 · portée ×3 · traverse 60 ennemis · +10 % de dégâts par ennemi traversé',
          coded: true,
          damageMult: 1.15,
          // ×4 au plus (30e ennemi) : sans plafond, le 60e prendrait ×7. Portée ×3 = vitesse ×1,5
          // et durée ×2 (assez lente pour qu'on la voie passer)
          lance: {
            pierce: 60,
            gainPerHit: 0.1,
            maxMult: 4,
            speedMult: 1.5,
            lifetimeMult: 2,
            radiusMult: 1.25,
          },
          awakening: {
            description:
              'Fait demi-tour au bout · retraverse les ennemis · garde son bonus de dégâts',
            turnBack: true,
          },
        },
        color: '#9ad7ff',
        penetration: 20, // 0.3 : perce aussi les défenses (tank : −33 % → −23 %)
        pierce: 5, // 3 → 5 : retour de jeu, dégâts inchangés
        damageMult: 1.035, // 0,9 × 1,15
      },
      {
        id: 'burstBolt',
        name: 'Trait éclaté',
        short: 'Té',
        description: 'Dégâts ×1,15 · explose sur 75 px · explosion : 70 % des dégâts',
        damageMult: 1.15,
        superMutation: {
          name: "Feu d'artifice",
          description:
            'Dégâts ×1,15 · 4 étincelles par explosion · elles explosent aussi · 21 explosions par trait',
          coded: true,
          damageMult: 1.15,
          awakening: {
            description: 'Un ennemi tué par une étincelle en relance une · 20 au maximum par trait',
            sparkChain: { max: 20, color: '#ff8ad8' },
          },
          fireworks: {
            sparks: 4,
            knockbackMult: 0.5, // retour de jeu : « ça pousse tout »
            generations: [
              {
                angleOffsetDeg: 45,
                speed: 300,
                lifetime: 0.35,
                radius: 5,
                explosionRadius: 55,
                damageRatio: 0.6,
                knockbackMult: 0,
                color: '#ffd35a',
              },
              {
                angleOffsetDeg: 0,
                speed: 250,
                lifetime: 0.3,
                radius: 4,
                explosionRadius: 40,
                damageRatio: 0.4,
                knockbackMult: 0,
                color: '#6ee7ff',
              },
            ],
          },
        },
        color: '#ff8fd6',
        explosion: { radius: 75, damageRatio: 0.7 }, // rayon 60 → 75
      },
    ],
  },
  /**
   * Arc (0.3, bloc C) : la version physique du tir à distance. Plus lent que le Trait, mais une
   * flèche rapide qui porte loin, frappe fort et traverse 2 ennemis. Seulement des données : le
   * comportement est celui des projectiles (critère du bloc A).
   */
  bow: {
    kind: 'projectile',
    damageType: 'physical',
    id: 'bow',
    family: 'projectile',
    name: 'Arc',
    short: 'Ar',
    description: 'Flèche rapide vers l’ennemi le plus proche, qui en traverse 2',
    damage: 34,
    knockback: 220,
    cooldown: 1.8,
    count: 1,
    spreadDeg: 10,
    // 900 → 600 px/s (retour de jeu : « les flèches vont super vite ») ; durée de vie allongée
    // pour garder la même portée (~810 px, la plus longue)
    projectileSpeed: 600,
    projectileLifetime: 1.35,
    projectileRadius: 5,
    pierce: 2,
    look: 'arrow',
    impactEffect: 'arrowImpact',
    color: '#d9a066',
    scope: 'Projectile · vise le plus proche, traverse',
    levels: [
      { description: '+8 dégâts', damage: 8 },
      { description: '+1 flèche', count: 1 },
      { description: 'Délai -20 %', cooldownPct: -0.2 },
      { description: '+12 dégâts · +1 flèche', damage: 12, count: 1 },
    ],
    mutations: [
      {
        id: 'heavyArrow',
        name: 'Flèche lourde',
        short: 'Fl',
        description: 'Dégâts ×1,6 · recul ×2 · pénétration +40',
        superMutation: {
          name: 'Baliste',
          description:
            'Dégâts ×1,5 · délai ×1,3 · carreau géant : embroche 8 ennemis · explose sur 120 px · explosion : 50 % des dégâts faits',
          coded: true,
          ballista: {
            count: 1,
            damageMult: 1.5,
            cooldownMult: 1.3,
            speed: 480,
            lifetime: 1.9, // ≈ 900 px
            radius: 18,
            lookScale: 4,
            skewerMax: MAX_SKEWERED,
            skewerSpacing: 10,
            burstRadius: 120,
            burstRatio: 0.5,
            burstCap: 10,
            releaseKnockback: 300,
          },
          awakening: {
            description:
              'L’explosion lance 6 flèches · chacune traverse 8 ennemis · flèches : 60 % des dégâts',
            starArrows: {
              flight: 0.65,
              count: 6,
              damageMult: 0.6,
              speed: 640,
              lifetime: 0.6,
              pierce: 8,
            },
          },
        },
        color: '#e8e8f0',
        damageMult: 1.6,
        knockbackMult: 2,
        penetration: 40,
        // Retour de jeu (2026-11-27) : « vraiment trop petite ». Dessin seulement.
        lookScale: 2,
      },
      {
        id: 'volley',
        name: 'Volée',
        short: 'Vo',
        description: '5 flèches par tir · dégâts ×0,6',
        superMutation: {
          name: 'Ciel de flèches',
          description:
            'Pluie de 24 flèches toutes les 4 s · zone de 320 px · flèches : 80 % des dégâts',
          coded: true,
          arrowRain: {
            interval: 4,
            // 2026-12-03 (retour de jeu : « c'est n'importe quoi ») : 40 → 24 flèches, +8 → +5
            // par Duplicateur, ×1,25 → ×0,8 : environ −60 % de dégâts par pluie.
            arrows: 24,
            arrowsPerExtra: 5,
            duration: 1.2,
            radius: 320,
            aimJitter: 20,
            fall: 0.35,
            fallHeight: 220,
            impactRadius: 28,
            damageRatio: 0.8,
            stuck: 0.8,
          },
          awakening: {
            description: 'Les flèches plantées reviennent vers toi · retour : 50 % des dégâts',
            recall: { delay: 0.3, hold: 2.5, speed: 720, damageMult: 0.5, pierce: 10 },
          },
        },
        color: '#ffcf6b',
        count: 5,
        damageMult: 0.6,
      },
    ],
  },
  /**
   * Chausse-trapes (0.3, bloc C) : physique, des pointes posées au sol derrière soi. Récompense
   * le fait de tourner autour de la horde (elle marche dessus en te suivant).
   */
  caltrops: {
    kind: 'zone',
    damageType: 'physical',
    id: 'caltrops',
    family: 'zone',
    name: 'Chausse-trapes',
    short: 'Ct',
    description:
      'Pose des pointes au sol : elles blessent ce qui marche dessus pendant 4 s, puis un grand pic frappe fort',
    closeRange: true,
    damage: 9.5, // 8 → 9,5 (0.6.1)
    knockback: 30,
    cooldown: 2,
    count: 1,
    radius: 46,
    duration: 4,
    tick: 0.5,
    // Le grand pic de BoneSpikes (image 12, 0,83 s avant la fin) frappe : 30 dégâts au niveau 1
    // (8 × 3,75), puis il suit les niveaux et la Puissance comme le reste de l'arme.
    finalSpike: { damageMult: 3.75, before: 0.83 },
    color: '#c9c9d1',
    scope: 'Zone au sol · sous toi',
    levels: [
      { description: '+3,5 dégâts', damage: 3.5 },
      { description: 'Rayon +12 px', radius: 12 },
      { description: 'Durée +2 s', duration: 2 },
      { description: '+3,5 dégâts · +1 zone par pose', damage: 3.5, count: 1 },
    ],
    mutations: [
      {
        id: 'mines',
        name: 'Mines',
        short: 'Mi',
        description: 'Dégâts ×5 · explose sur 90 px · prête après 0,5 s · flammes au sol 3 s',
        superMutation: {
          name: 'Ogive',
          description:
            '1 pose sur 6 : mine géante · dégâts de la mine ×12 · explose sur 350 px · flammes au sol 5 s',
          coded: true,
          // ×20 prévu dans la liste ; ×12 proposé et validé après le nerf du Ciel de flèches.
          ogive: {
            // 5 → 6 (2026-12-03, demandé)
            every: 6,
            armTime: 1,
            autoDetonate: 3,
            radius: 350,
            damageMult: 12,
            knockbackMult: 0.5,
            fire: { radius: 200, duration: 5 },
            scale: 2,
          },
          awakening: {
            description: 'Aspire les ennemis 0,5 s avant d’exploser',
            implode: { duration: 0.5, speed: 650, eliteMult: 0.3 },
          },
        },
        color: '#ff9f43',
        // Rework du 2026-11-27 (« pas ouf ») : 80 → 90 px, ×4 → ×5, armement (elle saute derrière
        // le joueur, dans la horde qui le suit), 2× plus durables pour qu'un champ de mines se
        // forme, et des flammes au sol après l'explosion (idée de l'utilisateur, à la place
        // d'une réaction en chaîne qui ne servait à rien : chaque mine est touchée de toute façon).
        mine: {
          radius: 90,
          damageMult: 5,
          armTime: 0.5,
          fire: { radius: 60, duration: 3, damageMult: 0.6, tick: 0.5 },
        },
        durationMult: 2,
        // 2026-12-03 (retour de jeu : « pas trop lisible ») : 12 s de vie et +1 mine par niveau
        // de Duplicateur remplissaient le sol ; il n'en ajoute plus que la moitié.
        extraCountMult: 0.5,
      },
      {
        id: 'brambles',
        name: 'Champ de ronces',
        short: 'Cr',
        description: 'Dégâts ×0,75 · taille des zones ×1,6 · durée ×1,2 · ralentit de 30 %',
        superMutation: {
          name: 'Forêt vivante',
          description: 'Immobilise 0,75 s · un ennemi tué dedans fait pousser une ronce',
          coded: true,
          forest: {
            rootDuration: 0.75, // 1,5 → 0,75 (0.6.2, demandé)
            rootCooldown: 2.5, // 1,5 → 2,5 (0.6.2, demandé)
            growScale: 0.6,
            growDuration: 4,
            maxGrown: 8, // 12 → 8 (0.6.2)
            minGap: 40,
          },
          awakening: {
            description: 'Une ronce qui disparaît éclate en épines · dégâts des épines ×4',
            thorns: { reach: 90, damageMult: 4, knockbackMult: 0.5, flight: 0.35 },
          },
        },
        color: '#6fbf4a',
        // Nerf de la 0.6.2 (demandé) : dégâts ×0,75, durée ×1,5 → ×1,2, et la moitié du Duplicateur
        // comme les Mines. Avec Duplicateur et Hâte au max, 48 ronces couvraient le sol.
        damageMult: 0.75,
        radiusMult: 1.6,
        durationMult: 1.2,
        extraCountMult: 0.5,
        slow: { amount: 0.3, duration: 0.6 },
      },
    ],
  },
  /**
   * Hache de lancer (0.3, bloc C) : physique, frappe à l'aller ET au retour ; on peut la faire
   * repasser dans la horde en se déplaçant pendant qu'elle revient.
   */
  throwingAxe: {
    kind: 'boomerang',
    damageType: 'physical',
    id: 'throwingAxe',
    family: 'projectile',
    name: 'Hache de lancer',
    short: 'Ha',
    description:
      'Lancée vers l’ennemi le plus proche, elle revient : touche à l’aller et au retour',
    damage: 13.6, // 20 → 17 (0.6) → 13,6 (0.6.3, −20 %) ; niveaux compris : 34 → 29 → 23,2 au niv 5
    knockback: 150,
    cooldown: 1.6,
    count: 1,
    spreadDeg: 25,
    speed: 420,
    range: 300,
    returnBoost: 150,
    radius: 14,
    color: '#c9d3da',
    scope: 'Aller-retour · vise le plus proche',
    levels: [
      { description: '+4 dégâts', damage: 4 },
      { description: '+1 hache', count: 1 },
      { description: 'Délai -15 %', cooldownPct: -0.15 },
      { description: '+5,6 dégâts · rayon +3 px', damage: 5.6, radius: 3 },
    ],
    mutations: [
      {
        id: 'twinAxes',
        name: 'Haches jumelles',
        short: 'Hj',
        description: '6 haches tout autour de toi · dégâts ×0,675',
        superMutation: {
          name: 'Tempête de fer',
          description: '12 haches tout autour de toi · 5 ricochets par hache',
          coded: true,
          ironStorm: { count: 12, bounces: 5, range: 200, speedMult: 1.5, knockbackMult: 0.5 },
          awakening: {
            description: '4 haches tournent autour de toi en permanence',
            guardAxes: {
              count: 4,
              distance: 90,
              spin: 4.5,
              damageMult: 1,
              knockbackMult: 0.5,
              rehit: 0.35,
            },
          },
          // Acier bleuté (demandé : « modifier légèrement la couleur de la hache »)
          spriteTint: '#b9d3ff',
        },
        color: '#e8e8f0',
        // Retours de la 0.3.7 (2026-11-27) : tout autour au lieu d'un éventail, 4 → 6 haches,
        // ×0,9 → ×0,675 (−25 %). Contre la horde qui encercle : 6 × 0,675 = 4,05 contre 3,6 ;
        // une seule hache part vers la cible : plus faible sur un boss (le Bourreau garde ce rôle).
        count: 6,
        around: true,
        damageMult: 0.675,
        // La hache double du Bourreau, à la taille normale (le Bourreau est ×1,6) : demandé.
        sprite: 'weapon_double_axe',
      },
      {
        id: 'executionerAxe',
        name: 'Hache du bourreau',
        short: 'Hb',
        description: 'Taille ×1,6 · dégâts ×1,7 · vitesse ×0,7 · recul ×1,5',
        superMutation: {
          name: 'Guillotine',
          description: 'Achève les ennemis sous 25 % de leurs PV · taille de la hache ×2,5',
          coded: true,
          // Élites : 15 % (pas écrit sur la carte : pour le wiki)
          execute: { threshold: 0.25, eliteThreshold: 0.15 },
          awakening: {
            description: 'Chaque ennemi achevé relance une hache · 5 au maximum à la suite',
            rethrow: { chain: 5, range: 300 },
          },
          radiusMult: 2.5,
          // La hache double rouge de son icône (demandé le 2026-12-06 : « la même hache ») ; le
          // couperet du pack en secours si l'icône manque
          iconSprite: true,
          sprite: 'weapon_cleaver',
        },
        color: '#ff7a5c',
        radiusMult: 1.6,
        damageMult: 1.7,
        extraCountEvery: 2, // trop de grosses haches avec le Duplicateur (0.6.3)
        speedMult: 0.7,
        knockbackMult: 1.5,
        // La petite hache agrandie et teinte en rouge ne plaisait pas (retour de jeu) : la
        // grande hache double du pack, à ses couleurs.
        sprite: 'weapon_double_axe',
      },
    ],
  },
  /**
   * Éclair en chaîne (0.3, bloc C) : la seule arme magique du bloc. Bon contre les paquets
   * d'ennemis, faible contre une cible seule (la chaîne n'a nulle part où sauter).
   */
  chainLightning: {
    kind: 'chain',
    damageType: 'magical',
    id: 'chainLightning',
    family: 'chain',
    name: 'Éclair en chaîne',
    short: 'Éc',
    description: 'Frappe l’ennemi le plus proche puis saute sur 3 voisins (−15 % par saut)',
    damage: 10.5, // 14 → 10,5 (2026-12-24, −25 % demandé ; niveaux compris : 24 → 18 au niv 5)
    knockback: 60,
    cooldown: 1.3,
    count: 1,
    range: 350,
    jumps: 3,
    jumpRange: 150,
    falloff: 0.15,
    color: '#9fe8ff',
    scope: 'Chaîne · vise le plus proche, saute de proche en proche',
    levels: [
      { description: '+3 dégâts', damage: 3 },
      { description: '+1 saut', jumps: 1 },
      { description: 'Délai -15 %', cooldownPct: -0.15 },
      { description: '+4,5 dégâts · +2 sauts', damage: 4.5, jumps: 2 },
    ],
    mutations: [
      {
        id: 'thunderstorm',
        name: 'Orage',
        short: 'Or',
        description:
          '5 foudres par tir · zone électrique 1,5 s · zone : 30 % des dégâts toutes les 0,5 s',
        superMutation: {
          name: 'Jugement',
          description: 'Un nuage lâche 3 foudres par seconde · arcs entre les zones électriques',
          coded: true,
          judgement: { strikesPerSecond: 3, range: 400, linkRange: 160, links: 2, arcWidth: 12 },
          awakening: {
            description: 'Toutes les 10 foudres du nuage, toutes les zones sont frappées',
            stormBurst: { every: 10, damageMult: 1 },
          },
        },
        color: '#c9a0ff',
        // 2026-11-27 (« pas assez bien ») : 2 → 5 foudres, qui ne lancent plus de chaîne (5 chaînes
        // complètes auraient fait ~42 coups par décharge) mais laissent un champ électrique.
        randomStrikes: {
          count: 5,
          range: 600,
          field: { radius: 50, duration: 1.5, damageMult: 0.3, tick: 0.5 },
        },
      },
      {
        id: 'unbrokenArc',
        name: 'Arc continu',
        short: 'Ac',
        description:
          '+2 sauts · portée des sauts 450 px · perd 6 % de dégâts par saut · +1 % de perte tous les 20 px',
        superMutation: {
          name: 'Surcharge',
          description: '40 sauts au maximum · +5 % de dégâts par saut · portée des sauts 450 px',
          coded: true,
          // Additif : le 40e coup fait ×3 (×1,05^40 ≈ ×7 en multipliant : trop)
          overload: { maxJumps: 40, gainPerJump: 0.05, sparksFrom: 20 },
          awakening: {
            description: 'Explose sur 160 px au 40e saut · dégâts de l’explosion ×3',
            overloadBlast: { radius: 160, damageMult: 3 },
          },
        },
        color: '#ffffff',
        // 0.3.1 : +4 sauts sans perte → +3 sauts à −8 %. 1re arme du damage meter dans 3 parties
        // sur 4 (33 à 48 %). 2026-11-27 (toujours trop fort) : idée de l'utilisateur, plus de
        // limite de saut mais une perte qui dépend de la distance ; +3 → +2 sauts. Horde serrée
        // (30 px) : −7,5 % ; 150 px : −13,5 % ; 400 px : −26 %.
        jumpsAdd: 2,
        jumpRange: 450,
        falloff: 0.06,
        falloffPerPx: 0.01 / 20,
      },
    ],
  },
  burningAura: {
    kind: 'aura',
    damageType: 'magical',
    id: 'burningAura',
    family: 'zone',
    name: 'Aura ardente',
    short: 'AA',
    description: 'Brûle les ennemis autour de toi',
    scope: 'Aura · autour de toi',
    closeRange: true,
    damage: 6.5, // 5 → 6,5 (0.6.1)
    knockback: 60, // faible : une brûlure pousse peu (50 → 60)
    cooldown: 0.5,
    radius: 70,
    color: '#ff7a3d',
    levels: [
      // Dégâts d'abord (retour de jeu) : au niveau 2, l'aura doit déjà tuer plus, pas juste grandir.
      { description: '+2,5 dégâts', damage: 2.5 },
      { description: 'Rayon +15 px', radius: 15 },
      { description: 'Rayon +15 px', radius: 15 },
      { description: '+4 dégâts · rayon +20 px', damage: 4, radius: 20 },
    ],
    mutations: [
      {
        // Contrôle : grande zone qui ralentit fort, la horde arrive au ralenti (2026-11-21).
        id: 'frostAura',
        name: 'Aura de givre',
        short: 'Gv',
        description: 'Rayon ×1,7 · dégâts ×0,6 · touche toutes les 0,6 s · ralentit de 45 %',
        superMutation: {
          name: 'Zéro absolu',
          description:
            'Gèle 1,5 s au 4e coup · un gelé tué éclate sur 70 px · dégâts de l’éclat ×1,5 · l’éclat gèle 1 s',
          coded: true,
          absoluteZero: {
            freezeHits: 4,
            freezeDuration: 1.5,
            shatterRadius: 70,
            shatterDamageRatio: 1.5,
            shatterFreeze: 1,
          },
          awakening: {
            description:
              'Fonce dans un gelé : il glisse · il gèle ce qu’il touche · il éclate au bout',
            bowling: {
              speed: 620,
              duration: 0.75,
              angle: 0.5,
              radiusMult: 1.4,
              // Forts : l'Aura de givre tape peu, et c'est le joueur qui vise
              damageMult: 6,
              endMult: 15,
              freeze: 1.5,
              rehit: 0.4,
            },
          },
        },
        color: '#8fd8ff',
        radiusMult: 1.68, // 1,4 → 1,68 : +20 % (retour de jeu)
        damageMult: 0.6,
        cooldownMult: 1.2, // 0,5 → 0,6 s : 10 dégâts / s au niveau 5 (20 pour l'aura de base)
        // 0,7 s > 0,6 s entre deux gels : l'ennemi reste ralenti tant qu'il est dedans.
        // Élites et boss y sont insensibles (slowResist 1, 2026-11-23).
        slow: { amount: 0.45, duration: 0.7 },
      },
      {
        // Rafale : rien entre deux souffles, puis une grosse brûlure qui repousse (2026-11-21).
        id: 'furnace',
        name: 'Fournaise',
        short: 'Fo',
        description:
          'Onde de feu toutes les 1,2 s · rayon ×1,6 · dégâts sur les gros ×7,8 · dégâts sur les autres ×2,8 · pénétration +30',
        superMutation: {
          name: 'Cœur de soleil',
          description:
            'L’onde fait l’aller-retour · anneau de flammes 3 s · anneau : 30 % des dégâts toutes les 0,5 s',
          coded: true,
          sunCore: {
            returnTravel: 0.4,
            returnKnockbackMult: 0.5,
            ringDuration: 3,
            ringWidth: 30,
            ringDamageRatio: 0.3,
            ringInterval: 0.5,
          },
          awakening: {
            description: 'Une 2e onde repart au retour · 2e onde : 50 % des dégâts',
            echoWave: { damageMult: 0.5 },
          },
        },
        color: '#ff5a1f',
        penetration: 30, // 0.3 : anti-gros, et retour « Fournaise trop faible » (tank : −33 % → −17 %)
        // 1,2 → 1,44 (+20 %) et dégâts 4 → 5,6 (+40 %), retour de jeu du 2026-11-27 : trop faible
        radiusMult: 1.44,
        damageMult: 5.6,
        // 0,5 → 1,5 s (1,8 s du 2026-11-21 au 2026-11-23 : bot, Fournaise 7:13 contre 8:51 pour
        // l'Aura sans mutation) ; 1,5 → 1,2 s le 2026-11-27 (−20 %)
        cooldownMult: 2.4,
        // 3 → 1,5 : le recul sortait les ennemis de la zone avant le souffle suivant (bot : la
        // Fournaise faisait moins bien que l'aura de base)
        knockbackMult: 1.5,
        // Gros ×2 → ×1,4, petits ×0,6 → ×0,2, portée ×1,6 → ×1,1 (retours de jeu, 2026-11-21)
        // Petits ×0,2 → ×0,5 (2026-11-23) : elle se faisait déborder par la horde.
        pulse: { reachMult: 1.1, travel: 0.4, bigMult: 1.4, smallMult: 0.5 },
      },
    ],
  },
  runicOrbs: {
    kind: 'orbit',
    damageType: 'magical',
    id: 'runicOrbs',
    family: 'orbit',
    name: 'Orbes runiques',
    short: 'OR',
    description: 'Des orbes tournent autour de toi',
    scope: 'Orbite · tourne autour de toi',
    // 8 → 10 : compense le gros nerf du recul. 10 → 17,5 (+75 %, 2026-12-02, demandé) : vaut
    // pour les Orbes géants, la Tempête d'orbes et leurs super mutations (multiplicateurs)
    closeRange: true,
    damage: 19.25, // 17,5 → 19,25 (0.6.1)
    // 320 → 370 → 350 → 200 : chaque orbe frappe (délai par orbe), le recul s'additionnait trop
    knockback: 200,
    count: 2,
    orbitDistance: 80,
    orbRadius: 13, // 10 → 13 : retour de jeu, "vraiment petit"
    angularSpeed: 3,
    rehitCooldown: 0.5,
    color: '#c77dff',
    levels: [
      { description: '+1 orbe', count: 1 },
      { description: '+1 orbe', count: 1 },
      { description: '+1 orbe · +3,5 dégâts', count: 1, damage: 3.5 },
      // Retour de jeu : les orbes étaient trop collés au joueur. Vaut pour les 2 mutations.
      { description: '+1 orbe · orbite +25 px', count: 1, orbitDistance: 25 },
    ],
    mutations: [
      {
        id: 'giantOrbs',
        name: 'Orbes géants',
        short: 'Og',
        description:
          '3 orbes · taille des orbes ×2,2 · dégâts ×2,5 · rotation ×0,85 · pénétration +60',
        superMutation: {
          name: 'Système solaire',
          description: '+2 lunes autour de chaque orbe · lunes : 75 % des dégâts',
          coded: true,
          // Les lunes balaient de ≈ 76 à 200 px du joueur : elles comblent le trou entre lui et
          // ses orbes. Recul ×0,5 : sinon plus personne n'arrive au contact (retour de la 0.1.2)
          moons: {
            perOrb: 2,
            distance: 55,
            radiusMult: 0.45,
            angularSpeed: -6,
            damageMult: 0.75,
            knockbackMult: 0.5,
          },
          awakening: {
            description:
              'Les lunes foncent sur les ennemis toutes les 6 s · explosent sur 70 px · dégâts de l’explosion ×2',
            rush: {
              gap: 6,
              range: 380,
              out: 0.3,
              back: 0.45,
              radius: 70,
              damageMult: 2,
              knockbackMult: 0.3,
              fx: 'magicHit',
            },
          },
        },
        color: '#e040fb',
        count: 3,
        orbRadiusMult: 2.2,
        // 105 → ~131 px : des orbes de 29 px à 105 px laissaient trop peu d'air au joueur
        orbitDistanceMult: 1.25,
        // Retour de jeu : un peu trop forts. Rotation ralentie
        angularSpeedMult: 0.85,
        // 2 → 1,8 : micro nerf (retour de jeu) ; ×1,4 (2026-11-27, retours de la 0.3.7) : ≈ ×2,52
        damageMult: 2.52,
        // 1,6 → 1 : « littéralement personne ne rentre ». +25 % (retours de la 0.3.7)
        knockbackMult: 1.25,
        // Retours de la 0.3.7 : perce les défenses magiques (tank −33 % → 0, boss de 9:00 −38 % → 0)
        penetration: 60,
      },
      {
        id: 'orbStorm',
        name: 'Tempête d’orbes',
        short: 'To',
        description: '9 orbes · rotation ×1,6 · recul ×0,3',
        superMutation: {
          name: 'Ceinture runique',
          description:
            '2e anneau d’orbes toutes les 3 s · va au bord de l’écran · dégâts de l’anneau ×2,5',
          coded: true,
          // v2 (2026-12-02, « styler mais pas si cheater ») : les orbes normaux restent (défense
          // gardée), la ceinture est un 2e anneau ; 1,2 s au bord au lieu de 0,3 ; ×1,5 → ×2,5 ;
          // ovale (en cercle de 560 px, elle sortait de l'écran en haut et en bas)
          belt: {
            period: 3,
            out: 0.6,
            hold: 1.2,
            back: 0.6,
            maxX: 560,
            maxY: 330,
            maxOrbScale: 2,
            maxLinearSpeed: 2000,
            damageMult: 2.5,
          },
          awakening: {
            description:
              'Au bord, chaque orbe tire un trait · traverse 12 ennemis · dégâts du trait ×1,5',
            beltBolts: { speed: 900, damageMult: 1.5, pierce: 12, radius: 9 },
          },
        },
        color: '#b388ff',
        count: 9,
        angularSpeedMult: 1.6,
        // Gros nerf : chaque orbe frappe (délai par orbe), donc le recul tombe ~7 fois/s.
        // Retour de jeu : immobile 12 min sans qu'aucun ennemi n'arrive au contact.
        knockbackMult: 0.3,
      },
    ],
  },
  sword: {
    kind: 'melee',
    damageType: 'physical',
    id: 'sword',
    family: 'melee',
    name: 'Épée',
    short: 'ÉP',
    description: 'Frappe en arc devant toi, dans la direction où tu marches',
    scope: 'Mêlée · direction de marche',
    // 22 → 16 et recul 260 → 140 : gros nerf (retour de jeu, l'Épée dominait).
    closeRange: true,
    damage: 20.8, // 16 → 20,8 (0.6.1 : le corps à corps n'était pas assez payé)
    crit: { chance: 0.15, mult: 2 }, // 0.6.1 : la seule arme avec un critique de base
    // 2026-11-21 : on garde la direction de marche, mais en reculant le coup partait souvent
    // dans le vide (6 à 10 % du damage meter) : arc 120 → 200°, portée 110 → 125, recul 140 → 170.
    knockback: 170,
    cooldown: 1.2,
    count: 1,
    comboDelay: 0.12,
    range: 144,
    arcDeg: 200,
    color: '#e8e8f0',
    levels: [
      { description: '+6,5 dégâts', damage: 6.5 },
      { description: 'Arc +40°', arcDeg: 40 },
      { description: 'Délai -20 %', cooldownPct: -0.2 },
      {
        description: '+9 dégâts · portée +29 px · critique +10 %',
        damage: 9,
        range: 29,
        critChance: 0.1,
      },
    ],
    mutations: [
      {
        id: 'whirlwind',
        name: 'Tourbillon',
        short: 'Tb',
        description: 'Arc 360° · dégâts ×0,85 · recul ×1,3',
        superMutation: {
          name: "Ouragan d'acier",
          description:
            '1 tornade par coup · aspire les ennemis 3 s · tornade : 50 % des dégâts toutes les 0,4 s',
          coded: true,
          hurricane: {
            speed: 160,
            duration: 3,
            radius: 55,
            damageRatio: 0.5,
            tickInterval: 0.4,
            pull: 150,
            fadeOut: 0.3,
            minGap: 0.8,
          },
          awakening: {
            description:
              '2 tornades qui se touchent fusionnent · taille ×2 · dégâts ×2,5 · dure 4 s',
            merge: { attract: 80, attractRange: 260, radiusMult: 2, damageMult: 2.5, duration: 4 },
          },
        },
        color: '#b0e0ff',
        arcDeg: 360,
        // 0,75 → 0,85 et recul ×1,3 (2026-11-21) : « vite inutile quand tout meurt avant, mais il
        // est là pour se dégager » (bot : 3 victoires sur 20 contre 9 pour l'Estoc)
        damageMult: 0.85,
        knockbackMult: 1.3,
      },
      {
        // Remplace la Lame d'onde (« pas fun », 2026-11-21) : une ligne de loin, contre le
        // Tourbillon tout autour de près. Dégâts ×2 demandés (×1,4 proposé).
        id: 'thrust',
        name: 'Estoc',
        short: 'Es',
        description:
          'Portée ×1,7 · arc 40° · dégâts ×1,9 · délai ×0,85 · recul ×1,5 · pénétration +30',
        superMutation: {
          name: 'Percée céleste',
          description:
            'Portée 700 px · un ennemi tué relance un estoc · estoc relancé : 40 % des dégâts · 5 au maximum par coup',
          coded: true,
          celestial: {
            range: 700,
            reboundRange: 200,
            reboundDamage: 0.4,
            maxRebounds: 5,
            extraReboundEvery: 2,
            reboundGap: 0.08,
          },
          awakening: {
            description:
              'Tue 5 ennemis d’un coup : le suivant part aussitôt · 1 fois par seconde au maximum',
            followUp: { kills: 5, delay: 0.15, gap: 1 },
          },
        },
        color: '#ffd98a',
        penetration: 30, // 0.3 : le coup qui perce l'armure (basique élite : −33 % → −17 %)
        // Buff du 2026-12-03 (demandé le 2026-11-27) : 30° ne touchait que 1 à 3 ennemis par
        // coup. Arc 30 → 40°, dégâts ×2 → ×2,4, délai ×0,85 : ≈ +55 % de dégâts par seconde.
        arcDeg: 40,
        // ×2 et ×2,4 avant le buff de l'Épée (0.6.1) : il touche déjà loin, sa force ne change pas
        rangeMult: 1.734,
        damageMult: 1.856,
        cooldownMult: 0.85,
        knockbackMult: 1.5,
        thrust: true,
      },
    ],
  },
  // 0.6 (fiche validée le 2026-12-24) : lent et lourd, il touche plus loin que l'Épée.
  seismicHammer: {
    kind: 'shockwave',
    damageType: 'physical',
    id: 'seismicHammer',
    family: 'melee',
    name: 'Marteau sismique',
    short: 'MA',
    description: 'Frappe le sol : une onde roule vers l’ennemi le plus proche',
    scope: 'Mêlée · vise le plus proche',
    damage: 28,
    knockback: 250,
    cooldown: 2,
    range: 300,
    halfWidth: 45,
    speed: 500,
    color: '#d8a860',
    levels: [
      { description: '+6 dégâts', damage: 6 },
      { description: 'Largeur +20 px', radius: 10 },
      { description: 'Délai -15 %', cooldownPct: -0.15 },
      { description: '+8 dégâts · longueur +60 px', damage: 8, range: 60 },
    ],
    mutations: [
      {
        id: 'quake',
        name: 'Séisme',
        short: 'Sé',
        description: 'Frappe en cercle sur 220 px · dégâts ×0,9 · étourdit 0,4 s',
        superMutation: {
          name: 'Cataclysme',
          description: '3 cercles à la suite · rayons 220, 330 et 440 px',
          coded: true,
          cataclysm: { ringScales: [1.5, 2], gap: 0.25, knockbackMult: 0.3 },
          awakening: {
            description: 'Les 3 cercles se referment · retour : 60 % des dégâts',
            ringsReturn: { damageMult: 0.6, gap: 0.12 },
          },
        },
        color: '#ff9a4a',
        damageMult: 0.9,
        quake: {
          radius: 220,
          travel: 0.4,
          stun: { duration: 0.4, cooldown: 1.5 },
          repeat: { gap: 0.25, damageMult: 0.5 },
        },
        // Duplicateur : +1 cercle, seulement au niveau max (« sinon trop cheat »)
        extraCountEvery: 4,
      },
      {
        id: 'rift',
        name: 'Faille',
        short: 'Fa',
        description:
          'Longueur ×1,8 · largeur ×0,5 · dégâts ×1,8 · pénétration +20 · crevasse 2 s, ralentit de 40 % · crevasse : 20 % des dégâts toutes les 0,5 s',
        superMutation: {
          name: 'Gouffre',
          description:
            'La crevasse aspire les ennemis · puis se referme sur eux · dégâts de la fermeture ×3',
          coded: true,
          chasm: { pull: 900, pullRange: 90, closeMult: 3 },
          awakening: {
            description: 'En se refermant, ouvre 2 petites crevasses · 40 % de la longueur',
            sideRifts: { lengthMult: 0.4, widthMult: 0.7 },
          },
        },
        color: '#c8784a',
        penetration: 20,
        damageMult: 1.8,
        rangeMult: 1.8,
        radiusMult: 0.5, // ligne fine : la zone a la largeur de la fente dessinée (0.6.7)
        speedMult: 1.5,
        // Retour de jeu (2026-12-26) : avec la Hâte, une crevasse de plus par coup couvrait l'écran
        extraCountMult: 0,
        crevasse: { duration: 2, slow: 0.4, slowLinger: 0.2, damageRatio: 0.2, tick: 0.5 },
      },
    ],
  },
  // 0.6 (fiche validée le 2026-12-24) : récompense les virages et les demi-tours.
  flail: {
    kind: 'flail',
    damageType: 'magical',
    id: 'flail',
    family: 'orbit',
    name: 'Fléau',
    short: 'FL',
    description: 'Une boule au bout d’une chaîne : tourne et change de sens pour la faire fouetter',
    scope: 'Orbite · suit tes mouvements',
    closeRange: true,
    damage: 19.7, // 24 → 29 (0.6.1) → −20 % puis −15 %, niveaux compris (0.6.3)
    knockback: 200,
    count: 1,
    chain: 130,
    ballRadius: 18,
    angularSpeed: 3,
    rehitCooldown: 0.5,
    // Elle tourne aussi en marchant, moins vite (retour de jeu : « sinon c'est bizarre »)
    movingPace: 0.6,
    whip: 1.6,
    whipFade: 2.2,
    swing: { stiffness: 40, damping: 9 },
    softer: 0.15,
    slack: 0.8,
    tighten: 7,
    maxSpeed: 1800,
    minPower: 0.5,
    maxPower: 2,
    strongPower: 1.5,
    color: '#9a7bff',
    levels: [
      { description: '+4,8 dégâts', damage: 4.8 },
      { description: 'Chaîne +25 px', orbitDistance: 25 },
      { description: 'Boule +5 px · vitesse +15 %', radius: 5, speedPct: 0.15 },
      { description: '+6,5 dégâts', damage: 6.5 },
    ],
    mutations: [
      {
        id: 'wreckingBall',
        name: 'Boule de démolition',
        short: 'Bd',
        description:
          'Taille de la boule ×2 · dégâts ×2 · recul ×2 · vitesse ×0,7 · pénétration +20',
        superMutation: {
          name: 'Comète',
          description: 'S’écrase toutes les 4 s · explose sur 200 px · dégâts de l’explosion ×5',
          coded: true,
          comet: {
            period: 4,
            range: 500,
            fall: 0.36,
            back: 0.4,
            radius: 200,
            damageMult: 5,
            knockbackMult: 0.5,
          },
          awakening: {
            description:
              'Laisse un cratère en feu 4 s · cratère : 60 % des dégâts toutes les 0,5 s',
            crater: { duration: 4, radiusMult: 0.75, damageMult: 0.6, tick: 0.5 },
          },
        },
        color: '#c77dff',
        orbRadiusMult: 2,
        damageMult: 2,
        knockbackMult: 2,
        angularSpeedMult: 0.7,
        penetration: 20,
        hitFx: 'shockRing',
      },
      {
        id: 'threeHeads',
        name: 'Fléau à trois têtes',
        short: 'Tt',
        description: '3 boules · 3 longueurs de chaîne · dégâts ×0,7',
        superMutation: {
          name: 'Hydre',
          description:
            '+1 boule tous les 10 kills · chaque boule dure 8 s · 12 boules au maximum · dégâts ×0,75',
          coded: true,
          damageMult: 0.75, // 0.6.3 : trop de dégâts avec toutes ses têtes
          hydra: { kills: 10, duration: 8, maxHeads: 12 },
          awakening: {
            description:
              'À 12 boules, elles foncent sur les ennemis · explosent sur 80 px · dégâts de l’explosion ×3',
            rush: {
              gap: 4,
              range: 360,
              out: 0.3,
              back: 0.35,
              radius: 80,
              damageMult: 3,
              knockbackMult: 0.5,
              fx: 'shadowBurst',
            },
          },
        },
        color: '#e07bd0',
        count: 3,
        damageMult: 0.7,
        chainLengths: [1, 0.7, 1.3],
        hitFx: 'shadowClaw',
      },
    ],
  },
  // Armes rares (0.6, fiche validée le 2026-12-24) : lâchées par les boss
  prismaticBeam: {
    kind: 'beam',
    rare: true,
    damageType: 'light',
    id: 'prismaticBeam',
    family: 'chain',
    name: 'Rayon prismatique',
    short: 'RP',
    description: 'Un rayon qui traverse tout, monte en puissance et illumine',
    scope: 'Rayon · vise le plus proche',
    // 5 → 6,25 (2026-12-24) → 8 (2026-12-25) ; niveaux +2,5 → +3,25. La charge repartait de zéro à
    // chaque cible : dans la horde, Focalisé n'était jamais chargé et Zénith ne tombait jamais.
    damage: 8,
    knockback: 0,
    cooldown: 0.25,
    count: 1,
    range: 400,
    width: 18,
    keepRange: 1.15,
    splitRange: 150,
    splitRatio: 0.5,
    ramp: { max: 2.5, time: 3 },
    decay: 2,
    light: { amount: 0.2, duration: 2 },
    color: '#ffe27a',
    levels: [
      { description: '+3,25 dégâts', damage: 3.25 },
      { description: '+1 division', count: 1 },
      { description: 'Portée +50 px', range: 50 },
      { description: '+3,25 dégâts', damage: 3.25 },
    ],
    mutations: [
      {
        id: 'prism',
        name: 'Prisme',
        short: 'Pr',
        description:
          '3 rayons, chacun sur sa cible · 3 divisions par rayon · dégâts ×0,55 · touche toutes les 0,4 s',
        superMutation: {
          name: 'Aurore',
          description: 'Chaque division se divise encore en 2 · divisions : 100 % des dégâts',
          coded: true,
          // Dégâts entiers : à la moitié, elle restait loin des autres super mutations
          aurora: { splits: 2, splitRatio: 1 },
          awakening: {
            description: 'Un ennemi tué éclate sur 80 px · dégâts de l’éclat ×3',
            lightBurst: { radius: 80, damageMult: 3, max: 8 },
          },
        },
        color: '#fff2c0',
        beams: 3,
        count: 3,
        // 3 rayons à pleins dégâts faisaient 90 % des dégâts d'un build de 5 armes. 2026-12-26
        // (retour de jeu, Aurore comprise) : ×0,6 → ×0,55 et un coup toutes les 0,25 → 0,4 s
        damageMult: 0.55,
        cooldownMult: 1.6,
        extraCountMult: 0.5,
      },
      {
        id: 'focusedBeam',
        name: 'Focalisé',
        short: 'Fo',
        description:
          'Un seul rayon géant · largeur 60 px · dégâts jusqu’à ×5 à pleine charge · vise d’abord élites et boss',
        superMutation: {
          name: 'Zénith',
          description:
            'À pleine charge, une colonne toutes les 2 s · largeur 120 px · dégâts de la colonne ×10',
          coded: true,
          zenith: { period: 2, fall: 0.28, radius: 60, damageMult: 10 },
          awakening: {
            description:
              'La colonne reste 1,5 s · elle suit sa cible · dégâts ×2 toutes les 0,25 s',
            column: { stay: 1.5, speed: 320, tick: 0.25, damageMult: 2, range: 300 },
          },
        },
        color: '#ffb84a',
        beamWidth: 60,
        count: 0,
        extraCountMult: 0,
        ramp: { max: 5, time: 4 },
        bigFirst: true,
        // Retour de jeu (2026-12-26) : il changeait de cible trop vite. Un demi-tour en 1,25 s
        turnRate: 2.5,
      },
    ],
  },
  soulScythe: {
    kind: 'scythe',
    rare: true,
    damageType: 'dark',
    id: 'soulScythe',
    family: 'projectile',
    name: 'Faux des âmes',
    short: 'FA',
    description: 'Chaque mort libère une âme qui en poursuit un autre, et la faux s’en nourrit',
    scope: 'Faux · vise le plus proche',
    // 20 → 25 (2026-12-24) → 32 (2026-12-25) ; niveaux +5 → +6,5 et +7,5 → +10. Avec 4 autres
    // armes, elles tuaient tout avant elle (7 % des dégâts) : leurs morts libèrent aussi des âmes.
    damage: 32,
    knockback: 140,
    cooldown: 1.4,
    count: 1,
    range: 110,
    arcDeg: 240,
    soul: {
      chain: 2,
      any: { range: 250, chance: 1 / 3 },
      harvest: { every: 25, gain: 0.01, max: 1 },
      damageRatio: 0.8,
      knockbackMult: 0.2,
      speed: 400,
      radius: 9,
      life: 2.5,
      range: 350,
      max: 40,
      burst: 0.7,
      spread: 0.9,
      wake: 0.2,
      turn: 7,
      settle: 5,
      rest: 0.35,
      extraCountMult: 0.5,
    },
    color: '#c26bff',
    levels: [
      { description: '+6,5 dégâts', damage: 6.5 },
      { description: 'Portée +20 px', range: 20 },
      { description: 'Délai -15 %', cooldownPct: -0.15 },
      { description: '+10 dégâts', damage: 10 },
    ],
    mutations: [
      {
        id: 'legion',
        name: 'Légion',
        short: 'Lé',
        description: '3 âmes par ennemi tué · dégâts ×0,7',
        superMutation: {
          name: 'Armée des morts',
          description:
            'Les âmes tournent autour de toi · 30 âmes au maximum · chaque âme frappe 3 fois',
          coded: true,
          army: { max: 30, orbit: 95, spin: 1.6, leapRange: 170, leash: 300, strikes: 3 },
          awakening: {
            description: 'Une âme bloque un gros coup · 1 fois toutes les 5 s',
            soulGuard: { kind: 'guard', hits: 1, minDamage: 10, shield: 0.5, cooldown: 5 },
          },
        },
        color: '#d79bff',
        count: 3,
        damageMult: 0.7,
      },
      {
        id: 'harvester',
        name: 'Moissonneuse',
        short: 'Mo',
        description: 'Les âmes explosent sur 70 px',
        superMutation: {
          name: 'La Faucheuse',
          description:
            'Faux géante toutes les 10 âmes · portée 300 px · dégâts de la faux géante ×4',
          coded: true,
          reaper: { every: 10, radius: 300, damageMult: 4, minGap: 1 },
          awakening: {
            description: 'Les ennemis tués par la faux géante libèrent des âmes',
            reaperSouls: true,
          },
        },
        color: '#e05ad0',
        soulBlast: 70,
      },
    ],
  },
} as const satisfies Record<string, WeaponDef>;

/**
 * Orbes maximum pour une arme d'orbite (Tempête d'orbes : 9, + 4 du Duplicateur au niveau 4).
 * Chaque ennemi garde un délai de re-touche PAR orbe, dans un tableau de cette taille réservé
 * une fois pour toutes.
 */
export const MAX_ORBS = 13;
/** Lunes au plus (Système solaire : 2 par orbe) */
export const MAX_MOONS = MAX_ORBS * 2;

/** Toutes les armes du jeu (ordre d'affichage, armes à débloquer au level up...). */
export const WEAPON_LIST: readonly WeaponDef[] = Object.values(WEAPONS);

/** Sans les armes rares : level up, Boutique, arme de départ. */
export const COMMON_WEAPONS: readonly WeaponDef[] = WEAPON_LIST.filter((w) => !w.rare);

/** Portée d'une arme à projectiles : distance max parcourue par son projectile. */
export function weaponRange(def: ProjectileWeaponDef): number {
  return def.projectileSpeed * def.projectileLifetime;
}

export function weaponMaxLevel(def: WeaponDef): number {
  return def.levels.length + 1;
}

/**
 * Niveaux après la mutation (niveaux 7 et 8), les mêmes pour toutes les armes (2026-12-02 :
 * build complet trop tôt dans la partie de 20 min). Simples bonus en % : les mutations changent
 * déjà le nombre de projectiles, d'orbes ou de haches, un « +1 projectile » serait incohérent.
 * La mutation personnalisée (bloc E) pourra les remplacer par des choix.
 */
export const POST_MUTATION_LEVELS: readonly {
  readonly description: string;
  readonly damagePct: number;
  readonly sizePct: number;
}[] = [
  { description: 'Dégâts +20 %', damagePct: 0.2, sizePct: 0 },
  { description: 'Dégâts +20 % · taille +10 %', damagePct: 0.2, sizePct: 0.1 },
];

/**
 * Temps de partie (s) à partir duquel les niveaux 7 et 8 entrent dans le tirage (retour de jeu du
 * 2026-12-04 : build complet trop tôt, puissance démesurée dès 13:00). Avant, une arme mutée
 * est « finie » pour le tirage ; le build n'est pas compté complet pour autant.
 */
export const POST_MUTATION_UNLOCK_TIME = 600;

/** Niveau le plus haut d'une arme : mutation (niv 6) puis niveaux d'après (7 et 8). */
export function weaponFinalLevel(def: WeaponDef): number {
  return def.mutations
    ? weaponMaxLevel(def) + 1 + POST_MUTATION_LEVELS.length
    : weaponMaxLevel(def);
}

/**
 * Dernier niveau montré au joueur (crans des cartes et de la pause) : sans mutation, on s'arrête à
 * la sienne ; les niveaux d'après ne se découvrent qu'une fois l'arme mutée (retour du 2026-12-26).
 */
export function weaponShownLevel(def: WeaponDef, mutated: boolean): number {
  return def.mutations && !mutated ? weaponMaxLevel(def) + 1 : weaponFinalLevel(def);
}

/** Bonus du niveau `level` s'il vient après la mutation (7, 8), sinon undefined. */
export function postMutationLevel(
  def: WeaponDef,
  level: number,
): (typeof POST_MUTATION_LEVELS)[number] | undefined {
  return POST_MUTATION_LEVELS[level - weaponMaxLevel(def) - 2];
}

/** Taille de la réserve de projectiles (toutes armes confondues). */
export const PROJECTILE_POOL_SIZE = 500;

/** Anneaux de flammes du Cœur de soleil en même temps (3 s de vie, une onde toutes les ~1 s) */
export const MAX_SUN_RINGS = 6;
/** Flèches du Ciel de flèches en même temps (en chute ou plantées) : 40 + 8 × 3 (Duplicateur) = 64, plus de la marge */
export const MAX_RAIN_ARROWS = 96;
/** Ricochets de la Percée céleste en attente (file fixe ; 16 par attaque, deux attaques qui se chevauchent) */
export const MAX_REBOUNDS = 32;

/** Ouragan d'acier : tornades au plus en même temps (tableau fixe de l'arme) */
/** Rayon : bouts de rayon au plus (Prisme : 3 rayons, 3 + 2 + 1 divisions chacun, puis 2 par division avec Aurore) */
export const MAX_BEAM_TARGETS = 57;
/** Rayons principaux au plus (Prisme) */
export const MAX_BEAMS = 3;
/** Faux : âmes au plus en même temps (Armée des morts) */
export const MAX_SOULS = 40;
export const MAX_TORNADOES = 4; // 6 → 4 (2026-12-03, lisibilité avec la Hâte)
