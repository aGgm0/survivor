// Le build du joueur tel que le montre le menu pause : une fiche par arme et par passif.
// Logique pure, sans DOM : calculée une fois à la mise en pause, testée à part.

import { DAMAGE_TYPE_NAMES, type DamageType } from '../data/combat';
import { CURSES, curseLines } from '../data/curses';
import { PASSIVES } from '../data/upgrades';
import { weaponMaxLevel, weaponShownLevel } from '../data/weapons';
import type { Weapon } from '../entities/Weapon';
import { weaponStats } from './choiceDetails';
import { passiveBonuses } from './passiveSheet';

export interface WeaponView {
  /** Icône : celle de la super mutation, sinon de la mutation, sinon de l'arme */
  readonly iconId: string;
  readonly short: string;
  /** Nom affiché (super mutation, sinon mutation, sinon arme) */
  readonly name: string;
  /** Sous le nom : « de <arme> » si elle a muté, sinon son type de dégâts */
  readonly from: string;
  readonly color: string;
  readonly damageType: DamageType;
  readonly level: number;
  /** Dernier niveau montré (crans) et dernier niveau avant la mutation (crans dorés après) */
  readonly finalLevel: number;
  readonly mutationAt: number;
  readonly mutation: 'none' | 'mutation' | 'super';
  /** Éveil de la super mutation pris */
  readonly awakened: boolean;
  /** Nom de l'enchantement, null : aucun */
  readonly enchantment: string | null;
  /** Id de l'enchantement (son icône), null : aucun */
  readonly enchantmentId: string | null;
  /** Stats de la carte de level up, passifs compris (dégâts d'abord) */
  readonly stats: readonly (readonly [string, string])[];
  /** Part des dégâts de la partie (0 à 1) et kills */
  readonly share: number;
  readonly kills: number;
}

export interface PassiveView {
  readonly id: string;
  readonly short: string;
  readonly name: string;
  readonly level: number;
  readonly maxLevel: number;
  /** Bonus total, une ligne par stat : « dégâts » et « +80 % » */
  readonly bonuses: readonly (readonly [string, string])[];
  /** Enchantement pris (nom), null : pas encore */
  readonly enchantment: string | null;
  /** Id de l'enchantement pris (son icône), null : pas encore */
  readonly enchantmentId: string | null;
  /** Au niveau max sans enchantement pris : sa carte peut sortir */
  readonly enchantReady: boolean;
}

export interface BuildView {
  readonly weapons: readonly WeaponView[];
  readonly passives: readonly PassiveView[];
  /** Malédiction de la partie et ce qu'elle change, null : aucune */
  readonly curse: {
    readonly name: string;
    readonly lines: readonly { readonly text: string; readonly good: boolean }[];
  } | null;
}

export function buildView(
  weapons: readonly Weapon[],
  passiveLevels: ReadonlyMap<string, number>,
  curse = 0,
): BuildView {
  let total = 0;
  for (const w of weapons) total += w.totalDamage;
  const curseDef = CURSES[curse - 1];
  return {
    curse: curseDef ? { name: curseDef.name, lines: curseLines(curse) } : null,
    weapons: weapons.map((w) => ({
      iconId: w.iconId,
      short: w.short,
      name: w.displayName,
      from: w.mutation ? `de ${w.def.name}` : DAMAGE_TYPE_NAMES[w.damageType],
      color: w.color,
      damageType: w.damageType,
      level: w.level,
      finalLevel: weaponShownLevel(w.def, w.mutation !== null),
      mutationAt: weaponMaxLevel(w.def),
      mutation: w.superMutation ? 'super' : w.mutation ? 'mutation' : 'none',
      awakened: w.awakened,
      enchantment: w.enchantment?.name ?? null,
      enchantmentId: w.enchantment?.id ?? null,
      stats: weaponStats(w),
      share: total > 0 ? w.totalDamage / total : 0,
      kills: w.kills,
    })),
    // Dans l'ordre où ils ont été pris (comme le HUD)
    passives: [...passiveLevels].flatMap(([id, level]) => {
      const p = PASSIVES.find((d) => d.id === id);
      if (!p || level <= 0) return [];
      const enchanted = weapons.find((w) => w.enchantment?.passiveId === id);
      return [
        {
          id,
          short: p.short,
          name: p.name,
          level,
          maxLevel: p.maxLevel,
          bonuses: passiveBonuses(p, level),
          enchantment: enchanted?.enchantment?.name ?? null,
          enchantmentId: enchanted?.enchantment?.id ?? null,
          enchantReady: !enchanted && level >= p.maxLevel,
        },
      ];
    }),
  };
}
