import { weaponIconId } from '../data/sprites';
import type { Unlock } from '../data/feats';
import type { RunReport } from '../types/RunReport';
import { unlockRows } from './FeatsPanel';
import { CURSES } from '../data/curses';
import { formatTime } from './formatTime';
import { iconElement } from './icons';
import { formatNumber } from './formatNumber';

/** Une tuile du bilan : la valeur en gros, son libellé dessous. */
function stat(value: string, label: string): HTMLElement {
  const box = document.createElement('span');
  box.className = 'end-stat';
  const v = document.createElement('span');
  v.className = 'end-stat-value';
  v.textContent = value;
  const l = document.createElement('span');
  l.className = 'end-stat-label';
  l.textContent = label;
  box.append(v, l);
  return box;
}

/** Ce que le joueur peut demander depuis l'écran de fin. */
export type EndAction = 'continue' | 'restart' | 'menu';

/**
 * Écran de fin de partie : victoire ou défaite, bilan et damage meter. Comme le menu pause,
 * un clic est seulement mémorisé : la scène le lit pendant son update (`takeAction`).
 */
export class EndOverlay {
  private action: EndAction | null = null;

  constructor(
    private readonly el: HTMLElement,
    private readonly titleEl: HTMLElement,
    private readonly infoEl: HTMLElement,
    private readonly meterEl: HTMLElement,
    private readonly unlocksEl: HTMLElement,
    private readonly buttons: Readonly<Record<EndAction, HTMLButtonElement>>,
  ) {
    buttons.continue.addEventListener('click', () => (this.action = 'continue'));
    buttons.restart.addEventListener('click', () => (this.action = 'restart'));
    buttons.menu.addEventListener('click', () => (this.action = 'menu'));
  }

  /** L'action cliquée depuis la dernière lecture, ou null. */
  takeAction(): EndAction | null {
    const action = this.action;
    this.action = null;
    return action;
  }

  /** `canContinue` : écran de victoire d'où l'on peut lancer le mode sans fin (touche C) ; `unlocks` : règles gagnées. */
  show(report: RunReport, canContinue = false, unlocks: readonly Unlock[] = []): void {
    this.unlocksEl.hidden = unlocks.length === 0;
    this.unlocksEl.replaceChildren(...unlockRows(unlocks));
    // Un clic d'un écran de fin précédent ne doit pas resservir.
    this.action = null;
    this.buttons.continue.hidden = !canContinue;
    this.el.classList.toggle('overlay-victory', report.victory);
    this.el.classList.toggle('overlay-death', !report.victory);
    this.titleEl.textContent = report.endless ? 'SANS FIN' : report.victory ? 'VICTOIRE' : 'MORT';
    const curse = CURSES[(report.curse ?? 0) - 1];
    // Bilan en tuiles (valeur en gros, libellé dessous) plutôt qu'en une longue phrase.
    this.infoEl.replaceChildren(
      stat(formatTime(report.time), report.endless ? 'survécu (sans fin)' : 'survécu'),
      stat(formatNumber(report.kills), 'kills'),
      stat(`+${formatNumber(report.gold)}`, 'or'),
      stat(String(report.level), 'niveau'),
      stat(
        report.maxedAt === null ? '—' : formatTime(report.maxedAt),
        report.maxedAt === null ? 'build incomplet' : 'build complet',
      ),
      ...(curse ? [stat(curse.name, 'malédiction')] : []),
    );

    // Créer des éléments est sans risque ici : une seule fois, en fin de partie.
    this.meterEl.replaceChildren(
      ...report.weapons.map((w) =>
        meterRow(
          iconElement(weaponIconId(w.icon, w.superMutation), w.short),
          `${w.name} (${w.replaced ? 'échangée' : `niv ${w.level}`})`,
          w.color,
          w.damage,
          w.share,
          w.kills,
        ),
      ),
    );
    // Ulti : une ligne à part, sous les armes
    const ulti = report.ulti;
    if (ulti) {
      const row = meterRow(
        iconElement(ulti.icon, 'Ul'),
        `Ulti · ${ulti.name}`,
        ULTI_METER_COLOR,
        ulti.damage,
        ulti.share,
        ulti.kills,
      );
      row.classList.add('meter-ulti');
      this.meterEl.append(row);
    }
    this.el.hidden = false;
  }

  hide(): void {
    this.el.hidden = true;
  }
}

/** Couleur de la barre de l'ulti dans le damage meter */
const ULTI_METER_COLOR = '#e8c15a';

/** Une ligne du damage meter : icône et nom, barre de la part des dégâts, chiffres. */
function meterRow(
  icon: HTMLElement,
  text: string,
  color: string,
  damage: number,
  share: number,
  kills: number,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'meter-row';

  const label = document.createElement('span');
  label.className = 'meter-label';
  const name = document.createElement('span');
  name.textContent = text;
  label.append(icon, name);

  const bar = document.createElement('span');
  bar.className = 'meter-bar';
  const fill = document.createElement('span');
  fill.className = 'meter-fill';
  fill.style.width = `${Math.round(share * 100)}%`;
  fill.style.background = color;
  bar.append(fill);

  const value = document.createElement('span');
  value.className = 'meter-value';
  value.textContent = `${formatNumber(damage)} dégâts · ${Math.round(share * 100)} % · ${formatNumber(kills)} kills`;

  row.append(label, bar, value);
  return row;
}
