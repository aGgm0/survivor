import { LevelUpOverlay, type ChoiceView } from './LevelUpOverlay';

/**
 * Écran « CHOISIS TON ARME » du menu (0.5) : les cartes du level up (même classe, son propre
 * élément) et un bouton Retour. Comme les autres menus, les clics sont seulement mémorisés.
 */
export class StartWeaponOverlay {
  private readonly cards: LevelUpOverlay;
  private backClicked = false;

  constructor(
    private readonly el: HTMLElement,
    titleEl: HTMLElement,
    choicesEl: HTMLElement,
    rerollButton: HTMLButtonElement,
    backButton: HTMLButtonElement,
  ) {
    this.cards = new LevelUpOverlay(el, titleEl, choicesEl, rerollButton);
    backButton.addEventListener('click', () => (this.backClicked = true));
  }

  /** `characterName` sous le titre. */
  show(views: readonly ChoiceView[], characterName: string): void {
    this.backClicked = false;
    this.cards.show(0, views, 'CHOISIS TON ARME', characterName);
    this.cards.hideReroll();
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Index de la carte cliquée depuis la dernière lecture, ou null. */
  takeChoice(): number | null {
    return this.cards.takeClick();
  }

  /** Vrai une seule fois après un clic sur Retour. */
  takeBack(): boolean {
    const back = this.backClicked;
    this.backClicked = false;
    return back;
  }
}
