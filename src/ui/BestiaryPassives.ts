import { ENCHANTMENTS, ENCHANT_BY_PASSIVE } from '../data/enchantments';
import { PASSIVE_NOTES, enchantNoteKey } from '../data/passiveNotes';
import type { Profile } from '../data/profile';
import { enchantIconId } from '../data/sprites';
import type { PassiveDef } from '../data/upgrades';
import {
  PASSIVE_GROUPS,
  enchantDiscoveries,
  enchantRecord,
  passiveTable,
} from '../systems/passiveSheet';
import { highlighted, levelTable, recordText } from './bestiaryParts';
import { element } from './dom';
import { iconElement } from './icons';

/** Passifs dans l'ordre de la grille : celui des flèches */
const ORDER = PASSIVE_GROUPS.flatMap((g) => g.passives);

/**
 * Onglet Passifs du Bestiaire. Les passifs sont toujours visibles (leurs cartes les montrent dès
 * les premiers level up) ; un enchantement est révélé une fois porté dans une partie terminée.
 */
export class BestiaryPassives {
  private selected = 0;
  private profile: Readonly<Profile> | null = null;
  private revealAll = false;
  private readonly thumbs: HTMLButtonElement[] = [];

  constructor(
    private readonly listEl: HTMLElement,
    private readonly sheetEl: HTMLElement,
  ) {}

  countText(profile: Readonly<Profile>, revealAll: boolean): string {
    const total = ENCHANTMENTS.length;
    return `${revealAll ? total : enchantDiscoveries(profile)} / ${total} enchantements découverts`;
  }

  show(profile: Readonly<Profile>, revealAll: boolean): void {
    this.profile = profile;
    this.revealAll = revealAll;
    this.buildList();
    this.select(this.selected);
  }

  move(step: number): void {
    this.select(Math.min(ORDER.length - 1, Math.max(0, this.selected + step)));
  }

  private buildList(): void {
    this.listEl.replaceChildren();
    this.thumbs.length = 0;
    for (const group of PASSIVE_GROUPS) {
      const row = element('div', 'bestiary-row');
      for (const passive of group.passives) {
        const index = this.thumbs.length;
        const button = element(
          'button',
          'bestiary-slot bestiary-thumb',
          iconElement(passive.id, passive.short),
        );
        button.type = 'button';
        button.setAttribute('aria-label', passive.name);
        button.addEventListener('click', () => this.select(index));
        this.thumbs.push(button);
        row.append(button);
      }
      this.listEl.append(element('p', 'bestiary-group', group.name), row);
    }
  }

  private select(index: number): void {
    const passive = ORDER[index];
    if (!passive) return;
    this.selected = index;
    this.thumbs.forEach((b, k) => b.classList.toggle('is-active', k === index));
    const perLevel = highlighted(passive.description);
    perLevel.append(' par niveau');
    this.sheetEl.replaceChildren(
      element(
        'div',
        'bestiary-weapon',
        element(
          'div',
          'bestiary-weapon-head',
          element('p', 'bestiary-name', passive.name),
          element('p', 'bestiary-text', passive.scope),
        ),
        perLevel,
        element('p', 'bestiary-text bestiary-note', PASSIVE_NOTES[passive.id] ?? ''),
        levelTable(passiveTable(passive)),
        ...this.enchantment(passive),
      ),
    );
  }

  private enchantment(passive: PassiveDef): HTMLElement[] {
    const enchant = ENCHANT_BY_PASSIVE.get(passive.id);
    if (!enchant || !this.profile) return [];
    const record = enchantRecord(this.profile, enchant.id);
    const known = this.revealAll || record.runs > 0;
    const slot = element(
      'div',
      known ? 'bestiary-slot bestiary-thumb' : 'bestiary-slot bestiary-thumb is-hidden',
      iconElement(enchantIconId(enchant.id), known ? '◆' : '?'),
    );
    const body = element(
      'div',
      'bestiary-enchant-body',
      element(
        'div',
        'bestiary-variant-head',
        element('span', 'bestiary-variant-name', known ? enchant.name : '???'),
        element('span', 'bestiary-variant-kind', `Enchantement · niveau ${passive.maxLevel}`),
      ),
    );
    if (known) {
      body.append(
        highlighted(enchant.description),
        element(
          'p',
          'bestiary-text bestiary-note',
          PASSIVE_NOTES[enchantNoteKey(enchant.id)] ?? '',
        ),
      );
      const text = recordText(record);
      if (text) body.append(element('p', 'bestiary-text bestiary-note', text));
    } else {
      body.append(
        element(
          'p',
          'bestiary-text',
          `Monte ${passive.name} au niveau ${passive.maxLevel}, puis enchante une arme pour le révéler.`,
        ),
      );
    }
    return [element('div', 'bestiary-variant is-enchant', slot, body)];
  }
}
