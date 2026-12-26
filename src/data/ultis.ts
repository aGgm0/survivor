// Ultis des persos (0.5, bloc C, fiche validée le 2026-12-10, chiffres à régler en jouant).
// Un ulti par perso, lancé avec Espace (ou le bouton du HUD) quand sa jauge est pleine.
//
// Un ulti « arme » est une arme temporaire, faite d'une arme existante réglée autrement (et de sa
// mutation ou super mutation) : elle réutilise son comportement, son dessin et ses sons. Ses
// dégâts de base sont multipliés par les PV de la vague au lancement (`ultiDamageMult`), puis par
// la Puissance et les bonus du perso comme une arme ; les boss n'en prennent que ×0,25.
import type { ResistType } from './combat';
import type { SfxName } from './audio';
import { WEAPONS, type MutationDef, type SuperMutationDef, type WeaponDef } from './weapons';

/** Jauge : pleine en `chargeTime` s, chaque kill retire `secondsPerKill` s (au plus 1 s par seconde) */
export const ULTI_GAUGE = {
  chargeTime: 90,
  secondsPerKill: 0.1,
  maxKillSecondsPerSecond: 1,
  /** À moitié pleine au début de la partie : un premier ulti vers 0:30 – 0:45, pour l'essayer tôt */
  startFill: 0.5,
} as const;

/** Règles communes aux ultis qui frappent */
export const ULTI_RULES = {
  /** Part des dégâts faite aux boss (et au Champion) */
  bossDamageMult: 0.25,
  /** Couleur de l'anneau d'étincelles au lancement, par défaut */
  castColor: '#e2503a',
} as const;

/** Rage (Berserker) : bonus pendant `duration` s, PV par kill plafonnés par seconde */
export interface RageEffect {
  readonly kind: 'rage';
  readonly duration: number;
  /** Dégâts en plus, par type (additionnés à la Puissance, comme le bonus de type du perso) */
  readonly typeDamage: Readonly<Partial<Record<ResistType, number>>>;
  /** Vitesse de marche en plus (×1 + speed) */
  readonly speed: number;
  readonly healPerKill: number;
  readonly maxHealPerSecond: number;
}

/**
 * Ulti fait d'une arme temporaire : elle agit `duration` s, puis reste encore `linger` s sans
 * plus attaquer (ses projectiles, zones et flammes déjà posés finissent leur vie).
 */
export interface WeaponUltiEffect {
  readonly kind: 'weapon';
  readonly duration: number;
  readonly linger: number;
  readonly weapon: WeaponDef;
  readonly mutation?: MutationDef;
  readonly superMutation?: SuperMutationDef;
  /** Le joueur ne prend aucun coup pendant `duration` */
  readonly invulnerable?: boolean;
  /** Vitesse de marche en plus pendant `duration` (×1 + speed) */
  readonly speed?: number;
  /** Au lancement : ennemis ordinaires à l'écran figés `stun` s (ni élites ni boss) */
  readonly stun?: number;
}

export type UltiEffect = RageEffect | WeaponUltiEffect;

export interface UltiDef {
  readonly id: string;
  /** Nom provisoire */
  readonly name: string;
  /** Icône (pack Raven, `ulti-<id>`, voir tools/ui/raven-icons.mjs) */
  readonly icon: string;
  /** Son du lancement */
  readonly castSound: SfxName;
  /** Couleur de l'anneau d'étincelles du lancement */
  readonly castColor: string;
  /** Absent : pas encore codé (pas de bouton, Espace ne fait rien) */
  readonly effect?: UltiEffect;
}

const [, FURNACE] = WEAPONS.burningAura.mutations;
const [MINES] = WEAPONS.caltrops.mutations;
const [THUNDERSTORM] = WEAPONS.chainLightning.mutations;
const [, VOLLEY] = WEAPONS.bow.mutations;

/** Une arme d'ulti : pas de niveaux, ni de mutation à prendre, un id à elle */
function ultiWeapon<D extends WeaponDef>(def: D, id: string, name: string): D {
  // Dégâts à elle : ni les niveaux, ni le corps à corps, ni le critique de l'arme d'origine
  return {
    ...def,
    id: `ulti-${id}`,
    name,
    levels: [],
    mutations: undefined,
    closeRange: undefined,
    crit: undefined,
  };
}

export const ULTIS = {
  /** Arcaniste : 3 s de traits en rafale (3 traits en éventail toutes les 0,1 s, vers le plus proche) */
  arcaneBarrage: {
    id: 'arcaneBarrage',
    name: 'Barrage arcanique',
    icon: 'ulti-arcaneBarrage',
    castSound: 'void-lance',
    castColor: '#b77bff',
    effect: {
      kind: 'weapon',
      duration: 3,
      linger: 1.5,
      weapon: {
        ...ultiWeapon(WEAPONS.arcaneBolt, 'arcaneBarrage', 'Barrage arcanique'),
        damage: 20,
        cooldown: 0.1,
        count: 3,
        spreadDeg: 18,
      },
    },
  },
  /** Pyromancien : une onde de feu jusqu'au bord de l'écran, qui revient, puis un anneau de flammes 3 s */
  solarNova: {
    id: 'solarNova',
    name: 'Nova solaire',
    icon: 'ulti-solarNova',
    castSound: 'solar-return',
    castColor: '#ff8a3a',
    effect: {
      kind: 'weapon',
      duration: 1.2,
      linger: 3.5,
      weapon: {
        ...ultiWeapon(WEAPONS.burningAura, 'solarNova', 'Nova solaire'),
        damage: 60,
        radius: 636, // × 1,1 : l'onde va jusqu'à 700 px
        cooldown: 999, // une seule onde
        knockback: 220,
      },
      mutation: {
        ...FURNACE,
        radiusMult: 1,
        damageMult: 1,
        cooldownMult: 1,
        pulse: { reachMult: 1.1, travel: 0.6, bigMult: 1, smallMult: 1 },
      },
      superMutation: {
        name: 'Nova solaire',
        description: '',
        coded: true,
        sunCore: {
          returnTravel: 0.5,
          returnKnockbackMult: 0.5,
          ringDuration: 3,
          ringWidth: 40,
          ringDamageRatio: 0.15,
          ringInterval: 0.5,
          look: 'eclipse',
        },
      },
    },
  },
  /** Runiste : 5 s invincible, 8 orbes géants autour de soi */
  runicRampart: {
    id: 'runicRampart',
    name: 'Rempart runique',
    icon: 'ulti-runicRampart',
    castSound: 'rune-belt',
    castColor: '#8fd3ff',
    effect: {
      kind: 'weapon',
      duration: 5,
      linger: 0,
      invulnerable: true,
      weapon: {
        ...ultiWeapon(WEAPONS.runicOrbs, 'runicRampart', 'Rempart runique'),
        damage: 40,
        count: 8,
        orbitDistance: 120,
        orbRadius: 26,
        angularSpeed: 3.2,
        knockback: 300,
      },
    },
  },
  /** Lame-mage : 4 s invincible et plus rapide, un tourbillon de lames toutes les 0,25 s */
  bladeDance: {
    id: 'bladeDance',
    name: 'Danse des lames',
    icon: 'ulti-bladeDance',
    castSound: 'tornado-gust',
    castColor: '#d9e4ff',
    effect: {
      kind: 'weapon',
      duration: 4,
      linger: 0.5,
      invulnerable: true,
      speed: 0.3,
      weapon: {
        ...ultiWeapon(WEAPONS.sword, 'bladeDance', 'Danse des lames'),
        damage: 30,
        cooldown: 0.25,
        range: 160,
        arcDeg: 360,
        knockback: 200,
      },
    },
  },
  /** Archère : 3 pluies de 30 flèches à 0,5 s d'écart, sur 400 px autour de soi */
  arrowSky: {
    id: 'arrowSky',
    name: 'Ciel de flèches',
    icon: 'ulti-arrowSky',
    castSound: 'arrow-rain',
    castColor: '#ffcf6b',
    effect: {
      kind: 'weapon',
      duration: 1.2, // pluies à 0, 0,5 et 1 s
      linger: 1.5,
      weapon: {
        ...ultiWeapon(WEAPONS.bow, 'arrowSky', 'Ciel de flèches'),
        damage: 35,
        cooldown: 999, // une volée au lancement, puis seulement les pluies
      },
      mutation: VOLLEY,
      superMutation: {
        name: 'Ciel de flèches',
        description: '',
        coded: true,
        arrowRain: {
          interval: 0.5,
          arrows: 30,
          arrowsPerExtra: 0,
          duration: 0.4,
          radius: 400,
          aimJitter: 20,
          fall: 0.35,
          fallHeight: 220,
          impactRadius: 28,
          damageRatio: 1,
          stuck: 0.8,
        },
      },
    },
  },
  /** Berserker : 8 s de rage */
  rage: {
    id: 'rage',
    name: 'Rage',
    icon: 'ulti-rage',
    castSound: 'champion-roar',
    castColor: '#e2503a',
    effect: {
      kind: 'rage',
      duration: 8,
      typeDamage: { physical: 0.6 },
      speed: 0.25,
      healPerKill: 1,
      maxHealPerSecond: 10,
    },
  },
  /** Piégeuse : 12 mines en cercle à 250 px (explosion 60, flammes 3 s) */
  minefield: {
    id: 'minefield',
    name: 'Champ de mines',
    icon: 'ulti-minefield',
    castSound: 'spike-place',
    castColor: '#ff9f43',
    effect: {
      kind: 'weapon',
      duration: 0.5, // une seule pose
      linger: 11.5, // les mines durent 8 s, leurs flammes 3 s
      weapon: {
        ...ultiWeapon(WEAPONS.caltrops, 'minefield', 'Champ de mines'),
        radius: 40,
        damage: 12, // × 5 à l'explosion : 60
        cooldown: 999,
      },
      mutation: { ...MINES, count: 12, ring: 250, extraCountMult: 0 },
    },
  },
  /** Tempêtiste : étourdit l'écran 1 s, puis un nuage 6 s qui lâche 6 foudres par seconde */
  judgement: {
    id: 'judgement',
    name: 'Jugement',
    icon: 'ulti-judgement',
    castSound: 'storm-cloud',
    castColor: '#c9a0ff',
    effect: {
      kind: 'weapon',
      duration: 6,
      linger: 2,
      stun: 1,
      weapon: {
        ...ultiWeapon(WEAPONS.chainLightning, 'judgement', 'Jugement'),
        damage: 40,
        cooldown: 999, // une décharge au lancement, puis le nuage
      },
      mutation: THUNDERSTORM,
      superMutation: {
        name: 'Jugement',
        description: '',
        coded: true,
        judgement: { strikesPerSecond: 6, range: 500, linkRange: 160, links: 2, arcWidth: 12 },
      },
    },
  },
} as const satisfies Record<string, UltiDef>;
