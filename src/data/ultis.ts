// Ultis des persos (0.5, bloc C, fiche validée le 2026-12-10, chiffres à régler en jouant).
// Un ulti par perso, lancé avec Espace (ou le bouton du HUD) quand sa jauge est pleine.
import type { DamageType } from './combat';

/** Jauge : pleine en `chargeTime` s, chaque kill retire `secondsPerKill` s (au plus 1 s par seconde) */
export const ULTI_GAUGE = {
  chargeTime: 90,
  secondsPerKill: 0.1,
  maxKillSecondsPerSecond: 1,
  /** À moitié pleine au début de la partie : un premier ulti vers 0:30 – 0:45, pour l'essayer tôt */
  startFill: 0.5,
} as const;

/** Rage (Berserker) : bonus pendant `duration` s, PV par kill plafonnés par seconde */
export interface RageEffect {
  readonly kind: 'rage';
  readonly duration: number;
  /** Dégâts en plus, par type (additionnés à la Puissance, comme le bonus de type du perso) */
  readonly typeDamage: Readonly<Partial<Record<DamageType, number>>>;
  /** Vitesse de marche en plus (×1 + speed) */
  readonly speed: number;
  readonly healPerKill: number;
  readonly maxHealPerSecond: number;
}

export type UltiEffect = RageEffect;

export interface UltiDef {
  readonly id: string;
  /** Nom provisoire */
  readonly name: string;
  /** Icône (pack Raven) ; provisoire tant que la planche des icônes n'est pas faite */
  readonly icon: string;
  /** Absent : pas encore codé (pas de bouton, Espace ne fait rien) */
  readonly effect?: UltiEffect;
}

export const ULTIS = {
  arcaneBarrage: { id: 'arcaneBarrage', name: 'Barrage arcanique', icon: 'arcaneBolt' },
  solarNova: { id: 'solarNova', name: 'Nova solaire', icon: 'furnace' },
  runicRampart: { id: 'runicRampart', name: 'Rempart runique', icon: 'giantOrbs' },
  bladeDance: { id: 'bladeDance', name: 'Danse des lames', icon: 'whirlwind' },
  arrowSky: { id: 'arrowSky', name: 'Ciel de flèches', icon: 'volley' },
  rage: {
    id: 'rage',
    name: 'Rage',
    icon: 'power',
    effect: {
      kind: 'rage',
      duration: 8,
      typeDamage: { physical: 0.6 },
      speed: 0.25,
      healPerKill: 1,
      maxHealPerSecond: 10,
    },
  },
  minefield: { id: 'minefield', name: 'Champ de mines', icon: 'mines' },
  judgement: { id: 'judgement', name: 'Jugement', icon: 'thunderstorm' },
} as const satisfies Record<string, UltiDef>;
