import { Game } from './core/Game';
import { Fullscreen } from './core/Fullscreen';
import { CONTROLS, RESUME_FULLSCREEN_KEY } from './data/controls';
import { GAME_VERSION } from './data/version';
import { Renderer } from './core/Renderer';
import { DebugOverlay } from './core/DebugOverlay';
import { Input, isTextField } from './core/Input';
import { GameScene } from './scenes/GameScene';
import { PauseOverlay } from './ui/PauseOverlay';
import { EndOverlay } from './ui/EndOverlay';
import { Hud } from './ui/Hud';
import { UltiButton } from './ui/UltiButton';
import { LevelUpOverlay } from './ui/LevelUpOverlay';
import { BestiaryOverlay } from './ui/BestiaryOverlay';
import { DEFAULT_STAGE } from './data/stages';
import { MenuOverlay } from './ui/MenuOverlay';
import { MenuScene } from './scenes/MenuScene';
import { OptionsOverlay } from './ui/OptionsOverlay';
import { SaveStore } from './core/SaveStore';
import { Wardrobe } from './data/skins';
import { RULES, newlyUnlocked, unlockedRules, type RuleId } from './data/feats';
import { recordRun } from './data/profile';
import { RARE_WEAPONS } from './data/rareWeapons';
import { GameSave } from './save/GameSave';
import { exportProfile, importProfile } from './save/transfer';
import { SavePanel } from './ui/SavePanel';
import { ProfileOverlay } from './ui/ProfileOverlay';
import { DevPanel } from './ui/DevPanel';
import { ModeOverlay } from './ui/ModeOverlay';
import { refundCurseRun, stakeCurseRun, winCurseRun, type CurseRunState } from './data/curseRun';
import { CharacterOverlay } from './ui/CharacterOverlay';
import { StartWeaponOverlay } from './ui/StartWeaponOverlay';
import { lockedWeaponIds } from './data/unlocks';
import { ShopOverlay } from './ui/ShopOverlay';
import { DEFAULT_CHARACTER, characterStats, type CharacterDef } from './data/characters';
import type { RunReport } from './types/RunReport';
import { SpriteAtlas } from './core/SpriteAtlas';
import {
  ATLAS_URLS,
  SKINS_ATLAS_URLS,
  characterLook,
  EFFECT_DIRS,
  FX_ATLAS_URLS,
  MONSTERS_ATLAS_URLS,
  GOLEM_ATLAS_URLS,
  HEROES_ATLAS_URLS,
  HP_BAR_URLS,
  ravenIconUrl,
  weaponIconId,
  type EffectName,
} from './data/sprites';
import { WEAPON_LIST, type WeaponDef } from './data/weapons';
import { RESIST_TYPES, RESIST_DOWN_ICONS, RESIST_ICONS } from './data/combat';
import type { ResistIcons } from './scenes/game/WorldRenderer';
import { loadImage } from './core/loadImage';
import type { HpBarSkin } from './scenes/game/hpBar';
import { EffectSheet } from './core/EffectSheet';
import { AudioEngine } from './core/AudioEngine';
import {
  SFX,
  SFX_COMPRESSOR,
  SFX_DIR,
  SFX_EXTENSION,
  SFX_BASE_VOLUME,
  MUSIC,
  MUSIC_BASE_VOLUME,
  MUSIC_DIR,
  MUSIC_EXTENSION,
  MUSIC_FADE,
  MUSIC_PAUSE_DUCK,
  type SfxName,
} from './data/audio';

function getElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof type)) throw new Error(`Élément #${id} introuvable`);
  return el;
}

// Réglages : lus une fois au lancement (sauvegarde validée champ par champ), puis partagés.
const save = new GameSave(SaveStore.fromBrowser());
const settings = save.loadSettings();
const profile = save.loadProfile();

const renderer = new Renderer(
  getElement('game', HTMLCanvasElement),
  getElement('ui', HTMLDivElement),
);
const debug = new DebugOverlay(
  getElement('debug-overlay', HTMLDivElement),
  getElement('fps-counter', HTMLDivElement),
);
const input = new Input(window);
const fullscreen = new Fullscreen(document);
const pauseOverlay = new PauseOverlay(
  getElement('pause-overlay', HTMLDivElement),
  {
    resume: getElement('pause-resume', HTMLButtonElement),
    options: getElement('pause-options', HTMLButtonElement),
    restart: getElement('pause-restart', HTMLButtonElement),
    menu: getElement('pause-menu', HTMLButtonElement),
  },
  () => fullscreen.forgetRestore(),
  getElement('pause-build', HTMLDivElement),
);
const endOverlay = new EndOverlay(
  getElement('end-overlay', HTMLDivElement),
  getElement('end-title', HTMLParagraphElement),
  getElement('end-info', HTMLParagraphElement),
  getElement('end-detail', HTMLParagraphElement),
  getElement('end-meter', HTMLDivElement),
  getElement('end-unlocks', HTMLDivElement),
  getElement('end-next', HTMLButtonElement),
  {
    continue: getElement('end-continue', HTMLButtonElement),
    restart: getElement('end-restart', HTMLButtonElement),
    menu: getElement('end-menu', HTMLButtonElement),
  },
);
const levelUpOverlay = new LevelUpOverlay(
  getElement('levelup-overlay', HTMLDivElement),
  getElement('levelup-title', HTMLParagraphElement),
  getElement('levelup-choices', HTMLDivElement),
  getElement('levelup-reroll', HTMLButtonElement),
  getElement('levelup-banish', HTMLButtonElement),
);
const menuOverlay = new MenuOverlay(getElement('menu-overlay', HTMLDivElement), {
  play: getElement('menu-play', HTMLButtonElement),
  options: getElement('menu-options', HTMLButtonElement),
  profile: getElement('menu-profile', HTMLButtonElement),
  shop: getElement('menu-shop', HTMLButtonElement),
  bestiary: getElement('menu-bestiary', HTMLButtonElement),
});
const bestiaryOverlay = new BestiaryOverlay(
  getElement('bestiary-overlay', HTMLDivElement),
  getElement('bestiary-count', HTMLParagraphElement),
  getElement('bestiary-list', HTMLDivElement),
  getElement('bestiary-sheet', HTMLDivElement),
  getElement('bestiary-back', HTMLButtonElement),
  DEFAULT_STAGE,
  {
    enemies: getElement('bestiary-tab-enemies', HTMLButtonElement),
    weapons: getElement('bestiary-tab-weapons', HTMLButtonElement),
    passives: getElement('bestiary-tab-passives', HTMLButtonElement),
  },
);
const shopOverlay = new ShopOverlay(
  getElement('shop-overlay', HTMLDivElement),
  getElement('shop-gold', HTMLParagraphElement),
  getElement('shop-list', HTMLDivElement),
  getElement('shop-back', HTMLButtonElement),
);
const startWeaponOverlay = new StartWeaponOverlay(
  getElement('start-weapon-overlay', HTMLDivElement),
  getElement('start-weapon-title', HTMLParagraphElement),
  getElement('start-weapon-choices', HTMLDivElement),
  getElement('start-weapon-reroll', HTMLButtonElement),
  getElement('start-weapon-back', HTMLButtonElement),
  getElement('start-weapon-curse', HTMLDivElement),
);
const modeOverlay = new ModeOverlay(
  getElement('mode-overlay', HTMLDivElement),
  getElement('mode-cards', HTMLDivElement),
  getElement('mode-back', HTMLButtonElement),
);
const characterOverlay = new CharacterOverlay(
  getElement('character-overlay', HTMLDivElement),
  getElement('character-cards', HTMLDivElement),
  getElement('character-back', HTMLButtonElement),
);
const profileOverlay = new ProfileOverlay(
  getElement('profile-overlay', HTMLDivElement),
  getElement('profile-summary', HTMLDivElement),
  getElement('profile-weapons', HTMLDivElement),
  getElement('profile-history', HTMLDivElement),
  getElement('profile-stats', HTMLDivElement),
  {
    stats: getElement('profile-tab-stats', HTMLButtonElement),
    history: getElement('profile-tab-history', HTMLButtonElement),
    feats: getElement('profile-tab-feats', HTMLButtonElement),
    save: getElement('profile-tab-save', HTMLButtonElement),
  },
  getElement('profile-back', HTMLButtonElement),
  getElement('profile-save', HTMLDivElement),
  getElement('profile-feats', HTMLDivElement),
);
const savePanel = new SavePanel({
  text: getElement('save-text', HTMLTextAreaElement),
  status: getElement('save-status', HTMLParagraphElement),
  actions: getElement('save-actions', HTMLDivElement),
  confirm: getElement('save-confirm', HTMLDivElement),
  exportButton: getElement('save-export', HTMLButtonElement),
  importButton: getElement('save-import', HTMLButtonElement),
  restoreButton: getElement('save-restore', HTMLButtonElement),
  yesButton: getElement('save-confirm-yes', HTMLButtonElement),
  noButton: getElement('save-confirm-no', HTMLButtonElement),
});
// Version affichée dans le menu et sur l'écran de fin (fixe pour tout le build).
for (const el of document.querySelectorAll('.game-version')) el.textContent = `v${GAME_VERSION}`;

const optionsOverlay = new OptionsOverlay(
  getElement('options-overlay', HTMLDivElement),
  getElement('options-list', HTMLDivElement),
  getElement('options-back', HTMLButtonElement),
  fullscreen,
);
const hud = new Hud({
  root: getElement('hud', HTMLDivElement),
  timer: getElement('hud-timer', HTMLDivElement),
  level: getElement('hud-level', HTMLDivElement),
  xpFill: getElement('hud-xpfill', HTMLDivElement),
  hpFill: getElement('hud-hpfill', HTMLDivElement),
  hpText: getElement('hud-hptext', HTMLSpanElement),
  kills: getElement('hud-kills', HTMLDivElement),
  gold: getElement('hud-gold', HTMLDivElement),
  endless: getElement('hud-endless', HTMLDivElement),
  curse: getElement('hud-curse', HTMLDivElement),
  test: getElement('hud-test', HTMLDivElement),
  weapons: getElement('hud-weapons', HTMLDivElement),
  passives: getElement('hud-passives', HTMLDivElement),
  boss: getElement('hud-boss', HTMLDivElement),
  bossFill: getElement('hud-bossfill', HTMLDivElement),
  bossTrail: getElement('hud-bosstrail', HTMLDivElement),
  bossResist: getElement('hud-bossresist', HTMLDivElement),
  lowHp: getElement('hud-lowhp', HTMLDivElement),
});
const ultiButton = new UltiButton(getElement('hud-ulti', HTMLButtonElement));
const game = new Game(renderer, debug, input);

// Plein écran (touche F) : demandé pendant l'appui lui-même, sinon le navigateur refuse
// (voir core/Fullscreen.ts). Hors de la game loop, mais ça ne touche à aucun état de jeu.
window.addEventListener('keydown', (e) => {
  if (e.repeat || isTextField(e.target)) return;
  if ((CONTROLS.fullscreen as readonly string[]).includes(e.code)) fullscreen.toggle();
  // Reprendre avec P après une sortie du plein écran : on le remet pendant l'appui (Échap ne
  // le peut pas, le navigateur ne le compte pas comme une activation utilisateur).
  else if (e.code === RESUME_FULLSCREEN_KEY) fullscreen.restoreIfLost();
});
getElement('pause-resume', HTMLButtonElement).addEventListener('click', () =>
  fullscreen.restoreIfLost(),
);
document.addEventListener('fullscreenchange', () => {
  optionsOverlay.setFullscreen(fullscreen.isActive);
  // Sortir du plein écran (souvent avec Échap, que le jeu ne reçoit alors pas) met la partie
  // en pause : sinon on reprendrait la main en pleine horde. Le plein écran sera remis à la
  // reprise (clic sur « Reprendre » ou P).
  if (!fullscreen.isActive && game.notifyFullscreenExit()) {
    fullscreen.rememberToRestore();
    pauseOverlay.setResumeFullscreen(true);
  }
});

// Menu de test (F2) : seulement avec `npm run dev`. Dans le build, `import.meta.env.DEV` vaut
// false et Vite retire ce code : un joueur ne peut pas l'ouvrir.
const devPanel = import.meta.env.DEV
  ? new DevPanel(getElement('dev-panel', HTMLDivElement))
  : undefined;

/**
 * Lance une partie neuve. "Rejouer" rappelle cette fonction : on recrée une scène entière
 * plutôt que de remettre à zéro l'ancienne, ce qui garantit qu'aucun état ne fuit d'une partie
 * à l'autre (ennemis, timer, PV...). Le perso choisi est gardé pour "Rejouer".
 */
let character: CharacterDef = DEFAULT_CHARACTER;
/** Arme de départ choisie : « Rejouer » relance avec le même perso et la même arme */
let startWeapon: WeaponDef = DEFAULT_CHARACTER.weapon;
/** Dernière partie lancée dans la run de malédiction : gardé pour « Rejouer » */
let cursed = false;

// Sprites : chargés en arrière-plan pendant que le menu s'affiche (le jeu n'attend pas).
// Une partie lancée avant la fin du chargement, ou une image introuvable : formes simples.
let sprites: SpriteAtlas | null = null;
// Les monstres faits maison sont collés sous l'atlas du pack ; s'ils manquent, le pack seul suffit
// (chaque ennemi concerné reprend son apparence de secours, voir `fallback` dans data/sprites.ts).
// Le golem (pack sous licence, absent d'un clone du dépôt) : même principe, démon en armure sinon.
const optionalAtlas = (urls: { image: string; list: string }, what: string) =>
  SpriteAtlas.load(urls.image, urls.list).catch((error: unknown) => {
    console.warn(`${what} non chargé, apparence de secours à la place :`, error);
    return null;
  });
const spritesLoading = Promise.all([
  SpriteAtlas.load(ATLAS_URLS.image, ATLAS_URLS.list),
  optionalAtlas(MONSTERS_ATLAS_URLS, 'Atlas des monstres faits maison'),
  optionalAtlas(HEROES_ATLAS_URLS, 'Persos repeints'),
  optionalAtlas(SKINS_ATLAS_URLS, 'Apparences des persos'),
  ...GOLEM_ATLAS_URLS.map((urls) => optionalAtlas(urls, 'Golem')),
])
  .then(([pack, ...extras]) => {
    sprites = extras.reduce<SpriteAtlas>(
      (all, extra) => (extra ? SpriteAtlas.stack(all, extra) : all),
      pack,
    );
  })
  .catch((error: unknown) => {
    console.warn('Sprites non chargés, formes simples à la place :', error);
  });
let fx: SpriteAtlas | null = null;
const fxLoading = SpriteAtlas.load(FX_ATLAS_URLS.image, FX_ATLAS_URLS.list)
  .then((atlas) => {
    fx = atlas;
  })
  .catch((error: unknown) => {
    console.warn('Effets non chargés, formes simples à la place :', error);
  });
let effects: Partial<Record<EffectName, EffectSheet>> | null = null;
const effectNames = Object.keys(EFFECT_DIRS) as EffectName[];
// Chaque effet à part : un pack absent (Inferno, ignoré par git) ne prive pas le jeu des autres.
const effectsLoading = Promise.allSettled(
  effectNames.map((name) => EffectSheet.load(EFFECT_DIRS[name])),
).then((results) => {
  const loaded: Partial<Record<EffectName, EffectSheet>> = {};
  results.forEach((result, i) => {
    const name = effectNames[i];
    if (!name) return;
    if (result.status === 'fulfilled') loaded[name] = result.value;
    else
      console.warn(`Effet « ${name} » non chargé, dessin de secours à la place :`, result.reason);
  });
  effects = loaded;
});
// Barres de PV : pack Dark Ages (ignoré par git). Absent : rectangles, sans bloquer « Jouer ».
let hpBars: HpBarSkin | null = null;
const hpBarsLoading = Promise.all([loadImage(HP_BAR_URLS.frame), loadImage(HP_BAR_URLS.fill)])
  .then(([frame, fill]) => {
    hpBars = { frame, fill };
  })
  .catch((error: unknown) => {
    console.warn('Barres de PV du pack non chargées, rectangles à la place :', error);
  });
// Boucliers des résistances (pack Raven, ignoré par git) au-dessus des élites. Absents : rien.
let resistIcons: ResistIcons | null = null;
const resistIconsLoading = Promise.all(
  [RESIST_ICONS, RESIST_DOWN_ICONS].flatMap((names) =>
    RESIST_TYPES.map((t) => loadImage(ravenIconUrl(names[t]))),
  ),
)
  .then(([physical, magical, physicalDown, magicalDown]) => {
    if (!physical || !magical) return;
    const down =
      physicalDown && magicalDown ? { physical: physicalDown, magical: magicalDown } : undefined;
    resistIcons = { physical, magical, down };
  })
  .catch((error: unknown) => {
    console.warn('Icônes de résistance non chargées :', error);
  });
// Icônes dessinées comme sprites d'armes (`iconSprite` : la hache de la Guillotine). Absentes :
// le sprite du pack de la super mutation.
const weaponIcons = new Map<string, CanvasImageSource>();
const weaponIconsLoading = Promise.all(
  [
    ...WEAPON_LIST.flatMap((w) => w.mutations ?? [])
      .filter((m) => m.superMutation.iconSprite)
      .map((m) => weaponIconId(m.id, true)),
    // Reliques des armes rares
    ...RARE_WEAPONS.map((w) => w.id),
  ].map(async (id) => {
    weaponIcons.set(id, await loadImage(ravenIconUrl(id)));
  }),
).catch((error: unknown) => {
  console.warn("Icônes d'armes non chargées, sprites du pack à la place :", error);
});
// « Jouer » reste grisé jusqu'ici. Chaque chargement attrape déjà son erreur : un fichier manquant
// débloque quand même le bouton (partie en formes simples) au lieu de le griser pour toujours.
let assetsReady = false;
void Promise.allSettled([
  spritesLoading,
  fxLoading,
  effectsLoading,
  hpBarsLoading,
  resistIconsLoading,
  weaponIconsLoading,
]).then(() => {
  assetsReady = true;
});

// Son : bruitages chargés en arrière-plan comme les sprites (un son pas encore prêt est muet),
// musiques chargées au premier besoin. Volumes appliqués par applySettings().
const sfx = new AudioEngine<SfxName>(SFX_COMPRESSOR, {
  sfx: SFX_BASE_VOLUME,
  music: MUSIC_BASE_VOLUME,
});
void sfx.load(SFX_DIR, SFX_EXTENSION, SFX);
const music = sfx.createMusicPlayer(MUSIC, (name) => `${MUSIC_DIR}${name}${MUSIC_EXTENSION}`, {
  fade: MUSIC_FADE,
  duck: MUSIC_PAUSE_DUCK,
});
music.preload('victory');
music.preload('defeat');

/** Le bouton (actif) sous un élément de la page, ou null. */
function buttonOf(target: EventTarget | null): HTMLButtonElement | null {
  const button = target instanceof Element ? target.closest('button') : null;
  return button && !button.disabled ? button : null;
}

// Sons de l'interface pour tous les boutons des menus, écoutés une seule fois sur la page
// (au lieu d'un écouteur par bouton, recréés à chaque affichage des menus).
document.addEventListener('mouseover', (event) => {
  const button = buttonOf(event.target);
  // Passer d'un morceau du bouton à un autre (icône → texte) n'est pas un nouveau survol.
  if (button && button !== buttonOf(event.relatedTarget)) sfx.play('ui-hover');
});
document.addEventListener('click', (event) => {
  const button = buttonOf(event.target);
  // Cartes de level up : le son part dans GameScene (pour que les touches 1-2-3 sonnent aussi).
  if (button && !button.classList.contains('choice')) sfx.play('ui-click');
});

/**
 * Essai : http://localhost:5173/?tout débloque tous les persos et toutes les armes (dev seulement,
 * absent du build ; le profil n'est jamais modifié pour autant).
 */
const UNLOCK_ALL = import.meta.env.DEV && new URLSearchParams(location.search).has('tout');

/**
 * Run de malédiction : dans le profil. Essai (dev) : http://localhost:5173/?tout&cran=3 la commence
 * à ce cran, compte aussi les parties de test (menu F2), et n'écrit rien dans le profil.
 */
const DEV_CURSE = import.meta.env.DEV
  ? Math.min(4, Math.floor(Number(new URLSearchParams(location.search).get('cran') ?? 0)))
  : 0;
const curseRun: CurseRunState =
  DEV_CURSE > 0 ? { curseRun: DEV_CURSE - 1, curseRunsWon: 0 } : profile;

const wardrobe = new Wardrobe(profile, UNLOCK_ALL);

/** Règles débloquées (toutes avec ?tout) */
function currentRules(): ReadonlySet<RuleId> {
  return UNLOCK_ALL ? new Set(RULES.map((r) => r.id)) : unlockedRules(profile);
}

/** La case « 4e carte » des Options n'existe qu'une fois la règle débloquée. */
function refreshRuleOptions(): void {
  optionsOverlay.setAvailable('fourthCard', currentRules().has('fourthCard'));
}

function startRun(
  chosen: CharacterDef = character,
  weapon: WeaponDef = startWeapon,
  inCurseRun = cursed,
): void {
  cursed = inCurseRun;
  character = chosen;
  startWeapon = weapon;
  const curse = cursed ? stakeCurseRun(curseRun) : 0;
  if (curse > 0) saveProfile();
  let won = false;
  // `>>> 0` : seed entière positive. Une nouvelle seed à chaque partie.
  const seed = Date.now() >>> 0;
  const skin = wardrobe.isWorn(character.id);
  const scene = new GameScene(
    {
      input,
      pauseOverlay,
      optionsOverlay,
      onSettingsChanged,
      endOverlay,
      levelUpOverlay,
      hud,
      debug,
      settings,
      // Cran gagné : on rechoisit perso et arme pour le suivant
      onRestart: () => (cursed && won ? showMenu(true) : startRun()),
      onMenu: () => showMenu(),
      onWon: (testRun) => {
        won = true;
        if (curse === 0 || (testRun && DEV_CURSE === 0)) return;
        winCurseRun(curseRun, curse);
        saveProfile();
      },
      onTestRun: () => {
        if (curse === 0 || won) return;
        refundCurseRun(curseRun, curse);
        saveProfile();
      },
      onRunEnd,
      newUnlocks: (report) => newlyUnlocked(profile, report),
      devPanel,
      ultiButton,
      sprites,
      fx,
      effects,
      hpBars,
      resistIcons,
      weaponIcons,
      sfx,
      music,
    },
    seed,
    {
      startWeapon,
      shopRanks: profile.shop,
      sprite: characterLook(character.id, skin),
      skin,
      characterId: character.id,
      baseStats: characterStats(character),
      ulti: character.ulti,
      // Lien de dev ?tout : toutes les armes au tirage
      lockedWeapons: UNLOCK_ALL ? new Set() : lockedWeaponIds(profile),
      rules: currentRules(),
      curse,
    },
  );
  game.setScene(scene);

  // En dev uniquement (absent du build) : la scène est accessible dans la console du navigateur
  // via `__scene`, pour inspecter l'état du jeu pendant le debug.
  if (import.meta.env.DEV) {
    Object.assign(window, { __scene: scene });
  }
}

/** Menu principal. Une scène neuve à chaque fois, comme pour les parties. */
function showMenu(continueCurseRun = false): void {
  game.setScene(
    new MenuScene({
      input,
      menuOverlay,
      optionsOverlay,
      profileOverlay,
      savePanel,
      saveTransfer: {
        exportText: () => exportProfile(profile),
        importText: importProfile,
        previous: () => save.previousProfile(),
        replace: (next) => {
          const saved = save.replaceProfile(profile, next);
          refreshRuleOptions(); // l'autre profil n'a pas forcément les mêmes règles
          return saved;
        },
      },
      characterOverlay,
      wardrobe,
      startWeaponOverlay,
      modeOverlay,
      curseRun,
      continueCurseRun,
      bestiaryOverlay,
      shopOverlay,
      hud,
      settings,
      profile,
      onSettingsChanged,
      onProfileChanged: saveProfile,
      onPlay: startRun,
      unlockAll: UNLOCK_ALL,
      sprites: () => sprites,
      music,
      assetsReady: () => assetsReady,
    }),
  );
}

/** Les réglages qui ne sont pas lus en direct par la partie s'appliquent ici. */
function applySettings(): void {
  debug.setFpsCounterVisible(settings.fpsCounter);
  sfx.setVolumes(settings.volumeMaster, settings.volumeMusic, settings.volumeSfx);
}

/** Un réglage vient de changer (écran Options) : on l'applique et on le sauvegarde. */
function onSettingsChanged(): void {
  applySettings();
  save.saveSettings(settings);
}

/** Partie terminée (mort ou victoire) : on l'ajoute au profil et on sauvegarde aussitôt. */
function onRunEnd(report: RunReport): void {
  recordRun(profile, report);
  saveProfile();
  refreshRuleOptions();
}

function saveProfile(): void {
  save.saveProfile(profile);
}

applySettings();
refreshRuleOptions();
showMenu();
game.start();
