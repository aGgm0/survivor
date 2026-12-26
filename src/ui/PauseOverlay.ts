import type { BuildView, PassiveView, WeaponView } from '../systems/buildView';
import { formatNumber } from './formatNumber';
import { enchantBadge, iconElement } from './icons';

const RESUME_LABEL = 'Reprendre';
const LEAVE_LABEL = 'Sûr ? Retour au cran I';
// Pas d'Échap ici : le navigateur ne laisse pas Échap remettre le plein écran.
const RESUME_FULLSCREEN_LABEL = 'Reprendre en plein écran';

/** Ce que le joueur peut demander depuis le menu pause. */
export type PauseAction = 'resume' | 'options' | 'restart' | 'menu';

/**
 * Menu pause en HTML par-dessus le canvas. Comme les autres menus, un clic est seulement
 * mémorisé : la scène le lit pendant son update (`takeAction`).
 */
export class PauseOverlay {
  private action: PauseAction | null = null;

  /**
   * `onHide` : appelé quand le menu pause se ferme (reprise, rejouer, options...) : main.ts y
   * oublie le plein écran à remettre.
   */
  constructor(
    private readonly el: HTMLElement,
    private readonly buttons: Readonly<Record<PauseAction, HTMLButtonElement>>,
    private readonly onHide: () => void = () => {},
    /** Où dessiner le build (fiches des armes et des passifs) ; absent : pas de build */
    private readonly buildEl: HTMLElement | null = null,
  ) {
    buttons.resume.addEventListener('click', () => (this.action = 'resume'));
    buttons.options.addEventListener('click', () => (this.action = 'options'));
    buttons.restart.addEventListener('click', () => (this.action = 'restart'));
    buttons.menu.addEventListener('click', () => (this.action = 'menu'));
  }

  /**
   * `build` : redessine le build (à chaque mise en pause) ; absent, celui d'avant reste (retour
   * des Options).
   */
  setVisible(visible: boolean, build?: BuildView): void {
    // Un clic d'une pause précédente ne doit pas resservir à la suivante.
    this.action = null;
    // Créer des éléments ici est sans risque : ça n'arrive qu'à la mise en pause.
    if (build && this.buildEl) renderBuild(this.buildEl, build);
    this.el.hidden = !visible;
    this.askLeave(null);
    if (!visible) {
      this.setResumeFullscreen(false);
      this.onHide();
    }
  }

  /** Run de malédiction : le bouton demande confirmation (null : libellés normaux). */
  askLeave(action: 'restart' | 'menu' | null): void {
    this.buttons.restart.textContent = action === 'restart' ? LEAVE_LABEL : 'Rejouer';
    this.buttons.menu.textContent = action === 'menu' ? LEAVE_LABEL : 'Menu principal';
  }

  /** Pause venue d'une sortie du plein écran : « Reprendre » le remettra (clic ou P). */
  setResumeFullscreen(on: boolean): void {
    this.buttons.resume.textContent = on ? RESUME_FULLSCREEN_LABEL : RESUME_LABEL;
  }

  /** L'action cliquée depuis la dernière lecture, ou null. */
  takeAction(): PauseAction | null {
    const action = this.action;
    this.action = null;
    return action;
  }
}

/** Fiches du build : la malédiction s'il y en a une, une carte par arme (toutes ses stats), puis une petite fiche par passif. */
function renderBuild(root: HTMLElement, build: BuildView): void {
  const weapons = el('div', 'pause-weapons');
  weapons.append(...build.weapons.map(weaponCard));
  const passives = el('div', 'pause-passives');
  passives.append(...build.passives.map(passiveCard));
  root.replaceChildren(...(build.curse ? [curseRow(build.curse)] : []), weapons, passives);
}

/** Malédiction de la partie : ce qu'elle durcit en rouge, ce qu'elle rapporte en vert. */
function curseRow(curse: NonNullable<BuildView['curse']>): HTMLElement {
  const row = el('div', 'pause-curse');
  const name = el('span', 'pause-curse-name');
  name.append(iconElement('curse', 'M'), `Malédiction ${curse.name}`);
  row.append(
    name,
    ...curse.lines.map((l) => el('span', l.good ? 'curse-good' : 'curse-bad', l.text)),
  );
  return row;
}

function weaponCard(w: WeaponView): HTMLElement {
  const card = el('div', w.enchantment ? 'pause-card is-enchanted' : 'pause-card');
  const head = el('div', 'pause-card-head');
  const names = el('div', 'pause-card-names');
  const name = el('span', 'pause-name', w.name);
  name.style.color = w.color;
  names.append(name, el('span', 'pause-from', w.from), pips(w));
  head.append(slotOf(w.iconId, w.short, `slot-${w.damageType}`, w.enchantmentId), names);

  const tags = el('div', 'pause-tags');
  if (w.mutation === 'super') {
    const text = w.awakened ? '★★★ Éveil' : '★★ Super mutation';
    tags.append(el('span', `pause-tag ${w.awakened ? 'tag-awakened' : 'tag-super'}`, text));
  }
  if (w.mutation === 'mutation') tags.append(el('span', 'pause-tag tag-mutation', '★ Mutation'));
  tags.append(
    w.enchantment
      ? el('span', 'pause-tag tag-enchant', `◆ ${w.enchantment}`)
      : el('span', 'pause-tag tag-none', '◇ pas d’enchantement'),
  );

  const stats = statLines(w.stats);

  const foot = el('div', 'pause-card-foot');
  const percent = Math.round(w.share * 100);
  const bar = el('span', 'pause-bar');
  const fill = el('span', 'pause-bar-fill');
  fill.style.width = `${percent}%`;
  bar.append(fill);
  foot.append(
    el('span', 'pause-share', `${percent} % des dégâts`),
    bar,
    el('span', 'pause-from', `${formatNumber(w.kills)} kills`),
  );
  card.append(head, tags, stats, foot);
  return card;
}

/** Une ligne par stat : son nom, puis sa valeur en vert. */
function statLines(stats: readonly (readonly [string, string])[]): HTMLElement {
  const box = el('div', 'pause-stats');
  for (const [label, value] of stats) {
    const line = el('span', 'pause-stat', `${label} `);
    line.append(el('span', 'pause-stat-value', value));
    box.append(line);
  }
  return box;
}

/** Crans de niveau : remplis jusqu'au niveau, dorés après la mutation. */
function pips(w: WeaponView): HTMLElement {
  const row = el('span', 'pause-pips');
  for (let i = 1; i <= w.finalLevel; i++) {
    const on = i <= w.level;
    row.append(el('span', !on ? 'pip' : i > w.mutationAt ? 'pip pip-gold' : 'pip pip-on'));
  }
  return row;
}

function passiveCard(p: PassiveView): HTMLElement {
  const card = el('div', p.enchantment ? 'pause-passive is-enchanted' : 'pause-passive');
  const names = el('div', 'pause-card-names');
  names.append(
    el('span', 'pause-name', p.name),
    el('span', 'pause-share', `niv ${p.level} / ${p.maxLevel}`),
  );
  let tag: HTMLElement;
  if (p.enchantment) tag = el('span', 'pause-tag tag-enchant', `◆ ${p.enchantment}`);
  else if (p.enchantReady) tag = el('span', 'pause-tag tag-mutation', 'Enchantement à prendre');
  else tag = el('span', 'pause-tag tag-none', '◇ enchantement au niv max');
  card.append(slotOf(p.id, p.short, '', p.enchantmentId), names, statLines(p.bonuses), tag);
  return card;
}

/** Case sombre du HUD avec l'icône, et celle de l'enchantement dans le coin s'il y en a un. */
function slotOf(
  iconId: string,
  short: string,
  extra: string,
  enchantmentId: string | null,
): HTMLElement {
  const box = el('span', `slot pause-slot ${extra}`);
  box.append(iconElement(iconId, short));
  if (enchantmentId) box.append(enchantBadge(enchantmentId));
  return box;
}

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
