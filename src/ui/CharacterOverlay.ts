import { characterStats, type CharacterDef } from '../data/characters';
import { RESIST_ICONS, type DamageType } from '../data/combat';
import type { CharacterBonus } from '../data/player';
import type { Profile } from '../data/profile';
import { SKIN_NAMES, type Wardrobe } from '../data/skins';
import { characterLook } from '../data/sprites';
import { characterPrice, isWeaponUnlocked } from '../data/unlocks';
import type { WeaponFamily } from '../data/weapons';
import { formatNumber } from './formatNumber';
import { iconElement } from './icons';
import { setPortrait } from './portrait';

/** Réponse à la demande d'achat d'un perso */
export type BuyAnswer = 'buy' | 'cancel';

const FAMILY_NAMES: Readonly<Record<WeaponFamily, string>> = {
  projectile: 'Projectiles',
  zone: 'Zones',
  melee: 'Mêlée',
  orbit: 'Orbites',
  chain: 'Chaînes',
};
const TYPE_NAMES: Readonly<Record<DamageType, string>> = {
  physical: 'physique',
  magical: 'magique',
};

/** « 15 % » avec une espace insécable : jamais coupé en fin de ligne */
const pct = (x: number): string => `${Math.round(x * 100)}\u00a0%`;

/**
 * Les bonus d'un perso en stats courtes, comme les cartes de level up : [famille ou '', texte].
 * Ex. ['', 'Dégâts magiques +10 %'], ['Orbites : ', 'dégâts +10 %, rotation +15 %'].
 */
export function characterBonusLines(bonus: CharacterBonus | undefined): [string, string][] {
  if (!bonus) return [];
  const lines: [string, string][] = [];
  for (const [type, v] of Object.entries(bonus.typeDamage ?? {}) as [DamageType, number][]) {
    lines.push(['', `Dégâts ${TYPE_NAMES[type]}s +${pct(v)}`]);
  }
  for (const [type, v] of Object.entries(bonus.typePenetration ?? {}) as [DamageType, number][]) {
    lines.push(['', `Pénétration ${TYPE_NAMES[type]} +${v}`]);
  }
  const f = bonus.family;
  if (f) {
    const parts: string[] = [];
    if (f.damage) parts.push(`dégâts +${pct(f.damage)}`);
    // La « vitesse » des orbes est leur rotation ; la « taille » de l'Épée, sa portée
    if (f.speed) parts.push(`${f.family === 'orbit' ? 'rotation' : 'vitesse'} +${pct(f.speed)}`);
    if (f.size) parts.push(`${f.family === 'melee' ? 'portée' : 'taille'} +${pct(f.size)}`);
    if (f.cooldown) parts.push(`délai −${pct(f.cooldown)}`);
    if (f.knockback) parts.push(`recul +${pct(f.knockback)}`);
    if (f.jumps) parts.push(`+${f.jumps} saut${f.jumps > 1 ? 's' : ''}`);
    lines.push([`${FAMILY_NAMES[f.family]} : `, parts.join(', ')]);
  }
  return lines;
}

function span(className: string, text?: string): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/**
 * Écran de choix du perso : une carte par perso avec ses stats et ses bonus (variante C de la
 * planche tools/ui/character-card-preview.html). Un perso verrouillé montre aussi ses stats (on
 * sait ce qu'on achète) et son prix ; s'il est trop cher, sa carte n'est pas cliquable. Comme les
 * autres menus, les clics sont seulement mémorisés ; la scène les lit pendant son update.
 */
export class CharacterOverlay {
  private clicked: number | null = null;
  private skinClicked: string | null = null;
  private backClicked = false;
  private answer: BuyAnswer | null = null;
  private readonly goldEl: HTMLParagraphElement;
  private readonly confirmEl: HTMLDivElement;
  private readonly confirmText: HTMLParagraphElement;

  constructor(
    private readonly el: HTMLElement,
    private readonly cardsEl: HTMLElement,
    backButton: HTMLButtonElement,
  ) {
    backButton.addEventListener('click', () => (this.backClicked = true));
    // Or disponible, sous le titre
    this.goldEl = document.createElement('p');
    this.goldEl.className = 'overlay-info shop-gold';
    const title = el.querySelector('.overlay-title');
    if (title) title.after(this.goldEl);
    else el.prepend(this.goldEl);
    // Confirmation d'achat, par-dessus les cartes (cachée tant qu'on ne clique pas sur un prix)
    this.confirmEl = document.createElement('div');
    this.confirmEl.className = 'character-confirm';
    this.confirmEl.hidden = true;
    this.confirmText = document.createElement('p');
    this.confirmText.className = 'character-confirm-text';
    const buttons = document.createElement('div');
    buttons.className = 'menu-buttons';
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'menu-button';
    buy.textContent = 'Acheter';
    buy.addEventListener('click', () => (this.answer = 'buy'));
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'menu-button';
    cancel.textContent = 'Annuler';
    cancel.addEventListener('click', () => (this.answer = 'cancel'));
    buttons.append(buy, cancel);
    this.confirmEl.append(this.confirmText, buttons);
    el.append(this.confirmEl);
  }

  /** Créer des éléments ici est sans risque : seulement à l'ouverture de l'écran, hors partie. */
  show(
    characters: readonly CharacterDef[],
    profile: Readonly<Profile>,
    wardrobe: Pick<Wardrobe, 'isUnlocked' | 'isWorn'>,
    unlockAll = false,
  ): void {
    this.clicked = null;
    this.skinClicked = null;
    this.backClicked = false;
    this.closeConfirm();
    this.goldEl.textContent = `${formatNumber(profile.gold)} or`;
    this.cardsEl.replaceChildren(
      ...characters.map((character, index) => {
        const price = unlockAll ? null : characterPrice(character, profile);
        const card = document.createElement('button');
        card.type = 'button';
        card.className =
          price === null ? 'choice character-card' : 'choice character-card is-locked';
        card.disabled = price !== null && profile.gold < price;
        card.addEventListener('click', () => (this.clicked = index));
        // Portrait animé du perso (sprite de l'atlas, animation en CSS) : sa ligne dans l'atlas.
        const portrait = span('character-portrait');
        const look = characterLook(character.id, wardrobe.isWorn(character.id));
        if (look) setPortrait(portrait, look);
        const name = span('choice-title', price === null ? character.name : `🔒 ${character.name}`);
        const weapon = span('choice-level', `Arme : ${character.weapon.name}`);
        card.append(portrait, name, weapon, this.statsBlock(character));
        if (price !== null) {
          const withWeapon = !isWeaponUnlocked(character.weapon.id, profile);
          const foot = span('character-price', `${formatNumber(price)} or`);
          if (withWeapon) foot.textContent += ' · perso + arme';
          card.append(foot);
        }
        // La carte est un bouton : celui de l'apparence se pose dessous, pas dedans
        const slot = document.createElement('div');
        slot.className = 'character-slot';
        slot.append(card);
        if (price === null) slot.append(this.skinButton(character, wardrobe));
        return slot;
      }),
    );
    this.el.hidden = false;
  }

  /** Passe de l'apparence normale à la spéciale ; grisé tant qu'on n'a pas gagné avec ce perso */
  private skinButton(
    character: CharacterDef,
    wardrobe: Pick<Wardrobe, 'isUnlocked' | 'isWorn'>,
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'character-skin';
    button.disabled = !wardrobe.isUnlocked(character.id);
    if (button.disabled) button.textContent = '🔒 Apparence : 1 victoire';
    else {
      const worn = wardrobe.isWorn(character.id);
      button.classList.toggle('is-worn', worn);
      button.textContent = `Apparence : ${worn ? SKIN_NAMES[character.id] : 'normale'}`;
    }
    button.addEventListener('click', () => (this.skinClicked = character.id));
    return button;
  }

  /** Stats à gauche (PV, vitesse, résistances), bonus à droite */
  private statsBlock(character: CharacterDef): HTMLElement {
    const s = characterStats(character);
    const split = span('character-split');
    const left = span('character-stats');
    const stat = (icon: string, fallback: string, value: number): HTMLElement => {
      const line = span('character-stat');
      line.append(iconElement(icon, fallback), String(value));
      line.title = fallback;
      return line;
    };
    left.append(
      stat('vitality', 'PV', s.maxHp),
      stat('swiftness', 'Vitesse', s.speed),
      stat(RESIST_ICONS.physical, 'Armure physique', s.physicalResist),
      stat(RESIST_ICONS.magical, 'Résistance magique', s.magicalResist),
    );
    const right = span('character-bonuses');
    for (const [family, text] of characterBonusLines(s.bonus)) {
      const line = span('character-bonus');
      if (family) line.append(span('character-bonus-family', family));
      line.append(text);
      right.append(line);
    }
    split.append(left, right);
    return split;
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Demande de confirmer l'achat d'un perso (son arme comprise si elle est verrouillée). */
  askBuy(character: CharacterDef, price: number, withWeapon: boolean): void {
    this.answer = null;
    const what = withWeapon ? `${character.name} et ${character.weapon.name}` : character.name;
    this.confirmText.textContent = `Débloquer ${what} pour ${formatNumber(price)} or\u00a0?`;
    this.confirmEl.hidden = false;
  }

  closeConfirm(): void {
    this.answer = null;
    this.confirmEl.hidden = true;
  }

  /** Réponse cliquée à la demande d'achat depuis la dernière lecture, ou null. */
  takeAnswer(): BuyAnswer | null {
    const answer = this.answer;
    this.answer = null;
    return answer;
  }

  /** Index de la carte cliquée depuis la dernière lecture, ou null. */
  takeChoice(): number | null {
    const index = this.clicked;
    this.clicked = null;
    return index;
  }

  /** Perso dont on a cliqué l'apparence depuis la dernière lecture, ou null. */
  takeSkin(): string | null {
    const id = this.skinClicked;
    this.skinClicked = null;
    return id;
  }

  /** Vrai une seule fois après un clic sur Retour. */
  takeBack(): boolean {
    const back = this.backClicked;
    this.backClicked = false;
    return back;
  }
}
