import type { Profile } from '../data/profile';
import { formatNumber } from './formatNumber';
import { formatTime } from './formatTime';

/** Ce que le joueur a demandé dans l'onglet Sauvegarde du Profil. */
export type SavePanelAction =
  | { readonly kind: 'export' }
  | { readonly kind: 'import'; readonly text: string }
  | { readonly kind: 'restore' }
  | { readonly kind: 'confirm' }
  | { readonly kind: 'cancel' };

/** Ton d'un message : neutre, réussi, ou refusé */
export type SaveTone = 'info' | 'ok' | 'error';

export interface SavePanelElements {
  readonly text: HTMLTextAreaElement;
  readonly status: HTMLElement;
  readonly actions: HTMLElement;
  readonly confirm: HTMLElement;
  readonly exportButton: HTMLButtonElement;
  readonly importButton: HTMLButtonElement;
  readonly restoreButton: HTMLButtonElement;
  readonly yesButton: HTMLButtonElement;
  readonly noButton: HTMLButtonElement;
}

/**
 * Onglet Sauvegarde du Profil : export / import en texte, restauration de la copie précédente.
 * Comme les autres menus, les clics sont seulement mémorisés : MenuScene décide quoi faire.
 */
export class SavePanel {
  private action: SavePanelAction | null = null;

  constructor(private readonly el: SavePanelElements) {
    el.exportButton.addEventListener('click', () => (this.action = { kind: 'export' }));
    el.importButton.addEventListener(
      'click',
      () => (this.action = { kind: 'import', text: el.text.value }),
    );
    el.restoreButton.addEventListener('click', () => (this.action = { kind: 'restore' }));
    el.yesButton.addEventListener('click', () => (this.action = { kind: 'confirm' }));
    el.noButton.addEventListener('click', () => (this.action = { kind: 'cancel' }));
  }

  /** Remet l'onglet à zéro (à l'ouverture du Profil). */
  reset(): void {
    this.action = null;
    this.el.text.value = '';
    this.setStatus('', 'info');
    this.setConfirming(false);
  }

  takeAction(): SavePanelAction | null {
    const action = this.action;
    this.action = null;
    return action;
  }

  /**
   * Montre le texte exporté, sélectionné, et essaie de le copier. Le presse-papiers peut être
   * refusé (page itch dans un cadre, ancien navigateur) : le texte sélectionné reste à copier.
   */
  showExport(text: string): void {
    this.setConfirming(false);
    this.el.text.value = text;
    this.el.text.focus();
    this.el.text.select();
    this.setStatus('Texte sélectionné : copie-le pour le garder.', 'info');
    navigator.clipboard
      ?.writeText(text)
      .then(() => this.setStatus('Sauvegarde copiée dans le presse-papiers.', 'ok'))
      .catch(() => undefined);
  }

  /** Demande la confirmation avant de remplacer le profil par celui-ci. */
  askConfirm(intro: string, profile: Readonly<Profile>): void {
    this.setStatus(`${intro} ${describe(profile)}. Remplacer ta sauvegarde actuelle ?`, 'info');
    this.setConfirming(true);
  }

  /** Message sous la zone de texte ; ferme la confirmation. */
  showMessage(message: string, tone: SaveTone): void {
    this.setConfirming(false);
    this.setStatus(message, tone);
  }

  private setConfirming(confirming: boolean): void {
    this.el.confirm.hidden = !confirming;
    this.el.actions.hidden = confirming;
  }

  private setStatus(message: string, tone: SaveTone): void {
    this.el.status.textContent = message;
    this.el.status.dataset.tone = tone;
  }
}

/** Résumé d'un profil, pour savoir ce qu'on s'apprête à charger. */
function describe(profile: Readonly<Profile>): string {
  const runs = `${formatNumber(profile.runs)} partie${profile.runs > 1 ? 's' : ''}`;
  const wins = `${formatNumber(profile.victories)} victoire${profile.victories > 1 ? 's' : ''}`;
  return `${runs}, ${wins}, ${formatNumber(profile.gold)} or, meilleur temps ${formatTime(profile.bestTime)}`;
}
