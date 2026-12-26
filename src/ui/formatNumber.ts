/**
 * Espace entre les milliers : insécable (U+00A0), pour qu'un nombre ne soit jamais coupé en fin
 * de ligne. Les deux polices pixel la dessinent aussi large qu'une espace normale.
 */
const THOUSANDS_SEPARATOR = '\u00a0';

/**
 * Nombre à la française : virgule décimale, sans décimale inutile, milliers espacés
 * (1.50 → "1,5", 12345 → "12 345").
 */
export function formatNumber(n: number, decimals = 0): string {
  const rounded = Number(n.toFixed(decimals));
  const [int = '', frac] = String(Math.abs(rounded)).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSANDS_SEPARATOR);
  return `${rounded < 0 ? '-' : ''}${grouped}${frac ? `,${frac}` : ''}`;
}

/** Grand nombre arrondi, lu d'un coup d'œil : 1118273 → « 1,1 M », 798417 → « 798 k », 950 → « 950 ». */
export function formatShort(n: number): string {
  // 999 500 s'arrondirait à « 1 000 k »
  if (n >= 999_500) return `${formatNumber(n / 1e6, 1)} M`;
  if (n >= 1000) return `${formatNumber(n / 1000)} k`;
  return formatNumber(n);
}
