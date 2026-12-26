// Fiche d'un passif dans le Bestiaire : son bonus total à quelques niveaux, et ce que le joueur a
// fait avec son enchantement. Logique pure, sans DOM.

import { ENCHANTMENTS } from '../data/enchantments';
import type { Profile } from '../data/profile';
import { LATE_PASSIVE_LEVEL, PASSIVES, type PassiveDef, type PassiveStat } from '../data/upgrades';
import { formatNumber } from '../ui/formatNumber';
import { PASSIVE_LABELS, passiveTotal } from './choiceDetails';
import type { SheetTable } from './weaponSheet';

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

/** Bonus total d'un passif à `level` niveaux, une ligne par stat : [« dégâts », « +80 % »]. */
export function passiveBonuses(passive: PassiveDef, level: number): [string, string][] {
  const lines: [string, string][] = [[PASSIVE_LABELS[passive.stat], passiveTotal(passive, level)]];
  const regen = passive.regenPerLevel;
  if (regen) lines.push(['régénération', `+${formatNumber(regen * level, 1)} PV/s`]);
  return lines;
}

/** Bonus total au 1er niveau, au dernier avant les niveaux réduits, et au niveau max. */
export function passiveTable(passive: PassiveDef): SheetTable {
  const last = passive.maxLevel;
  const levels = [1, LATE_PASSIVE_LEVEL - 1].filter((l) => l < last).concat(last);
  const columns = levels.map((l) => passiveBonuses(passive, l));
  const rows = passiveBonuses(passive, last).map(([label], i) => ({
    label,
    values: columns.map((c) => c[i]?.[1] ?? ''),
  }));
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
