import { describe, expect, it } from 'vitest';
import type { WeaponDef } from '../src/data/weapons';
import { CHARACTERS, type CharacterDef } from '../src/data/characters';
import { emptyProfile, type Profile } from '../src/data/profile';
import { exportProfile, importProfile } from '../src/save/transfer';
import type { ProfileTab } from '../src/ui/ProfileOverlay';
import type { SavePanelAction } from '../src/ui/SavePanel';
import { DEFAULT_SETTINGS, type Settings } from '../src/data/settings';
import { Wardrobe } from '../src/data/skins';
import { MenuScene } from '../src/scenes/MenuScene';
import type { CurseRunView, GameMode } from '../src/ui/ModeOverlay';
import type { MenuAction } from '../src/ui/MenuOverlay';
import type { OptionsAction } from '../src/ui/OptionsOverlay';
import type { ShopAction } from '../src/ui/ShopOverlay';

/** Faux menus et faux clavier : on simule un clic ou une touche, puis une update. */
function newMenu(profile: Profile = emptyProfile(), unlockAll = false, continueCurseRun = false) {
  const pressed = new Set<string>();
  const settings: Settings = { ...DEFAULT_SETTINGS };
  const ui = {
    menuVisible: false,
    optionsVisible: false,
    profileVisible: false,
    profileBack: false,
    profileTab: '',
    profileWeapon: null as string | null,
    profileWeaponClick: null as { weapon: string | null } | null,
    hudVisible: true,
    plays: 0,
    modeVisible: false,
    mode: null as CurseRunView | null,
    modeClick: null as GameMode | null,
    modeBack: false,
    /** Cran rappelé sur l'écran de l'arme */
    shownCurse: 0,
    playedCursed: false,
    /** Perso de la dernière partie lancée */
    played: null as CharacterDef | null,
    charactersVisible: false,
    characterClick: null as number | null,
    characterBack: false,
    /** Demande d'achat d'un perso affichée (id), réponse cliquée */
    askedBuy: null as string | null,
    /** Écran du choix de l'arme : visible, cartes montrées, clic, Retour */
    weaponsVisible: false,
    weaponCards: [] as string[],
    weaponClick: null as number | null,
    weaponBack: false,
    playedWeapon: null as WeaponDef | null,
    buyAnswer: null as 'buy' | 'cancel' | null,
    shopVisible: false,
    bestiaryVisible: false,
    bestiaryBack: false,
    /** Somme des pas demandés aux flèches */
    bestiaryMoves: 0,
    bestiaryRevealAll: false,
    shopRefreshes: 0,
    profileSaves: 0,
    saveClick: null as SavePanelAction | null,
    /** Dernier message de l'onglet Sauvegarde (texte exporté, confirmation ou message) */
    saveShown: '',
    saveConfirming: false,
    /** Profil copié avant la dernière écriture (faux GameSave) */
    previousProfile: null as Profile | null,
    shopClick: null as ShopAction | null,
    saves: 0,
    /** Bouton d'apparence cliqué (id du perso) */
    skinClick: null as string | null,
    menuClick: null as MenuAction | null,
    optionsClick: null as OptionsAction | null,
    /** Dernier état des cases affiché par l'écran Options */
    shown: null as Settings | null,
    /** État du bouton Jouer (null = jamais signalé) */
    playReady: null as boolean | null,
    /** Faux chargement des sprites et effets */
    assetsReady: true,
  };
  const scene = new MenuScene({
    input: { wasPressed: (codes) => codes.some((c) => pressed.has(c)) },
    menuOverlay: {
      show: () => (ui.menuVisible = true),
      hide: () => (ui.menuVisible = false),
      takeAction: () => {
        const a = ui.menuClick;
        ui.menuClick = null;
        return a;
      },
      setPlayReady: (r) => (ui.playReady = r),
    },
    optionsOverlay: {
      show: (s) => {
        ui.optionsVisible = true;
        ui.shown = { ...s };
      },
      hide: () => (ui.optionsVisible = false),
      refresh: (s) => (ui.shown = { ...s }),
      takeAction: () => {
        const a = ui.optionsClick;
        ui.optionsClick = null;
        return a;
      },
    },
    profileOverlay: {
      show: () => (ui.profileVisible = true),
      hide: () => (ui.profileVisible = false),
      takeTab: () => null,
      takeWeaponClick: () => {
        const c = ui.profileWeaponClick;
        ui.profileWeaponClick = null;
        return c;
      },
      showWeapon: (id: string | null) => (ui.profileWeapon = id),
      get weaponOpen() {
        return ui.profileWeapon !== null;
      },
      showTab: (tab: ProfileTab) => (ui.profileTab = tab),
      get currentTab(): ProfileTab {
        return (ui.profileTab || 'stats') as ProfileTab;
      },
      takeBack: () => {
        const b = ui.profileBack;
        ui.profileBack = false;
        return b;
      },
    },
    savePanel: {
      reset: () => {
        ui.saveShown = '';
        ui.saveConfirming = false;
      },
      takeAction: () => {
        const a = ui.saveClick;
        ui.saveClick = null;
        return a;
      },
      showExport: (text) => (ui.saveShown = text),
      askConfirm: (intro) => {
        ui.saveShown = intro;
        ui.saveConfirming = true;
      },
      showMessage: (message) => {
        ui.saveShown = message;
        ui.saveConfirming = false;
      },
    },
    saveTransfer: {
      exportText: () => exportProfile(profile),
      importText: importProfile,
      previous: () => ui.previousProfile,
      replace: (next) => {
        ui.previousProfile = structuredClone(profile);
        Object.assign(profile, structuredClone(next));
        ui.profileSaves++;
      },
    },
    characterOverlay: {
      show: () => (ui.charactersVisible = true),
      hide: () => (ui.charactersVisible = false),
      takeChoice: () => {
        const c = ui.characterClick;
        ui.characterClick = null;
        return c;
      },
      takeBack: () => {
        const b = ui.characterBack;
        ui.characterBack = false;
        return b;
      },
      takeSkin: () => {
        const id = ui.skinClick;
        ui.skinClick = null;
        return id;
      },
      askBuy: (c) => (ui.askedBuy = c.id),
      closeConfirm: () => (ui.askedBuy = null),
      takeAnswer: () => {
        const a = ui.buyAnswer;
        ui.buyAnswer = null;
        return a;
      },
    },
    startWeaponOverlay: {
      show: (views, _name, curse = 0) => {
        ui.shownCurse = curse;
        ui.weaponsVisible = true;
        ui.weaponCards = views.map((v) => `${v.kind}:${v.iconId}`);
      },
      hide: () => (ui.weaponsVisible = false),
      takeChoice: () => {
        const c = ui.weaponClick;
        ui.weaponClick = null;
        return c;
      },
      takeBack: () => {
        const b = ui.weaponBack;
        ui.weaponBack = false;
        return b;
      },
    },
    wardrobe: new Wardrobe(profile, unlockAll),
    startWeaponSeed: () => 7,
    modeOverlay: {
      draw: () => {},
      update: () => {},
      show: (run) => {
        ui.modeVisible = true;
        ui.mode = run;
      },
      hide: () => (ui.modeVisible = false),
      takeChoice: () => {
        const m = ui.modeClick;
        ui.modeClick = null;
        return m;
      },
      takeBack: () => {
        const b = ui.modeBack;
        ui.modeBack = false;
        return b;
      },
    },
    curseRun: profile,
    continueCurseRun,
    shopOverlay: {
      show: () => (ui.shopVisible = true),
      hide: () => (ui.shopVisible = false),
      refresh: () => ui.shopRefreshes++,
      takeAction: () => {
        const a = ui.shopClick;
        ui.shopClick = null;
        return a;
      },
    },
    bestiaryOverlay: {
      show: (_profile, revealAll = false) => {
        ui.bestiaryVisible = true;
        ui.bestiaryRevealAll = revealAll;
      },
      hide: () => (ui.bestiaryVisible = false),
      takeBack: () => {
        const b = ui.bestiaryBack;
        ui.bestiaryBack = false;
        return b;
      },
      move: (step) => (ui.bestiaryMoves += step),
      draw: () => undefined,
    },
    hud: { setVisible: (v) => (ui.hudVisible = v) },
    settings,
    profile,
    onProfileChanged: () => ui.profileSaves++,
    onSettingsChanged: () => ui.saves++,
    onPlay: (c, w, cursed) => {
      ui.playedCursed = cursed;
      ui.plays++;
      ui.played = c;
      ui.playedWeapon = w;
    },
    assetsReady: () => ui.assetsReady,
    unlockAll,
  });
  const press = (code: string) => {
    pressed.add(code);
    scene.update();
    pressed.clear();
  };
  scene.enter();
  return { scene, ui, press, settings };
}

describe('MenuScene', () => {
  it("affiche le menu et masque le HUD à l'entrée, masque tout à la sortie", () => {
    const { scene, ui } = newMenu();
    expect(ui.menuVisible).toBe(true);
    expect(ui.optionsVisible).toBe(false);
    expect(ui.hudVisible).toBe(false);
    scene.exit();
    expect(ui.menuVisible).toBe(false);
  });

  it('sprites pas chargés : Jouer grisé, ni clic ni Entrée ne lancent rien ; le reste marche', () => {
    const { scene, ui, press } = newMenu();
    ui.assetsReady = false;
    scene.update();
    expect(ui.playReady).toBe(false);
    ui.menuClick = 'play';
    scene.update();
    press('Enter');
    expect(scene.currentScreen).toBe('main');
    // Options reste accessible pendant le chargement.
    ui.menuClick = 'options';
    scene.update();
    expect(scene.currentScreen).toBe('options');
  });

  it('chargement fini pendant que le menu est affiché : Jouer se débloque', () => {
    const { scene, ui, press } = newMenu();
    ui.assetsReady = false;
    scene.update();
    ui.assetsReady = true;
    scene.update();
    expect(ui.playReady).toBe(true);
    press('Enter');
    expect(scene.currentScreen).toBe('mode');
  });

  it('attend sans rien faire tant que le joueur ne valide pas', () => {
    const { scene, ui, press } = newMenu();
    for (let i = 0; i < 60; i++) scene.update();
    press('KeyR');
    expect(ui.plays).toBe(0);
  });

  it('Jouer (clic, Entrée ou Espace) ouvre le choix de la partie, puis du perso, sans la lancer', () => {
    for (const how of ['click', 'Enter', 'Space']) {
      const { scene, ui, press } = newMenu();
      if (how === 'click') {
        ui.menuClick = 'play';
        scene.update();
      } else press(how);
      expect(ui.modeVisible).toBe(true);
      ui.modeClick = 'normal';
      scene.update();
      expect(ui.modeVisible).toBe(false);
      expect(scene.currentScreen).toBe('characters');
      expect(ui.charactersVisible).toBe(true);
      expect(ui.plays).toBe(0);
    }
  });
});

describe('MenuScene — choix du perso', () => {
  function inCharacters(profile?: Profile, unlockAll = false) {
    const ctx = newMenu(profile, unlockAll);
    ctx.ui.menuClick = 'play';
    ctx.scene.update();
    ctx.ui.modeClick = 'normal';
    ctx.scene.update();
    return ctx;
  }

  it('touche 1 ou clic sur un perso : choix de son arme ; puis touche ou clic : la partie, une fois', () => {
    const { scene, ui, press } = inCharacters();
    press('Digit1');
    expect(ui.plays).toBe(0);
    expect(scene.currentScreen).toBe('weapons');
    // 4 cartes, l'arme de prédilection (Trait) d'abord, avec son badge
    expect(ui.weaponCards).toHaveLength(4);
    expect(ui.weaponCards[0]).toBe('startFavorite:arcaneBolt');
    press('Digit1');
    expect(ui.plays).toBe(1);
    expect(ui.played).toBe(CHARACTERS[0]);
    expect(ui.playedWeapon?.id).toBe('arcaneBolt');

    const other = inCharacters();
    other.ui.characterClick = 0;
    other.scene.update();
    other.ui.weaponClick = 2;
    other.scene.update();
    other.scene.update();
    expect(other.ui.plays).toBe(1);
    expect(other.ui.playedWeapon?.id).toBe(other.ui.weaponCards[2]?.split(':')[1]);
  });

  it('choix de l’arme : seulement des armes débloquées ; Retour ou Échap revient aux persos', () => {
    const { scene, ui, press } = inCharacters();
    press('Digit1');
    // Profil vide : les 4 armes de départ
    expect(ui.weaponCards.map((c) => c.split(':')[1]).sort()).toEqual([
      'arcaneBolt',
      'burningAura',
      'runicOrbs',
      'sword',
    ]);
    press('Escape');
    expect(scene.currentScreen).toBe('characters');
    expect(ui.weaponsVisible).toBe(false);
    press('Digit1');
    ui.weaponBack = true;
    scene.update();
    expect(scene.currentScreen).toBe('characters');
    expect(ui.plays).toBe(0);
  });

  it('un perso verrouillé ne se lance pas', () => {
    const { ui, press } = inCharacters();
    press('Digit2'); // Pyromancien, profil vide
    press('Digit3'); // Runiste
    expect(ui.plays).toBe(0);
  });

  it('lien de dev ?tout : un perso verrouillé se lance, sans toucher au profil', () => {
    const profile = emptyProfile();
    const { ui, press } = inCharacters(profile, true);
    press('Digit8'); // Tempêtiste
    press('Digit1');
    expect(ui.played?.id).toBe('stormcaller');
    expect(profile).toEqual(emptyProfile());
    expect(ui.profileSaves).toBe(0);
  });

  it('perso verrouillé avec assez d’or : achat proposé ; Acheter le débloque et sauvegarde', () => {
    const profile = emptyProfile();
    profile.gold = 1000;
    const { ui, press, scene } = inCharacters(profile);
    press('Digit5'); // Archère : perso + Arc = 550 or
    expect(ui.askedBuy).toBe('archer');
    expect(ui.plays).toBe(0);
    ui.buyAnswer = 'buy';
    scene.update();
    expect(profile.gold).toBe(450);
    expect(profile.unlockedCharacters).toContain('archer');
    expect(profile.unlockedWeapons).toContain('bow');
    expect(ui.profileSaves).toBe(1);
    press('Digit5');
    press('Digit1');
    expect(ui.played?.id).toBe('archer');
  });

  it('achat annulé (bouton ou Échap) : rien ne change ; trop cher : rien n’est proposé', () => {
    const profile = emptyProfile();
    profile.gold = 300;
    const { ui, press } = inCharacters(profile);
    press('Digit3'); // Runiste : 300 or
    expect(ui.askedBuy).toBe('runist');
    press('Escape');
    expect(ui.askedBuy).toBeNull();
    expect(ui.charactersVisible).toBe(true); // Échap ferme la question, pas l'écran
    press('Digit5'); // Archère : 550, trop cher
    expect(ui.askedBuy).toBeNull();
    expect(profile.gold).toBe(300);
    expect(ui.profileSaves).toBe(0);
  });

  it('un perso débloqué se lance ; sa 1re carte est son arme de prédilection', () => {
    const profile = emptyProfile();
    profile.unlockedCharacters.push('runist');
    const { ui, press } = inCharacters(profile);
    press('Digit3');
    press('Digit1');
    expect(ui.played?.id).toBe('runist');
    expect(ui.playedWeapon?.id).toBe('runicOrbs');
  });

  it('Retour ou Échap revient au choix de la partie, puis au menu principal', () => {
    const { scene, ui, press } = inCharacters();
    ui.characterBack = true;
    scene.update();
    expect(scene.currentScreen).toBe('mode');
    press('KeyR'); // rien
    ui.modeBack = true;
    scene.update();
    expect(scene.currentScreen).toBe('main');
  });
});

describe('MenuScene — Options', () => {
  function inOptions() {
    const ctx = newMenu();
    ctx.ui.menuClick = 'options';
    ctx.scene.update();
    return ctx;
  }

  it('le bouton Options ouvre l’écran Options avec les réglages actuels', () => {
    const { scene, ui, settings } = inOptions();
    expect(scene.currentScreen).toBe('options');
    expect(ui.optionsVisible).toBe(true);
    expect(ui.menuVisible).toBe(false);
    expect(ui.shown).toEqual(settings);
  });

  it('cocher une case change le réglage, met l’affichage à jour et sauvegarde', () => {
    const { scene, ui, settings } = inOptions();
    ui.optionsClick = { kind: 'toggle', key: 'damageNumbers' };
    scene.update();
    expect(settings.damageNumbers).toBe(false);
    expect(ui.shown?.damageNumbers).toBe(false);
    expect(ui.saves).toBe(1);
  });

  it('Entrée ne lance pas de partie depuis les Options', () => {
    const { ui, press } = inOptions();
    press('Enter');
    expect(ui.plays).toBe(0);
  });

  it('Retour (bouton ou Échap) revient au menu principal', () => {
    const { scene, ui, press } = inOptions();
    ui.optionsClick = { kind: 'back' };
    scene.update();
    expect(scene.currentScreen).toBe('main');
    expect(ui.menuVisible).toBe(true);
    expect(ui.optionsVisible).toBe(false);

    ui.menuClick = 'options';
    scene.update();
    press('Escape');
    expect(scene.currentScreen).toBe('main');
  });
});

describe('MenuScene — Profil', () => {
  it('le bouton Profil ouvre l’écran Profil ; Retour ou Échap revient au menu', () => {
    const { scene, ui, press } = newMenu();
    ui.menuClick = 'profile';
    scene.update();
    expect(scene.currentScreen).toBe('profile');
    expect(ui.profileVisible).toBe(true);
    expect(ui.menuVisible).toBe(false);

    ui.profileBack = true;
    scene.update();
    expect(scene.currentScreen).toBe('main');
    expect(ui.menuVisible).toBe(true);

    ui.menuClick = 'profile';
    scene.update();
    press('Escape');
    expect(scene.currentScreen).toBe('main');
    expect(ui.plays).toBe(0);
  });

  it('flèches : Statistiques, Dernières parties, Déblocages, Sauvegarde, sans boucler', () => {
    const { scene, ui, press } = newMenu();
    ui.menuClick = 'profile';
    scene.update();
    press('ArrowRight');
    expect(ui.profileTab).toBe('history');
    press('ArrowRight');
    expect(ui.profileTab).toBe('feats');
    press('ArrowRight');
    expect(ui.profileTab).toBe('save');
    press('ArrowRight');
    expect(ui.profileTab).toBe('save');
    press('ArrowLeft');
    press('ArrowLeft');
    press('ArrowLeft');
    expect(ui.profileTab).toBe('stats');
    expect(scene.currentScreen).toBe('profile');
  });

  it('clic sur une arme : son détail ; Échap le ferme, puis quitte le Profil', () => {
    const { scene, ui, press } = newMenu();
    ui.menuClick = 'profile';
    scene.update();
    ui.profileWeaponClick = { weapon: 'burningAura' };
    scene.update();
    expect(ui.profileWeapon).toBe('burningAura');
    press('Escape');
    expect(ui.profileWeapon).toBe(null);
    expect(scene.currentScreen).toBe('profile');
    press('Escape');
    expect(scene.currentScreen).toBe('main');
  });
});

describe('MenuScene — boutique', () => {
  it('acheter retire l’or, monte le rang, sauvegarde ; trop cher : rien ne se passe', () => {
    const profile = emptyProfile();
    profile.gold = 60;
    const { scene, ui } = newMenu(profile);
    ui.menuClick = 'shop';
    scene.update();
    expect(scene.currentScreen).toBe('shop');
    expect(ui.shopVisible).toBe(true);

    ui.shopClick = { kind: 'buy', id: 'startVitality' }; // 50 or
    scene.update();
    expect(profile.gold).toBe(10);
    expect(profile.shop.startVitality).toBe(1);
    expect(ui.profileSaves).toBe(1);

    ui.shopClick = { kind: 'buy', id: 'startVitality' }; // rang 2 : 100 or, pas assez
    scene.update();
    expect(profile.gold).toBe(10);
    expect(profile.shop.startVitality).toBe(1);
    expect(ui.profileSaves).toBe(1);
  });

  it('Retour ou Échap revient au menu', () => {
    const { scene, ui, press } = newMenu();
    ui.menuClick = 'shop';
    scene.update();
    press('Escape');
    expect(scene.currentScreen).toBe('main');
  });
});

describe('MenuScene — bestiaire', () => {
  it('s’ouvre depuis le menu, les flèches changent de fiche, Échap et Retour reviennent', () => {
    const { scene, ui, press } = newMenu();
    ui.menuClick = 'bestiary';
    scene.update();
    expect(scene.currentScreen).toBe('bestiary');
    expect(ui.bestiaryVisible).toBe(true);
    expect(ui.menuVisible).toBe(false);
    expect(ui.bestiaryRevealAll).toBe(false);

    press('ArrowRight');
    expect(ui.bestiaryMoves).toBe(1);
    press('ArrowLeft');
    expect(ui.bestiaryMoves).toBe(0);

    press('Escape');
    expect(scene.currentScreen).toBe('main');
    expect(ui.bestiaryVisible).toBe(false);

    ui.menuClick = 'bestiary';
    scene.update();
    ui.bestiaryBack = true;
    scene.update();
    expect(scene.currentScreen).toBe('main');
  });

  it('ne modifie jamais le profil, même avec tout révélé (?tout)', () => {
    const profile = emptyProfile();
    const { scene, ui } = newMenu(profile, true);
    ui.menuClick = 'bestiary';
    scene.update();
    expect(ui.bestiaryRevealAll).toBe(true);
    expect(profile).toEqual(emptyProfile());
    expect(ui.profileSaves).toBe(0);
  });
});

describe('MenuScene — onglet Sauvegarde', () => {
  function inProfile(profile: Profile = emptyProfile()) {
    const ctx = newMenu(profile);
    ctx.ui.menuClick = 'profile';
    ctx.scene.update();
    return ctx;
  }

  it('Copier : montre le texte exporté du profil', () => {
    const profile = emptyProfile();
    profile.gold = 77;
    const { scene, ui } = inProfile(profile);
    ui.saveClick = { kind: 'export' };
    scene.update();
    expect(importProfile(ui.saveShown)).toEqual(profile);
  });

  it('un texte importé ne remplace le profil qu’après confirmation', () => {
    const other = emptyProfile();
    other.runs = 12;
    const profile = emptyProfile();
    const { scene, ui } = inProfile(profile);
    ui.saveClick = { kind: 'import', text: exportProfile(other) };
    scene.update();
    expect(ui.saveConfirming).toBe(true);
    expect(profile.runs).toBe(0);
    ui.saveClick = { kind: 'confirm' };
    scene.update();
    expect(profile.runs).toBe(12);
    expect(ui.profileSaves).toBe(1);
    expect(ui.saveShown).toBe('Sauvegarde chargée.');
  });

  it('Annuler ou Échap : rien n’est remplacé, on reste dans le Profil', () => {
    const other = emptyProfile();
    other.runs = 12;
    const profile = emptyProfile();
    const { scene, ui, press } = inProfile(profile);
    ui.saveClick = { kind: 'import', text: exportProfile(other) };
    scene.update();
    press('Escape');
    expect(scene.currentScreen).toBe('profile');
    expect(ui.saveConfirming).toBe(false);
    ui.saveClick = { kind: 'confirm' };
    scene.update();
    expect(profile.runs).toBe(0);
    expect(ui.profileSaves).toBe(0);
  });

  it('un texte qui n’est pas une sauvegarde est refusé avec un message', () => {
    const { scene, ui } = inProfile();
    ui.saveClick = { kind: 'import', text: 'bonjour' };
    scene.update();
    expect(ui.saveConfirming).toBe(false);
    expect(ui.saveShown).toContain('pas une sauvegarde');
  });

  it('Restaurer la précédente : confirmée aussi ; sans copie, un message', () => {
    const profile = emptyProfile();
    const { scene, ui } = inProfile(profile);
    ui.saveClick = { kind: 'restore' };
    scene.update();
    expect(ui.saveShown).toBe('Pas encore de copie précédente.');
    const previous = emptyProfile();
    previous.victories = 3;
    ui.previousProfile = previous;
    ui.saveClick = { kind: 'restore' };
    scene.update();
    expect(ui.saveConfirming).toBe(true);
    ui.saveClick = { kind: 'confirm' };
    scene.update();
    expect(profile.victories).toBe(3);
  });
});

describe('MenuScene — run de malédiction', () => {
  it('choisie, elle passe à la partie ; l’écran de l’arme rappelle son cran', () => {
    const { scene, ui } = newMenu({ ...emptyProfile(), victories: 1, curseRun: 2 });
    ui.menuClick = 'play';
    scene.update();
    expect(scene.currentScreen).toBe('mode');
    expect(ui.mode).toEqual({ unlocked: true, level: 3, runsWon: 0 });
    ui.modeClick = 'curse';
    scene.update();
    ui.characterClick = 0;
    scene.update();
    expect(ui.shownCurse).toBe(3);
    ui.weaponClick = 0;
    scene.update();
    expect(ui.playedCursed).toBe(true);
  });

  it('jamais gagné : refusée ; la partie normale est sans malédiction', () => {
    const { scene, ui, press } = newMenu();
    ui.menuClick = 'play';
    scene.update();
    press('Digit2');
    expect(scene.currentScreen).toBe('mode');
    press('Digit1');
    ui.characterClick = 0;
    scene.update();
    expect(ui.shownCurse).toBe(0);
    ui.weaponClick = 0;
    scene.update();
    expect(ui.playedCursed).toBe(false);
  });

  it('cran gagné : le menu s’ouvre sur les persos ; retour possible jusqu’à l’accueil', () => {
    const profile = { ...emptyProfile(), victories: 1, curseRun: 1 };
    const { scene, ui, press } = newMenu(profile, false, true);
    expect(scene.currentScreen).toBe('characters');
    ui.characterClick = 0;
    scene.update();
    expect(ui.shownCurse).toBe(2);
    press('Escape');
    press('Escape');
    expect(scene.currentScreen).toBe('mode');
    press('Escape');
    expect(scene.currentScreen).toBe('main');
  });
});

describe('apparence d’un perso', () => {
  it('un clic la met et sauvegarde, sans lancer de partie ; verrouillée : rien', () => {
    const profile = { ...emptyProfile(), characterVictories: { arcanist: 1 } };
    const { scene, ui, press } = newMenu(profile);
    press('Enter');
    press('Enter');
    expect(scene.currentScreen).toBe('characters');
    ui.skinClick = 'arcanist';
    scene.update();
    expect(profile.wornSkins).toEqual(['arcanist']);
    expect(ui.profileSaves).toBe(1);
    ui.skinClick = 'pyromancer';
    scene.update();
    expect(profile.wornSkins).toEqual(['arcanist']);
    expect(ui.profileSaves).toBe(1);
    expect(scene.currentScreen).toBe('characters');
  });
});
