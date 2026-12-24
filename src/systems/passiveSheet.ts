// Fiche d'un passif dans le Bestiaire : son bonus total à quelques niveaux, et ce que le joueur a
// fait avec son enchantement. Logique pure, sans DOM.

import { ENCHANTMENTS } from '../data/enchantments';
import type { Profile } from '../data/profile';
import { LATE_PASSIVE_LEVEL, PASSIVES, type PassiveDef, type PassiveStat } from '../data/upgrades';
import { formatNumber } from '../ui/formatNumber';
import { passiveTotal } from './choiceDetails';
import type { SheetTable } from './weaponSheet';

const STAT_LABELS: Readonly<Record<PassiveStat, string>> = {
  maxHp: 'PV max',
  speedPct: 'vitesse',
  pickupPct: 'aimant',
  damagePct: 'dégâts',
  cooldownPct: 'délai',
  knockbackPct: 'recul',
  sizePct: 'taille',
  velocityPct: 'vitesse',
  extraCount: 'en plus',
  penetration: 'pénétration',
  resist: 'armure et rés. magique',
  ultiPct: 'recharge de l’ulti',
};

/** Ce qui change le joueur lui-même ; le reste améliore ses armes */
const PLAYER_STATS: ReadonlySet<PassiveStat> = new Set([
  'maxHp',
  'speedPct',
  'pickupPct',
  'resist',
  'ultiPct',
]);

export const PASSIVE_GROUPS: readonly {
  readonly name: string;
  readonly passives: readonly PassiveDef[];
}[] = [
  { name: 'Pour toi', passives: PASSIVES.filter((p) => PLAYER_STATS.has(p.stat)) },
  { name: 'Pour tes armes', passives: PASSIVES.filter((p) => !PLAYER_STATS.has(p.stat)) },
];

/** Bonus total au 1er niveau, au dernier avant les niveaux réduits, et au niveau max. */
export function passiveTable(passive: PassiveDef): SheetTable {
  const last = passive.maxLevel;
  const levels = [1, LATE_PASSIVE_LEVEL - 1].filter((l) => l < last).concat(last);
  const rows = [
    { label: STAT_LABELS[passive.stat], values: levels.map((l) => passiveTotal(passive, l)) },
  ];
  const regen = passive.regenPerLevel;
  if (regen) {
    rows.push({
      label: 'régénération',
      values: levels.map((l) => `+${formatNumber(regen * l, 1)} PV/s`),
    });
  }
  return { levels, rows };
}

/** Parties et kills avec un enchantement, toutes armes confondues (0 partie : jamais porté). */
export function enchantRecord(
  profile: Readonly<Profile>,
  enchantId: string,
): { runs: number; kills: number } {
  let runs = 0;
  let kills = 0;
  for (const weapon of Object.values(profile.weapons)) {
    const stats = weapon.enchantments[enchantId];
    runs += stats?.runs ?? 0;
    kills += stats?.kills ?? 0;
  }
  return { runs, kills };
}

/** Enchantements déjà portés dans une partie terminée. */
export function enchantDiscoveries(profile: Readonly<Profile>): number {
  return ENCHANTMENTS.filter((e) => enchantRecord(profile, e.id).runs > 0).length;
}
