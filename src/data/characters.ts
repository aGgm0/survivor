// Persos de départ (voir CLAUDE.md § 5.9). Pour l'instant, un perso = son arme de départ.
// Les persos verrouillés se débloquent par un défi fait avec leur arme, ramassée en partie.

import { PLAYER_BASE, type CharacterBonus, type PlayerBaseStats } from './player';
import { ULTIS, type UltiDef } from './ultis';
import { WEAPONS, type WeaponDef } from './weapons';

export interface CharacterDef {
  readonly id: string;
  /** Nom provisoire */
  readonly name: string;
  readonly weapon: WeaponDef;
  /** Stats de base (PV, vitesse, résistances...). Absent : celles de PLAYER_BASE */
  readonly stats?: PlayerBaseStats;
  /** Ulti (Espace), voir data/ultis.ts */
  readonly ulti: UltiDef;
}

/**
 * Stats d'un perso (0.5, fiche validée le 2026-12-10, chiffres à régler en jouant) : PV, vitesse,
 * résistances physique / magique et bonus ; ramassage et régénération comme PLAYER_BASE.
 */
function perso(
  maxHp: number,
  speed: number,
  physicalResist: number,
  magicalResist: number,
  bonus: CharacterBonus,
): PlayerBaseStats {
  return { ...PLAYER_BASE, maxHp, speed, physicalResist, magicalResist, bonus };
}

export const CHARACTERS: readonly CharacterDef[] = [
  {
    id: 'arcanist',
    ulti: ULTIS.arcaneBarrage,
    name: 'Arcaniste',
    weapon: WEAPONS.arcaneBolt,
    stats: perso(100, 200, 0, 10, {
      typeDamage: { magical: 0.1 },
      family: { family: 'projectile', speed: 0.2 },
    }),
  },
  {
    id: 'pyromancer',
    ulti: ULTIS.solarNova,
    name: 'Pyromancien',
    weapon: WEAPONS.burningAura,
    stats: perso(115, 190, 0, 20, {
      typeDamage: { magical: 0.1 },
      family: { family: 'zone', size: 0.15 },
    }),
  },
  {
    id: 'runist',
    ulti: ULTIS.runicRampart,
    name: 'Runiste',
    weapon: WEAPONS.runicOrbs,
    stats: perso(90, 210, 0, 15, {
      typePenetration: { magical: 10 },
      family: { family: 'orbit', damage: 0.1, speed: 0.15 },
    }),
  },
  {
    id: 'bladeMage',
    ulti: ULTIS.bladeDance,
    name: 'Lame-mage',
    weapon: WEAPONS.sword,
    stats: perso(130, 195, 20, 10, {
      typeDamage: { physical: 0.1 },
      family: { family: 'melee', size: 0.15 },
    }),
  },
  // 0.3.5 : un perso par arme du bloc C (validé le 2026-11-25, chiffres à ajuster en jouant).
  {
    id: 'archer',
    ulti: ULTIS.arrowSky,
    name: 'Archère',
    weapon: WEAPONS.bow,
    stats: perso(85, 220, 0, 0, {
      typePenetration: { physical: 10 },
      family: { family: 'projectile', cooldown: 0.1 },
    }),
  },
  {
    id: 'berserker',
    ulti: ULTIS.rage,
    name: 'Berserker',
    weapon: WEAPONS.throwingAxe,
    stats: perso(140, 185, 20, 0, {
      typeDamage: { physical: 0.1 },
      family: { family: 'projectile', knockback: 0.25 },
    }),
  },
  {
    id: 'trapper',
    ulti: ULTIS.minefield,
    name: 'Piégeuse',
    weapon: WEAPONS.caltrops,
    stats: perso(100, 215, 10, 10, {
      typeDamage: { physical: 0.05 },
      family: { family: 'zone', cooldown: 0.12 },
    }),
  },
  {
    id: 'stormcaller',
    ulti: ULTIS.judgement,
    name: 'Tempêtiste',
    weapon: WEAPONS.chainLightning,
    stats: perso(90, 205, 0, 20, {
      typeDamage: { magical: 0.1 },
      family: { family: 'chain', jumps: 1 },
    }),
  },
];

/** Stats de base d'un perso (celles de PLAYER_BASE s'il n'en a pas de propres). */
export function characterStats(character: CharacterDef): PlayerBaseStats {
  return character.stats ?? PLAYER_BASE;
}

/** Perso par défaut (toujours débloqué : STARTER_CHARACTER_ID, data/unlocks.ts). */
export const DEFAULT_CHARACTER = CHARACTERS[0] as CharacterDef;
