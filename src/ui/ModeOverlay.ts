import type { SpriteAtlas } from '../core/SpriteAtlas';
import { CURSES, curseLines } from '../data/curses';
import { MODE_ROOM } from '../data/sprites';
import { element } from './dom';
import { formatNumber } from './formatNumber';
import { formatTime } from './formatTime';
import { drawModeRoom, type ModeArt, type ModeRoom } from './modeArt';

/** Partie normale, ou run de malédiction (0.6.3) */
export type GameMode = 'normal' | 'curse';

export interface CurseRunView {
  readonly unlocked: boolean;
  /** Cran de la prochaine partie (1 à 4) */
  readonly level: number;
  readonly runsWon: number;
}

/** Parties déjà jouées, rappelées sous la porte « Normal » */
export interface ModeRecord {
  readonly victories: number;
  readonly bestTime: number;
}

/**
 * Écran « CHOISIS TA PARTIE », après « Jouer » : 2 portes, une moitié d'écran cliquable chacune.
 * Comme les autres menus, un clic est seulement mémorisé : la scène le lit pendant son update.
 */
export class ModeOverlay {
  private clicked: GameMode | null = null;
  private backClicked = false;
  private readonly canvas = document.createElement('canvas');
  private readonly room: ModeRoom = {
    open: null,
    level: 1,
    heroX: MODE_ROOM.hero.x,
    walking: false,
    left: false,
  };

  constructor(
    private readonly el: HTMLElement,
    private readonly doorsEl: HTMLElement,
    backButton: HTMLButtonElement,
  ) {
    this.canvas.className = 'mode-room';
    this.canvas.width = MODE_ROOM.width;
    this.canvas.height = MODE_ROOM.height;
    backButton.addEventListener('click', () => (this.backClicked = true));
  }

  show(run: CurseRunView, record: ModeRecord): void {
    this.clicked = null;
    this.backClicked = false;
    Object.assign(this.room, { open: null, level: run.level, heroX: MODE_ROOM.hero.x });
    this.doorsEl.replaceChildren(this.canvas, this.normalDoor(record), this.curseDoor(run));
    this.el.hidden = false;
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Le perso marche vers la porte ouverte, ou revient au milieu. */
  update(dt: number): void {
    const { room } = this;
    const target = room.open ? MODE_ROOM.doors[room.open].x : MODE_ROOM.hero.x;
    const gap = target - room.heroX;
    room.walking = gap !== 0;
    if (!room.walking) return;
    room.left = gap < 0;
    room.heroX += Math.sign(gap) * Math.min(Math.abs(gap), MODE_ROOM.hero.speed * dt);
  }

  /** `floor` : image du sol du menu, pas encore prête au tout début. */
  draw(sprites: SpriteAtlas, floor: HTMLCanvasElement | null, art: ModeArt, time: number): void {
    const g = this.canvas.getContext('2d');
    if (g && floor) drawModeRoom(g, sprites, floor, art, this.room, time);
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

  private normalDoor({ victories, bestTime }: ModeRecord): HTMLElement {
    const wins = `${formatNumber(victories)} ${victories > 1 ? 'victoires' : 'victoire'}`;
    return this.door('normal', 'Normal', [
      element('p', '', 'Survis 20 minutes, puis le sans fin'),
      element('p', 'mode-good', 'Avec tes bonus de la Boutique'),
      // Rien à rappeler avant une vraie première partie
      ...(bestTime >= 60
        ? [
            element(
              'div',
              'mode-small mode-record',
              element('span', '', `Meilleur temps ${formatTime(bestTime)}`),
              element('span', '', wins),
            ),
          ]
        : []),
    ]);
  }

  private curseDoor({ unlocked, level, runsWon }: CurseRunView): HTMLElement {
    if (!unlocked) {
      const door = this.door('curse', 'Malédiction', [
        element('p', '', 'Gagne une partie pour l’ouvrir'),
      ]);
      door.disabled = true;
      return door;
    }
    const steps = element('div', 'mode-steps');
    CURSES.forEach((c, i) => {
      const state = i + 1 < level ? ' is-done' : i + 1 === level ? ' is-next' : '';
      steps.append(element('span', `mode-step${state}`, c.name));
    });
    return this.door('curse', 'Malédiction', [
      steps,
      element(
        'div',
        'mode-small mode-effects',
        ...curseLines(level).map((l) => element('p', l.good ? 'mode-good' : 'mode-bad', l.text)),
        element('p', 'mode-rule', 'mort : retour au cran I'),
      ),
      ...(runsWon > 0 ? [element('p', 'mode-small mode-won', `Runs gagnées : ${runsWon}`)] : []),
    ]);
  }

  private door(mode: GameMode, name: string, lines: readonly HTMLElement[]): HTMLButtonElement {
    const door = element(
      'button',
      `mode-door mode-${mode}`,
      element('span', 'mode-name', name),
      element('div', 'mode-info', ...lines),
    );
    door.type = 'button';
    door.addEventListener('click', () => (this.clicked = mode));
    const open = (): void => {
      if (!door.disabled) this.room.open = mode;
    };
    const close = (): void => {
      if (this.room.open === mode) this.room.open = null;
    };
    door.addEventListener('pointerenter', open);
    door.addEventListener('pointerleave', close);
    // Au clavier (Tab), la porte s'ouvre aussi
    door.addEventListener('focus', open);
    door.addEventListener('blur', close);
    return door;
  }
}
