import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import { DUEL_ARENA, DUEL_PORTAL } from '../src/data/duel';
import { BOSS_DAMAGE_MULT } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { SUPER_CARD_ARRIVAL, superCardsArrivalEnd } from '../src/data/feel';
import { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { Duel, keepInArena } from '../src/scenes/game/Duel';
import { BossAbilitySystem } from '../src/systems/BossAbilitySystem';
import { DuelAbilitySystem } from '../src/systems/DuelAbilitySystem';
import { EnemyShotSystem } from '../src/systems/EnemyShotSystem';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const DT = 1 / 60;
const noSummon = { summonAround: () => {} };

describe('Donjon du duel (0.4, bloc C) : portail et arène', () => {
  it('portail devant le joueur, un seul par partie, se referme après 60 s', () => {
    const duel = new Duel();
    expect(duel.openPortal(100, 0, 1, 0, 10)).toBe(true);
    expect(duel.portalX).toBe(100 + DUEL_PORTAL.distance);
    expect(duel.openPortal(0, 0, 1, 0, 10)).toBe(false);
    const far = { x: 100, y: 0, radius: 16 };
    expect(duel.updatePortal(20, far)).toBeNull();
    expect(duel.updatePortal(10 + DUEL_PORTAL.open, far)).toBe('closed');
    expect(duel.state).toBe('done');
    expect(duel.openPortal(0, 0, 1, 0, 100)).toBe(false);
  });

  it('entrer en touchant le portail, ressortir là où on était', () => {
    const duel = new Duel();
    duel.openPortal(0, 0, 0, 1, 0);
    const player = { x: 0, y: DUEL_PORTAL.distance - 40, radius: 16 };
    expect(duel.updatePortal(1, player)).toBe('enter');
    duel.enter(player);
    expect(duel.inArena).toBe(true);
    expect(player.x).toBe(DUEL_ARENA.x + DUEL_ARENA.playerStart.x);
    duel.leave(player);
    expect(player).toMatchObject({ x: 0, y: DUEL_PORTAL.distance - 40 });
    expect(duel.state).toBe('done');
  });

  it('mur : on ne sort pas du cercle', () => {
    const body = { x: DUEL_ARENA.x + 900, y: DUEL_ARENA.y };
    keepInArena(body, 16);
    expect(body.x).toBeCloseTo(DUEL_ARENA.x + DUEL_ARENA.radius - 16);
    const inside = { x: DUEL_ARENA.x + 100, y: DUEL_ARENA.y };
    keepInArena(inside, 16);
    expect(inside.x).toBe(DUEL_ARENA.x + 100);
  });

  it('en partie : dans l’arène, la horde et le timer sont figés ; on retrouve tout en sortant', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene['god'] = true;
    scene.enter();
    for (let i = 0; i < 60 * 20; i++) scene.update(DT); // une horde s'est formée
    const horde = scene.enemies;
    const count = horde.activeCount;
    expect(count).toBeGreaterThan(0);
    const before = horde.items.filter((e) => e.active).map((e) => [e.x, e.y]);
    const kills = scene.kills;
    scene.applyDevAction({ kind: 'portal' });
    // On pose le joueur sur le portail
    scene.player.x = scene.duel.portalX;
    scene.player.y = scene.duel.portalY;
    scene.update(DT);
    expect(scene.duel.inArena).toBe(true);
    const stageTime = scene.stageTime; // l'update d'entrée compte encore (elle a eu lieu dehors)
    expect(scene.enemies).not.toBe(horde);
    // Seul le Champion est dans l'arène
    expect(scene.enemies.activeCount).toBe(1);
    expect(scene.enemies.items.find((e) => e.active)?.type).toBe(ENEMY_TYPES.champion);
    // Une ennemi de l'arène : seul visé par les armes
    const target = scene.enemies.acquire();
    if (!target) throw new Error();
    target.spawn(ENEMY_TYPES.tank, scene.player.x + 100, scene.player.y);
    for (let i = 0; i < 60 * 5; i++) scene.update(DT);
    expect(scene.stageTime).toBeCloseTo(stageTime, 5);
    expect(target.hp).toBeLessThan(target.maxHp);
    expect(scene.kills - kills).toBeLessThanOrEqual(1); // la horde n'a pas été touchée
    // Mur
    expect(
      Math.hypot(scene.player.x - DUEL_ARENA.x, scene.player.y - DUEL_ARENA.y),
    ).toBeLessThanOrEqual(DUEL_ARENA.radius);
    scene.applyDevAction({ kind: 'leaveArena' });
    expect(scene.enemies).toBe(horde);
    const after = horde.items.filter((e) => e.active).map((e) => [e.x, e.y]);
    expect(horde.activeCount).toBe(count);
    expect(after).toEqual(before);
    scene.update(DT);
    expect(scene.stageTime).toBeGreaterThan(stageTime);
  });
});

const CHAMPION = ENEMY_TYPES.champion;

/** Un Champion en (0, 0), attaques coupées (on rallume celle qu'on teste). */
function setupChampion() {
  const pool = new Pool(2, (i) => new Enemy(i));
  const e = pool.acquire();
  if (!e) throw new Error();
  e.spawn(CHAMPION, 0, 0);
  e.nextChargeAt = Infinity;
  e.nextCastAt = Infinity;
  e.nextRainAt = Infinity;
  return { pool, e };
}

describe('Champion du duel (0.4, bloc C)', () => {
  it('fiche validée : 25 000 PV, 40 / 40, ni la charge ni l’invocation communes', () => {
    expect(CHAMPION).toMatchObject({
      boss: true,
      hp: 25000,
      speed: 130,
      contactDamage: 25,
      radius: 32,
      resistances: { physical: 40, magical: 40 },
      ownAbilities: true,
    });
    expect(CHAMPION.charges.speed * CHAMPION.charges.duration).toBeCloseTo(200);
  });

  it('fentes : 3 charges enchaînées, 4 en phase 2', () => {
    /** Charges lancées d'affilée par un Champion (phase 2 ou non), joueur à 100 px */
    const dashes = (phase2: boolean) => {
      const { pool, e } = setupChampion();
      e.phase2 = phase2;
      e.nextChargeAt = 0;
      const abilities = new BossAbilitySystem();
      let count = 0;
      let wasDash = false;
      for (let t = 0; t < 4; t += DT) {
        abilities.update(pool, t, 0, 100, noSummon);
        if (e.chargeState === 'dash' && !wasDash) count++;
        wasDash = e.chargeState === 'dash';
      }
      return count;
    };
    expect(dashes(false)).toBe(CHAMPION.charges.chain);
    expect(dashes(true)).toBe(CHAMPION.phase2.chain);
  });

  it('éventail : 7 lames sur 60°, 2 salves ; 9 en phase 2', () => {
    const { pool, e } = setupChampion();
    const shots = new EnemyShotSystem();
    const player = { x: 300, y: 0 };
    e.nextCastAt = 0;
    shots.updateCasters(pool, 0, player);
    shots.updateCasters(pool, CHAMPION.caster.windup, player);
    expect(shots.shots.activeCount).toBe(7);
    shots.updateCasters(pool, CHAMPION.caster.windup + CHAMPION.caster.burst.gap, player);
    expect(shots.shots.activeCount).toBe(14);
    const dirs = shots.shots.items.filter((s) => s.active).map((s) => Math.atan2(s.vy, s.vx));
    const spread = Math.max(...dirs.slice(0, 7)) - Math.min(...dirs.slice(0, 7));
    expect(spread).toBeCloseTo((60 * Math.PI) / 180);
    const s2 = setupChampion();
    s2.e.phase2 = true;
    s2.e.nextCastAt = 0;
    const shots2 = new EnemyShotSystem();
    shots2.updateCasters(s2.pool, 0, player);
    shots2.updateCasters(s2.pool, CHAMPION.caster.windup, player);
    expect(shots2.shots.activeCount).toBe(9);
  });

  it('pluie de lames : 4 cercles sous le joueur, 20 à celui qui reste dessous', () => {
    const { pool, e } = setupChampion();
    const duel = new DuelAbilitySystem();
    const rain = CHAMPION.bladeRain;
    e.nextRainAt = 0;
    const player = { x: 200, y: 0, radius: 16 };
    let damage = 0;
    let warnings = 0;
    let landed = 0;
    for (let t = 0; t < rain.gap * rain.count + rain.delay + 0.1; t += DT) {
      duel.update(pool, t, player);
      damage += duel.damage;
      warnings += duel.rainWarnings;
      landed += duel.landedCount;
    }
    expect(warnings).toBe(1);
    expect(landed).toBe(rain.count);
    expect(damage).toBeCloseTo(rain.damage * rain.count * BOSS_DAMAGE_MULT); // immobile : les 4 le touchent
    expect(e.nextRainAt).toBeGreaterThan(rain.interval);
  });

  it('pluie de lames : on l’esquive en bougeant', () => {
    const { pool, e } = setupChampion();
    const duel = new DuelAbilitySystem();
    const rain = CHAMPION.bladeRain;
    e.nextRainAt = 0;
    let damage = 0;
    let x = 0;
    for (let t = 0; t < rain.gap * rain.count + rain.delay + 0.1; t += DT) {
      x += 200 * DT; // le joueur court tout droit
      duel.update(pool, t, { x, y: 0, radius: 16 });
      damage += duel.damage;
    }
    expect(damage).toBe(0);
  });

  it('phase 2 sous 50 % : annoncée une fois, délais ×0,7', () => {
    const { pool, e } = setupChampion();
    const duel = new DuelAbilitySystem();
    e.hp = e.maxHp * 0.49;
    duel.update(pool, 0, { x: 900, y: 0, radius: 16 });
    expect(duel.phase2Starts).toBe(1);
    expect(e.abilityRate).toBe(CHAMPION.phase2.rate);
    duel.update(pool, 0.1, { x: 900, y: 0, radius: 16 });
    expect(duel.phase2Starts).toBe(0);
  });

  it('en partie : le Champion attend un peu, puis attaque', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene.enter();
    scene.applyDevAction({ kind: 'portal' });
    scene.player.x = scene.duel.portalX;
    scene.player.y = scene.duel.portalY;
    scene.update(DT);
    const hp = scene.player.hp;
    for (let t = 0; t < DUEL_ARENA.firstAttack - 0.2; t += DT) scene.update(DT);
    expect(scene.player.hp).toBe(hp);
    for (let t = 0; t < 8; t += DT) scene.update(DT);
    expect(scene.player.hp).toBeLessThan(hp);
  });
});

/** Seule arme : l'Épée en Tourbillon (super mutation : l'Ouragan d'acier) */
function mutateSword(scene: GameScene): void {
  scene.applyDevAction({ kind: 'weaponToggle', id: 'arcaneBolt' });
  scene.applyDevAction({ kind: 'weaponToggle', id: 'sword' });
  scene.applyDevAction({ kind: 'mutation', id: 'sword', index: 0 });
}

/** Partie arrêtée dans l'arène (le Champion est là), avec l'Épée mutée si demandé. */
function sceneInArena(mutated: boolean) {
  const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
  scene.enter();
  if (mutated) mutateSword(scene);
  scene.applyDevAction({ kind: 'portal' });
  const back = { x: scene.player.x, y: scene.player.y };
  scene.player.x = scene.duel.portalX;
  scene.player.y = scene.duel.portalY;
  scene.update(DT);
  const champion = scene.enemies.items.find((e) => e.active && e.type === ENEMY_TYPES.champion);
  if (!champion) throw new Error();
  return { scene, champion, back };
}

describe('Fin du duel (0.4, bloc C)', () => {
  it('Champion tué : une carte par arme mutée ; le choix donne la super mutation et ramène dans le monde', () => {
    const { scene, champion } = sceneInArena(true);
    const weapon = scene.weapons[0];
    if (!weapon) throw new Error();
    const portal = { x: scene.duel.portalX, y: scene.duel.portalY };
    champion.hp = 1;
    // L'Épée ne porte qu'à 125 px : le Champion vient au contact
    champion.x = scene.player.x + 80;
    champion.y = scene.player.y;
    for (let i = 0; i < 240 && !scene.isChoosingDuelReward; i++) scene.update(DT);
    expect(scene.isChoosingDuelReward).toBe(true);
    // Le jeu est figé pendant le choix
    const time = scene.stageTime;
    scene.update(DT);
    expect(scene.stageTime).toBe(time);
    scene.chooseDuelReward(0);
    expect(weapon.superMutation?.name).toBe("Ouragan d'acier");
    expect(weapon.displayName).toBe("Ouragan d'acier");
    expect(scene.duel.state).toBe('done');
    expect(Math.hypot(scene.player.x - portal.x, scene.player.y - portal.y)).toBeLessThan(100);
  });

  it('arrivée des cartes : un clic pendant l’arrivée est ignoré, le choix marche ensuite', () => {
    const { deps, ui } = makeHeadlessDeps();
    const scene = new GameScene(deps, 1234, {});
    scene.enter();
    mutateSword(scene);
    scene.applyDevAction({ kind: 'portal' });
    scene.player.x = scene.duel.portalX;
    scene.player.y = scene.duel.portalY;
    scene.update(DT);
    const champion = scene.enemies.items.find((e) => e.active && e.type === ENEMY_TYPES.champion);
    if (!champion) throw new Error();
    champion.hp = 1;
    // L'Épée ne porte qu'à 125 px : le Champion vient au contact
    champion.x = scene.player.x + 80;
    champion.y = scene.player.y;
    for (let i = 0; i < 240 && !scene.isChoosingDuelReward; i++) scene.update(DT);
    expect(scene.isChoosingDuelReward).toBe(true);
    ui.click = 0;
    scene.update(DT);
    expect(scene.isChoosingDuelReward).toBe(true); // trop tôt : ignoré, et pas gardé pour plus tard
    for (let t = 0; t < superCardsArrivalEnd(1); t += DT) scene.update(DT);
    expect(scene.isChoosingDuelReward).toBe(true);
    ui.click = 0;
    scene.update(DT);
    // La carte choisie reste montrée un instant, puis retour dans le monde
    expect(scene.isChoosingDuelReward).toBe(true);
    for (let t = 0; t <= SUPER_CARD_ARRIVAL.outro + DT; t += DT) scene.update(DT);
    expect(scene.isChoosingDuelReward).toBe(false);
    expect(scene.weapons[0]?.superMutation?.name).toBe("Ouragan d'acier");
  });

  it('sans arme mutée (menu de test) : retour direct, sans écran', () => {
    const { scene, champion } = sceneInArena(false);
    champion.hp = 1;
    for (let i = 0; i < 120 && scene.duel.inArena; i++) scene.update(DT);
    expect(scene.duel.state).toBe('done');
    expect(scene.isChoosingDuelReward).toBe(false);
  });

  it('mort dans l’arène = fin de la partie', () => {
    const { scene } = sceneInArena(true);
    scene.player.hp = 1;
    for (let t = 0; t < 15 && !scene.isOver; t += DT) scene.update(DT);
    expect(scene.isOver).toBe(true);
    expect(scene.result?.victory).toBe(false);
  });
});

describe('Portail à 15:00 (0.4, bloc D)', () => {
  it('s’ouvre tout seul à l’heure du niveau, devant le joueur', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene['god'] = true;
    scene.enter();
    scene.applyDevAction({ kind: 'time', seconds: 899 });
    scene.applyDevAction({ kind: 'close' });
    for (let t = 0; t < 0.9; t += DT) scene.update(DT);
    expect(scene.duel.state).toBe('idle');
    for (let t = 0; t < 0.2; t += DT) scene.update(DT);
    expect(scene.duel.state).toBe('portal');
  });
});

describe('Bugs de la 0.4 (retours du 2026-12-04)', () => {
  it('le boss de 20:00 apparaît avant la victoire, qui attend sa mort', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 99, {});
    scene['god'] = true;
    scene.enter();
    scene.applyDevAction({ kind: 'time', seconds: scene['flow'].duration - 0.5 });
    for (let i = 0; i < 60; i++) scene.update(DT);
    expect(scene.isOver).toBe(false);
    const boss = scene.enemies.items.find((e) => e.active && e.type === ENEMY_TYPES.eyeBoss);
    expect(boss).toBeDefined();
  });

  it('entrer dans l’arène rattrape les haches en vol (elles ne restent pas dehors)', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 7, {});
    scene['god'] = true;
    scene.enter();
    scene.applyDevAction({ kind: 'weaponToggle', id: 'throwingAxe' });
    const target = scene.enemies.acquire();
    if (!target) throw new Error();
    target.spawn(ENEMY_TYPES.tank, scene.player.x + 120, scene.player.y);
    const axe = scene.weapons.find((w) => w.def.id === 'throwingAxe');
    if (!axe?.flights) throw new Error();
    const flying = () => {
      let n = 0;
      for (let o = 0; o < (axe.flights?.length ?? 0); o += 10) if (axe.flights?.[o]) n++;
      return n;
    };
    for (let i = 0; i < 120 && flying() === 0; i++) scene.update(DT);
    expect(flying()).toBeGreaterThan(0);
    scene.applyDevAction({ kind: 'portal' });
    scene.player.x = scene.duel.portalX;
    scene.player.y = scene.duel.portalY;
    scene.update(DT);
    expect(scene.duel.inArena).toBe(true);
    expect(flying()).toBe(0);
  });
});
