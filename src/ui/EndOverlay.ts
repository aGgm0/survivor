import { weaponIconId } from '../data/sprites';
import type { Unlock } from '../data/feats';
import type { RunReport, UltiReport } from '../types/RunReport';
import { unlockCards } from './FeatsPanel';
import { END_SCREEN_CLICK_DELAY } from '../data/controls';
import { element } from './dom';
import { CURSES } from '../data/curses';
import { formatTime } from './formatTime';
import { iconElement } from './icons';
import { formatNumber, formatShort } from './formatNumber';

/** Un gros chiffre du bilan : la valeur, son libellé dessous. */
function stat(value: string, label: string): HTMLElement {
  return element(
    'span',
    'end-stat',
    element('span', 'end-stat-value', value),
    element('span', 'end-stat-label', label),
  );
}

/** Ce que le joueur peut demander depuis l'écran de fin. */
export type EndAction = 'continue' | 'restart' | 'menu';

/**
 * Écran de fin de partie, en deux temps (0.6.1 : tout sur un écran débordait) : ce que la partie
 * débloque, s'il y a quelque chose, puis le bilan et le damage meter. Comme le menu pause, un clic
 * est seulement mémorisé : la scène le lit pendant son update (`takeAction`). Passer au bilan ne
 * change rien à la partie : c'est l'écran qui s'en occupe.
 */
export class EndOverlay {
  private action: EndAction | null = null;
  /** ms : affichage de l'écran, pour ignorer un clic en rafale au moment de mourir */
  private shownAt = 0;

  constructor(
    private readonly el: HTMLElement,
    private readonly titleEl: HTMLElement,
    private readonly infoEl: HTMLElement,
    private readonly detailEl: HTMLElement,
    private readonly meterEl: HTMLElement,
    private readonly unlocksEl: HTMLElement,
    nextButton: HTMLButtonElement,
    private readonly buttons: Readonly<Record<EndAction, HTMLButtonElement>>,
  ) {
    buttons.continue.addEventListener('click', () => (this.action = 'continue'));
    buttons.restart.addEventListener('click', () => (this.action = 'restart'));
    buttons.menu.addEventListener('click', () => (this.action = 'menu'));
    nextButton.addEventListener('click', () => {
      if (performance.now() - this.shownAt < END_SCREEN_CLICK_DELAY * 1000) return;
      this.el.classList.remove('is-rewards');
    });
  }

  /** L'action cliquée depuis la dernière lecture, ou null. */
  takeAction(): EndAction | null {
    const action = this.action;
    this.action = null;
    return action;
  }

  /** `canContinue` : écran de victoire d'où l'on peut lancer le mode sans fin (touche C) ; `unlocks` : règles gagnées. */
  show(report: RunReport, canContinue = false, unlocks: readonly Unlock[] = []): void {
    this.shownAt = performance.now();
    this.el.classList.toggle('is-rewards', unlocks.length > 0);
    this.unlocksEl.replaceChildren(...unlockCards(unlocks));
    // Un clic d'un écran de fin précédent ne doit pas resservir.
    this.action = null;
    this.buttons.continue.hidden = !canContinue;
    this.el.classList.toggle('overlay-victory', report.victory);
    this.el.classList.toggle('overlay-death', !report.victory);
    this.titleEl.textContent = report.endless ? 'SANS FIN' : report.victory ? 'VICTOIRE' : 'MORT';
    const curse = CURSES[(report.curse ?? 0) - 1];
    // Run de malédiction : la partie suivante est le cran d'après, ou une nouvelle run
    const next = report.victory ? CURSES[report.curse ?? 0] : undefined;
    this.buttons.restart.textContent = !curse
      ? 'Rejouer'
      : next
        ? `Passer au cran ${next.name}`
        : 'Nouvelle run';
    // 3 gros chiffres, le reste en une ligne : on ne lit pas 6 tuiles d'un coup d'œil.
    this.infoEl.replaceChildren(
      stat(formatTime(report.time), report.endless ? 'survécu (sans fin)' : 'survécu'),
      stat(formatNumber(report.kills), 'kills'),
      stat(String(report.level), 'niveau'),
    );
    const strong = (text: string) => element('span', 'end-detail-value', text);
    this.detailEl.replaceChildren(
      element('span', '', strong(`+${formatNumber(report.gold)}`), ' or'),
      report.maxedAt === null
        ? element('span', '', 'build incomplet')
        : element('span', '', 'build complet à ', strong(formatTime(report.maxedAt))),
      ...(curse
        ? [
            element('span', '', 'malédiction ', strong(curse.name)),
            ...(report.victory ? [] : [element('span', '', 'retour au cran ', strong('I'))]),
          ]
        : []),
    );

    // Barres relatives à l'arme la plus forte : les écarts se voient mieux que sur 100 %.
    const best = Math.max(...report.weapons.map((w) => w.share), report.ulti?.share ?? 0, 0.01);
    // Créer des éléments est sans risque ici : une seule fois, en fin de partie.
    this.meterEl.replaceChildren(
      element('p', 'meter-title', 'Dégâts par arme'),
      ...report.weapons.map((w) =>
        meterRow(
          iconElement(weaponIconId(w.icon, w.superMutation), w.short),
          w.replaced ? `${w.name} (échangée)` : w.name,
          w.color,
          w,
          best,
        ),
      ),
    );
    // Ulti : une ligne à part, sous les armes
    const ulti = report.ulti;
    if (ulti) {
      const row = meterRow(iconElement(ulti.icon, 'Ul'), ulti.name, ULTI_METER_COLOR, ulti, best);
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

/**
 * Une ligne du damage meter : icône, nom, barre, part et total arrondi. Dégâts exacts et kills au
 * survol. `best` : part de l'arme la plus forte (barre pleine).
 */
function meterRow(
  icon: HTMLElement,
  name: string,
  color: string,
  { damage, share, kills }: Pick<UltiReport, 'damage' | 'share' | 'kills'>,
  best: number,
): HTMLElement {
  const fill = element('span', 'meter-fill');
  fill.style.width = `${Math.round((share / best) * 100)}%`;
  fill.style.background = color;
  const row = element(
    'div',
    'meter-row',
    icon,
    element('span', 'meter-label', name),
    element('span', 'meter-bar', fill),
    element('span', 'meter-share', `${Math.round(share * 100)} %`),
    element('span', 'meter-value', formatShort(damage)),
  );
  row.title = `${formatNumber(damage)} dégâts · ${formatNumber(kills)} kills`;
  return row;
}
