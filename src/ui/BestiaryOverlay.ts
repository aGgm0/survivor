import { frameAt, type SpriteAtlas, type SpriteTint } from '../core/SpriteAtlas';
import {
  BESTIARY,
  BESTIARY_GROUPS,
  arrivalOf,
  isDiscovered,
  statsOf,
  traitsOf,
  type BestiaryEntry,
  type BestiaryGroup,
  contactText,
} from '../data/bestiary';
import { RESIST_TYPES, RESIST_ICONS } from '../data/combat';
import type { Resistances } from '../data/enemies';
import type { Profile } from '../data/profile';
import { enemySprite } from '../data/sprites';
import type { StageDef } from '../data/stages';
import { BestiaryPassives } from './BestiaryPassives';
import { BestiaryWeapons } from './BestiaryWeapons';
import { element } from './dom';
import { formatNumber } from './formatNumber';
import { formatTime } from './formatTime';
import { iconElement } from './icons';

/** Fiche pas encore révélée : silhouette unie, assez claire pour se lire sur la case sombre */
const HIDDEN_TINT: SpriteTint = { color: '#4a4356', mode: 'silhouette' };
/** px : côté des sprites dans la grille et sur la fiche (cases de 72 et 180 px, cadre de 8 px) */
const THUMB_SIZE = 56;
const PORTRAIT_SIZE = 164;

/** Un ennemi dessiné dans un petit canvas de la page */
interface Portrait {
  readonly canvas: HTMLCanvasElement;
  readonly typeId: string;
  readonly known: boolean;
}

export type BestiaryTab = 'enemies' | 'weapons' | 'passives';

/**
 * Bestiaire (0.5, mise en page A), en onglets Ennemis, Armes (ui/BestiaryWeapons.ts) et Passifs
 * (ui/BestiaryPassives.ts) : grille à gauche, fiche de ce qui est choisi à droite. Choisir une
 * fiche ne change rien au jeu : c'est fait ici, sans passer par la scène ; elle lit seulement le
 * bouton Retour et anime les sprites (`draw`).
 */
export class BestiaryOverlay {
  private backClicked = false;
  private selected = 0;
  private enemyKills: Readonly<Record<string, number>> = {};
  /** Lien de dev ?tout : toutes les fiches montrées */
  private revealAll = false;
  private readonly thumbs: HTMLButtonElement[] = [];
  private thumbPortraits: Portrait[] = [];
  private portrait: Portrait | null = null;
  private tab: BestiaryTab = 'enemies';
  private profile: Readonly<Profile> | null = null;
  /** Onglets sans sprite animé : ils remplissent eux-mêmes la grille et la fiche */
  private readonly pages: Readonly<
    Record<Exclude<BestiaryTab, 'enemies'>, BestiaryWeapons | BestiaryPassives>
  >;

  constructor(
    private readonly el: HTMLElement,
    private readonly countEl: HTMLElement,
    private readonly listEl: HTMLElement,
    private readonly sheetEl: HTMLElement,
    backButton: HTMLButtonElement,
    private readonly stage: StageDef,
    private readonly tabButtons: Readonly<Record<BestiaryTab, HTMLButtonElement>>,
  ) {
    this.pages = {
      weapons: new BestiaryWeapons(listEl, sheetEl),
      passives: new BestiaryPassives(listEl, sheetEl),
    };
    for (const tab of Object.keys(tabButtons) as BestiaryTab[]) {
      tabButtons[tab].addEventListener('click', () => this.showTab(tab));
    }
    backButton.addEventListener('click', () => (this.backClicked = true));
  }

  show(profile: Readonly<Profile>, revealAll = false): void {
    this.backClicked = false;
    this.enemyKills = profile.enemyKills;
    this.revealAll = revealAll;
    this.profile = profile;
    this.showTab(this.tab);
    this.el.hidden = false;
  }

  /** Change d'onglet : purement visuel, fait ici sans passer par la scène. */
  private showTab(tab: BestiaryTab): void {
    if (!this.profile) return;
    this.tab = tab;
    for (const key of Object.keys(this.tabButtons) as BestiaryTab[]) {
      this.tabButtons[key].classList.toggle('is-active', key === tab);
    }
    if (tab !== 'enemies') {
      // Plus aucun sprite d'ennemi à animer
      this.thumbPortraits = [];
      this.portrait = null;
      this.countEl.textContent = this.pages[tab].countText(this.profile, this.revealAll);
      this.pages[tab].show(this.profile, this.revealAll);
      return;
    }
    const found = BESTIARY.filter((e) => this.knows(e)).length;
    this.countEl.textContent = `${found} / ${BESTIARY.length} découverts`;
    this.buildList();
    this.select(this.selected);
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Vrai si Retour a été cliqué depuis la dernière lecture. */
  takeBack(): boolean {
    const clicked = this.backClicked;
    this.backClicked = false;
    return clicked;
  }

  /** Fiche suivante (1) ou précédente (-1), sans boucler (flèches gauche / droite). */
  move(step: number): void {
    if (this.tab !== 'enemies') return this.pages[this.tab].move(step);
    this.select(Math.min(BESTIARY.length - 1, Math.max(0, this.selected + step)));
  }

  /** Anime les sprites de l'écran ; `time` en s. Rien tant que l'atlas n'est pas chargé. */
  draw(sprites: SpriteAtlas, time: number): void {
    for (const p of this.thumbPortraits) drawPortrait(sprites, p, time);
    if (this.portrait) drawPortrait(sprites, this.portrait, time);
  }

  private knows(entry: BestiaryEntry): boolean {
    return this.revealAll || isDiscovered(this.enemyKills, entry.type);
  }

  private buildList(): void {
    this.listEl.replaceChildren();
    this.thumbs.length = 0;
    this.thumbPortraits = [];
    for (const group of Object.keys(BESTIARY_GROUPS) as BestiaryGroup[]) {
      const row = element('div', 'bestiary-row');
      BESTIARY.forEach((entry, index) => {
        if (entry.group !== group) return;
        const known = this.knows(entry);
        const portrait = makePortrait(entry.type.id, THUMB_SIZE, known);
        const button = element('button', 'bestiary-slot bestiary-thumb', portrait.canvas);
        button.type = 'button';
        button.setAttribute('aria-label', known ? entry.name : 'Ennemi inconnu');
        button.addEventListener('click', () => this.select(index));
        this.thumbs[index] = button;
        this.thumbPortraits.push(portrait);
        row.append(button);
      });
      this.listEl.append(element('p', 'bestiary-group', BESTIARY_GROUPS[group]), row);
    }
  }

  private select(index: number): void {
    const entry = BESTIARY[index];
    if (!entry) return;
    this.selected = index;
    this.thumbs.forEach((b, k) => b.classList.toggle('is-active', k === index));
    const known = this.knows(entry);
    this.portrait = makePortrait(entry.type.id, PORTRAIT_SIZE, known);
    const arrival = arrivalOf(this.stage, entry.type);
    const side = element(
      'div',
      'bestiary-side',
      element('p', known ? 'bestiary-name' : 'bestiary-name is-hidden', known ? entry.name : '???'),
    );
    if (arrival !== null) {
      side.append(
        element(
          'p',
          'bestiary-text',
          arrival === 0 ? 'Dès le début' : `Arrive à ${formatTime(arrival)}`,
        ),
      );
    }
    const text = element(
      'p',
      'bestiary-text bestiary-wide',
      known ? entry.text : 'Tue-le dans une partie terminée pour révéler sa fiche.',
    );
    if (known) {
      side.append(
        element('p', 'bestiary-text', killsText(this.enemyKills[entry.type.id] ?? 0)),
        element(
          'div',
          'bestiary-traits',
          ...traitsOf(entry.type).map((t) => element('span', 'bestiary-trait', t)),
        ),
      );
    }
    this.sheetEl.replaceChildren(
      element('div', 'bestiary-slot bestiary-portrait', this.portrait.canvas),
      side,
      text,
      ...(known ? [this.statsTable(entry)] : []),
    );
  }

  private statsTable(entry: BestiaryEntry): HTMLTableElement {
    const { type } = entry;
    const lines = statsOf(this.stage, type);
    const table = element('table', 'bestiary-stats bestiary-wide');
    const row = (label: string, cells: (string | Node)[], className = ''): void => {
      table.append(
        element(
          'tr',
          className,
          element('td', '', label),
          ...cells.map((c) => element('td', '', c)),
        ),
      );
    };
    if (lines.length > 1) {
      row(
        '',
        lines.map((l) => element('span', 'bestiary-when', `à ${formatTime(l.time ?? 0)}`)),
      );
    }
    // Les PV des ennemis ordinaires et des élites montent avec les vagues ; ceux des boss sont fixes
    const hpNote = type.boss ? '' : ' × la vague';
    row(
      'PV',
      lines.map((l) => formatNumber(l.hp) + hpNote),
    );
    row(
      'Vitesse',
      lines.map((l) => formatNumber(l.speed)),
    );
    row(
      'Résistances',
      lines.map((l) => resistances(l.resistances)),
    );
    if (type.xp > 0) row('XP', [formatNumber(type.xp, 1)]);
    if (type.contactDamage > 0) row('Contact', [contactText(type)], 'is-attack');
    for (const a of entry.attacks ?? []) row(a.name, [a.damage], 'is-attack');
    if (entry.child) {
      const c = entry.child;
      row(entry.childLabel ?? 'Petits', [
        `${c.hp} PV · vitesse ${c.speed} · contact ${c.contactDamage}`,
      ]);
    }
    return table;
  }
}

/** 0 : révélé par une sauvegarde d'avant la 0.5, qui ne comptait pas les kills par ennemi. */
export function killsText(kills: number): string {
  if (kills === 0) return 'Déjà croisé';
  return kills === 1 ? '1 tué' : `${formatNumber(kills)} tués`;
}

function resistances(values: Resistances): HTMLElement {
  return element(
    'span',
    'bestiary-resist',
    ...RESIST_TYPES.flatMap((t) => [
      iconElement(RESIST_ICONS[t], t === 'physical' ? 'P' : 'M'),
      element('span', '', String(values[t] ?? 0)),
    ]),
  );
}

function makePortrait(typeId: string, size: number, known: boolean): Portrait {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return { canvas, typeId, known };
}

function drawPortrait(sprites: SpriteAtlas, p: Portrait, time: number): void {
  const ctx = p.canvas.getContext('2d');
  const def = enemySprite(p.typeId);
  if (!ctx || !def) return;
  const size = p.canvas.width;
  // Sprite fait maison absent : celui du pack, comme en jeu
  const look = sprites.animation(def.idle).length > 0 ? def : (def.fallback ?? def);
  const anim = sprites.animation(look.idle);
  // Une silhouette ne bouge pas : on ne connaît pas encore cet ennemi
  const frame = frameAt(anim, p.known ? time : 0, look.frameTime);
  ctx.clearRect(0, 0, size, size);
  if (!frame) return;
  const box = sprites.visibleBox(look.idle);
  // Échelle entière : pixels nets, quelle que soit la case
  const scale = Math.max(1, Math.floor(size / Math.max(box.w, box.h)));
  ctx.imageSmoothingEnabled = false;
  sprites.draw(
    ctx,
    frame,
    size / 2 + box.offsetX * scale,
    size / 2 + box.offsetBottom * scale,
    scale,
    false,
    p.known ? def.tint : HIDDEN_TINT,
  );
}
