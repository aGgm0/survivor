// Boutique : bonus permanents achetés avec l'or, appliqués au début de chaque partie
// (voir CLAUDE.md § 5.9). Ils ne prennent pas d'emplacement de passif.

import type { PlayerBaseStats } from './player';
import type { Profile } from './profile';

/** Stat améliorée par un bonus de boutique. */
export type ShopStat =
  | 'maxHp'
  | 'damagePct'
  | 'speedPct'
  | 'pickupPct'
  | 'regen'
  | 'physicalResist'
  | 'magicalResist'
  // Ceux-ci ne touchent pas le joueur mais la partie : lus par `shopTotal`
  | 'xpPct'
  | 'rerolls'
  | 'ultiPct'
  | 'goldPct';

export interface ShopItemDef {
  readonly id: string;
  readonly name: string;
  /** Effet d'un rang (affiché dans la boutique) */
  readonly description: string;
  readonly stat: ShopStat;
  /** Gain par rang (fraction pour les `...Pct`) */
  readonly amount: number;
  /** Prix de chaque rang : prices[0] = rang 1. Le nombre de rangs = prices.length. */
  readonly prices: readonly number[];
}

export const SHOP_ITEMS: readonly ShopItemDef[] = [
  {
    id: 'startVitality',
    name: 'Vitalité de départ',
    description: '+5 PV max',
    stat: 'maxHp',
    amount: 5,
    prices: [50, 100, 150, 200, 250],
  },
  {
    id: 'startPower',
    name: 'Puissance de départ',
    description: '+3 % dégâts',
    stat: 'damagePct',
    amount: 0.03,
    prices: [80, 160, 240, 320, 400],
  },
  {
    id: 'startSwiftness',
    name: 'Célérité de départ',
    description: '+2 % vitesse',
    stat: 'speedPct',
    amount: 0.02,
    prices: [60, 120, 180],
  },
  {
    id: 'startAttraction',
    name: 'Attraction de départ',
    description: '+10 % aimant',
    stat: 'pickupPct',
    amount: 0.1,
    prices: [40, 80, 120],
  },
  {
    id: 'wisdom',
    name: 'Sagesse',
    description: '+3 % d’XP gagnée',
    stat: 'xpPct',
    amount: 0.03,
    prices: [100, 200, 300, 400, 500],
  },
  // 0.5, bloc E (fiche validée le 2026-12-23)
  {
    id: 'startReroll',
    name: 'Relances de départ',
    description: '+1 relance',
    stat: 'rerolls',
    amount: 1,
    prices: [200, 400],
  },
  {
    id: 'startRegen',
    name: 'Régénération de départ',
    description: '+0,1 PV/s',
    stat: 'regen',
    amount: 0.1,
    prices: [80, 160, 240],
  },
  {
    id: 'startArmor',
    name: 'Armure de départ',
    description: '+5 armure',
    stat: 'physicalResist',
    amount: 5,
    prices: [80, 160, 240],
  },
  {
    id: 'startWard',
    name: 'Résistance de départ',
    description: '+5 rés. magique',
    stat: 'magicalResist',
    amount: 5,
    prices: [80, 160, 240],
  },
  {
    id: 'fervor',
    name: 'Ferveur',
    description: 'Ulti +5 % plus vite',
    stat: 'ultiPct',
    amount: 0.05,
    prices: [120, 240, 360],
  },
  {
    id: 'fortune',
    name: 'Fortune',
    description: '+5 % d’or gagné',
    stat: 'goldPct',
    amount: 0.05,
    prices: [100, 200, 300],
  },
];

/** Rang acheté d'un bonus (0 = jamais acheté). */
export function shopRank(profile: Readonly<Profile>, id: string): number {
  return profile.shop[id] ?? 0;
}

/** Prix du prochain rang, ou null si le bonus est au maximum. */
export function nextPrice(item: ShopItemDef, rank: number): number | null {
  return item.prices[rank] ?? null;
}

/**
 * Achète le rang suivant si le joueur a assez d'or (modifie le profil). Renvoie vrai si
 * l'achat a eu lieu ; faux si le bonus est au maximum, inconnu, ou trop cher.
 */
export function buyShopItem(profile: Profile, id: string): boolean {
  const item = SHOP_ITEMS.find((i) => i.id === id);
  if (!item) return false;
  const rank = shopRank(profile, id);
  const price = nextPrice(item, rank);
  if (price === null || profile.gold < price) return false;
  profile.gold -= price;
  profile.shop[id] = rank + 1;
  return true;
}

/** Ce que les bonus de boutique modifient au début d'une partie. */
export interface ShopTarget {
  /** Stats de base du perso : les pourcentages portent sur elles */
  readonly base: Pick<PlayerBaseStats, 'speed' | 'pickupRadius'>;
  maxHp: number;
  speed: number;
  pickupRadius: number;
  damageMult: number;
  regen: number;
  physicalResist: number;
  magicalResist: number;
}

/** Total des rangs achetés pour une stat (0 sans achat ; un rang de trop est ignoré). */
export function shopTotal(ranks: Readonly<Record<string, number>>, stat: ShopStat): number {
  let total = 0;
  for (const item of SHOP_ITEMS) {
    if (item.stat !== stat) continue;
    total += item.amount * Math.max(0, Math.min(ranks[item.id] ?? 0, item.prices.length));
  }
  return total;
}

/**
 * Applique au joueur les rangs achetés (modifie `target`). Les pourcentages portent sur la valeur
 * de base, comme les passifs. XP, or, relances et ulti sont lus par la partie avec `shopTotal`.
 */
export function applyShopBonuses(
  target: ShopTarget,
  ranks: Readonly<Record<string, number>>,
): void {
  target.maxHp += shopTotal(ranks, 'maxHp');
  target.damageMult += shopTotal(ranks, 'damagePct');
  target.speed += target.base.speed * shopTotal(ranks, 'speedPct');
  target.pickupRadius += target.base.pickupRadius * shopTotal(ranks, 'pickupPct');
  target.regen += shopTotal(ranks, 'regen');
  target.physicalResist += shopTotal(ranks, 'physicalResist');
  target.magicalResist += shopTotal(ranks, 'magicalResist');
}
