import type { CharacterLook } from '../data/sprites';

/**
 * Portrait animé d'un perso (CSS : .character-portrait, .history-portrait) : sa ligne dans
 * l'atlas du pack, ou sa rangée de heroes.png s'il est repeint (classe is-recolored).
 */
export function setPortrait(el: HTMLElement, look: CharacterLook): void {
  el.style.setProperty('--portrait-y', String(look.portraitY));
  const recolored = look.heroRow !== undefined;
  el.classList.toggle('is-recolored', recolored);
  if (recolored) el.style.setProperty('--hero-row', String(look.heroRow));
}
