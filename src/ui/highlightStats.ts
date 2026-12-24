/** Couleur d'un chiffre : gain (vert), perte (rouge) ou simple quantité (couleur de la carte) */
export type StatTone = 'up' | 'down' | 'plain';

/** Morceau d'une description : du texte normal, ou un chiffre à mettre en couleur. */
export interface DescPart {
  readonly text: string;
  /** Absent : texte normal */
  readonly tone?: StatTone;
}

/*
 * Un nombre avec son signe (+, −, ×) et son unité : « +5 », « ×1,6 », « -20 % », « 75 px », « 0,5 s ».
 * Pas les ordinaux (« 2e coup », « 40e saut »). `[\s\u00a0]` : l'espace insécable des cartes.
 */
const STAT_PATTERN =
  /[+\-−×]?(?<!\d|\d[.,])\d+(?:[.,]\d+)?(?!\d|[.,]\d|e(?![a-zà-ÿ]))(?:[\s\u00a0]?(?:%|px|PV\/s|PV|°|s(?![a-zà-ÿ])))?/g;

/** Stats où moins vaut mieux : un délai plus court, un ennemi moins résistant */
const LOWER_IS_BETTER = /délai|résistances/i;
/** Toujours une perte, quel que soit le signe (« perd 6 % de dégâts par saut ») */
const ALWAYS_LOSS = /\bperd\b|\bperte\b/i;

function toneOf(stat: string, piece: string): StatTone {
  if (ALWAYS_LOSS.test(piece) && stat.includes('%')) return 'down';
  const sign = stat[0] ?? '';
  let up: boolean;
  if (sign === '+') up = true;
  else if (sign === '-' || sign === '−') up = false;
  else if (sign === '×') up = parseFloat(stat.slice(1).replace(',', '.')) >= 1;
  else return 'plain';
  return up !== LOWER_IS_BETTER.test(piece) ? 'up' : 'down';
}

/**
 * Découpe une description pour colorer ses chiffres : gains en vert, pertes en rouge (retours de
 * jeu). La couleur dépend de la stat dont parle le morceau (« délai ×0,85 » est un gain, « dégâts
 * ×0,6 » une perte). Fonction pure : l'UI ne fait que créer un <span> par morceau.
 */
export function splitStats(description: string): DescPart[] {
  const parts: DescPart[] = [];
  description.split(' · ').forEach((piece, i) => {
    if (i > 0) parts.push({ text: ' · ' });
    let last = 0;
    for (const match of piece.matchAll(STAT_PATTERN)) {
      const start = match.index;
      if (start > last) parts.push({ text: piece.slice(last, start) });
      parts.push({ text: match[0], tone: toneOf(match[0], piece) });
      last = start + match[0].length;
    }
    if (last < piece.length) parts.push({ text: piece.slice(last) });
  });
  return parts;
}

/** Classe CSS d'un chiffre (couleurs dans style.css) */
export const TONE_CLASS: Readonly<Record<StatTone, string>> = {
  up: 'stat-up',
  down: 'stat-down',
  plain: 'stat-plain',
};

/** Première lettre en majuscule : chaque stat est une ligne à part. */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
