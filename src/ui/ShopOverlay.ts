import type { Profile } from '../data/profile';
import { SHOP_ITEMS, nextPrice, shopRank } from '../data/shop';
import { STARTER_WEAPON_IDS, weaponPrice } from '../data/unlocks';
import { COMMON_WEAPONS, type WeaponFamily } from '../data/weapons';
import { formatNumber } from './formatNumber';
import { iconElement } from './icons';

/** Ce que le joueur peut demander depuis la boutique. */
export type ShopAction =
  | { readonly kind: 'buy'; readonly id: string }
  | { readonly kind: 'buyWeapon'; readonly id: string }
  | { readonly kind: 'back' };

/** Onglets de la boutique : bonus permanents, ou armes à débloquer (0.5) */
export type ShopTab = 'bonus' | 'weapons';

const FAMILY_NAMES: Readonly<Record<WeaponFamily, string>> = {
  projectile: 'Projectiles',
  zone: 'Zones',
  melee: 'Mêlée',
  orbit: 'Orbites',
  chain: 'Chaînes',
};

/**
 * Boutique : une case par bonus, sur 2 colonnes (icône, nom, effet, crans des rangs achetés, prix
 * du rang suivant). L'icône est celle du passif correspondant (pack Raven, copiée sous l'id du bonus).
 * Comme les autres menus, le clic est seulement mémorisé ; la scène achète et sauvegarde.
 */
export class ShopOverlay {
  private action: ShopAction | null = null;
  private tab: ShopTab = 'bonus';
  /** Profil affiché : relu au changement d'onglet (l'onglet ne touche à rien d'autre) */
  private profile: Readonly<Profile> | null = null;
  private readonly tabButtons: Record<ShopTab, HTMLButtonElement>;
  private readonly weaponsEl: HTMLDivElement;
  private readonly hintEl: HTMLElement | null;

  constructor(
    private readonly el: HTMLElement,
    private readonly goldEl: HTMLElement,
    private readonly listEl: HTMLElement,
    backButton: HTMLButtonElement,
  ) {
    backButton.addEventListener('click', () => (this.action = { kind: 'back' }));
    // Onglets (sous l'or) et grille des armes (à la place de la liste des bonus)
    const tabs = document.createElement('div');
    tabs.className = 'profile-tabs shop-tabs';
    const tabButton = (tab: ShopTab, label: string): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'menu-button profile-tab';
      button.textContent = label;
      button.addEventListener('click', () => this.showTab(tab));
      tabs.append(button);
      return button;
    };
    this.tabButtons = {
      bonus: tabButton('bonus', 'Bonus'),
      weapons: tabButton('weapons', 'Armes'),
    };
    listEl.before(tabs);
    this.weaponsEl = document.createElement('div');
    this.weaponsEl.className = 'shop-weapons';
    listEl.after(this.weaponsEl);
    this.hintEl = el.querySelector('.overlay-hint');
  }

  show(profile: Readonly<Profile>): void {
    this.action = null;
    this.tab = 'bonus';
    this.refresh(profile);
    this.el.hidden = false;
  }

  /** Change d'onglet : purement visuel (aucun achat), fait ici sans passer par la scène. */
  showTab(tab: ShopTab): void {
    this.tab = tab;
    if (this.profile) this.refresh(this.profile);
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Reconstruit la liste (seulement à l'ouverture ou après un achat : hors partie). */
  refresh(profile: Readonly<Profile>): void {
    this.profile = profile;
    this.goldEl.textContent = `${formatNumber(profile.gold)} or`;
    for (const [tab, button] of Object.entries(this.tabButtons) as [ShopTab, HTMLButtonElement][]) {
      button.classList.toggle('is-active', tab === this.tab);
    }
    this.listEl.hidden = this.tab !== 'bonus';
    this.weaponsEl.hidden = this.tab !== 'weapons';
    if (this.hintEl) {
      this.hintEl.textContent =
        this.tab === 'bonus'
          ? 'Bonus permanents, à chaque rang acheté'
          : 'Une arme débloquée peut sortir au level up';
    }
    this.refreshWeapons(profile);
    this.listEl.replaceChildren(
      ...SHOP_ITEMS.map((item) => {
        const rank = shopRank(profile, item.id);
        const price = nextPrice(item, rank);
        const row = document.createElement('div');
        row.className = price === null ? 'shop-row is-max' : 'shop-row';

        const icon = document.createElement('div');
        icon.className = 'slot shop-icon';
        icon.append(iconElement(item.id, item.name.slice(0, 2)));

        const body = document.createElement('div');
        body.className = 'shop-body';
        const name = document.createElement('span');
        name.className = 'shop-name';
        name.textContent = item.name;
        const effect = document.createElement('span');
        effect.className = 'shop-effect';
        effect.textContent = item.description;
        // Crans : un par rang, pleins pour ceux achetés.
        const pips = document.createElement('span');
        pips.className = 'choice-pips shop-pips';
        for (let i = 0; i < item.prices.length; i++) {
          const pip = document.createElement('span');
          pip.className = i < rank ? 'pip pip-on' : 'pip';
          pips.append(pip);
        }
        const line = document.createElement('span');
        line.className = 'shop-line';
        line.append(effect, pips);
        body.append(name, line);

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-button shop-buy';
        if (price === null) {
          button.textContent = 'MAX';
          button.disabled = true;
        } else {
          button.textContent = `${formatNumber(price)} or`;
          button.disabled = profile.gold < price;
          button.addEventListener('click', () => (this.action = { kind: 'buy', id: item.id }));
        }
        row.append(icon, body, button);
        return row;
      }),
    );
  }

  /** Grille des armes : type et famille, puis « Offerte », « Débloquée » ou son prix. */
  private refreshWeapons(profile: Readonly<Profile>): void {
    this.weaponsEl.replaceChildren(
      ...COMMON_WEAPONS.map((weapon) => {
        const price = weaponPrice(weapon.id, profile);
        const row = document.createElement('div');
        row.className = price === null ? 'shop-row shop-weapon is-owned' : 'shop-row shop-weapon';
        const icon = document.createElement('div');
        icon.className = 'slot shop-icon';
        icon.append(iconElement(weapon.id, weapon.short));
        const body = document.createElement('div');
        body.className = 'shop-body';
        const name = document.createElement('span');
        name.className = 'shop-name';
        name.textContent = weapon.name;
        const type = document.createElement('span');
        type.className = 'shop-effect';
        const typeName = weapon.damageType === 'physical' ? 'Physique' : 'Magique';
        type.textContent = `${typeName} · ${FAMILY_NAMES[weapon.family]}`;
        body.append(name, type);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-button shop-buy';
        if (price === null) {
          button.textContent = STARTER_WEAPON_IDS.includes(weapon.id) ? 'Offerte' : 'Achetée';
          button.disabled = true;
        } else {
          button.textContent = `${formatNumber(price)} or`;
          button.disabled = profile.gold < price;
          button.addEventListener(
            'click',
            () => (this.action = { kind: 'buyWeapon', id: weapon.id }),
          );
        }
        row.append(icon, body, button);
        return row;
      }),
    );
  }

  /** L'action cliquée depuis la dernière lecture, ou null. */
  takeAction(): ShopAction | null {
    const action = this.action;
    this.action = null;
    return action;
  }
}
