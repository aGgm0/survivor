import { CURSES, curseSummary } from '../data/curses';
import { element } from './dom';

/**
 * Choix de la malédiction, sous les cartes de l'arme de départ (dernier écran avant la partie).
 * Comme les autres menus : un clic est seulement mémorisé, la scène le lit pendant son update.
 */
export class CurseSelector {
  private clicked: number | null = null;

  constructor(private readonly el: HTMLElement) {}

  /** `unlocked` : plus haut cran jouable ; `selected` : 0 = aucune. */
  show(unlocked: number, selected: number): void {
    this.clicked = null;
    const buttons = ['Aucune', ...CURSES.map((c) => c.name)].map((name, level) => {
      const b = element('button', 'curse-button', name);
      b.type = 'button';
      b.disabled = level > unlocked;
      b.classList.toggle('is-active', level === selected);
      b.addEventListener('click', () => (this.clicked = level));
      return b;
    });
    // Le prochain cran à gagner : sinon les boutons grisés ne disent pas quoi faire
    const next = CURSES[unlocked];
    this.el.replaceChildren(
      element('div', 'curse-row', element('span', 'curse-label', 'Malédiction'), ...buttons),
      element('p', 'curse-text', curseSummary(selected)),
      element('p', 'curse-next', next ? `Cran ${next.name} : ${next.condition}` : ''),
    );
  }

  /** Cran cliqué depuis la dernière lecture, ou null. */
  take(): number | null {
    const level = this.clicked;
    this.clicked = null;
    return level;
  }
}
