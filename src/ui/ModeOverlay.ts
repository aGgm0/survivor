import { CURSES, curseLines } from '../data/curses';
import { element } from './dom';
import { iconElement } from './icons';

/** Partie normale, ou run de malédiction (0.6.3) */
export type GameMode = 'normal' | 'curse';

export interface CurseRunView {
  readonly unlocked: boolean;
  /** Cran de la prochaine partie (1 à 4) */
  readonly level: number;
  readonly runsWon: number;
}

/**
 * Écran « CHOISIS TA PARTIE », après « Jouer ». Comme les autres menus, un clic est seulement
 * mémorisé : la scène le lit pendant son update.
 */
export class ModeOverlay {
  private clicked: GameMode | null = null;
  private backClicked = false;

  constructor(
    private readonly el: HTMLElement,
    private readonly cardsEl: HTMLElement,
    backButton: HTMLButtonElement,
  ) {
    backButton.addEventListener('click', () => (this.backClicked = true));
  }

  show(run: CurseRunView): void {
    this.clicked = null;
    this.backClicked = false;
    this.cardsEl.replaceChildren(
      this.card('normal', 'Partie normale', [
        element('p', 'mode-text', '20 minutes à survivre, puis le sans fin.'),
        element('p', 'mode-text', 'Avec tes bonus de la Boutique.'),
      ]),
      this.curseCard(run),
    );
    this.el.hidden = false;
  }

  hide(): void {
    this.el.hidden = true;
  }

  takeChoice(): GameMode | null {
    const mode = this.clicked;
    this.clicked = null;
    return mode;
  }

  /** Vrai une seule fois après un clic sur Retour. */
  takeBack(): boolean {
    const back = this.backClicked;
    this.backClicked = false;
    return back;
  }

  private curseCard({ unlocked, level, runsWon }: CurseRunView): HTMLElement {
    const steps = element('div', 'mode-steps');
    CURSES.forEach((c, i) => {
      const state = i + 1 < level ? ' is-done' : i + 1 === level ? ' is-next' : '';
      steps.append(element('span', `mode-step${unlocked ? state : ''}`, c.name));
    });
    const card = this.card('curse', 'Run de malédiction', [
      steps,
      ...(unlocked
        ? curseLines(level).map((l) =>
            element('p', `mode-text ${l.good ? 'curse-good' : 'curse-bad'}`, l.text),
          )
        : [element('p', 'mode-text', 'Gagne une partie normale pour y accéder.')]),
      element('p', 'mode-text mode-rule', 'Une victoire ouvre le cran suivant.'),
      element('p', 'mode-text mode-rule', 'Mourir ou quitter ramène au cran I.'),
      ...(runsWon > 0 ? [element('p', 'mode-text mode-won', `Runs gagnées : ${runsWon}`)] : []),
    ]);
    card.disabled = !unlocked;
    return card;
  }

  private card(mode: GameMode, name: string, lines: readonly HTMLElement[]): HTMLButtonElement {
    const title = element('span', 'mode-name', name);
    if (mode === 'curse') title.prepend(iconElement('curse', 'M'));
    const card = element('button', `mode-card mode-${mode}`, title, ...lines);
    card.type = 'button';
    card.addEventListener('click', () => (this.clicked = mode));
    return card;
  }
}
