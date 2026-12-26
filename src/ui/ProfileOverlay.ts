import { ENCHANTMENTS } from '../data/enchantments';
import { CHARACTERS } from '../data/characters';
import {
  NO_MUTATION,
  favoriteWeapon,
  superKey,
  type HistoryEntry,
  type Profile,
  type VariantStats,
} from '../data/profile';
import { characterLook, enchantIconId, weaponIconId } from '../data/sprites';
import { PASSIVES } from '../data/upgrades';
import { WEAPON_LIST, type WeaponDef } from '../data/weapons';
import { featRows } from './FeatsPanel';
import { formatNumber } from './formatNumber';
import { formatTime } from './formatTime';
import { enchantBadge, iconElement } from './icons';
import { setPortrait } from './portrait';

export type ProfileTab = 'stats' | 'history' | 'feats' | 'save';
/** Ordre des onglets (flèches gauche / droite) */
export const PROFILE_TABS: readonly ProfileTab[] = ['stats', 'history', 'feats', 'save'];
/** Clic dans la grille des armes : une arme (son détail), ou retour à toutes les armes */
export type WeaponClick = { readonly weapon: string } | { readonly weapon: null };

/**
 * Écran Profil, en 4 onglets : Statistiques (cumuls + une carte par arme jouée), Dernières
 * parties (historique), Déblocages (ui/FeatsPanel.ts) et Sauvegarde (export / import, ui/SavePanel.ts). Comme les autres menus, les clics sont seulement mémorisés
 * et la scène les lit pendant son update.
 */
export class ProfileOverlay {
  private backClicked = false;
  private tabClicked: ProfileTab | null = null;
  private weaponClicked: WeaponClick | null = null;
  /** Profil affiché (pour reconstruire la grille ou le détail d'une arme) */
  private profile: Readonly<Profile> | null = null;
  /** Arme dont le détail est ouvert, ou null : grille de toutes les armes */
  private openWeapon: string | null = null;
  private tab: ProfileTab = 'stats';

  constructor(
    private readonly el: HTMLElement,
    private readonly summaryEl: HTMLElement,
    private readonly weaponsEl: HTMLElement,
    private readonly historyEl: HTMLElement,
    private readonly statsPanel: HTMLElement,
    private readonly tabs: Readonly<Record<ProfileTab, HTMLButtonElement>>,
    backButton: HTMLButtonElement,
    private readonly saveEl: HTMLElement,
    private readonly featsEl: HTMLElement,
  ) {
    backButton.addEventListener('click', () => (this.backClicked = true));
    for (const tab of PROFILE_TABS)
      tabs[tab].addEventListener('click', () => (this.tabClicked = tab));
  }

  /** Créer des éléments ici est sans risque : seulement à l'ouverture de l'écran, hors partie. */
  show(profile: Readonly<Profile>, tab: ProfileTab = 'stats'): void {
    this.backClicked = false;
    this.tabClicked = null;
    this.weaponClicked = null;
    this.profile = profile;
    this.openWeapon = null;
    this.renderSummary(profile);
    this.renderWeapons(profile);
    this.renderHistory(profile.history);
    this.featsEl.replaceChildren(...featRows(profile));
    this.showTab(tab);
    this.el.hidden = false;
  }

  /** Affiche un onglet (clic ou flèches, lu par la scène). */
  showTab(tab: ProfileTab): void {
    this.tab = tab;
    this.statsPanel.hidden = tab !== 'stats';
    this.historyEl.hidden = tab !== 'history';
    this.featsEl.hidden = tab !== 'feats';
    this.saveEl.hidden = tab !== 'save';
    for (const t of PROFILE_TABS) this.tabs[t].classList.toggle('is-active', t === tab);
  }

  /** Onglet affiché */
  get currentTab(): ProfileTab {
    return this.tab;
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Vrai une seule fois après un clic sur Retour. */
  takeBack(): boolean {
    const clicked = this.backClicked;
    this.backClicked = false;
    return clicked;
  }

  /** Clic sur une carte d'arme ou sur « Toutes les armes » depuis le dernier appel, ou null. */
  takeWeaponClick(): WeaponClick | null {
    const click = this.weaponClicked;
    this.weaponClicked = null;
    return click;
  }

  /** Vrai quand le détail d'une arme est ouvert (Échap le referme avant de quitter l'écran). */
  get weaponOpen(): boolean {
    return this.openWeapon !== null;
  }

  /** Ouvre le détail d'une arme, ou revient à la grille (null). */
  showWeapon(id: string | null): void {
    if (!this.profile) return;
    this.openWeapon = id;
    const def = id ? WEAPON_LIST.find((w) => w.id === id) : undefined;
    if (def) this.renderWeaponDetail(def, this.profile);
    else this.renderWeapons(this.profile);
  }

  /** Onglet cliqué depuis le dernier appel, ou null. */
  takeTab(): ProfileTab | null {
    const tab = this.tabClicked;
    this.tabClicked = null;
    return tab;
  }

  /**
   * Cumuls en tuiles à gros chiffres, comme le bilan de l'écran de fin (variante G2 de
   * tools/ui/profile-weapon-preview.html), puis l'arme favorite en large avec son icône.
   */
  private renderSummary(profile: Readonly<Profile>): void {
    const winRate = profile.runs > 0 ? Math.round((profile.victories / profile.runs) * 100) : 0;
    const victories = `${formatNumber(profile.victories)} victoire${profile.victories > 1 ? 's' : ''}`;
    const tiles: HTMLElement[] = [
      summaryTile(formatNumber(profile.runs), 'Parties'),
      summaryTile(`${winRate} %`, victories),
      summaryTile(formatTime(profile.bestTime), 'Meilleur temps'),
      summaryTile(formatNumber(profile.bestLevel), 'Meilleur niveau'),
      summaryTile(formatNumber(profile.totalKills), 'Kills totaux'),
      summaryTile(formatHours(profile.totalTime), 'Temps total'),
    ];
    const favorite = WEAPON_LIST.find((w) => w.id === favoriteWeapon(profile));
    const fav = document.createElement('div');
    fav.className = 'profile-tile is-wide';
    const body = document.createElement('div');
    body.className = 'profile-tile-body';
    body.append(text('span', 'Arme favorite', 'profile-tile-label'));
    if (favorite) {
      const runs = profile.weapons[favorite.id]?.runs ?? 0;
      fav.append(iconElement(favorite.id, favorite.short));
      body.append(
        text('span', favorite.name, 'profile-tile-value'),
        text('span', `${formatNumber(runs)} partie${runs > 1 ? 's' : ''}`, 'profile-tile-label'),
      );
    } else body.append(text('span', '—', 'profile-tile-value'));
    fav.append(body);
    tiles.push(fav);
    this.summaryEl.replaceChildren(...tiles);
  }

  /** Une carte par arme jouée (icône, nom, cumuls), de la plus jouée à la moins jouée. */
  private renderWeapons(profile: Readonly<Profile>): void {
    const rows = WEAPON_LIST.map((def) => ({ def, stats: profile.weapons[def.id] }))
      .filter((r) => r.stats && r.stats.runs > 0)
      .sort((a, b) => (b.stats?.runs ?? 0) - (a.stats?.runs ?? 0));
    if (rows.length === 0) {
      this.weaponsEl.replaceChildren(
        text('p', 'Termine une partie pour remplir ton profil.', 'overlay-hint'),
      );
      return;
    }
    this.weaponsEl.replaceChildren(
      ...rows.map(({ def, stats }) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'profile-weapon';
        card.title = 'Voir le détail des mutations';
        card.addEventListener('click', () => (this.weaponClicked = { weapon: def.id }));
        card.style.borderLeftColor = def.color;
        const runs = stats?.runs ?? 0;
        const body = document.createElement('div');
        body.className = 'profile-weapon-body';
        body.append(
          text('span', def.name, 'profile-weapon-name'),
          text(
            'span',
            `${runs} partie${runs > 1 ? 's' : ''} · ${formatNumber(stats?.kills ?? 0)} kills`,
            'profile-weapon-detail',
          ),
          text(
            'span',
            `${formatNumber(Math.round(stats?.damage ?? 0))} dégâts`,
            'profile-weapon-detail',
          ),
        );
        card.append(iconElement(def.id, def.short), body);
        return card;
      }),
    );
  }

  /**
   * Détail d'une arme : un tableau en groupes, mêmes colonnes partout (variante B de
   * tools/ui/profile-weapon-preview.html). Mutations et super mutations s'additionnent jusqu'au
   * Total ; les enchantements regardent les mêmes kills autrement (pendant qu'elle les portait),
   * avec leur part des kills de l'arme à la place des dégâts par partie.
   */
  private renderWeaponDetail(def: WeaponDef, profile: Readonly<Profile>): void {
    const weapon = profile.weapons[def.id];
    const variants = weapon?.variants ?? {};
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'menu-button profile-detail-back';
    back.textContent = '← Toutes les armes';
    back.addEventListener('click', () => (this.weaponClicked = { weapon: null }));

    const head = document.createElement('div');
    head.className = 'profile-detail-head';
    head.append(
      iconElement(def.id, def.short),
      text('span', def.name, 'profile-weapon-name'),
      back,
    );

    // Sans mutation, puis les mutations, les super mutations et le Total, chacun bien à part
    const table = document.createElement('table');
    table.className = 'profile-table';
    table.append(headerRow('Dégâts / partie'));
    table.append(groupRow('Sans mutation', 'is-base'));
    table.append(variantRow(def.id, def.short, 'Sans mutation', 'is-base', variants[NO_MUTATION]));
    table.append(groupRow('Mutations', 'is-mutation'));
    for (const m of def.mutations ?? []) {
      table.append(variantRow(m.id, m.short, m.name, 'is-mutation', variants[m.id]));
    }
    table.append(groupRow('Super mutations', 'is-super'));
    for (const m of def.mutations ?? []) {
      const name = `★★ ${m.superMutation.name}`;
      table.append(
        variantRow(weaponIconId(m.id, true), m.short, name, 'is-super', variants[superKey(m.id)]),
      );
    }
    // Total de l'arme (toutes ses parties, même celles d'avant le détail)
    table.append(spacerRow());
    table.append(variantRow(def.id, def.short, 'Total', 'is-total', weapon));

    // Enchantements : les 10 en vignettes (variante D de la planche), part des kills de l'arme
    // pendant qu'elle les portait ; ceux jamais portés grisés, le détail au survol
    const enchants = weapon?.enchantments ?? {};
    const enchantTitle = document.createElement('div');
    enchantTitle.className = 'profile-enchant-title';
    enchantTitle.append(
      text('span', 'ENCHANTEMENTS', 'profile-enchant-heading'),
      text('span', '% des kills de l’arme pendant qu’elle les portait', 'profile-weapon-detail'),
    );
    const chips = document.createElement('div');
    chips.className = 'profile-enchant-grid';
    for (const e of ENCHANTMENTS) {
      const stats = enchants[e.id];
      const passive = PASSIVES.find((p) => p.id === e.passiveId);
      const worn = stats !== undefined && stats.runs > 0;
      const chip = document.createElement('div');
      chip.className = worn ? 'profile-enchant-chip' : 'profile-enchant-chip is-empty';
      const from = `${e.name} (de ${passive?.name ?? ''})`;
      chip.title = worn
        ? `${from} · ${formatNumber(stats.runs)} partie${stats.runs > 1 ? 's' : ''} · ${formatNumber(stats.kills)} kills · ${formatNumber(Math.round(stats.damage))} dégâts`
        : `${from} · jamais portée`;
      const share =
        worn && stats.weaponKills > 0
          ? `${Math.round((stats.kills / stats.weaponKills) * 100)} %`
          : '—';
      chip.append(
        iconElement(enchantIconId(e.id), passive?.short ?? ''),
        text('span', e.name, 'profile-enchant-name'),
        text('span', share, worn ? 'profile-enchant-share' : 'profile-weapon-detail'),
      );
      chips.append(chip);
    }

    const detail = document.createElement('div');
    detail.className = 'profile-detail';
    detail.style.borderLeftColor = def.color;
    detail.append(head, table, enchantTitle, chips);
    // Au survol : en bas de l'écran, ces 2 lignes le faisaient déborder
    detail.title =
      'Détail compté depuis la 0.3.7, super mutations et enchantements depuis la 0.4 : les parties plus anciennes ne sont que dans le total.';
    this.weaponsEl.replaceChildren(detail);
  }

  /** Une ligne par partie, la plus récente en haut. */
  private renderHistory(history: readonly HistoryEntry[]): void {
    if (history.length === 0) {
      this.historyEl.replaceChildren(
        text(
          'p',
          'Aucune partie enregistrée pour l’instant : termine une partie pour la voir ici.',
          'overlay-hint',
        ),
      );
      return;
    }
    const now = Date.now();
    this.historyEl.replaceChildren(...history.map((entry) => historyRow(entry, now)));
  }
}

function text(tag: string, content: string, className?: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = content;
  if (className) el.className = className;
  return el;
}

/** Une tuile des cumuls : gros chiffre doré, libellé dessous */
function summaryTile(value: string, label: string): HTMLElement {
  const tile = document.createElement('div');
  tile.className = 'profile-tile';
  tile.append(text('span', value, 'profile-tile-value'), text('span', label, 'profile-tile-label'));
  return tile;
}

/** Temps total en heures : « 2 h 30 » (en minutes:secondes, 150:00 se lisait mal) */
function formatHours(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

const COLUMNS = ['Parties', 'Kills', 'Dégâts'];

/** En-tête des colonnes ; `last` : la 4e (dégâts par partie, ou % des kills), `label` à gauche */
function headerRow(last: string, label = ''): HTMLElement {
  const tr = document.createElement('tr');
  tr.className = 'profile-table-head';
  tr.append(text('th', label, 'profile-table-note'));
  for (const c of [...COLUMNS, last]) tr.append(text('th', c));
  return tr;
}

/** Titre d'un groupe (couleur de sa sorte), sur toute la largeur */
function groupRow(title: string, kind: string): HTMLElement {
  const tr = document.createElement('tr');
  tr.className = `profile-table-group ${kind}`;
  const td = document.createElement('td');
  td.textContent = title.toUpperCase();
  td.colSpan = 5;
  tr.append(td);
  return tr;
}

/** Ligne vide qui sépare le Total des super mutations */
function spacerRow(): HTMLElement {
  const tr = document.createElement('tr');
  tr.className = 'profile-table-spacer';
  const td = document.createElement('td');
  td.colSpan = 5;
  tr.append(td);
  return tr;
}

/** Ligne d'une variante : dégâts par partie en dernière colonne ; grisée si jamais jouée */
function variantRow(
  icon: string,
  short: string,
  name: string,
  kind: string,
  stats: VariantStats | undefined,
): HTMLElement {
  const perRun = stats && stats.runs > 0 ? formatNumber(Math.round(stats.damage / stats.runs)) : '';
  return statRow(icon, short, name, kind, stats, perRun);
}

function statRow(
  icon: string,
  short: string,
  name: string,
  kind: string,
  stats: VariantStats | undefined,
  last: string,
): HTMLElement {
  const played = stats !== undefined && stats.runs > 0;
  const tr = document.createElement('tr');
  tr.className = played ? `profile-table-row ${kind}` : `profile-table-row ${kind} is-empty`;
  const label = document.createElement('td');
  const box = document.createElement('div');
  box.className = 'profile-table-label';
  box.append(iconElement(icon, short), text('span', name, 'profile-table-name'));
  label.append(box);
  tr.append(label);
  const cells = played
    ? [
        formatNumber(stats.runs),
        formatNumber(stats.kills),
        formatNumber(Math.round(stats.damage)),
        last,
      ]
    : ['—', '', '', ''];
  for (const value of cells) tr.append(text('td', value, 'profile-table-num'));
  return tr;
}

function historyRow(entry: HistoryEntry, now: number): HTMLElement {
  const row = document.createElement('div');
  row.className = 'history-row';

  // Perso : portrait animé (même ligne d'atlas que sur l'écran de choix) + nom.
  const character = CHARACTERS.find((c) => c.id === entry.character);
  const who = document.createElement('div');
  who.className = 'history-who';
  const portrait = document.createElement('span');
  portrait.className = 'history-portrait';
  const look = characterLook(entry.character, entry.skin);
  if (look) setPortrait(portrait, look);
  else portrait.hidden = true;
  who.append(portrait, text('span', character?.name ?? '—', 'history-name'));

  const [result, resultClass] = entry.endless
    ? ['Sans fin', 'is-endless']
    : entry.victory
      ? ['Victoire', 'is-victory']
      : ['Défaite', 'is-defeat'];

  const stats = document.createElement('div');
  stats.className = 'history-stats';
  stats.append(
    stat('Temps', formatTime(entry.time)),
    stat('Niv', formatNumber(entry.level)),
    stat('Kills', formatNumber(entry.kills)),
    stat('Or', formatNumber(entry.gold)),
  );

  // Armes : icône (de la mutation si l'arme est mutée), niveau, part des dégâts.
  const weapons = document.createElement('div');
  weapons.className = 'history-icons';
  // Enchantement : son icône dans le coin ; super mutation : son icône et une étoile rouge.
  // Noms au survol.
  for (const w of entry.weapons) {
    const slot = document.createElement('div');
    slot.className = 'history-slot';
    const def = WEAPON_LIST.find((d) => d.id === w.id);
    const mutation = def?.mutations?.find((m) => m.id === w.icon);
    const enchant = ENCHANTMENTS.find((e) => e.id === w.enchantment);
    const name = w.superMutation
      ? (mutation?.superMutation.name ?? def?.name)
      : (mutation?.name ?? def?.name);
    slot.title = [name ?? w.id, enchant?.name].filter(Boolean).join(' · ');
    const icon = document.createElement('span');
    icon.className = w.superMutation ? 'history-icon is-super' : 'history-icon';
    icon.append(iconElement(weaponIconId(w.icon, w.superMutation), w.short));
    if (enchant) icon.append(enchantBadge(enchant.id));
    slot.append(icon, text('span', `${Math.round(w.share * 100)} %`, 'history-slot-value'));
    weapons.append(slot);
  }

  const passives = document.createElement('div');
  passives.className = 'history-icons';
  for (const p of entry.passives) {
    const def = PASSIVES.find((d) => d.id === p.id);
    const slot = document.createElement('div');
    slot.className = 'history-slot';
    // Passif dont l'enchantement a été pris : l'icône de l'enchantement, et son nom au survol
    const enchant = ENCHANTMENTS.find(
      (e) => e.passiveId === p.id && entry.weapons.some((w) => w.enchantment === e.id),
    );
    slot.title = [def?.name ?? p.id, enchant?.name].filter(Boolean).join(' · ');
    const icon = document.createElement('span');
    icon.className = 'history-icon';
    icon.append(iconElement(p.id, def?.short ?? ''));
    if (enchant) icon.append(enchantBadge(enchant.id));
    slot.append(icon, text('span', `niv ${p.level}`, 'history-slot-value'));
    passives.append(slot);
  }

  const when = document.createElement('div');
  when.className = 'history-when';
  when.append(text('span', timeAgo(now - entry.at)));
  if (entry.maxedAt !== null) {
    when.append(text('span', `build complet ${formatTime(entry.maxedAt)}`, 'history-maxed'));
  }

  row.append(
    who,
    text('span', result, `history-result ${resultClass}`),
    stats,
    weapons,
    passives,
    when,
  );
  return row;
}

function stat(label: string, value: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'history-stat';
  el.append(text('span', value, 'profile-value'), text('span', label, 'history-stat-label'));
  return el;
}

/** « à l'instant », « il y a 5 min », « il y a 2 h », « il y a 3 j » */
function timeAgo(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60_000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `il y a ${hours} h`;
  return `il y a ${Math.floor(hours / 24)} j`;
}
