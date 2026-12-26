import { RARE_RELIC } from '../src/data/rareWeapons';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { describe, expect, it } from 'vitest';
import { FURNITURE } from '../src/data/furniture';
import { makeHeadlessDeps } from '../sim/headlessDeps';
import { CONTACT_HIT_COOLDOWN } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { PLAYER_DEATH } from '../src/data/feel';
import { PLAYER_BASE } from '../src/data/player';
import { GameScene } from '../src/scenes/GameScene';
import { DEFAULT_SETTINGS } from '../src/data/settings';
import { WEAPON_LIST, WEAPONS, weaponFinalLevel, weaponMaxLevel } from '../src/data/weapons';
import { MAX_PASSIVES, MAX_WEAPONS, MAXED_XP_MULT, REROLLS_PER_RUN } from '../src/data/progression';
import { availableUpgrades, choiceKey } from '../src/systems/upgrades';
import { PASSIVES } from '../src/data/upgrades';
import { BOSS_ABILITIES } from '../src/data/waves';
import { Weapon } from '../src/entities/Weapon';
import { fakeCanvasContext } from '../sim/fakeCanvas';
import type { DevAction, DevView } from '../src/ui/DevPanel';

const DT = 1 / 60;

/** Faux objets (sim/headlessDeps.ts) + `press` : appuie sur une touche pendant une update. */
function makeDeps() {
  const { deps, ui, pressed } = makeHeadlessDeps();
  const press = (code: string, scene: GameScene) => {
    pressed.add(code);
    scene.update(DT);
    pressed.clear();
  };
  return { deps, ui, press };
}

/**
 * `armed: false` retire les armes : utile pour tester le contact sans que l'arme tue l'ennemi.
 * `runDuration` raccourcit la partie (s) pour tester la victoire sans simuler 10 minutes.
 */
function newScene({
  armed = true,
  runDuration,
  seed = 1234,
}: { armed?: boolean; runDuration?: number; seed?: number } = {}) {
  const ctx = makeDeps();
  const scene = new GameScene(ctx.deps, seed, runDuration ? { runDuration } : {});
  if (!armed) scene.weapons.length = 0;
  scene.enter();
  return { scene, ...ctx };
}

/** Place un ennemi collé au joueur. */
function enemyOnPlayer(scene: GameScene) {
  const e = scene.enemies.acquire();
  if (!e) throw new Error();
  e.spawn(ENEMY_TYPES.basic, scene.player.x + 5, scene.player.y);
}

/** Pas d'updates de l'animation de mort (le perso rétrécit, puis l'écran de fin). */
const DEATH_STEPS = Math.ceil(PLAYER_DEATH.duration / DT) + 1;

/** Tue le joueur (un ennemi au contact à 1 PV) et joue l'animation de mort jusqu'à l'écran de fin. */
function killPlayer(scene: GameScene) {
  scene.player.hp = 1;
  enemyOnPlayer(scene);
  scene.update(DT);
  for (let i = 0; i < DEATH_STEPS && !scene.isOver; i++) scene.update(DT);
}

describe('GameScene — dégâts et mort', () => {
  it('un ennemi au contact blesse le joueur', () => {
    const { scene } = newScene({ armed: false });
    enemyOnPlayer(scene);
    scene.update(DT);
    expect(scene.player.hp).toBe(PLAYER_BASE.maxHp - ENEMY_TYPES.basic.contactDamage);
  });

  it('plusieurs ennemis au contact : chacun frappe (délais indépendants)', () => {
    const { scene } = newScene({ armed: false });
    for (let i = 0; i < 4; i++) enemyOnPlayer(scene);
    const tank = scene.enemies.acquire();
    tank?.spawn(ENEMY_TYPES.tank, scene.player.x - 5, scene.player.y);
    scene.update(DT);
    expect(scene.player.hp).toBe(
      PLAYER_BASE.maxHp - 4 * ENEMY_TYPES.basic.contactDamage - ENEMY_TYPES.tank.contactDamage,
    );
  });

  it('un même ennemi ne refrappe qu’après CONTACT_HIT_COOLDOWN', () => {
    const { scene } = newScene({ armed: false });
    // Sans régénération : on compare des PV exacts, seul le délai de coup est testé ici.
    scene.player.regen = 0;
    enemyOnPlayer(scene);
    scene.update(DT);
    const afterFirstHit = scene.player.hp;
    expect(afterFirstHit).toBe(PLAYER_BASE.maxHp - ENEMY_TYPES.basic.contactDamage);

    // Juste avant la fin du délai : pas de nouveau coup.
    const stepsBefore = Math.floor(CONTACT_HIT_COOLDOWN / DT) - 2;
    for (let i = 0; i < stepsBefore; i++) scene.update(DT);
    expect(scene.player.hp).toBe(afterFirstHit);

    // Une fois le délai écoulé : il refrappe.
    for (let i = 0; i < 4; i++) scene.update(DT);
    expect(scene.player.hp).toBe(afterFirstHit - ENEMY_TYPES.basic.contactDamage);
  });

  it('à 0 PV : tout se fige, le perso rétrécit, puis écran de mort avec le temps survécu', () => {
    const { scene, ui } = newScene();
    for (let i = 0; i < 30; i++) scene.update(DT); // un peu de temps de survie
    scene.player.hp = 1;
    enemyOnPlayer(scene);
    scene.update(DT);
    // Animation de mort : pas encore d'écran de fin, rien ne bouge, le perso rétrécit.
    expect(scene.isOver).toBe(false);
    const x = scene.player.x;
    const count = scene.enemies.activeCount;
    const enemy = scene.enemies.items.find((e) => e.active);
    const ex = enemy?.x;
    for (let i = 0; i < Math.round((PLAYER_DEATH.hold + PLAYER_DEATH.shrink / 2) / DT); i++) {
      scene.update(DT);
    }
    expect(scene.isOver).toBe(false);
    expect(scene.player.deathScale).toBeGreaterThan(0);
    expect(scene.player.deathScale).toBeLessThan(1);
    expect(enemy?.x).toBe(ex);
    for (let i = 0; i < DEATH_STEPS && !scene.isOver; i++) scene.update(DT);
    expect(scene.isOver).toBe(true);
    expect(scene.player.deathScale).toBe(0);
    expect(ui.end?.victory).toBe(false);
    expect(ui.end?.time).toBeGreaterThan(0);

    for (let i = 0; i < 120; i++) scene.update(DT);
    expect(scene.player.x).toBe(x);
    expect(scene.enemies.activeCount).toBe(count); // plus de spawn
  });

  it('R après la mort demande à rejouer ; R avant la mort ne fait rien', () => {
    const { scene, ui, press } = newScene();
    press('KeyR', scene);
    expect(ui.restarts).toBe(0);

    killPlayer(scene);
    press('KeyR', scene);
    expect(ui.restarts).toBe(1);
  });

  it('M après la mort ramène au menu (M AZERTY = Semicolon) ; M en partie ne fait rien', () => {
    const { scene, ui, press } = newScene();
    expect(ui.hudVisible).toBe(true);
    press('KeyM', scene);
    expect(ui.menus).toBe(0);

    killPlayer(scene);
    press('Semicolon', scene);
    expect(ui.menus).toBe(1);
  });

  it('la pause est désactivée après la mort', () => {
    const { scene, ui, press } = newScene();
    killPlayer(scene);
    press('Escape', scene);
    expect(ui.paused).toBe(false);
  });
});

describe('GameScene — gemme verte du basique', () => {
  it('environ une gemme de basique sur deux est verte et vaut double', () => {
    const { scene } = newScene();
    // Aimant coupé : les gemmes restent au sol (sinon un level up figerait le test).
    scene.player.pickupRadius = 0;
    scene.player.hp = scene.player.maxHp = 1e9; // ne meurt pas pendant le test
    for (let n = 0; n < 40; n++) {
      const e = scene.enemies.acquire();
      e?.spawn(ENEMY_TYPES.basic, 300, 0);
      if (e) e.hp = 1;
      const before = scene.kills;
      for (let i = 0; i < 300 && scene.kills === before; i++) scene.update(DT);
    }
    const gems = scene.gems.gems.items.filter((g) => g.active);
    const green = gems.filter((g) => g.bonus);
    const blue = gems.filter((g) => !g.bonus);
    expect(green.length).toBeGreaterThan(8);
    expect(blue.length).toBeGreaterThan(8);
    for (const g of green) expect(g.value).toBe(2);
    for (const g of blue) expect(g.value).toBe(1);
  });

  it('les autres ennemis ne lâchent jamais de gemme verte', () => {
    const { scene } = newScene();
    scene.player.pickupRadius = 0;
    scene.player.hp = scene.player.maxHp = 1e9; // ne meurt pas pendant le test
    for (let n = 0; n < 20; n++) {
      scene.enemies.acquire()?.spawn(ENEMY_TYPES.fast, 300, 0);
      const before = scene.kills;
      for (let i = 0; i < 300 && scene.kills === before; i++) scene.update(DT);
    }
    expect(scene.gems.gems.items.some((g) => g.active && g.bonus)).toBe(false);
  });
});

describe('GameScene — combat', () => {
  it('l’arme tue un ennemi proche et le kill est compté', () => {
    const { scene } = newScene();
    scene.enemies.acquire()?.spawn(ENEMY_TYPES.fast, 200, 0);
    for (let i = 0; i < 60; i++) scene.update(DT);
    expect(scene.kills).toBeGreaterThanOrEqual(1);
    expect(scene.weapons[0]?.kills).toBe(scene.kills);
  });

  it('un ennemi touché flashe et un nombre de dégâts apparaît', () => {
    const { scene } = newScene();
    const tank = scene.enemies.acquire();
    tank?.spawn(ENEMY_TYPES.tank, 200, 0);
    let flashed = false;
    for (let i = 0; i < 60 && !flashed; i++) {
      scene.update(DT);
      flashed = (tank?.flashUntil ?? 0) > 0;
    }
    expect(flashed).toBe(true);
    expect(scene.damageNumbers.numbers.activeCount).toBeGreaterThan(0);
  });

  it('réglage « Nombres de dégâts » désactivé : flash, mais aucun nombre', () => {
    const { scene, deps } = newScene();
    deps.settings = { ...DEFAULT_SETTINGS, damageNumbers: false };
    const tank = scene.enemies.acquire();
    tank?.spawn(ENEMY_TYPES.tank, 200, 0);
    let flashed = false;
    for (let i = 0; i < 60 && !flashed; i++) {
      scene.update(DT);
      flashed = (tank?.flashUntil ?? 0) > 0;
    }
    expect(flashed).toBe(true);
    expect(scene.damageNumbers.numbers.activeCount).toBe(0);
  });

  it('un ennemi tué lâche sa gemme ; la ramasser donne son XP', () => {
    const { scene } = newScene();
    scene.enemies.acquire()?.spawn(ENEMY_TYPES.fast, 200, 0);
    for (let i = 0; i < 60 && scene.kills === 0; i++) scene.update(DT);
    expect(scene.kills).toBe(1);
    const gem = scene.gems.gems.items.find((g) => g.active);
    if (!gem) throw new Error('pas de gemme');
    expect(gem.value).toBe(ENEMY_TYPES.fast.xp);

    // Le joueur va vers la gemme : l'aimant fait le reste.
    scene.player.x = gem.x - 40;
    scene.player.y = gem.y;
    for (let i = 0; i < 60; i++) scene.update(DT);
    expect(scene.progression.totalXp).toBe(ENEMY_TYPES.fast.xp);
    expect(scene.gems.gems.activeCount).toBe(0);
  });

  it('un ennemi renforcé par la vague rapporte plus d’XP (× son multiplicateur)', () => {
    const { scene } = newScene();
    scene.enemies.acquire()?.spawn(ENEMY_TYPES.fast, 200, 0, 2);
    for (let i = 0; i < 90 && scene.kills === 0; i++) scene.update(DT);
    const gem = scene.gems.gems.items.find((g) => g.active);
    expect(gem?.value).toBe(ENEMY_TYPES.fast.xp * 2);
  });

  it('l’écran de mort affiche les kills', () => {
    const { scene, ui } = newScene();
    scene.enemies.acquire()?.spawn(ENEMY_TYPES.basic, 200, 0);
    for (let i = 0; i < 60; i++) scene.update(DT);
    killPlayer(scene);
    expect(scene.isOver).toBe(true);
    expect(ui.end?.kills).toBe(scene.kills);
    // Le détail par type (bestiaire) retombe sur le total
    const byType = Object.values(ui.end?.enemyKills ?? {});
    expect(byType.reduce((a, b) => a + b, 0)).toBe(scene.kills);
  });
});

describe('GameScene — level up', () => {
  /** Pose une gemme sous le joueur et laisse l'aimant la ramasser. */
  function giveXp(scene: GameScene, amount: number) {
    scene.gems.drop(scene.player.x + 5, scene.player.y, amount, scene.player.x, scene.player.y);
    for (let i = 0; i < 30 && !scene.isChoosingUpgrade; i++) scene.update(DT);
  }

  it('assez d’XP : le jeu se fige et 3 choix s’affichent', () => {
    const { scene, ui } = newScene({ armed: false });
    giveXp(scene, 15);
    expect(scene.progression.level).toBe(2);
    expect(scene.isChoosingUpgrade).toBe(true);
    expect(ui.levelUpShown?.level).toBe(2);
    expect(ui.levelUpShown?.titles).toHaveLength(3);

    // Pendant le choix, le temps ne passe pas et rien ne bouge.
    const e = scene.enemies.acquire();
    e?.spawn(ENEMY_TYPES.basic, 300, 0);
    const timeBefore = scene.player.x;
    for (let i = 0; i < 60; i++) scene.update(DT);
    expect(e?.x).toBe(300);
    expect(scene.player.x).toBe(timeBefore);
  });

  it('touche 1 : applique le 1er choix et reprend la partie', () => {
    const { scene, ui, press } = newScene({ armed: false });
    giveXp(scene, 15);
    const first = scene.currentChoices[0];
    press('Digit1', scene);
    expect(scene.isChoosingUpgrade).toBe(false);
    expect(ui.levelUpShown).toBeNull();
    if (first?.kind === 'passive') expect(scene.passiveLevels.get(first.passive.id)).toBe(1);
  });

  it('un clic sur une carte marche aussi', () => {
    const { scene, ui } = newScene({ armed: false });
    giveXp(scene, 15);
    ui.click = 2;
    scene.update(DT);
    expect(scene.isChoosingUpgrade).toBe(false);
  });

  it('R : relance les cartes (d’autres cartes), une relance en moins', () => {
    const { scene, ui, press } = newScene({ armed: false });
    giveXp(scene, 15);
    expect(ui.rerolls).toEqual({ left: REROLLS_PER_RUN, enabled: true });
    const before = scene.currentChoices.map(choiceKey);
    press('KeyR', scene);
    expect(scene.isChoosingUpgrade).toBe(true);
    expect(scene.rerollsLeft).toBe(REROLLS_PER_RUN - 1);
    expect(ui.rerolls?.left).toBe(REROLLS_PER_RUN - 1);
    // Au niveau 2 il reste largement assez d'options : aucune carte ne revient.
    const after = scene.currentChoices.map(choiceKey);
    expect(after).toHaveLength(3);
    for (const key of after) expect(before).not.toContain(key);
    expect(ui.restarts).toBe(0); // R ne relance pas la partie ici
  });

  it('le bouton de relance marche aussi ; plus de relance : rien ne change', () => {
    const { scene, ui } = newScene({ armed: false });
    giveXp(scene, 15);
    for (let i = 0; i < REROLLS_PER_RUN; i++) {
      ui.rerollClick = true;
      scene.update(DT);
    }
    expect(scene.rerollsLeft).toBe(0);
    expect(ui.rerolls?.enabled).toBe(false);
    const titles = scene.currentChoices.map((c) => c.title);
    ui.rerollClick = true;
    scene.update(DT);
    expect(scene.currentChoices.map((c) => c.title)).toEqual(titles);
    expect(scene.rerollsLeft).toBe(0);
  });

  it('plusieurs niveaux d’un coup : les écrans s’enchaînent', () => {
    const { scene, ui, press } = newScene({ armed: false });
    giveXp(scene, 15 + 25); // niveaux 2 et 3
    expect(scene.progression.level).toBe(3);
    expect(ui.levelUpShown?.level).toBe(2);
    press('Digit1', scene);
    expect(scene.isChoosingUpgrade).toBe(true);
    expect(ui.levelUpShown?.level).toBe(3);
    press('Digit2', scene);
    expect(scene.isChoosingUpgrade).toBe(false);
  });

  it('mutation = niveau 6 : ses 2 variantes sont des cartes du tirage normal', () => {
    const { scene, press } = newScene({ armed: false });
    const aura = new Weapon(WEAPONS.burningAura);
    aura.level = weaponMaxLevel(WEAPONS.burningAura);
    aura.enchantment = ENCHANTMENTS[0] ?? null; // sinon les passifs au max proposent leur enchantement
    scene.weapons.push(aura);
    // Les autres armes déjà mutées (emplacements pleins) et les passifs au max :
    // il ne reste que les 2 mutations de l'aura dans le tirage.
    const others = WEAPON_LIST.filter((d) => d !== WEAPONS.burningAura).slice(0, MAX_WEAPONS - 1);
    for (const def of others) {
      const w = new Weapon(def);
      w.level = weaponFinalLevel(def); // mutée et au niveau 8
      w.mutation = def.mutations?.[0] ?? null;
      w.enchantment = ENCHANTMENTS[0] ?? null;
      scene.weapons.push(w);
    }
    for (const p of PASSIVES.slice(0, MAX_PASSIVES)) scene.passiveLevels.set(p.id, p.maxLevel);
    giveXp(scene, scene.progression.xpForNext);
    const titles = scene.currentChoices.map((c) => c.title);
    const toxic = titles.indexOf('★ Fournaise');
    expect(toxic).toBeGreaterThanOrEqual(0);
    expect(scene.currentChoices[toxic]?.levelText).toBe('Niv 6 · Mutation');

    press(`Digit${toxic + 1}`, scene);
    expect(aura.mutation?.name).toBe('Fournaise');
    expect(aura.level).toBe(6);
    expect(scene.isChoosingUpgrade).toBe(false);

    // Le level up d'après redevient normal (l'arme ne peut muter qu'une fois).
    giveXp(scene, scene.progression.xpForNext);
    expect(scene.currentChoices.some((c) => c.kind === 'mutation')).toBe(false);
  });

  it('tout au maximum : les niveaux suivants demandent ×4 d’XP', () => {
    const { scene, press } = newScene({ armed: false });
    // Tout au max sauf un passif à 4/5, toutes les armes mutées et enchantées (emplacements pleins).
    for (const def of WEAPON_LIST.slice(0, MAX_WEAPONS)) {
      const w = new Weapon(def);
      w.level = weaponFinalLevel(def);
      w.mutation = def.mutations?.[0] ?? null;
      w.enchantment = ENCHANTMENTS[0] ?? null;
      scene.weapons.push(w);
    }
    // Emplacements de passifs pleins : tous au max sauf Impact à 4/5.
    for (const p of PASSIVES.slice(0, MAX_PASSIVES - 1)) scene.passiveLevels.set(p.id, p.maxLevel);
    const impact = PASSIVES.find((p) => p.id === 'impact');
    scene.passiveLevels.set('impact', (impact?.maxLevel ?? 1) - 1);
    expect(scene.progression.xpMult).toBe(1);

    giveXp(scene, scene.progression.xpForNext);
    // Seul Impact reste améliorable : les autres passifs n'ont plus d'emplacement.
    expect(scene.currentChoices.map((c) => c.title)).toEqual(['Impact']);
    press('Digit1', scene);
    expect(scene.progression.xpMult).toBe(MAXED_XP_MULT);
    const maxedAt = scene.runTime;

    // Le bilan de fin note quand le build a été complet (pour l'équilibrage).
    killPlayer(scene);
    expect(scene.result?.maxedAt).toBe(maxedAt);
    expect(scene.runTime).toBeGreaterThan(maxedAt);
  });

  it('Échap ne met pas en pause pendant le choix', () => {
    const { scene, ui, press } = newScene({ armed: false });
    giveXp(scene, 15);
    press('Escape', scene);
    expect(ui.paused).toBe(false);
    expect(scene.isChoosingUpgrade).toBe(true);
  });

  it('monter le Trait arcanique change vraiment ses dégâts', () => {
    const { scene, press } = newScene();
    // On rejoue jusqu'à tomber sur le choix de l'arme (les choix sont tirés au hasard).
    for (let attempt = 0; attempt < 20 && scene.weapons[0]?.level === 1; attempt++) {
      giveXp(scene, scene.progression.xpForNext);
      const index = scene.currentChoices.findIndex((c) => c.kind === 'weaponLevel');
      press(index >= 0 ? `Digit${index + 1}` : 'Digit1', scene);
    }
    expect(scene.weapons[0]?.level).toBe(2);
    expect(scene.weapons[0]?.damage).toBeGreaterThanOrEqual(15);
  });
});

describe('GameScene — victoire et bilan', () => {
  it('survivre jusqu’au timer : victoire, tout se fige, bilan affiché', () => {
    const { scene, ui } = newScene({ runDuration: 2 });
    for (let i = 0; i < 2 * 60 + 5; i++) scene.update(DT);
    expect(scene.isOver).toBe(true);
    expect(ui.end?.victory).toBe(true);
    expect(ui.end?.time).toBe(2); // le temps affiché ne dépasse pas la durée de la partie
    expect(ui.end?.level).toBe(scene.progression.level);

    const enemy = scene.enemies.items.find((e) => e.active);
    const x = enemy?.x;
    for (let i = 0; i < 60; i++) scene.update(DT);
    expect(enemy?.x).toBe(x); // les ennemis restent figés
  });

  it('boss encore en vie au timer : prolongations, puis victoire à sa mort', () => {
    const { scene, ui } = newScene({ runDuration: 1, armed: false });
    const boss = scene.enemies.acquire();
    if (!boss) throw new Error();
    boss.spawn(ENEMY_TYPES.boss, scene.player.x + 600, scene.player.y);
    for (let i = 0; i < 90; i++) scene.update(DT); // 1,5 s : timer dépassé
    expect(scene.isOver).toBe(false);
    expect(scene.isOvertime).toBe(true);
    expect(scene.runTime).toBeGreaterThan(1); // le timer continue

    scene.enemies.release(boss); // le boss meurt
    scene.update(DT);
    expect(ui.end?.victory).toBe(true);
    expect(ui.end?.time).toBeGreaterThan(1.5); // temps réel, prolongations comprises
  });

  it('défaite : envoyée au profil tout de suite, une seule fois', () => {
    const { scene, ui } = newScene();
    scene.player.hp = 1;
    enemyOnPlayer(scene);
    for (let i = 0; i < 60 + DEATH_STEPS; i++) scene.update(DT);
    expect(ui.runEnds).toBe(1);
    scene.exit();
    expect(ui.runEnds).toBe(1);
  });

  it('R après la victoire relance une partie', () => {
    const { scene, ui, press } = newScene({ runDuration: 1 });
    for (let i = 0; i < 65; i++) scene.update(DT);
    press('KeyR', scene);
    expect(ui.restarts).toBe(1);
  });

  it('boutons de l’écran de fin : ignorés pendant 0,5 s, puis Rejouer et Menu', () => {
    const { scene, ui } = newScene({ runDuration: 1 });
    for (let i = 0; i < 65; i++) scene.update(DT);
    expect(scene.isOver).toBe(true);
    // Clic dans la foulée de la fin : jeté, pas gardé pour plus tard
    ui.endClick = 'restart';
    scene.update(DT);
    for (let i = 0; i < 60; i++) scene.update(DT);
    expect(ui.restarts).toBe(0);
    ui.endClick = 'restart';
    scene.update(DT);
    expect(ui.restarts).toBe(1);
    ui.endClick = 'menu';
    scene.update(DT);
    expect(ui.menus).toBe(1);
  });

  it('bouton « Continuer en sans fin » : seulement après une victoire', () => {
    const won = newScene({ runDuration: 1 });
    for (let i = 0; i < 65 + 60; i++) won.scene.update(DT);
    expect(won.ui.endCanContinue).toBe(true);
    won.ui.endClick = 'continue';
    won.scene.update(DT);
    expect(won.scene.isEndless).toBe(true);
    expect(won.scene.isOver).toBe(false);

    const lost = newScene();
    lost.scene.player.hp = 1;
    enemyOnPlayer(lost.scene);
    for (let i = 0; i < 60 + 60; i++) lost.scene.update(DT);
    expect(lost.scene.isOver).toBe(true);
    expect(lost.ui.endCanContinue).toBe(false);
    lost.ui.endClick = 'continue';
    lost.scene.update(DT);
    expect(lost.scene.isEndless).toBe(false);
    expect(lost.scene.isOver).toBe(true);
  });

  it('le bilan contient le damage meter, trié par dégâts', () => {
    const { scene, ui } = newScene({ runDuration: 3 });
    scene.enemies.acquire()?.spawn(ENEMY_TYPES.fast, 200, 0);
    for (let i = 0; i < 3 * 60 + 5; i++) scene.update(DT);
    const weapons = ui.end?.weapons ?? [];
    expect(weapons[0]?.name).toBe('Trait arcanique');
    expect(weapons[0]?.damage).toBeGreaterThan(0);
    expect(weapons[0]?.share).toBe(1);
  });
});

describe('GameScene — rejouer sans fuite d’état', () => {
  it('une nouvelle scène repart de zéro, même après une partie chargée', () => {
    const first = newScene();
    for (let i = 0; i < 600; i++) first.scene.update(DT); // 10 s de jeu
    killPlayer(first.scene);
    expect(first.scene.isOver).toBe(true);

    // "Rejouer" = nouvelle scène, mêmes objets d'UI partagés que la précédente.
    first.scene.exit();
    const second = new GameScene(first.deps, 99);
    second.enter();
    expect(first.ui.end).toBeNull(); // écran de fin masqué
    expect(first.ui.paused).toBe(false);
    expect(second.isOver).toBe(false);
    expect(second.player.hp).toBe(PLAYER_BASE.maxHp);
    expect(second.player.x).toBe(0);
    expect(second.enemies.activeCount).toBe(0);
    expect(second.projectiles.activeCount).toBe(0);
    expect(second.kills).toBe(0);
    expect(second.weapons[0]?.totalDamage).toBe(0);
    expect(second.progression.totalXp).toBe(0);
    expect(second.progression.level).toBe(1);
    expect(second.passiveLevels.size).toBe(0);
    expect(second.weapons[0]?.level).toBe(1);
    expect(second.gems.gems.activeCount).toBe(0);
  });

  it('même seed → même partie (reproductible)', () => {
    const run = () => {
      const { scene } = newScene();
      for (let i = 0; i < 300; i++) scene.update(DT);
      return scene.enemies.items.filter((e) => e.active).map((e) => [e.x, e.y, e.type.id]);
    };
    expect(run()).toEqual(run());
  });
});

describe('GameScene — menu pause', () => {
  /** Partie mise en pause avec Échap. */
  function pausedScene() {
    const ctx = newScene();
    ctx.press('Escape', ctx.scene);
    expect(ctx.ui.paused).toBe(true);
    return ctx;
  }

  it('Échap ou P met en pause puis reprend ; le temps ne bouge pas pendant la pause', () => {
    const { scene, ui, press } = pausedScene();
    const time = scene.runTime;
    for (let i = 0; i < 60; i++) scene.update(DT);
    expect(scene.runTime).toBe(time);
    press('KeyP', scene);
    expect(ui.paused).toBe(false);
    scene.update(DT);
    expect(scene.runTime).toBeGreaterThan(time);
  });

  it('le bouton Reprendre enlève la pause', () => {
    const { scene, ui } = pausedScene();
    ui.pauseClick = 'resume';
    scene.update(DT);
    expect(ui.paused).toBe(false);
  });

  it('Rejouer (bouton ou R) demande une partie neuve', () => {
    const { scene, ui, press } = pausedScene();
    ui.pauseClick = 'restart';
    scene.update(DT);
    expect(ui.restarts).toBe(1);
    press('KeyR', scene);
    expect(ui.restarts).toBe(2);
    expect(ui.menus).toBe(0);
  });

  it('Menu principal (bouton ou M) ramène au menu', () => {
    const { scene, ui, press } = pausedScene();
    ui.pauseClick = 'menu';
    scene.update(DT);
    expect(ui.menus).toBe(1);
    press('KeyM', scene);
    expect(ui.menus).toBe(2);
    expect(ui.restarts).toBe(0);
  });

  it('R, M et O ne font rien hors pause', () => {
    const { scene, ui, press } = newScene();
    press('KeyR', scene);
    press('KeyM', scene);
    press('KeyO', scene);
    expect(ui.restarts).toBe(0);
    expect(ui.menus).toBe(0);
    expect(scene.isOptionsOpen).toBe(false);
    expect(ui.optionsShown).toBe(false);
  });

  it('Options (bouton ou O) : l’écran Options remplace le menu pause', () => {
    const { scene, ui, press } = pausedScene();
    ui.pauseClick = 'options';
    scene.update(DT);
    expect(scene.isOptionsOpen).toBe(true);
    expect(ui.optionsShown).toBe(true);
    expect(ui.paused).toBe(false); // menu pause caché pendant les options
    press('Escape', scene);
    press('KeyO', scene);
    expect(ui.optionsShown).toBe(true);
  });

  it('un réglage changé en partie est appliqué et sauvegardé', () => {
    const { scene, ui, deps, press } = pausedScene();
    press('KeyO', scene);
    const before = deps.settings.damageNumbers;
    ui.optionsAction = { kind: 'toggle', key: 'damageNumbers' };
    scene.update(DT);
    expect(deps.settings.damageNumbers).toBe(!before);
    ui.optionsAction = { kind: 'volume', key: 'volumeMusic', value: 0.3 };
    scene.update(DT);
    expect(deps.settings.volumeMusic).toBe(0.3);
    expect(ui.settingsSaves).toBe(2);
  });

  it('Échap dans les options ramène à la pause (partie toujours figée), puis reprend', () => {
    const { scene, ui, press } = pausedScene();
    press('KeyO', scene);
    const time = scene.runTime;
    press('Escape', scene);
    expect(scene.isOptionsOpen).toBe(false);
    expect(ui.optionsShown).toBe(false);
    expect(ui.paused).toBe(true);
    for (let i = 0; i < 30; i++) scene.update(DT);
    expect(scene.runTime).toBe(time);
    // Le bouton Retour fait pareil.
    press('KeyO', scene);
    ui.optionsAction = { kind: 'back' };
    scene.update(DT);
    expect(ui.paused).toBe(true);
    press('Escape', scene);
    expect(ui.paused).toBe(false);
  });
});

describe('GameScene — sortie du plein écran', () => {
  it('met la partie en pause (Échap ne parvient pas au jeu dans ce cas)', () => {
    const { scene, ui } = newScene();
    expect(scene.onFullscreenExit()).toBe(true); // main.ts remettra le plein écran à la reprise
    expect(ui.paused).toBe(true);
    expect(scene.onFullscreenExit()).toBe(false); // déjà en pause
  });

  it('ne réaffiche pas le menu pause par-dessus les options', () => {
    const { scene, ui, press } = newScene();
    press('Escape', scene);
    press('KeyO', scene);
    scene.onFullscreenExit();
    expect(ui.optionsShown).toBe(true);
    expect(ui.paused).toBe(false); // le menu pause ne revient pas par-dessus les options
  });
});

describe('GameScene — onglet caché', () => {
  it('met la partie en pause', () => {
    const { scene, ui } = newScene();
    scene.onHidden();
    expect(scene.isPaused).toBe(true);
    expect(ui.paused).toBe(true);
  });

  it('réglage « Pause quand l’onglet est caché » désactivé : pas de pause', () => {
    const { scene, ui, deps } = newScene();
    deps.settings = { ...DEFAULT_SETTINGS, pauseOnHidden: false };
    scene.onHidden();
    expect(scene.isPaused).toBe(false);
    expect(ui.paused).toBe(false);
  });

  it('ne met pas en pause un joueur mort (l’écran de mort reste)', () => {
    const { scene, ui } = newScene();
    killPlayer(scene);
    scene.onHidden();
    expect(ui.paused).toBe(false);
  });
});

describe('GameScene — mode sans fin', () => {
  /** Partie gagnée (timer court, pas de boss) : on est sur l'écran de victoire. */
  function won() {
    const ctx = newScene({ runDuration: 1, armed: false });
    for (let i = 0; i < 70; i++) ctx.scene.update(DT);
    expect(ctx.ui.end?.victory).toBe(true);
    return ctx;
  }

  it('victoire : pas encore envoyée au profil (on peut continuer), puis une fois en quittant', () => {
    const { scene, ui } = won();
    expect(ui.runEnds).toBe(0);
    scene.exit(); // R ou M : main.ts change de scène
    expect(ui.runEnds).toBe(1);
    expect(ui.recorded?.endless).toBe(false);
  });

  it('C sur l’écran de victoire : la partie reprend, le timer continue, plus de victoire', () => {
    const { scene, ui, press } = won();
    press('KeyC', scene);
    expect(scene.isEndless).toBe(true);
    expect(scene.isOver).toBe(false);
    expect(ui.end).toBeNull();
    expect(ui.endlessShown).toBe(true);
    const time = scene.runTime;
    for (let i = 0; i < 120; i++) scene.update(DT);
    expect(scene.runTime).toBeGreaterThan(time);
    expect(scene.isOver).toBe(false); // le timer dépassé ne redonne pas la victoire
  });

  it('mort en sans fin : victoire + sans fin, temps total, envoyée une seule fois', () => {
    const { scene, ui, press } = won();
    press('KeyC', scene);
    for (let i = 0; i < 60; i++) scene.update(DT);
    killPlayer(scene);
    expect(ui.end?.victory).toBe(true);
    expect(ui.end?.endless).toBe(true);
    expect(ui.end?.time).toBeGreaterThan(1.5);
    expect(ui.runEnds).toBe(1);
    press('KeyC', scene); // plus de continuer après une mort
    expect(scene.isOver).toBe(true);
    scene.exit();
    expect(ui.runEnds).toBe(1);
  });

  it('sans fin quitté par le menu pause : compte quand même comme une victoire', () => {
    const { scene, ui, press } = won();
    press('KeyC', scene);
    for (let i = 0; i < 30; i++) scene.update(DT);
    scene.exit();
    expect(ui.runEnds).toBe(1);
    expect(ui.recorded?.victory).toBe(true);
    expect(ui.recorded?.endless).toBe(true);
  });

  it('C ne fait rien sur l’écran de défaite', () => {
    const { scene, press } = newScene();
    killPlayer(scene);
    press('KeyC', scene);
    expect(scene.isEndless).toBe(false);
    expect(scene.isOver).toBe(true);
  });
});

describe('GameScene — persos et armes verrouillées', () => {
  it('commence avec l’arme du perso choisi', () => {
    const ctx = makeDeps();
    const scene = new GameScene(ctx.deps, 1, { startWeapon: WEAPONS.runicOrbs });
    expect(scene.weapons.map((w) => w.def.id)).toEqual(['runicOrbs']);
  });

  it('une arme verrouillée dans le profil ne sort jamais au level up', () => {
    const ctx = makeDeps();
    const locked = new Set([
      'bow',
      'caltrops',
      'chainLightning',
      'throwingAxe',
      'seismicHammer',
      'flail',
    ]);
    const scene = new GameScene(ctx.deps, 1, { lockedWeapons: locked });
    const offered = availableUpgrades(scene).flatMap((c) =>
      c.kind === 'newWeapon' ? [c.def.id] : [],
    );
    expect(offered.sort()).toEqual(['burningAura', 'runicOrbs', 'sword']);
    // Sans profil (bot, tests) : toutes les armes
    const free = new GameScene(makeDeps().deps, 1);
    expect(availableUpgrades(free).filter((c) => c.kind === 'newWeapon')).toHaveLength(9);
  });
});

describe('GameScene — menu de test (F2)', () => {
  /** Partie avec un faux panneau : on lui « clique » des actions. */
  function withPanel() {
    const ctx = makeDeps();
    const panel = {
      visible: false,
      queue: [] as DevAction[],
      view: null as DevView | null,
      setVisible(v: boolean) {
        this.visible = v;
      },
      takeActions() {
        return this.queue.splice(0, this.queue.length);
      },
      refresh(v: DevView) {
        this.view = v;
      },
    };
    ctx.deps.devPanel = panel;
    const scene = new GameScene(ctx.deps, 1234);
    scene.enter();
    /** Clique des actions puis laisse passer une update. */
    const click = (...actions: DevAction[]) => {
      panel.queue.push(...actions);
      scene.update(DT);
    };
    return { scene, panel, click, ...ctx };
  }

  it('F2 ouvre le menu et fige la partie ; F2 le referme', () => {
    const { scene, panel, press } = withPanel();
    press('F2', scene);
    expect(panel.visible).toBe(true);
    const time = scene.runTime;
    for (let i = 0; i < 30; i++) scene.update(DT);
    expect(scene.runTime).toBe(time);
    press('F2', scene);
    expect(panel.visible).toBe(false);
    scene.update(DT);
    expect(scene.runTime).toBeGreaterThan(time);
  });

  it('armes : ajouter, régler le niveau, muter ; passifs : monter et redescendre', () => {
    const { scene, panel, press, click } = withPanel();
    press('F2', scene);
    click({ kind: 'weaponToggle', id: 'sword' }, { kind: 'weaponLevel', id: 'sword', delta: 3 });
    const sword = scene.weapons.find((w) => w.def.id === 'sword');
    expect(sword?.level).toBe(4);
    click({ kind: 'mutation', id: 'sword', index: 0 });
    expect(sword?.mutation?.name).toBe('Tourbillon');
    expect(sword?.level).toBe(6);
    expect(panel.view?.weapons.find((w) => w.id === 'sword')?.mutation).toBe(0);

    click(
      { kind: 'passive', id: 'vitality', delta: 1 },
      { kind: 'passive', id: 'vitality', delta: 1 },
    );
    expect(scene.player.maxHp).toBe(PLAYER_BASE.maxHp + 30);
    expect(scene.player.regen).toBeCloseTo(PLAYER_BASE.regen + 0.6);
    click({ kind: 'passive', id: 'vitality', delta: -2 });
    expect(scene.player.maxHp).toBe(PLAYER_BASE.maxHp);
    expect(scene.passiveLevels.has('vitality')).toBe(false);
  });

  it('aller à 9:00 fait venir le boss de 9:00 seulement (pas celui de 5:00)', () => {
    const { scene, press, click } = withPanel();
    press('F2', scene);
    click({ kind: 'time', seconds: 540 });
    press('F2', scene);
    for (let i = 0; i < 5; i++) scene.update(DT);
    const bosses = scene.enemies.items.filter((e) => e.active && e.type === ENEMY_TYPES.boss);
    expect(bosses).toHaveLength(1);
    expect(bosses[0]?.bossIndex).toBe(1);
  });

  it('partie de test : badge TEST, invincible possible, et rien n’est enregistré au profil', () => {
    const { scene, ui, press, click } = withPanel();
    press('F2', scene);
    click({ kind: 'god' });
    expect(ui.testShown).toBe(true);
    press('F2', scene);
    enemyOnPlayer(scene);
    for (let i = 0; i < 60; i++) scene.update(DT);
    expect(scene.player.hp).toBe(scene.player.maxHp); // invincible
    expect(scene.isTestRun).toBe(true);

    scene.applyDevAction({ kind: 'god' }); // plus invincible
    scene.player.hp = 1;
    for (let i = 0; i < 60 + DEATH_STEPS && !scene.isOver; i++) scene.update(DT);
    expect(scene.isOver).toBe(true);
    expect(ui.runEnds).toBe(0);
    scene.exit();
    expect(ui.runEnds).toBe(0);
  });

  it('sans panneau (build de prod, tests) : F2 ne fait rien', () => {
    const { scene, press } = newScene();
    const time = scene.runTime;
    press('F2', scene);
    expect(scene.runTime).toBeGreaterThan(time);
    expect(scene.isTestRun).toBe(false);
  });
});

describe('GameScene — mobilier et or', () => {
  it('un meuble cassé lâche or ou nourriture, sans compter de kill', () => {
    const { scene } = newScene();
    const crate = scene.enemies.acquire();
    if (!crate) throw new Error();
    crate.spawn(ENEMY_TYPES.crate, scene.player.x + 60, scene.player.y);
    scene.applyDevAction({ kind: 'killAll' });
    expect(crate.active).toBe(false);
    expect(scene.kills).toBe(0);
    expect(scene.pickups.activeCount).toBe(1);
  });

  it('boss tué : de l’or (FURNITURE.bossGold) ; l’or de la partie est dans le bilan', () => {
    // Seed sans arme rare : son écran figerait la partie
    const { scene, ui } = newScene({ armed: false, seed: 1 });
    const boss = scene.enemies.acquire();
    if (!boss) throw new Error();
    boss.spawn(ENEMY_TYPES.boss, scene.player.x + 300, scene.player.y);
    boss.hp = 0.01;
    const orbs = new Weapon(WEAPONS.runicOrbs);
    scene.weapons.push(orbs);
    boss.teleport(scene.player.x + orbs.orbitDistance, scene.player.y);
    for (let i = 0; i < 120 && boss.active; i++) scene.update(DT);
    expect(scene.gold).toBe(FURNITURE.bossGold);
    scene.player.hp = 1;
    enemyOnPlayer(scene);
    for (let i = 0; i < 60 + DEATH_STEPS && !scene.isOver; i++) scene.update(DT);
    expect(ui.end?.gold).toBe(FURNITURE.bossGold);
  });
});

describe('GameScene — casser le mobilier en marchant dessus', () => {
  it('toucher un meuble le casse (même invincible) et lâche son butin', () => {
    const { scene } = newScene({ armed: false });
    scene.applyDevAction({ kind: 'god' });
    const crate = scene.enemies.acquire();
    if (!crate) throw new Error();
    crate.spawn(ENEMY_TYPES.crate, scene.player.x + 10, scene.player.y);
    scene.update(DT);
    expect(crate.active).toBe(false);
    expect(scene.pickups.activeCount).toBe(1);
    expect(scene.player.hp).toBe(scene.player.maxHp);
  });
});

describe('GameScene — bonus de boutique', () => {
  it('la partie commence avec les bonus achetés, PV pleins', () => {
    const ctx = makeDeps();
    const scene = new GameScene(ctx.deps, 1, { shopRanks: { startVitality: 2, startPower: 1 } });
    expect(scene.player.maxHp).toBe(PLAYER_BASE.maxHp + 10);
    expect(scene.player.hp).toBe(scene.player.maxHp);
    expect(scene.player.damageMult).toBeCloseTo(1.03);
  });

  it('relances, défenses et or : appliqués à la partie', () => {
    const ctx = makeDeps();
    const scene = new GameScene(ctx.deps, 1, {
      shopRanks: { startReroll: 2, startArmor: 3, startRegen: 1, fortune: 3 },
    });
    expect(scene.rerollsLeft).toBe(REROLLS_PER_RUN + 2);
    expect(scene.player.physicalResist).toBe(15);
    expect(scene.player.regen).toBeCloseTo(PLAYER_BASE.regen + 0.1);
    // Fortune sur le total : 10 pièces à +15 % = 11,5 → 11 (et pas 10 fois 1 pièce arrondie)
    scene.gold = 10;
    expect(scene.goldEarned).toBe(11);
    scene.gold = 20;
    expect(scene.goldEarned).toBe(23);
  });

  it('menu de test : baisser un passif garde les bonus de boutique', () => {
    const ctx = makeDeps();
    const scene = new GameScene(ctx.deps, 1, { shopRanks: { startVitality: 2 } });
    scene.applyDevAction({ kind: 'passive', id: 'vitality', delta: 1 });
    scene.applyDevAction({ kind: 'passive', id: 'vitality', delta: -1 });
    expect(scene.player.maxHp).toBe(PLAYER_BASE.maxHp + 10);
  });
});

describe('GameScene — or des ennemis', () => {
  it('un tank tué lâche parfois une pièce (15 %)', () => {
    const { scene } = newScene({ armed: false });
    // Loin du joueur : les pièces restent au sol (hors de l'aimant), on peut les compter.
    for (let i = 0; i < 150; i++) {
      scene.enemies.acquire()?.spawn(ENEMY_TYPES.tank, scene.player.x + 2000, scene.player.y);
      scene.applyDevAction({ kind: 'killAll' });
    }
    const drops = scene.pickups.activeCount;
    // 150 tirages à 15 % : ~22 attendus ; bornes larges.
    expect(drops).toBeGreaterThan(8);
    expect(drops).toBeLessThan(40);
  });
});

describe('GameScene — mini-boss', () => {
  it('un mini-boss tué rapporte de l’or et compte comme un kill', () => {
    const { scene } = newScene({ armed: false });
    const elite = scene.enemies.acquire();
    if (!elite) throw new Error();
    elite.spawn(ENEMY_TYPES.fastElite, scene.player.x + 300, scene.player.y);
    elite.hp = 0.01;
    const orbs = new Weapon(WEAPONS.runicOrbs);
    scene.weapons.push(orbs);
    elite.teleport(scene.player.x + orbs.orbitDistance, scene.player.y);
    for (let i = 0; i < 120 && elite.active; i++) scene.update(DT);
    expect(elite.active).toBe(false);
    expect(scene.gold).toBe(BOSS_ABILITIES.eliteGold);
    expect(scene.kills).toBe(1);
    // Nourriture garantie sur chaque élite tué
    expect(scene.pickups.activeCount).toBe(1);
  });
});

describe('GameScene — rendu', () => {
  /** Une partie chargée : toutes les armes, mutations, boss, élite, horde ; rendu à chaque frame. */
  function renderBusyRun(mutationIndex: number, hitboxes: boolean) {
    const { scene, deps } = newScene();
    (deps.debug as { showHitboxes: boolean }).showHitboxes = hitboxes;
    const ctx = fakeCanvasContext();
    scene.applyDevAction({ kind: 'god' });
    for (const id of ['arcaneBolt', 'burningAura', 'runicOrbs', 'sword']) {
      if (!scene.weapons.some((w) => w.def.id === id))
        scene.applyDevAction({ kind: 'weaponToggle', id });
      scene.applyDevAction({ kind: 'weaponLevel', id, delta: 10 });
      scene.applyDevAction({ kind: 'mutation', id, index: mutationIndex });
    }
    scene.applyDevAction({ kind: 'boss' });
    scene.applyDevAction({ kind: 'elite', index: 0 });
    scene.applyDevAction({ kind: 'spawn', count: 200 });
    scene.applyDevAction({ kind: 'close' });
    for (let i = 0; i < 8 * 60; i++) {
      scene.update(DT);
      scene.render(ctx, 0.5);
    }
    return scene;
  }

  it('dessine une partie chargée sans erreur (mutations n° 1, hitboxes)', () => {
    const scene = renderBusyRun(0, true);
    expect(scene.weapons.every((w) => w.mutation)).toBe(true);
  });

  it('dessine les annonces de boss et les barres du pack sans erreur', () => {
    const { deps } = newScene();
    const image = { naturalWidth: 86, naturalHeight: 9 } as HTMLImageElement;
    const scene = new GameScene({ ...deps, hpBars: { frame: image, fill: image } }, 99, {});
    scene.enter();
    const ctx = fakeCanvasContext();
    scene.applyDevAction({ kind: 'god' });
    // Le boss de 9:00 (charge + invocation) arrive à 540 ; le bouton « Boss » donne l'Œil
    scene.applyDevAction({ kind: 'time', seconds: 530 });
    scene.applyDevAction({ kind: 'elite', index: 1 });
    scene.applyDevAction({ kind: 'close' });
    scene.player.hp = 10;
    let windups = 0;
    let summons = 0;
    for (let i = 0; i < 25 * 60; i++) {
      if (scene.isChoosingUpgrade) scene.chooseUpgrade(0); // la horde fait monter de niveau
      scene.update(DT);
      scene.render(ctx, 0.5);
      const boss = scene.enemies.items.find((e) => e.active && e.type === ENEMY_TYPES.boss);
      if (boss?.chargeState === 'windup') windups++;
      if (boss && boss.summonAt > 0) summons++;
    }
    expect(windups).toBeGreaterThan(0);
    expect(summons).toBeGreaterThan(0);
  }, 15_000); // 1 500 images dessinées : ~1 s seul, près de 5 s quand toute la suite tourne

  it('élites : un bouclier par résistance à gauche de leur barre ; boss : boucliers dans le HUD', () => {
    const { deps } = newScene();
    const physical = { id: 'physical' } as unknown as HTMLImageElement;
    const magical = { id: 'magical' } as unknown as HTMLImageElement;
    let bossResist: unknown = null;
    const hud = {
      ...deps.hud,
      setBoss: (_r: number | null, _t: number, res?: unknown) => (bossResist = res),
    };
    const scene = new GameScene({ ...deps, hud, resistIcons: { physical, magical } }, 99, {});
    scene.enter();
    const drawn: unknown[] = [];
    const base = fakeCanvasContext();
    const ctx = new Proxy(base, {
      get: (t, prop) =>
        prop === 'drawImage'
          ? (img: unknown) => {
              drawn.push(img);
            }
          : Reflect.get(t, prop),
    });
    scene.applyDevAction({ kind: 'god' });
    scene.applyDevAction({ kind: 'elite', index: 1 }); // basique élite : armure physique
    scene.applyDevAction({ kind: 'boss' });
    scene.applyDevAction({ kind: 'close' });
    scene.update(DT);
    // Les élites apparaissent hors écran : on en amène un près du joueur.
    const elite = scene.enemies.items.find((e) => e.active && e.type.elite);
    if (!elite) throw new Error('pas d’élite');
    elite.x = elite.prevX = scene.player.x + 100;
    elite.y = elite.prevY = scene.player.y;
    scene.render(ctx, 1);
    expect(drawn).toContain(physical);
    expect(drawn).not.toContain(magical);
    // Boss du menu de test = le dernier boss prévu (l'Œil, à 20:00), avec les résistances de son type.
    expect(bossResist).toEqual(ENEMY_TYPES.eyeBoss.resistances);
  });

  it('dessine une partie chargée sans erreur (mutations n° 2)', () => {
    const scene = renderBusyRun(1, false);
    expect(scene.weapons.every((w) => w.mutation)).toBe(true);
  });
});

describe('GameScene — HUD : barre du boss et PV bas', () => {
  it('grande barre du boss affichée tant qu’un boss est en vie', () => {
    const { scene, ui } = newScene({ armed: false });
    const ctx = fakeCanvasContext();
    scene.render(ctx, 1);
    expect(ui.bossBar).toBeNull();
    scene.applyDevAction({ kind: 'boss' });
    scene.update(DT);
    scene.render(ctx, 1);
    expect(ui.bossBar).toBe(1);
  });

  it('contour rouge sous 20 % des PV max, critique sous 10 %', () => {
    const { scene, ui } = newScene({ armed: false });
    const ctx = fakeCanvasContext();
    const at = (part: number) => {
      scene.player.hp = scene.player.maxHp * part;
      scene.render(ctx, 1);
      return ui.lowHp;
    };
    expect(at(0.5)).toBe('none');
    expect(at(0.15)).toBe('warn');
    expect(at(0.05)).toBe('critical');
  });
});

describe('GameScene — nourriture des élites', () => {
  function killElite(
    setup: (scene: GameScene, elite: import('../src/entities/Enemy').Enemy) => void,
  ) {
    const { scene } = newScene({ armed: false });
    const elite = scene.enemies.acquire();
    if (!elite) throw new Error();
    elite.spawn(ENEMY_TYPES.fastElite, scene.player.x + 2000, scene.player.y);
    setup(scene, elite);
    scene.applyDevAction({ kind: 'killAll' });
    return scene.pickups.items.filter((p) => p.active && p.kind === 'food').length;
  }

  it('un élite normal lâche de la nourriture, un élite invoqué par un boss non', () => {
    expect(killElite(() => {})).toBe(1);
    expect(killElite((_s, e) => (e.summoned = true))).toBe(0);
  });

  it('en sans fin, plus aucun élite ne lâche de nourriture', () => {
    expect(killElite((s) => s.applyDevAction({ kind: 'endless' }))).toBe(0);
  });
});

describe('GameScene — arme rare d’un boss', () => {
  /** Tue un boss au contact des Orbes ; seed 1234 : il lâche une arme rare. */
  function killBoss(scene: GameScene) {
    const boss = scene.enemies.acquire();
    if (!boss) throw new Error();
    boss.spawn(ENEMY_TYPES.boss, scene.player.x, scene.player.y);
    boss.hp = 0.01;
    const orbs = scene.weapons.find((w) => w.def.id === 'runicOrbs');
    boss.teleport(scene.player.x + (orbs?.orbitDistance ?? 0), scene.player.y);
    for (let i = 0; i < 120 && boss.active; i++) scene.update(DT);
    scene.update(DT);
  }

  /** La relique est au sol, sans couper le combat : on attend qu'elle se pose, puis on la prend. */
  function takeRelic(scene: GameScene) {
    expect(scene.relic.def).not.toBeNull();
    Object.assign(scene, { xpGainMult: 0 }); // pas de level up entre-temps
    for (let t = 0; t < RARE_RELIC.wake + 0.1 && !scene['choices']; t += DT) {
      scene.player.x = scene.relic.x;
      scene.player.y = scene.relic.y;
      scene.update(DT);
    }
  }

  it('écran avec une seule carte ; prise : arme en plus au niveau 1, la partie reprend', () => {
    const { scene, ui } = newScene();
    scene.weapons[0] = new Weapon(WEAPONS.runicOrbs);
    killBoss(scene);
    expect(ui.levelUpShown).toBeNull();
    takeRelic(scene);
    expect(ui.levelUpShown?.titles).toHaveLength(1);
    ui.click = 0;
    scene.update(DT);
    expect(ui.levelUpShown).toBeNull();
    expect(scene.weapons).toHaveLength(2);
    expect(scene.weapons[1]).toMatchObject({ level: 1, def: { rare: true } });
    // Une seule par partie : aucun autre boss n'en lâche
    for (let n = 0; n < 40; n++) {
      killBoss(scene);
      expect(ui.levelUpShown).toBeNull();
      expect(scene.relic.def).toBeNull();
    }
  });

  it('build plein : 2e écran, l’arme choisie est remplacée et reste au bilan', () => {
    const { scene, ui } = newScene();
    scene.weapons.length = 0;
    for (const def of [
      WEAPONS.runicOrbs,
      WEAPONS.sword,
      WEAPONS.bow,
      WEAPONS.caltrops,
      WEAPONS.flail,
    ])
      scene.weapons.push(new Weapon(def));
    killBoss(scene);
    takeRelic(scene);
    ui.click = 0;
    scene.update(DT);
    expect(ui.levelUpShown?.titles).toEqual([
      'Orbes runiques',
      'Épée',
      'Arc',
      'Chausse-trapes',
      'Fléau',
    ]);
    expect(scene.weapons).toHaveLength(5);
    ui.click = 1;
    scene.update(DT);
    expect(ui.levelUpShown).toBeNull();
    expect(scene.weapons).toHaveLength(5);
    expect(scene.weapons[1]?.def.rare).toBe(true);
    killPlayer(scene);
    expect(ui.end?.weapons).toHaveLength(6);
    expect(ui.end?.weapons.filter((w) => w.replaced).map((w) => w.name)).toEqual(['Épée']);
  });

  it('refusée : rien ne change', () => {
    const { scene, ui } = newScene();
    scene.weapons[0] = new Weapon(WEAPONS.runicOrbs);
    killBoss(scene);
    takeRelic(scene);
    expect(ui.levelUpShown).not.toBeNull();
    ui.rerollClick = true;
    scene.update(DT);
    expect(ui.levelUpShown).toBeNull();
    expect(scene.weapons).toHaveLength(1);
  });
});
