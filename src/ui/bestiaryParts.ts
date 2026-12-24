// Morceaux communs aux fiches du Bestiaire (armes, passifs).

import type { SheetTable } from '../systems/weaponSheet';
import { element } from './dom';
import { formatNumber } from './formatNumber';
import { splitStats, TONE_CLASS } from './highlightStats';

/** Texte avec ses chiffres en couleur (gain, perte, quantité), comme sur les cartes de level up. */
export function highlighted(text: string): HTMLElement {
  return element(
    'p',
    'bestiary-text',
    ...splitStats(text).map((p) => (p.tone ? element('span', TONE_CLASS[p.tone], p.text) : p.text)),
  );
}

/** Une colonne par niveau, une ligne par stat. */
export function levelTable({ levels, rows }: SheetTable): HTMLTableElement {
  return element(
    'table',
    'bestiary-stats',
    element(
      'tr',
      '',
      element('td', ''),
      ...levels.map((l) => element('td', 'bestiary-when', `Niv ${l}`)),
    ),
    ...rows.map((r) =>
      element(
        'tr',
        '',
        element('td', '', r.label.charAt(0).toUpperCase() + r.label.slice(1)),
        ...r.values.map((v) => element('td', '', v)),
      ),
    ),
  );
}

/** « 3 parties · 1 200 tués », ou null si jamais joué. */
export function recordText(stats: { runs: number; kills: number } | undefined): string | null {
  if (!stats || stats.runs === 0) return null;
  const runs = `${formatNumber(stats.runs)} partie${stats.runs > 1 ? 's' : ''}`;
  return `${runs} · ${formatNumber(stats.kills)} tué${stats.kills > 1 ? 's' : ''}`;
}
