import { describe, expect, it } from 'vitest';
import { LOGICAL_WIDTH } from '../src/core/Renderer';
import { ENEMY_TYPES } from '../src/data/enemies';
import { RARE_DROPS, RARE_KINDS } from '../src/data/furniture';
import { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const DT = 1 / 60;

/** Partie invincible avec une horde formée (20 s). */
function sceneWithHorde(): GameScene {
  const scene = new GameScene(makeHeadlessDeps().deps, 4321, {});
  scene['god'] = true;
  scene.enter();
  for (let i = 0; i < 60 * 20; i++) scene.update(DT);
  return scene;
}

describe('Objets rares des caisses (0.4, bloc D)', () => {
  it('geler un ennemi repousse ses attaques prévues de la durée du gel', () => {
    const e = new Enemy();
    e.spawn(ENEMY_TYPES.shaman, 0, 0);
    e.nextCastAt = 12;
    e.nextContactHitAt = 5; // déjà passée : on n'y touche pas
    e.freeze(10, 6);
    expect(e.isFrozen(15.9)).toBe(true);
    expect(e.isFrozen(16)).toBe(false);
    expect(e.nextCastAt).toBe(18);
    expect(e.nextContactHitAt).toBe(5);
    // Regelé avant la fin : on ne décale que du temps en plus
    e.freeze(14, 6);
    expect(e.nextCastAt).toBe(22);
    expect(e.isFrozen(19.9)).toBe(true);
  });

  it('Sablier : la horde ne bouge plus, ni ne frappe ; boss et élites moins longtemps', () => {
    const scene = sceneWithHorde();
    scene.useRare('hourglass');
    expect(scene.timeStopLeft).toBe(RARE_DROPS.timeStop);
    const far = scene.enemies.items.filter(
      (e) => e.active && Math.hypot(e.x - scene.player.x, e.y - scene.player.y) > 150,
    );
    expect(far.length).toBeGreaterThan(0);
    const before = far.map((e) => [e.x, e.y]);
    for (let i = 0; i < 60; i++) scene.update(DT);
    far.forEach((e, k) => {
      if (!e.active) return; // tué par les armes entre-temps
      expect([e.x, e.y]).toEqual(before[k]);
    });
    for (const e of scene.enemies.items) {
      if (e.active && !e.type.prop && !e.type.boss && !e.type.elite)
        expect(e.isFrozen(scene.runTime)).toBe(true);
    }
    for (let i = 0; i < 60 * RARE_DROPS.timeStop; i++) scene.update(DT);
    expect(scene.timeStopLeft).toBe(0);
  });

  it('Sablier : un boss n’est figé que 2 s', () => {
    const scene = sceneWithHorde();
    scene.applyDevAction({ kind: 'boss' });
    scene.useRare('hourglass');
    const boss = scene.enemies.items.find((e) => e.active && e.type.boss);
    expect(boss?.frozenUntil).toBeCloseTo(scene.runTime + RARE_DROPS.timeStopBig);
  });

  it('Bombe : les ennemis à l’écran meurent (kills comptés), pas les boss ni ceux au loin', () => {
    const scene = sceneWithHorde();
    scene.applyDevAction({ kind: 'boss' });
    const boss = scene.enemies.items.find((e) => e.active && e.type.boss);
    if (boss) boss.teleport(scene.player.x + 100, scene.player.y);
    // Un basique hors de l'écran
    const outside = scene.enemies.acquire();
    outside?.spawn(ENEMY_TYPES.basic, scene.player.x + LOGICAL_WIDTH, scene.player.y);
    const kills = scene.kills;
    scene.useRare('bomb');
    expect(scene.kills).toBeGreaterThan(kills);
    expect(boss?.active).toBe(true);
    expect(outside?.active).toBe(true);
    const onScreen = scene.enemies.items.filter(
      (e) =>
        e.active &&
        !e.type.boss &&
        !e.type.prop &&
        Math.abs(e.x - scene.player.x) < LOGICAL_WIDTH / 2 - 50 &&
        Math.abs(e.y - scene.player.y) < 300,
    );
    expect(onScreen.filter((e) => !e.type.elite)).toHaveLength(0);
  });

  it('Bombe : une élite perd 25 % de ses PV max', () => {
    const scene = sceneWithHorde();
    scene.applyDevAction({ kind: 'elite', index: 1 });
    const elite = scene.enemies.items.find((e) => e.active && e.type.elite);
    expect(elite).toBeDefined();
    if (!elite) return;
    elite.teleport(scene.player.x + 200, scene.player.y);
    const hp = elite.hp;
    scene.useRare('bomb');
    expect(elite.hp).toBeCloseTo(hp - elite.maxHp * RARE_DROPS.bombEliteDamage);
  });

  it('Bourse : +20 or ; Aimant : toutes les gemmes partent vers le joueur', () => {
    const scene = sceneWithHorde();
    const gold = scene.gold;
    scene.useRare('purse');
    expect(scene.gold).toBe(gold + RARE_DROPS.purseGold);
    scene.gems.drop(3000, 3000, 5, 0, 0);
    expect(scene.gems.attractAll()).toBeGreaterThanOrEqual(0);
    scene.gems.drop(-3000, 0, 5, 0, 0);
    scene.useRare('magnet');
    expect(scene.gems.attractAll()).toBe(0); // déjà toutes attirées
  });

  it('caisses : jamais d’objet rare avant 1:00, environ 5 % ensuite', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 99, {});
    scene.enter();
    const rareCount = (): number =>
      scene.pickups.items.filter((p) => p.active && RARE_KINDS.some((k) => k === p.kind)).length;
    for (let i = 0; i < 100; i++) scene['dropLoot'](0, 0);
    expect(rareCount()).toBe(0);
    scene['elapsed'] = RARE_DROPS.from + 1;
    let total = 0;
    for (let i = 0; i < 1000; i++) {
      scene['dropLoot'](0, 0);
      // La réserve de 200 objets se remplirait : on la vide en comptant
      if (i % 100 === 99) {
        total += rareCount();
        scene.pickups['pickups'].releaseAll();
      }
    }
    expect(total).toBeGreaterThan(20);
    expect(total).toBeLessThan(90);
  });
});
