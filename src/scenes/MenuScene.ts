import type { Input } from '../core/Input';
import type { Scene } from '../core/Scene';
import { CONTROLS } from '../data/controls';
import { CHARACTERS, type CharacterDef } from '../data/characters';
import { COMMON_WEAPONS, type WeaponDef } from '../data/weapons';
import { isCurseRunUnlocked, nextCurse, type CurseRunState } from '../data/curseRun';
import { startWeaponChoices, startWeaponViews } from '../systems/startWeapons';
import type { StartWeaponOverlay } from '../ui/StartWeaponOverlay';
import {
  buyCharacter,
  buyWeapon,
  characterPrice,
  isCharacterUnlocked,
  isWeaponUnlocked,
} from '../data/unlocks';
import type { Profile } from '../data/profile';
import type { Wardrobe } from '../data/skins';
import type { ModeArt } from '../ui/modeArt';
import type { ModeOverlay } from '../ui/ModeOverlay';
import type { CharacterOverlay } from '../ui/CharacterOverlay';
import type { BestiaryOverlay } from '../ui/BestiaryOverlay';
import type { ShopOverlay } from '../ui/ShopOverlay';
import { buyShopItem } from '../data/shop';
import type { Settings } from '../data/settings';
import type { Hud } from '../ui/Hud';
import type { MenuOverlay } from '../ui/MenuOverlay';
import type { OptionsOverlay } from '../ui/OptionsOverlay';
import type { MusicControl } from '../core/MusicPlayer';
import type { MusicName } from '../data/audio';
import { PROFILE_TABS, type ProfileOverlay } from '../ui/ProfileOverlay';
import type { SavePanel } from '../ui/SavePanel';
import type { ImportError } from '../save/transfer';
import { Rng } from '../core/math';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/Renderer';
import { frameAt, type SpriteAtlas } from '../core/SpriteAtlas';
import {
  characterLook,
  FLOOR,
  MENU_BACKDROP,
  PLAYER_SPRITE,
  type SpriteDef,
} from '../data/sprites';
import { buildFloor } from './floor';
import { applyOptionsAction } from './options';

/** Seed fixe du sol du menu : le même décor à chaque retour au menu. */
const MENU_FLOOR_SEED = 0x6d656e75;
/** Couleur de fond tant que les sprites ne sont pas chargés */
const MENU_BG = '#14121a';

/** Comme pour GameScene : seulement les méthodes utilisées, pour tester sans navigateur. */
export interface MenuSceneDeps {
  input: Pick<Input, 'wasPressed'>;
  menuOverlay: Pick<MenuOverlay, 'show' | 'hide' | 'takeAction' | 'setPlayReady'>;
  optionsOverlay: Pick<OptionsOverlay, 'show' | 'hide' | 'refresh' | 'takeAction'>;
  profileOverlay: Pick<
    ProfileOverlay,
    | 'show'
    | 'hide'
    | 'takeBack'
    | 'takeTab'
    | 'showTab'
    | 'takeWeaponClick'
    | 'showWeapon'
    | 'weaponOpen'
    | 'currentTab'
  >;
  /** Onglet Sauvegarde du Profil */
  savePanel: Pick<SavePanel, 'reset' | 'takeAction' | 'showExport' | 'askConfirm' | 'showMessage'>;
  /** Export, import et copie précédente du profil (main.ts : src/save/) */
  saveTransfer: SaveTransfer;
  characterOverlay: Pick<
    CharacterOverlay,
    | 'show'
    | 'hide'
    | 'takeChoice'
    | 'takeSkin'
    | 'takeBack'
    | 'askBuy'
    | 'closeConfirm'
    | 'takeAnswer'
  >;
  /** Apparences des persos, changées sur leur carte */
  wardrobe: Pick<Wardrobe, 'isUnlocked' | 'isWorn' | 'toggle'>;
  shopOverlay: Pick<ShopOverlay, 'show' | 'hide' | 'refresh' | 'takeAction'>;
  bestiaryOverlay: Pick<BestiaryOverlay, 'show' | 'hide' | 'takeBack' | 'move' | 'draw'>;
  hud: Pick<Hud, 'setVisible'>;
  /** Réglages partagés par tout le jeu : la scène les modifie sur place. */
  settings: Settings;
  /** Statistiques du joueur ; la boutique y dépense l'or */
  profile: Profile;
  /** Appelé après un achat : main.ts sauvegarde le profil. */
  onProfileChanged: () => void;
  /** Appelé après chaque changement de réglage : main.ts sauvegarde et applique. */
  onSettingsChanged: () => void;
  /**
   * Essai (dev seulement, lien `?tout`) : tous les persos se lancent comme s'ils étaient
   * débloqués, sans rien écrire dans le profil. Absent : faux.
   */
  unlockAll?: boolean;
  /** Écran du choix de l'arme de départ (après le perso) */
  startWeaponOverlay: Pick<StartWeaponOverlay, 'show' | 'hide' | 'takeChoice' | 'takeBack'>;
  /** Seed du tirage des armes de départ (aléatoire à part de celui des parties). Absent : l'heure. */
  startWeaponSeed?: () => number;
  /** Lance une partie avec ce perso et cette arme : main.ts crée une GameScene neuve. */
  onPlay: (character: CharacterDef, weapon: WeaponDef, cursed: boolean) => void;
  /** Partie normale ou run de malédiction */
  modeOverlay: Pick<ModeOverlay, 'show' | 'hide' | 'takeChoice' | 'takeBack' | 'update' | 'draw'>;
  /** Run de malédiction en cours (le profil, sauf avec le lien de test ?cran) */
  curseRun: Readonly<CurseRunState>;
  /** Cran gagné : le menu s'ouvre sur le choix du perso pour le suivant */
  continueCurseRun?: boolean;
  /** Atlas des sprites, lu à chaque frame (il peut finir de charger après l'ouverture du menu) */
  sprites?: () => SpriteAtlas | null;
  /** Musique. Absente (tests) : menu muet. */
  music?: MusicControl<MusicName>;
  /**
   * Vrai quand sprites et effets ont fini de charger (ou échoué : formes simples). Tant que c'est
   * faux, « Jouer » est grisé : sinon toute la partie serait en formes simples. Absent : prêt.
   */
  assetsReady?: () => boolean;
}

/** Ce que l'onglet Sauvegarde peut faire du profil (main.ts le branche sur GameSave et transfer.ts). */
export interface SaveTransfer {
  exportText(): string;
  /** Le profil lu dans un texte collé, ou pourquoi il est refusé */
  importText(text: string): Profile | ImportError;
  /** La copie précédente du profil, ou null s'il n'y en a pas */
  previous(): Profile | null;
  /** Remplace le profil du jeu (sur place) et l'écrit */
  replace(next: Profile): void;
}

const IMPORT_ERRORS: Readonly<Record<ImportError, string>> = {
  empty: 'Colle d’abord une sauvegarde dans la zone de texte.',
  invalid: 'Ce texte n’est pas une sauvegarde de Survivor.',
  newer: 'Cette sauvegarde vient d’une version plus récente du jeu.',
};

/** Les écrans du menu. Un seul visible à la fois. */
/** Touches 1 à 8 de l'écran de choix du perso, dans l'ordre de CHARACTERS. */
const CHARACTER_KEYS = [
  CONTROLS.choice1,
  CONTROLS.choice2,
  CONTROLS.choice3,
  CONTROLS.choice4,
  CONTROLS.choice5,
  CONTROLS.choice6,
  CONTROLS.choice7,
  CONTROLS.choice8,
] as const;

export type MenuScreen =
  'main' | 'mode' | 'characters' | 'weapons' | 'options' | 'profile' | 'shop' | 'bestiary';

/** Écran d'accueil, choix du perso, Options et Profil. Tout est en HTML : la scène lit les clics et les touches. */
export class MenuScene implements Scene {
  private screen: MenuScreen = 'main';
  /** s depuis l'ouverture du menu (anime le fond) */
  private elapsed = 0;
  /** Perso choisi et armes tirées pour lui (écran du choix de l'arme) */
  private chosen: CharacterDef | null = null;
  /** Run de malédiction choisie (sinon, partie normale) */
  private cursed = false;
  private weaponChoices: WeaponDef[] = [];
  /** Perso dont l'achat attend une confirmation (écran de choix), ou null */
  private pendingBuy: CharacterDef | null = null;
  /** Sol du fond, préparé une fois quand l'atlas est prêt ; motif et vignette créés au 1er dessin */
  private floor: HTMLCanvasElement | null = null;
  private floorPattern: CanvasPattern | null = null;
  private vignette: CanvasGradient | null = null;
  /** Profil lu (import ou copie précédente) qui attend la confirmation du joueur */
  private pendingProfile: Profile | null = null;

  constructor(private readonly deps: MenuSceneDeps) {}

  /** L'écran affiché (pour les tests). */
  get currentScreen(): MenuScreen {
    return this.screen;
  }

  enter(): void {
    // Le HUD n'a rien à afficher hors d'une partie.
    this.deps.hud.setVisible(false);
    this.deps.music?.play('menu');
    this.cursed = this.deps.continueCurseRun === true;
    this.open(this.cursed ? 'characters' : 'main');
  }

  exit(): void {
    this.deps.modeOverlay.hide();
    this.deps.menuOverlay.hide();
    this.deps.optionsOverlay.hide();
    this.deps.profileOverlay.hide();
    this.deps.characterOverlay.hide();
    this.deps.shopOverlay.hide();
    this.deps.bestiaryOverlay.hide();
    this.deps.startWeaponOverlay.hide();
  }

  update(dt = 0): void {
    this.elapsed += dt;
    const sprites = this.deps.sprites?.();
    if (!this.floor && sprites)
      this.floor = buildFloor(sprites, new Rng(MENU_FLOOR_SEED), FLOOR, MENU_BACKDROP.floorDarken);
    switch (this.screen) {
      case 'main':
        return this.updateMain();
      case 'mode':
        return this.updateMode(dt);
      case 'characters':
        return this.updateCharacters();
      case 'weapons':
        return this.updateWeapons();
      case 'options':
        return this.updateOptions();
      case 'profile':
        return this.updateProfile();
      case 'shop':
        return this.updateShop();
      case 'bestiary':
        return this.updateBestiary();
    }
  }

  /**
   * Fond animé, sous les écrans HTML du menu : sol qui défile, démons qui passent, bords
   * assombris. Tout est calculé à partir du temps : rien n'est modifié ici (hors caches de dessin).
   */
  render(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = MENU_BG;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const sprites = this.deps.sprites?.();
    if (this.floor) {
      this.floorPattern ??= ctx.createPattern(this.floor, 'repeat');
      if (this.floorPattern) {
        // Le motif suit la translation : on le décale, puis on remplit tout l'écran.
        const ox = (this.elapsed * MENU_BACKDROP.scrollX) % this.floor.width;
        const oy = (this.elapsed * MENU_BACKDROP.scrollY) % this.floor.height;
        ctx.save();
        ctx.translate(-ox, -oy);
        ctx.fillStyle = this.floorPattern;
        ctx.fillRect(ox, oy, LOGICAL_WIDTH, LOGICAL_HEIGHT);
        ctx.restore();
      }
    }
    if (sprites) this.renderWalkers(ctx, sprites);
    this.vignette ??= makeVignette(ctx);
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    if (sprites && this.screen === 'bestiary')
      this.deps.bestiaryOverlay.draw(sprites, this.elapsed);
    if (sprites && this.screen === 'mode')
      this.deps.modeOverlay.draw(sprites, this.floor, this.modeArt(), this.elapsed);
  }

  /** Salle du choix de la partie : le perso de la dernière partie (l'Arcaniste sinon) */
  private modeArt(): ModeArt {
    const id = this.deps.profile.history[0]?.character ?? '';
    const look = characterLook(id, this.deps.wardrobe.isWorn(id)) ?? PLAYER_SPRITE;
    const looks: SpriteDef[] = look.fallback ? [look, look.fallback] : [look];
    return {
      heroRun: looks.map((l) => l.run),
      heroIdle: looks.map((l) => l.idle),
    };
  }

  /** Démons qui traversent l'écran en boucle, chacun à sa vitesse et sur sa ligne. */
  private renderWalkers(ctx: CanvasRenderingContext2D, sprites: SpriteAtlas): void {
    const margin = 120; // ils entrent et sortent hors de l'écran
    const span = LOGICAL_WIDTH + margin * 2;
    for (const w of MENU_BACKDROP.walkers) {
      const frame = frameAt(
        sprites.animation(w.anim),
        this.elapsed + w.offset * 0.01,
        MENU_BACKDROP.frameTime,
      );
      if (!frame) continue;
      const travelled = (this.elapsed * Math.abs(w.speed) + w.offset) % span;
      const x = w.speed > 0 ? travelled - margin : LOGICAL_WIDTH + margin - travelled;
      sprites.draw(ctx, frame, x, w.y, w.scale, w.speed < 0);
    }
  }

  private updateMain(): void {
    const { input, menuOverlay } = this.deps;
    const ready = this.deps.assetsReady?.() ?? true;
    // Le bouton suit l'état du chargement (le DOM n'est touché qu'au changement, voir MenuOverlay).
    menuOverlay.setPlayReady(ready);
    // `takeAction` d'abord : il vide le clic mémorisé même si on joue au clavier.
    const action = menuOverlay.takeAction();
    if (action !== null && action !== 'play') this.open(action);
    else if (ready && (action === 'play' || input.wasPressed(CONTROLS.confirm))) this.open('mode');
  }

  /** Partie normale (1, Entrée) ou run de malédiction (2). Échap = retour. */
  private updateMode(dt: number): void {
    const { input, modeOverlay } = this.deps;
    modeOverlay.update(dt);
    let mode = modeOverlay.takeChoice();
    if (mode === null && (input.wasPressed(CONTROLS.choice1) || input.wasPressed(CONTROLS.confirm)))
      mode = 'normal';
    else if (mode === null && input.wasPressed(CONTROLS.choice2)) mode = 'curse';
    if (mode === 'normal' || (mode === 'curse' && this.curseUnlocked)) {
      this.cursed = mode === 'curse';
      this.open('characters');
    } else if (modeOverlay.takeBack() || input.wasPressed(CONTROLS.back)) this.open('main');
  }

  private get curseUnlocked(): boolean {
    return this.deps.unlockAll === true || isCurseRunUnlocked(this.deps.profile);
  }

  /**
   * Choix du perso : clic ou 1 à 8. Un perso verrouillé ne se lance pas : s'il y a assez d'or, on
   * propose de l'acheter (confirmé : Échap annule). Échap = retour.
   */
  private updateCharacters(): void {
    const { input, characterOverlay, profile } = this.deps;
    if (this.pendingBuy) {
      const answer =
        characterOverlay.takeAnswer() ?? (input.wasPressed(CONTROLS.back) ? 'cancel' : null);
      if (answer === 'buy') {
        if (buyCharacter(profile, this.pendingBuy)) this.deps.onProfileChanged();
        this.pendingBuy = null;
        this.showCharacters();
      } else if (answer === 'cancel') {
        this.pendingBuy = null;
        characterOverlay.closeConfirm();
      }
      return;
    }
    const skin = characterOverlay.takeSkin();
    if (skin !== null) {
      if (this.deps.wardrobe.toggle(skin)) this.deps.onProfileChanged();
      this.showCharacters();
      return;
    }
    let index = characterOverlay.takeChoice();
    for (let k = 0; index === null && k < CHARACTER_KEYS.length; k++) {
      const keys = CHARACTER_KEYS[k];
      if (keys && input.wasPressed(keys)) index = k;
    }
    const character = index === null ? undefined : CHARACTERS[index];
    if (character && (this.deps.unlockAll === true || isCharacterUnlocked(character, profile))) {
      this.chooseWeapon(character);
    } else if (character) {
      const price = characterPrice(character, profile);
      if (price !== null && profile.gold >= price) {
        this.pendingBuy = character;
        characterOverlay.askBuy(character, price, !isWeaponUnlocked(character.weapon.id, profile));
      }
    } else if (characterOverlay.takeBack() || input.wasPressed(CONTROLS.back)) {
      this.open('mode');
    }
  }

  private showCharacters(): void {
    const { characterOverlay, profile, wardrobe, unlockAll } = this.deps;
    characterOverlay.show(CHARACTERS, profile, wardrobe, unlockAll);
  }

  /** Tire les armes proposées au perso et ouvre leur écran. */
  private chooseWeapon(character: CharacterDef): void {
    const { profile, unlockAll } = this.deps;
    const unlocked = COMMON_WEAPONS.filter(
      (w) => unlockAll === true || isWeaponUnlocked(w.id, profile),
    );
    const seed = this.deps.startWeaponSeed?.() ?? Date.now() >>> 0;
    this.chosen = character;
    this.weaponChoices = startWeaponChoices(character, unlocked, new Rng(seed));
    this.open('weapons');
  }

  /** Choix de l'arme : clic ou 1 à 4 lance la partie ; Retour ou Échap revient aux persos. */
  private updateWeapons(): void {
    const { input, startWeaponOverlay } = this.deps;
    let index = startWeaponOverlay.takeChoice();
    for (let k = 0; index === null && k < this.weaponChoices.length; k++) {
      const keys = CHARACTER_KEYS[k];
      if (keys && input.wasPressed(keys)) index = k;
    }
    const weapon = index === null ? undefined : this.weaponChoices[index];
    if (weapon && this.chosen) {
      this.deps.onPlay(this.chosen, weapon, this.cursed);
    } else if (startWeaponOverlay.takeBack() || input.wasPressed(CONTROLS.back)) {
      this.open('characters');
    }
  }

  private updateOptions(): void {
    const { input, optionsOverlay, settings } = this.deps;
    const action = optionsOverlay.takeAction();
    if (action?.kind === 'back' || input.wasPressed(CONTROLS.back)) {
      this.open('main');
    } else if (applyOptionsAction(action, settings)) {
      optionsOverlay.refresh(settings);
      this.deps.onSettingsChanged();
    }
  }

  /** Boutique : achat (si assez d'or), sauvegarde, liste à jour. Échap ou Retour = menu. */
  private updateShop(): void {
    const { input, shopOverlay, profile } = this.deps;
    const action = shopOverlay.takeAction();
    if (action?.kind === 'back' || input.wasPressed(CONTROLS.back)) {
      this.open('main');
    } else if (action?.kind === 'buy' && buyShopItem(profile, action.id)) {
      this.deps.onProfileChanged();
      shopOverlay.refresh(profile);
    } else if (action?.kind === 'buyWeapon' && buyWeapon(profile, action.id)) {
      this.deps.onProfileChanged();
      shopOverlay.refresh(profile);
    }
  }

  /** Bestiaire : flèches gauche / droite pour changer de fiche. Échap ou Retour = menu. */
  private updateBestiary(): void {
    const { input, bestiaryOverlay } = this.deps;
    if (bestiaryOverlay.takeBack() || input.wasPressed(CONTROLS.back)) this.open('main');
    else if (input.wasPressed(CONTROLS.left)) bestiaryOverlay.move(-1);
    else if (input.wasPressed(CONTROLS.right)) bestiaryOverlay.move(1);
  }

  private updateProfile(): void {
    const { profileOverlay, input } = this.deps;
    const back = profileOverlay.takeBack();
    const escape = input.wasPressed(CONTROLS.back);
    // Échap annule d'abord un remplacement de la sauvegarde en attente.
    if (escape && !back && this.pendingProfile) {
      this.pendingProfile = null;
      this.deps.savePanel.showMessage('', 'info');
      return;
    }
    // Échap ferme d'abord le détail d'une arme, puis quitte l'écran.
    if (escape && !back && profileOverlay.weaponOpen) {
      profileOverlay.showWeapon(null);
      return;
    }
    if (back || escape) {
      this.open('main');
      return;
    }
    const click = profileOverlay.takeWeaponClick();
    if (click) profileOverlay.showWeapon(click.weapon);
    // Onglets : clic, ou flèches gauche / droite (Q / D, A / D aussi : ce sont les touches de marche).
    const step = input.wasPressed(CONTROLS.left) ? -1 : input.wasPressed(CONTROLS.right) ? 1 : 0;
    const index = PROFILE_TABS.indexOf(profileOverlay.currentTab);
    const tab =
      profileOverlay.takeTab() ??
      (step !== 0
        ? PROFILE_TABS[Math.min(PROFILE_TABS.length - 1, Math.max(0, index + step))]
        : null);
    if (tab) profileOverlay.showTab(tab);
    this.updateSave();
  }

  /** Onglet Sauvegarde : export, import, copie précédente ; tout remplacement est confirmé. */
  private updateSave(): void {
    const { savePanel, saveTransfer, profileOverlay } = this.deps;
    const action = savePanel.takeAction();
    if (!action) return;
    switch (action.kind) {
      case 'export':
        this.pendingProfile = null;
        savePanel.showExport(saveTransfer.exportText());
        return;
      case 'import': {
        const result = saveTransfer.importText(action.text);
        if (typeof result === 'string') {
          this.pendingProfile = null;
          savePanel.showMessage(IMPORT_ERRORS[result], 'error');
          return;
        }
        this.pendingProfile = result;
        savePanel.askConfirm('Sauvegarde lue :', result);
        return;
      }
      case 'restore': {
        const previous = saveTransfer.previous();
        this.pendingProfile = previous;
        if (previous) savePanel.askConfirm('Copie précédente :', previous);
        else savePanel.showMessage('Pas encore de copie précédente.', 'error');
        return;
      }
      case 'confirm':
        if (!this.pendingProfile) return;
        saveTransfer.replace(this.pendingProfile);
        this.pendingProfile = null;
        // Les statistiques affichées sont celles du nouveau profil.
        profileOverlay.show(this.deps.profile, 'save');
        savePanel.showMessage('Sauvegarde chargée.', 'ok');
        return;
      case 'cancel':
        this.pendingProfile = null;
        savePanel.showMessage('', 'info');
        return;
    }
  }

  /** Affiche un écran et masque les autres. */
  private open(screen: MenuScreen): void {
    const { menuOverlay, optionsOverlay, profileOverlay, characterOverlay, shopOverlay } =
      this.deps;
    this.screen = screen;
    this.pendingBuy = null;
    menuOverlay.hide();
    optionsOverlay.hide();
    profileOverlay.hide();
    characterOverlay.hide();
    shopOverlay.hide();
    this.deps.bestiaryOverlay.hide();
    this.deps.startWeaponOverlay.hide();
    this.deps.modeOverlay.hide();
    if (screen === 'main') menuOverlay.show();
    else if (screen === 'mode')
      this.deps.modeOverlay.show(
        {
          unlocked: this.curseUnlocked,
          level: nextCurse(this.deps.curseRun),
          runsWon: this.deps.curseRun.curseRunsWon,
        },
        this.deps.profile,
      );
    else if (screen === 'weapons' && this.chosen)
      this.deps.startWeaponOverlay.show(
        startWeaponViews(this.chosen, this.weaponChoices),
        this.chosen.name,
        this.cursed ? nextCurse(this.deps.curseRun) : 0,
      );
    else if (screen === 'shop') shopOverlay.show(this.deps.profile);
    else if (screen === 'bestiary')
      this.deps.bestiaryOverlay.show(this.deps.profile, this.deps.unlockAll);
    else if (screen === 'characters') this.showCharacters();
    else if (screen === 'options') optionsOverlay.show(this.deps.settings);
    else {
      this.pendingProfile = null;
      this.deps.savePanel.reset();
      profileOverlay.show(this.deps.profile);
    }
  }
}

/** Bords assombris : transparent au centre, noir sur les côtés. */
function makeVignette(ctx: CanvasRenderingContext2D): CanvasGradient {
  const cx = LOGICAL_WIDTH / 2;
  const cy = LOGICAL_HEIGHT / 2;
  const g = ctx.createRadialGradient(cx, cy, LOGICAL_HEIGHT * 0.25, cx, cy, LOGICAL_WIDTH * 0.62);
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, `rgba(0, 0, 0, ${MENU_BACKDROP.vignette})`);
  return g;
}
