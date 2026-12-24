// Fiche d'une arme dans le Bestiaire : ses variantes, si elles sont révélées, et leurs stats
// calculées par l'arme elle-même (niveaux et mutation compris), sans passifs ni bonus de perso.
// Logique pure, sans DOM.

import { NO_MUTATION, awakeningKey, superKey, type Profile } from '../data/profile';
import { WEAPON_NOTES } from '../data/weaponNotes';
import {
  WEAPON_LIST,
  weaponFinalLevel,
  weaponMaxLevel,
  type MutationDef,
  type WeaponDef,
} from '../data/weapons';
import { Player } from '../entities/Player';
import { Weapon } from '../entities/Weapon';
import { formatNumber } from '../ui/formatNumber';
import { weaponStats } from './choiceDetails';

export type VariantKind = 'base' | 'mutation' | 'super';

export interface WeaponVariant {
  readonly kind: VariantKind;
  readonly name: string;
  /** Icône Raven : l'arme, sa mutation, ou « super-<mutation> » */
  readonly iconId: string;
  readonly mutation: MutationDef | null;
  /** Stats de sa carte, séparées par « · » (l'arme de base : sa phrase) */
  readonly description: string;
  /** Comportement et exceptions (data/weaponNotes.ts) */
  readonly note: string;
  /** Clé dans `WeaponStats.variants` du profil */
  readonly key: string;
  /** Super mutation : son Éveil, montré dans sa fiche */
  readonly awakening?: Pick<WeaponVariant, 'description' | 'note' | 'key'>;
}

/** Arme, puis chaque mutation suivie de sa super mutation. */
export function variantsOf(def: WeaponDef): readonly WeaponVariant[] {
  const variants: WeaponVariant[] = [
    {
      kind: 'base',
      name: def.name,
      iconId: def.id,
      mutation: null,
      description: def.description,
      note: WEAPON_NOTES[def.id] ?? '',
      key: NO_MUTATION,
    },
  ];
  for (const m of def.mutations ?? []) {
    variants.push(
      {
        kind: 'mutation',
        name: m.name,
        iconId: m.id,
        mutation: m,
        description: m.description,
        note: WEAPON_NOTES[m.id] ?? '',
        key: m.id,
      },
      {
        kind: 'super',
        name: m.superMutation.name,
        iconId: `super-${m.id}`,
        mutation: m,
        description: m.superMutation.description,
        note: WEAPON_NOTES[superKey(m.id)] ?? '',
        key: superKey(m.id),
        awakening: m.superMutation.awakening && {
          description: m.superMutation.awakening.description,
          note: WEAPON_NOTES[awakeningKey(m.id)] ?? '',
          key: awakeningKey(m.id),
        },
      },
    );
  }
  return variants;
}

/** Vrai si cette variante a servi dans une partie terminée. */
export function isVariantPlayed(
  profile: Readonly<Profile>,
  def: WeaponDef,
  variant: WeaponVariant,
): boolean {
  const stats = profile.weapons[def.id];
  if (!stats) return false;
  // L'arme de base : jouée dès qu'elle a été dans une partie (les anciennes n'ont pas de détail)
  return variant.kind === 'base' ? stats.runs > 0 : (stats.variants[variant.key]?.runs ?? 0) > 0;
}

/** Vrai si l'Éveil de cette super mutation a servi dans une partie terminée. */
export function isAwakeningPlayed(
  profile: Readonly<Profile>,
  def: WeaponDef,
  variant: WeaponVariant,
): boolean {
  const key = variant.awakening?.key;
  return key !== undefined && (profile.weapons[def.id]?.variants[key]?.runs ?? 0) > 0;
}

export interface SheetTable {
  /** Niveaux montrés, un par colonne */
  readonly levels: readonly number[];
  readonly rows: readonly { readonly label: string; readonly values: readonly string[] }[];
}

/** Stats au premier et au dernier niveau de la variante (1 et 5, ou 6 et 8 une fois mutée). */
export function variantTable(def: WeaponDef, variant: WeaponVariant): SheetTable {
  const max = weaponMaxLevel(def);
  const levels = variant.mutation
    ? ([max + 1, weaponFinalLevel(def)] as const)
    : ([1, max] as const);
  const columns = levels.map((level) => {
    const weapon = new Weapon(def);
    weapon.level = level;
    weapon.setMutation(variant.mutation);
    if (variant.kind === 'super') weapon.setSuperMutation(variant.mutation?.superMutation ?? null);
    weapon.recompute(new Player());
    const stats = weaponStats(weapon);
    stats.push(['recul', formatNumber(weapon.knockback)]);
    if (weapon.penetration > 0) stats.push(['pénétration', formatNumber(weapon.penetration)]);
    return stats;
  });
  const [first = [], last = []] = columns;
  return {
    levels,
    rows: first.map(([label, value], i) => ({ label, values: [value, last[i]?.[1] ?? ''] })),
  };
}

/** Fiches révélées et total : toutes les variantes de toutes les armes, Éveils compris. */
export function weaponDiscoveries(profile: Readonly<Profile>): { found: number; total: number } {
  let found = 0;
  let total = 0;
  for (const def of WEAPON_LIST) {
    for (const v of variantsOf(def)) {
      total++;
      if (isVariantPlayed(profile, def, v)) found++;
      if (v.awakening) {
        total++;
        if (isAwakeningPlayed(profile, def, v)) found++;
      }
    }
  }
  return { found, total };
}
