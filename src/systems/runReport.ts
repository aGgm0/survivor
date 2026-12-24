import type { Weapon } from '../entities/Weapon';
import type { WeaponReport } from '../types/RunReport';

/**
 * Le "damage meter" : chaque arme avec ses dégâts, ses kills et sa part du total,
 * triées par dégâts décroissants. Calculé une seule fois, à la fin de la partie.
 */
export function buildDamageReport(
  owned: readonly Weapon[],
  ultiDamage = 0,
  replaced: readonly Weapon[] = [],
): WeaponReport[] {
  const weapons = replaced.length > 0 ? [...owned, ...replaced] : owned;
  // Les dégâts des ultis comptent dans le total : les parts des armes et de l'ulti font 100 %
  const total = weapons.reduce((sum, w) => sum + w.totalDamage, 0) + ultiDamage;
  return weapons
    .map((w) => ({
      id: w.def.id,
      name: w.mutation ? `★ ${w.displayName}` : w.displayName,
      icon: w.mutation?.id ?? w.def.id,
      mutation: w.mutation?.id ?? null,
      enchantment: w.enchantment?.id ?? null,
      superMutation: w.superMutation !== null,
      damageBeforeMutation: w.mutation ? Math.round(w.damageAtMutation) : 0,
      killsBeforeMutation: w.mutation ? w.killsAtMutation : 0,
      damageBeforeSuper: w.superMutation ? Math.round(w.damageAtSuper) : 0,
      killsBeforeSuper: w.superMutation ? w.killsAtSuper : 0,
      damageBeforeEnchant: w.enchantment ? Math.round(w.damageAtEnchant) : 0,
      killsBeforeEnchant: w.enchantment ? w.killsAtEnchant : 0,
      ...(w.awakened
        ? {
            awakening: {
              damage: Math.round(w.totalDamage - w.damageAtAwakening),
              kills: w.kills - w.killsAtAwakening,
            },
          }
        : {}),
      ...(replaced.includes(w) ? { replaced: true } : {}),
      short: w.short,
      color: w.color,
      level: w.level,
      damage: Math.round(w.totalDamage),
      kills: w.kills,
      share: total > 0 ? w.totalDamage / total : 0,
    }))
    .sort((a, b) => b.damage - a.damage);
}
