import type { UltiDef } from '../data/ultis';
import { iconElement } from './icons';

/** Nombre de crans de la jauge */
const PIPS = 10;

/**
 * Bouton de l'ulti, en bas à gauche du HUD (variante C de tools/ui/ulti-hud-preview.html) : case
 * avec l'icône, nom de l'ulti, jauge en 10 crans ; contour qui bat une fois prêt. Un clic fait
 * comme Espace : il est seulement mémorisé, la scène le lit pendant son update. Ne touche au DOM
 * que quand l'affichage change (appelé à chaque frame).
 */
export class UltiButton {
  private clicked = false;
  private shownDef: UltiDef | null = null;
  private shownPips = -1;
  private shownReady: boolean | null = null;
  private readonly slot: HTMLElement;
  private readonly name: HTMLElement;
  private readonly pips: HTMLElement[] = [];

  constructor(private readonly el: HTMLElement) {
    el.classList.add('ulti');
    this.slot = document.createElement('div');
    this.slot.className = 'slot ulti-slot';
    const text = document.createElement('div');
    this.name = document.createElement('div');
    this.name.className = 'ulti-name';
    const pips = document.createElement('div');
    pips.className = 'ulti-pips';
    for (let i = 0; i < PIPS; i++) {
      const pip = document.createElement('span');
      pips.append(pip);
      this.pips.push(pip);
    }
    text.append(this.name, pips);
    el.append(this.slot, text);
    // blur : sinon le bouton garde le focus et Espace le « clique » en plus de lancer l'ulti
    el.addEventListener('click', () => {
      this.clicked = true;
      el.blur();
    });
    el.hidden = true;
  }

  /** `def` null ou pas encore codé : bouton caché. `fill` de 0 à 1. */
  set(def: UltiDef | null, fill: number, ready: boolean, active: boolean): void {
    const shown = def?.effect !== undefined ? def : null;
    if (shown !== this.shownDef) {
      this.shownDef = shown;
      this.el.hidden = shown === null;
      this.slot.replaceChildren();
      if (shown) {
        this.slot.append(iconElement(shown.icon, shown.name.slice(0, 2)));
        this.el.title = shown.name;
      }
      this.shownReady = null;
    }
    if (!shown) return;
    const pips = Math.floor(fill * PIPS + 1e-9);
    if (pips !== this.shownPips) {
      this.shownPips = pips;
      this.pips.forEach((pip, i) => pip.classList.toggle('on', i < pips));
    }
    if (ready !== this.shownReady) {
      this.shownReady = ready;
      this.el.classList.toggle('is-ready', ready);
      this.name.textContent = ready ? `${shown.name} · prête` : shown.name;
    }
    this.el.classList.toggle('is-active', active);
  }

  /** Vrai une seule fois après un clic. */
  takeClick(): boolean {
    const c = this.clicked;
    this.clicked = false;
    return c;
  }
}
