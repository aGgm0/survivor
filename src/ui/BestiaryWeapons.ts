import { DAMAGE_TYPES, DAMAGE_TYPE_NAMES, type DamageType } from '../data/combat';
import type { Profile } from '../data/profile';
import { RARE_WEAPON } from '../data/rareWeapons';
import { unlockedRules } from '../data/feats';
import { isWeaponUnlocked } from '../data/unlocks';
import { WEAPON_LIST, weaponFinalLevel, type WeaponDef } from '../data/weapons';
import {
  isAwakeningPlayed,
  isVariantPlayed,
  variantTable,
  variantsOf,
  weaponDiscoveries,
  type VariantKind,
  type WeaponVariant,
} from '../systems/weaponSheet';
import { highlighted, levelTable, recordText } from './bestiaryParts';
import { element } from './dom';
import { iconElement } from './icons';

const KIND_LABELS: Readonly<Record<VariantKind, string>> = {
  base: 'Arme',
  mutation: '★ Mutation · niveau 6',
  super: '★★ Super mutation · duel',
};

const GROUP_LABELS: Readonly<Record<DamageType, string>> = {
  physical: 'Physiques',
  magical: 'Magiques',
  light: 'Lumière',
  dark: 'Ténèbres',
};

/** Armes dans l'ordre de la grille (physiques puis magiques) : celui des flèches */
const ORDER = DAMAGE_TYPES.flatMap((t) => WEAPON_LIST.filter((w) => w.damageType === t));

/**
 * Onglet Armes du Bestiaire : grille des armes à gauche ; à droite la fiche de l'arme choisie,
 * avec une case par variante (arme, mutations, super mutations) et le détail de celle ouverte.
 */
export class BestiaryWeapons {
  private selected = 0;
  /** Variante ouverte dans la fiche (0 : l'arme de base) */
  private variant = 0;
  private profile: Readonly<Profile> | null = null;
  private revealAll = false;
  private readonly thumbs: HTMLButtonElement[] = [];

  constructor(
    private readonly listEl: HTMLElement,
    private readonly sheetEl: HTMLElement,
  ) {}

  /** Compteur affiché sous les onglets */
  countText(profile: Readonly<Profile>, revealAll: boolean): string {
    const { found, total } = weaponDiscoveries(profile);
    return `${revealAll ? total : found} / ${total} découvertes`;
  }

  show(profile: Readonly<Profile>, revealAll: boolean): void {
    this.profile = profile;
    this.revealAll = revealAll;
    this.buildList();
    this.select(this.selected, this.variant);
  }

  move(step: number): void {
    this.select(Math.min(ORDER.length - 1, Math.max(0, this.selected + step)));
  }

  private knows(def: WeaponDef, variant: WeaponVariant): boolean {
    if (this.revealAll) return true;
    return this.profile !== null && isVariantPlayed(this.profile, def, variant);
  }

  private buildList(): void {
    this.listEl.replaceChildren();
    this.thumbs.length = 0;
    for (const type of DAMAGE_TYPES) {
      const row = element('div', 'bestiary-row');
      ORDER.forEach((def, index) => {
        const [base] = variantsOf(def);
        if (def.damageType !== type || !base) return;
        const button = slotButton(base, this.knows(def, base));
        button.addEventListener('click', () => this.select(index));
        this.thumbs[index] = button;
        row.append(button);
      });
      this.listEl.append(element('p', 'bestiary-group', GROUP_LABELS[type]), row);
    }
  }

  private select(index: number, variantIndex = 0): void {
    const def = ORDER[index];
    if (!def) return;
    const variants = variantsOf(def);
    const base = variants[0];
    const variant = variants[variantIndex];
    if (!base || !variant) return;
    this.selected = index;
    this.variant = variantIndex;
    this.thumbs.forEach((b, k) => b.classList.toggle('is-active', k === index));

    const knowsBase = this.knows(def, base);
    const tabs = variants.map((v, k) => {
      const button = slotButton(v, this.knows(def, v));
      button.classList.add('is-small');
      button.classList.toggle('is-active', k === variantIndex);
      button.addEventListener('click', () => this.select(index, k));
      return button;
    });
    this.sheetEl.replaceChildren(
      element(
        'div',
        'bestiary-weapon',
        element(
          'div',
          'bestiary-weapon-head',
          element('p', nameClass(knowsBase), knowsBase ? def.name : '???'),
          element(
            'p',
            'bestiary-text',
            knowsBase ? `${DAMAGE_TYPE_NAMES[def.damageType]} · ${def.scope}` : this.hint(def),
          ),
        ),
        element('div', 'bestiary-variants', ...tabs),
        this.detail(def, variant),
      ),
    );
  }

  private hint(def: WeaponDef): string {
    if (def.rare)
      return `Arme rare : ${Math.round(RARE_WEAPON.bossChance * 100)} % de chances par boss tué.`;
    return this.profile && !isWeaponUnlocked(def.id, this.profile)
      ? 'Débloque-la à la Boutique, puis joue-la.'
      : 'Joue-la dans une partie terminée pour révéler sa fiche.';
  }

  private detail(def: WeaponDef, variant: WeaponVariant): HTMLElement {
    const box = element('div', `bestiary-variant is-${variant.kind}`);
    const kind = element('span', 'bestiary-variant-kind', KIND_LABELS[variant.kind]);
    if (!this.knows(def, variant)) {
      const hints: Readonly<Record<VariantKind, string>> = {
        base: this.hint(def),
        mutation: 'Prends cette mutation dans une partie terminée pour la révéler.',
        super: 'Gagne le duel du portail avec cette mutation pour la révéler.',
      };
      box.append(
        element(
          'div',
          'bestiary-variant-head',
          element('span', 'bestiary-variant-name', '???'),
          kind,
        ),
        element('p', 'bestiary-text', hints[variant.kind]),
      );
      return box;
    }
    box.append(
      element(
        'div',
        'bestiary-variant-head',
        element('span', 'bestiary-variant-name', variant.name),
        kind,
      ),
      highlighted(variant.description),
      element('p', 'bestiary-text bestiary-note', variant.note),
      this.statsRow(def, variant),
    );
    // Parties et kills de cette variante (ceux de toute l'arme sont dans le Profil)
    const record = recordText(this.profile?.weapons[def.id]?.variants[variant.key]);
    if (record) box.append(element('p', 'bestiary-text bestiary-note', record));
    return box;
  }

  /** Stats aux deux niveaux, et pour l'arme de base ce que donne chaque niveau. */
  private statsRow(def: WeaponDef, variant: WeaponVariant): HTMLElement {
    const row = element('div', 'bestiary-variant-stats', levelTable(variantTable(def, variant)));
    if (variant.kind === 'base') {
      row.append(
        element(
          'div',
          'bestiary-levels',
          ...def.levels.map((l, i) => {
            // Deux colonnes : une description longue revient à la ligne sous elle-même
            return element(
              'div',
              'bestiary-level',
              element('span', 'bestiary-when', `Niv ${i + 2}`),
              highlighted(l.description),
            );
          }),
        ),
      );
    }
    const awakening = this.awakening(def, variant);
    if (awakening) row.append(awakening);
    return row;
  }

  /** Éveil d'une super mutation, à droite de ses stats ; pas encore joué : comment l'obtenir. */
  private awakening(def: WeaponDef, variant: WeaponVariant): HTMLElement | null {
    const { awakening } = variant;
    if (!awakening || !this.profile) return null;
    const box = element(
      'div',
      'bestiary-awakening',
      element('span', 'bestiary-variant-kind', '★★★ Éveil'),
    );
    if (this.revealAll || isAwakeningPlayed(this.profile, def, variant)) {
      box.append(
        highlighted(awakening.description),
        element('p', 'bestiary-text bestiary-note', awakening.note),
      );
      const record = recordText(this.profile.weapons[def.id]?.variants[awakening.key]);
      if (record) box.append(element('p', 'bestiary-text bestiary-note', record));
    } else {
      // Pas le nom du boss : il reste une surprise (comme dans l'onglet Déblocages)
      const hint = unlockedRules(this.profile).has('awakening')
        ? `Monte-la au niveau ${weaponFinalLevel(def)}, enchante-la, puis prends sa carte Éveil.`
        : 'Quelque chose dort sous la crypte. Le vaincre débloque les Éveils.';
      box.append(element('p', 'bestiary-text', hint));
    }
    return box;
  }
}

function nameClass(known: boolean): string {
  return known ? 'bestiary-name' : 'bestiary-name is-hidden';
}

/** Case d'une arme ou d'une variante ; inconnue : la silhouette de son icône. */
function slotButton(variant: WeaponVariant, known: boolean): HTMLButtonElement {
  const button = element(
    'button',
    'bestiary-slot bestiary-thumb',
    iconElement(variant.iconId, known ? variant.name.slice(0, 2) : '?'),
  );
  button.type = 'button';
  if (!known) button.classList.add('is-hidden');
  button.setAttribute('aria-label', known ? variant.name : 'Inconnue');
  return button;
}
