import type { PrinceAttack } from '../systems/PrinceAbilitySystem';
import type { ShrineId } from '../data/quest';
import { ENEMY_TYPE_LIST } from '../data/enemies';
import { RARE_KINDS, type RareKind } from '../data/furniture';
import { PASSIVES } from '../data/upgrades';

/** Noms provisoires des nouveaux ennemis dans le menu de test (le jeu n'affiche pas encore de noms) */
const DEV_ENEMY_NAMES: Readonly<Record<string, string>> = {
  swarm: 'Essaim',
  armored: 'Blindé',
  kamikaze: 'Kamikaze',
  charger: 'Chargeur',
  splitter: 'Diviseur',
  shaman: 'Chaman',
  shamanElite: 'Chaman élite',
  chargerElite: 'Chargeur élite',
  kamikazeElite: 'Kamikaze élite',
  splitterElite: 'Diviseur élite',
  eyeBoss: 'Œil (boss)',
  fireBeast: 'Bête de feu (boss)',
  champion: 'Champion (duel)',
};
import { RARE_WEAPONS } from '../data/rareWeapons';
import { WEAPON_LIST } from '../data/weapons';

/** Ce que le menu de test peut demander à la partie. */
const PRINCE_SPELLS: readonly (readonly [string, PrinceAttack])[] = [
  ['Harpon', 'harpoon'],
  ['Mur', 'wall'],
  ['Faux', 'scythes'],
  ['Reflets', 'mirrors'],
  ['Trou noir', 'blackHole'],
  ['Jugement', 'judgment'],
];

export type DevAction =
  | { readonly kind: 'god' }
  | { readonly kind: 'heal' }
  | { readonly kind: 'levels'; readonly count: number }
  | { readonly kind: 'weaponToggle'; readonly id: string }
  | { readonly kind: 'weaponLevel'; readonly id: string; readonly delta: number }
  /** index -1 = retirer la mutation */
  | { readonly kind: 'mutation'; readonly id: string; readonly index: number }
  | { readonly kind: 'superMutation'; readonly id: string }
  | { readonly kind: 'awakening'; readonly id: string }
  | { readonly kind: 'passive'; readonly id: string; readonly delta: number }
  | { readonly kind: 'time'; readonly seconds: number }
  | { readonly kind: 'endless' }
  | { readonly kind: 'spawn'; readonly count: number }
  | { readonly kind: 'killAll' }
  | { readonly kind: 'boss' }
  | { readonly kind: 'gold'; readonly amount: number }
  /** Jauge de l'ulti pleine */
  | { readonly kind: 'ultiFill' }
  /** index dans `stage.elites` du donjon (0 = 3:00, 1 = 7:00) */
  | { readonly kind: 'elite'; readonly index: number }
  /** id d'un type d'ennemi (ENEMY_TYPES) : un ennemi (ou un paquet) tout de suite */
  | { readonly kind: 'enemy'; readonly id: string }
  /** Donjon du duel (0.4) : ouvrir le portail devant le joueur, quitter l'arène (essai) */
  | { readonly kind: 'portal' }
  | { readonly kind: 'leaveArena' }
  /** Crypte et sanctuaires du cran IV, quel que soit le cran */
  | { readonly kind: 'quest' }
  /** Devant un sanctuaire, prêt à commencer son défi */
  | { readonly kind: 'shrine'; readonly id: ShrineId }
  /** 3 défis réussis, devant un coffre scellé */
  | { readonly kind: 'chests' }
  /** 3 bougies et la clé, devant la crypte ; `eyeDead` : le rituel est prêt aussi */
  | { readonly kind: 'questKey'; readonly eyeDead: boolean }
  /** L'autre monde, contre le Prince des démons */
  | { readonly kind: 'abyss'; readonly spell?: PrinceAttack }
  /** Objet rare : utilisé tout de suite, ou posé au sol devant le joueur (`drop`) */
  | { readonly kind: 'rare'; readonly item: RareKind; readonly drop: boolean }
  /** Relique d'une arme rare, posée devant le joueur comme si un boss venait de la lâcher */
  | { readonly kind: 'rareWeapon'; readonly id: string }
  | { readonly kind: 'close' };

/** État affiché par le panneau (fourni par la scène après chaque action). */
export interface DevView {
  readonly god: boolean;
  readonly weapons: readonly {
    readonly id: string;
    readonly owned: boolean;
    readonly level: number;
    /** -1 = pas de mutation */
    readonly mutation: number;
  }[];
  readonly passives: readonly { readonly id: string; readonly level: number }[];
}

/** Sauts dans le temps proposés : [libellé, secondes] */
const TIME_JUMPS: readonly (readonly [string, number])[] = [
  ['2:00 rush', 120],
  ['3:00 élite', 180],
  ['5:00 boss', 300],
  ['6:00 rush', 360],
  ['7:00 élite', 420],
  ['9:00 boss', 540],
  ['10:00', 600],
  ['11:00 élite', 660],
  ['11:30 rush', 690],
  ['12:30 Bête', 750],
  ['14:00 élite', 840],
  ['15:00 duel', 900],
  ['16:30 rush', 990],
  ['18:30 élite', 1110],
  ['19:00 rush', 1140],
  ['20:00 Œil', 1200],
];

/**
 * Menu de test (F2), présent seulement en dev (`npm run dev`), jamais dans le build.
 * Construit à partir des données : une nouvelle arme ou un nouveau passif y apparaît tout seul.
 * Comme les autres menus, les clics sont seulement mémorisés ; la scène les applique dans son
 * update. Toute action transforme la partie en « partie de test » (pas enregistrée au profil).
 */
/** Noms des objets rares dans le menu de test */
const RARE_NAMES: Readonly<Record<RareKind, string>> = {
  hourglass: 'Sablier',
  purse: 'Bourse',
  bomb: 'Bombe',
  magnet: 'Aimant',
};

export class DevPanel {
  private readonly actions: DevAction[] = [];
  /** Éléments à mettre à jour par `refresh`, par clé (ex. "w:sword", "p:size") */
  private readonly labels = new Map<string, HTMLElement>();
  private godButton: HTMLButtonElement | null = null;

  constructor(private readonly el: HTMLElement) {
    this.build();
    // Un seul écouteur pour tous les boutons : chacun porte son action en JSON (data-action).
    el.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const raw = target.closest<HTMLElement>('[data-action]')?.dataset.action;
      if (raw) this.actions.push(JSON.parse(raw) as DevAction);
    });
  }

  setVisible(visible: boolean): void {
    this.el.hidden = !visible;
  }

  /** Actions cliquées depuis la dernière lecture (le tableau est vidé). */
  takeActions(): DevAction[] {
    return this.actions.splice(0, this.actions.length);
  }

  refresh(view: DevView): void {
    if (this.godButton) this.godButton.textContent = `Invincible : ${view.god ? 'OUI' : 'non'}`;
    for (const w of view.weapons) {
      const label = this.labels.get(`w:${w.id}`);
      if (!label) continue;
      const mutation = WEAPON_LIST.find((d) => d.id === w.id)?.mutations?.[w.mutation];
      label.textContent = w.owned ? `niv ${w.level}${mutation ? ` ★ ${mutation.name}` : ''}` : '—';
    }
    for (const p of view.passives) {
      const label = this.labels.get(`p:${p.id}`);
      if (label) label.textContent = p.level > 0 ? `niv ${p.level}` : '—';
    }
  }

  private build(): void {
    const title = document.createElement('p');
    title.className = 'dev-title';
    title.textContent = 'MENU DE TEST (F2) — partie non enregistrée';

    const player = this.section('Joueur');
    this.godButton = this.button('Invincible : non', { kind: 'god' });
    player.append(
      this.godButton,
      this.button('Soigner', { kind: 'heal' }),
      this.button('+1 niveau', { kind: 'levels', count: 1 }),
      this.button('+5 niveaux', { kind: 'levels', count: 5 }),
    );

    const weapons = this.section('Armes');
    for (const def of WEAPON_LIST) {
      const row = this.row(def.name, `w:${def.id}`);
      row.append(
        this.button('±', { kind: 'weaponToggle', id: def.id }, 'Ajouter / retirer'),
        this.button('−', { kind: 'weaponLevel', id: def.id, delta: -1 }),
        this.button('+', { kind: 'weaponLevel', id: def.id, delta: 1 }),
      );
      (def.mutations ?? []).forEach((m, index) =>
        row.append(this.button(`★${index + 1}`, { kind: 'mutation', id: def.id, index }, m.name)),
      );
      row.append(this.button('✕★', { kind: 'mutation', id: def.id, index: -1 }, 'Sans mutation'));
      row.append(
        this.button('★★', { kind: 'superMutation', id: def.id }, 'Super mutation (arme mutée)'),
        this.button('★★★', { kind: 'awakening', id: def.id }, 'Carte Éveil (arme mutée)'),
      );
      weapons.append(row);
    }

    const passives = this.section('Passifs');
    for (const p of PASSIVES) {
      const row = this.row(p.name, `p:${p.id}`);
      row.append(
        this.button('−', { kind: 'passive', id: p.id, delta: -1 }),
        this.button('+', { kind: 'passive', id: p.id, delta: 1 }),
      );
      passives.append(row);
    }

    const time = this.section('Temps');
    for (const [label, seconds] of TIME_JUMPS) {
      time.append(this.button(label, { kind: 'time', seconds }));
    }
    time.append(this.button('Sans fin', { kind: 'endless' }));

    const duel = this.section('Duel');
    duel.append(
      this.button('Ouvrir le portail', { kind: 'portal' }),
      this.button('Quitter l’arène', { kind: 'leaveArena' }),
      this.button('Crypte (cran IV)', { kind: 'quest' }),
      this.button('Fontaines', { kind: 'shrine', id: 'fountains' }),
      this.button('Dalles', { kind: 'shrine', id: 'slabs' }),
      this.button('Tanière', { kind: 'shrine', id: 'lair' }),
      this.button('Coffres scellés', { kind: 'chests' }),
      this.button('Clé de la crypte', { kind: 'questKey', eyeDead: false }),
      this.button('Rituel prêt', { kind: 'questKey', eyeDead: true }),
      this.button('Prince des démons', { kind: 'abyss' }),
    );

    // Le Prince lance ce sort dès que possible (et on va chez lui si on n'y est pas)
    const spells = this.section('Sorts du Prince');
    for (const [label, spell] of PRINCE_SPELLS) {
      spells.append(this.button(label, { kind: 'abyss', spell }));
    }

    const rares = this.section('Objets rares');
    for (const item of RARE_KINDS) {
      rares.append(this.button(RARE_NAMES[item], { kind: 'rare', item, drop: false }));
    }
    rares.append(
      this.button('Poser les 4 au sol', { kind: 'rare', item: 'hourglass', drop: true }),
    );

    for (const def of RARE_WEAPONS) {
      rares.append(this.button(`Relique : ${def.name}`, { kind: 'rareWeapon', id: def.id }));
    }

    const enemies = this.section('Ennemis');
    enemies.append(
      this.button('+100', { kind: 'spawn', count: 100 }),
      this.button('Tuer tout (sauf boss)', { kind: 'killAll' }),
      this.button('Boss', { kind: 'boss' }),
      this.button('Élite orange', { kind: 'elite', index: 0 }),
      this.button('Élite rouge', { kind: 'elite', index: 1 }),
      this.button('+100 or', { kind: 'gold', amount: 100 }),
      this.button('Ulti prêt', { kind: 'ultiFill' }),
    );
    // Nouveaux ennemis de la 0.4 : pas encore dans les vagues, on les essaie d'ici.
    const preview = ENEMY_TYPE_LIST.filter((t) => t.preview);
    if (preview.length > 0) {
      const row = document.createElement('div');
      row.append(document.createTextNode('Nouveaux : '));
      for (const t of preview) {
        row.append(this.button(DEV_ENEMY_NAMES[t.id] ?? t.id, { kind: 'enemy', id: t.id }));
      }
      enemies.append(row);
    }

    this.el.append(
      title,
      player,
      weapons,
      passives,
      time,
      duel,
      rares,
      enemies,
      this.button('Fermer (F2)', { kind: 'close' }),
    );
  }

  private section(name: string): HTMLElement {
    const section = document.createElement('div');
    section.className = 'dev-section';
    const title = document.createElement('p');
    title.className = 'dev-section-title';
    title.textContent = name;
    section.append(title);
    return section;
  }

  /** Une ligne : nom, état (mis à jour par refresh), puis les boutons ajoutés ensuite. */
  private row(name: string, key: string): HTMLElement {
    const row = document.createElement('div');
    row.className = 'dev-row';
    const label = document.createElement('span');
    label.className = 'dev-name';
    label.textContent = name;
    const state = document.createElement('span');
    state.className = 'dev-state';
    this.labels.set(key, state);
    row.append(label, state);
    return row;
  }

  private button(text: string, action: DevAction, title?: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dev-button';
    b.textContent = text;
    b.dataset.action = JSON.stringify(action);
    if (title) b.title = title;
    return b;
  }
}
