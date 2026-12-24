import { SUPER_CARD_ARRIVAL } from '../data/feel';
import type { StatChange } from '../systems/choiceDetails';
import { capitalize, splitStats, TONE_CLASS } from './highlightStats';
import { iconElement } from './icons';
import { rareCardBackground } from './rareCardArt';

/** Ce qu'il faut pour afficher un choix (le reste de l'upgrade ne concerne pas l'UI). */
export interface ChoiceView {
  readonly title: string;
  readonly description: string;
  readonly levelText: string;
  /** Sorte d'upgrade : donne le cadre et l'étiquette de la carte (absente : carte neutre) */
  readonly kind?: string;
  /** Icône (id de l'arme, de la mutation ou du passif) ; absente : pas d'icône */
  readonly iconId?: string;
  /** Mutation : nom de l'arme qui mute (affiché sous le nom de la mutation) */
  readonly weaponName?: string;
  /**
   * Mutation : sa couleur (nom et contour de l'icône). Les 2 mutations d'une arme ont le même
   * cadre doré : sans couleur propre, un testeur ne voyait pas la différence entre les deux.
   */
  readonly accent?: string;
  /** Niveau actuel (0 : pas encore possédé) et max : les crans sous le nom */
  readonly level?: number;
  readonly maxLevel?: number;
  /** Ce qui change, avant → après */
  readonly changes?: readonly StatChange[];
  /** Bas de la carte : ce que l'upgrade touche, ou l'emplacement qu'il prend */
  readonly scope?: string;
  /** Arme rare : `light` ou `dark`, qui donne le cadre et le fond animé de sa carte */
  readonly rareType?: string;
  /** Pourquoi la carte apparaît (soin, or : tout est au maximum) */
  readonly reason?: string;
}

/** Étiquette et style de carte selon la sorte d'upgrade (voir UpgradeChoice). */
const CARD_STYLES: Readonly<Record<string, { readonly tag: string; readonly css: string }>> = {
  newWeapon: { tag: 'Nouvelle arme', css: 'choice-weapon' },
  // Arme de départ au choix (menu, 0.5) ; celle de prédilection du perso a son badge doré
  startWeapon: { tag: 'Arme', css: 'choice-weapon' },
  startFavorite: { tag: 'Prédilection', css: 'choice-weapon choice-favorite' },
  weaponLevel: { tag: 'Arme', css: 'choice-weapon' },
  passive: { tag: 'Passif', css: 'choice-passive' },
  mutation: { tag: 'Mutation', css: 'choice-mutation' },
  // Niveaux 7 et 8 d'une arme mutée : le cadre de sa mutation
  mutationLevel: { tag: 'Mutation', css: 'choice-mutation' },
  // Enchantement (passif au niveau max), puis le choix de l'arme qui le reçoit
  enchant: { tag: 'Enchantement', css: 'choice-enchant' },
  enchantWeapon: { tag: 'Enchanter', css: 'choice-enchant' },
  // Arme rare d'un boss, puis l'arme qu'elle remplace (build plein)
  rareWeapon: { tag: 'Arme rare', css: 'choice-rare' },
  replaceWeapon: { tag: 'Remplacer', css: 'choice-weapon' },
  // Éveil d'une super mutation : son propre cadre, or et bleu nuit
  awakening: { tag: 'Éveil', css: 'choice-awakening' },
  heal: { tag: 'Soin', css: 'choice-heal' },
  gold: { tag: 'Or', css: 'choice-gold' },
  // Récompense du donjon du duel : la mise en page des mutations, avec son propre cadre et fond
  // (choice-super, variante D2 de tools/ui/super-card-preview.html)
  superMutation: { tag: 'Super mutation', css: 'choice-mutation choice-super' },
};

/**
 * Écran de level up : 3 cartes cliquables. L'UI ne modifie jamais le jeu elle-même :
 * un clic est seulement mémorisé, et la scène le lit pendant son update (`takeClick`).
 * Toute la logique reste ainsi dans la game loop.
 */
export class LevelUpOverlay {
  private clicked: number | null = null;
  private rerollClicked = false;
  private banishClicked = false;
  /** Titre des cartes, remis quand on annule le bannissement */
  private title = '';
  /** Sous-titre sous le titre (récompense du duel), créé ici : absent du HTML de départ */
  private readonly subtitleEl: HTMLElement;

  constructor(
    private readonly el: HTMLElement,
    private readonly titleEl: HTMLElement,
    private readonly choicesEl: HTMLElement,
    private readonly rerollButton: HTMLButtonElement,
    /** Absent : écran sans bannissement (choix de l'arme de départ) */
    private readonly banishButton?: HTMLButtonElement,
  ) {
    banishButton?.addEventListener('click', () => (this.banishClicked = true));
    rerollButton.addEventListener('click', () => (this.rerollClicked = true));
    // (`el` est ici l'élément de l'écran, pas la fonction el() plus bas)
    this.subtitleEl = document.createElement('p');
    this.subtitleEl.className = 'overlay-subtitle';
    this.subtitleEl.hidden = true;
    titleEl.after(this.subtitleEl);
  }

  /** `title` remplace "NIVEAU N" (duel, enchantement), `subtitle` s'affiche dessous. */
  show(level: number, choices: readonly ChoiceView[], title?: string, subtitle?: string): void {
    this.clicked = null;
    this.rerollClicked = false;
    this.banishClicked = false;
    this.title = title ?? `NIVEAU ${level}`;
    this.titleEl.textContent = this.title;
    this.el.classList.remove('is-banishing');
    if (this.banishButton) this.banishButton.hidden = true; // remontré par setBanishes
    this.subtitleEl.textContent = subtitle ?? '';
    this.subtitleEl.hidden = subtitle === undefined;
    // Mise en scène du duel (titre qui tombe, lueur rouge) : seulement pour les super mutations,
    // pas pour l'écran de choix de l'arme d'un enchantement (qui a aussi son titre)
    const duel = choices.some(isSuperCard);
    this.el.classList.toggle('overlay-mutation', duel);
    if (duel) {
      // Le titre tombe juste avant la première carte (mêmes durées que les cartes, lues par le CSS)
      const { start, duration, titleLead } = SUPER_CARD_ARRIVAL;
      this.el.style.setProperty('--title-delay', `${start - titleLead}s`);
      this.el.style.setProperty('--arrive-duration', `${duration}s`);
    }
    // Créer des éléments ici est sans risque : ça n'arrive qu'au level up, pas à chaque frame.
    this.choicesEl.replaceChildren(
      ...choices.map((choice, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        const style = choice.kind ? CARD_STYLES[choice.kind] : undefined;
        button.className = style ? `choice ${style.css}` : 'choice';
        // Les cartes arrivent une par une (décalage lu par le CSS).
        button.style.setProperty('--card-index', String(index));
        if (choice.accent) button.style.setProperty('--accent', choice.accent);
        if (isSuperCard(choice)) {
          // Durées lues par le CSS : mêmes chiffres que le blocage du choix dans GameScene
          const { start, stagger, duration } = SUPER_CARD_ARRIVAL;
          button.classList.add('arrive-drop');
          button.style.setProperty('--arrive-delay', `${start + index * stagger}s`);
          button.style.setProperty('--arrive-duration', `${duration}s`);
        }

        if (choice.rareType === 'light' || choice.rareType === 'dark') {
          button.classList.add(`is-${choice.rareType}`);
          button.append(rareCardBackground(choice.rareType));
        }

        // Haut : badge de la sorte. Les touches 1-2-3 marchent toujours, mais ne sont plus écrites
        // (2026-11-27 : aucun raccourci clavier affiché à l'écran).
        const top = el('span', 'choice-top');
        if (style) top.append(el('span', 'choice-badge', style.tag));

        // Icône dans sa case, nom, puis crans de niveau ou tampon de mutation.
        const head = el('span', 'choice-head');
        const iconBox = el('span', 'choice-icon');
        if (choice.iconId) iconBox.append(iconElement(choice.iconId, ''));
        const names = el('span', 'choice-names');
        const isMutation = choice.kind === 'mutation';
        // Super mutation : même mise en page qu'une mutation (nom, arme dessous, tampon)
        const isSuper = choice.kind === 'superMutation';
        const title = isMutation ? choice.title.replace(/^★\s*/, '') : choice.title;
        names.append(el('span', `choice-title${titleSize(title)}`, title));
        if (choice.weaponName) {
          names.append(el('span', 'choice-weapon-name', `de ${choice.weaponName}`));
        }
        if (choice.level !== undefined && choice.maxLevel !== undefined) {
          names.append(
            pips(choice.level, choice.maxLevel),
            el('span', 'choice-level', levelText(choice)),
          );
        } else if (!isMutation && !isSuper && choice.levelText) {
          names.append(el('span', 'choice-level', choice.levelText));
        }
        head.append(iconBox, names);
        button.append(top, head);
        if (isMutation) button.append(el('span', 'choice-stamp', '★ Niv 6 · définitif'));
        if (isSuper) button.append(el('span', 'choice-stamp', '★★ Duel gagné'));
        if (choice.kind === 'awakening')
          button.append(el('span', 'choice-stamp', '★★★ Forme ultime'));
        if (choice.reason) button.append(el('span', 'choice-reason', choice.reason));

        button.append(el('span', 'choice-sep'));
        // Effet : des stats seulement, une par ligne (« Rayon ×1,7 · dégâts ×0,6 »), chiffres mis en
        // avant (textContent par morceau, jamais d'innerHTML). Vide : nouvelle arme, ses stats
        // sont dans `changes`.
        if (choice.description) {
          const desc = el('span', 'choice-desc');
          for (const stat of choice.description.split(' · ').map(keepUnits)) {
            const line = el('span', 'choice-desc-line');
            line.append(...coloredStats(capitalize(stat)));
            desc.append(line);
          }
          button.append(desc);
        }
        for (const c of choice.changes ?? []) {
          const line = el('span', 'choice-change');
          // Sans « avant » (nouvelle arme) : la valeur seule
          const before = keepUnits(c.before);
          const label = capitalize(c.label);
          line.append(before ? `${label} : ${before} → ` : `${label} : `);
          // Un « avant → après » est toujours un gain ; sinon la couleur suit le signe (« +25 % »)
          const after = keepUnits(c.after);
          line.append(...(before ? [el('span', TONE_CLASS.up, after)] : coloredStats(after)));
          button.append(line);
        }
        if (choice.scope) {
          // Une ligne par morceau (« Orbite · tourne autour de toi · emplacement 3 / 4 »)
          const scope = el('span', 'choice-scope');
          for (const part of choice.scope.split(' · ')) {
            scope.append(el('span', 'choice-scope-part', part));
          }
          button.append(scope);
        }
        if (isSuperCard(choice)) {
          // Éclair et gerbe de braises au moment où elle se pose
          button.append(el('span', 'choice-flash'), el('span', 'choice-burst'));
        }
        button.addEventListener('click', () => (this.clicked = index));
        return button;
      }),
    );
    this.el.hidden = false;
  }

  /** Carte choisie (récompense du duel) : elle s'allume en or, les autres tombent. */
  markChosen(index: number): void {
    this.choicesEl.querySelectorAll('.choice').forEach((card, i) => {
      card.classList.add(i === index ? 'choice-chosen' : 'choice-dropped');
    });
  }

  /** Index de la carte cliquée depuis la dernière lecture, ou null. */
  takeClick(): number | null {
    const index = this.clicked;
    this.clicked = null;
    return index;
  }

  /** Bouton de relance : relances restantes, grisé quand on ne peut pas relancer. */
  setRerolls(left: number, enabled: boolean): void {
    this.rerollButton.hidden = false;
    this.rerollButton.textContent = `Relancer · ${left}`;
    this.rerollButton.disabled = !enabled;
  }

  /**
   * Bouton « Bannir » : ce qu'il reste, grisé quand on ne peut pas. `active` : le prochain clic sur
   * une carte la bannit (cartes en rouge, le bouton annule).
   */
  setBanishes(left: number, enabled: boolean, active: boolean): void {
    if (!this.banishButton) return;
    this.banishButton.hidden = false;
    this.banishButton.textContent = active ? 'Annuler' : `Bannir · ${left}`;
    this.banishButton.disabled = !enabled;
    this.titleEl.textContent = active ? 'BANNIR UNE CARTE' : this.title;
    this.el.classList.toggle('is-banishing', active);
  }

  /** Vrai si « Bannir » a été cliqué depuis la dernière lecture. */
  takeBanish(): boolean {
    const clicked = this.banishClicked;
    this.banishClicked = false;
    return clicked;
  }

  /** Arme rare : le bouton de relance devient « Refuser » (lu par `takeReroll`). */
  setRefuse(): void {
    this.rerollButton.hidden = false;
    this.rerollButton.textContent = 'Refuser';
    this.rerollButton.disabled = false;
  }

  /** Écran sans relance (récompense du duel) */
  hideReroll(): void {
    this.rerollButton.hidden = true;
  }

  /** Vrai si le bouton de relance a été cliqué depuis la dernière lecture. */
  takeReroll(): boolean {
    const clicked = this.rerollClicked;
    this.rerollClicked = false;
    return clicked;
  }

  hide(): void {
    this.el.hidden = true;
    this.clicked = null;
    this.rerollClicked = false;
  }
}

/** Petit élément avec sa classe et son texte (seulement au level up : pas dans la boucle). */
function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Crans de niveau : remplis jusqu'au niveau actuel, le suivant (celui qu'on prend) clignote. */
function pips(level: number, maxLevel: number): HTMLElement {
  const row = el('span', 'choice-pips');
  for (let i = 0; i < maxLevel; i++) {
    row.append(el('span', i < level ? 'pip pip-on' : i === level ? 'pip pip-next' : 'pip'));
  }
  return row;
}

/** « Nouveau » pour une arme ou un passif pas encore possédé, sinon « Niv 2 → 3 ». */
function levelText(choice: ChoiceView): string {
  const level = choice.level ?? 0;
  return level === 0 ? 'Nouveau' : `Niv ${level} → ${level + 1}`;
}

/**
 * Espace insécable entre un nombre et son unité (« 3 s », « 75 px », « 25 % ») : sur une carte
 * étroite, l'unité ne part jamais seule à la ligne.
 */
function keepUnits(text: string): string {
  return text.replace(/(\d) (?=s\b|px\b|%|PV\b)/g, '$1\u00a0');
}

/** Un mot trop long pour la carte (« Moissonneuse ») débordait du cadre : police plus petite. */
function titleSize(title: string): string {
  const longest = Math.max(...title.split(/[\s-]/).map((word) => word.length));
  if (longest > 12) return ' is-very-long';
  return longest > 10 ? ' is-long' : '';
}

/** Texte d'une stat, chiffres en couleur : vert (gain), rouge (perte), couleur de la carte sinon */
function coloredStats(text: string): (string | HTMLElement)[] {
  return splitStats(text).map((p) => (p.tone ? el('span', TONE_CLASS[p.tone], p.text) : p.text));
}

function isSuperCard(choice: ChoiceView): boolean {
  return choice.kind === 'superMutation';
}
