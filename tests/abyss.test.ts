import { describe, expect, it } from 'vitest';
import { makeHeadlessDeps } from '../sim/headlessDeps';
import { fakeCanvasContext } from '../sim/fakeCanvas';
import { ABYSS, PRINCE } from '../src/data/abyss';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ENEMY_SPRITES, poseOf } from '../src/data/sprites';
import { isRearing } from '../src/systems/FireAbilitySystem';
import type { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { Abyss } from '../src/scenes/game/Abyss';

const DT = 1 / 60;

function fight(god = true): { scene: GameScene; boss: Enemy } {
  const scene = new GameScene(makeHeadlessDeps().deps, 7, {});
  scene.enter();
  (scene.weapons as unknown[]).length = 0; // on règle les PV du boss à la main
  scene['god'] = god;
  scene.applyDevAction({ kind: 'abyss' });
  const boss = scene.enemies.items.find((e) => e.active);
  if (!boss) throw new Error();
  return { scene, boss };
}

function run(scene: GameScene, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    scene.update(DT);
    each?.();
  }
}

describe('L’autre monde (cran IV)', () => {
  it('le bord se referme peu à peu et garde le joueur dedans', () => {
    const abyss = new Abyss();
    const player = { x: 10, y: 20 };
    expect(abyss.enter(player)).toBe(true);
    expect(abyss.radius).toBe(620);
    abyss.time = 10;
    abyss.startPhase(1);
    expect(abyss.radius).toBe(620);
    abyss.time += ABYSS.collapse / 2;
    expect(abyss.radius).toBeCloseTo(560);
    abyss.time += ABYSS.collapse;
    expect(abyss.radius).toBe(500);
    player.x = ABYSS.x + 2000;
    player.y = ABYSS.y;
    abyss.keepIn(player, 16);
    expect(player.x).toBeCloseTo(ABYSS.x + 484);
    abyss.leave(player);
    expect(player).toEqual({ x: 10, y: 20 });
    expect(abyss.enter(player)).toBe(false); // une fois par partie
  });

  it('seul contre le Prince, le temps de partie est figé, puis retour avec l’or', () => {
    const { scene, boss } = fight();
    const time = scene.stageTime;
    expect(boss.type).toBe(ENEMY_TYPES.demonPrince);
    run(scene, 5);
    expect(scene.enemies.activeCount).toBe(1);
    expect(scene.stageTime).toBeCloseTo(time, 5);
    expect(() => scene.render(fakeCanvasContext(), 1)).not.toThrow();
    const gold = scene.goldEarned;
    scene['killEnemy'](boss);
    scene.update(DT);
    expect(scene.goldEarned).toBeGreaterThanOrEqual(gold + ABYSS.gold);
    expect(scene.abyss.state).toBe('won');
    run(scene, ABYSS.leaveAfter + 0.1);
    expect(scene.isAway).toBe(false);
    expect(Math.abs(scene.player.x)).toBeLessThan(5000);
  });

  it('phases : intouchable pendant l’effondrement, une seule à la fois', () => {
    const { scene, boss } = fight();
    run(scene, 0.5);
    boss.hp = boss.maxHp * 0.1; // un coup énorme passe sous les deux seuils
    scene.update(DT);
    expect(scene.prince.phase).toBe(1);
    expect(boss.untouchable).toBe(true);
    run(scene, ABYSS.collapse - 0.2);
    expect(scene.prince.phase).toBe(1);
    run(scene, 0.4);
    expect(scene.prince.phase).toBe(2);
    run(scene, ABYSS.collapse + 0.1);
    expect(boss.untouchable).toBe(false);
    expect(scene.abyss.radius).toBe(380);
  });

  it('chaque attaque sort à sa phase, et tout se dessine', () => {
    const { scene, boss } = fight();
    const ctx = fakeCanvasContext();
    const seen = new Set<string>();
    const note = () => {
      if (scene.prince.attack) seen.add(scene.prince.attack);
      scene.render(ctx, 1);
    };
    const follow = () => {
      scene.player.x = boss.x + 100;
      scene.player.y = boss.y;
      note();
    };
    run(scene, 9, follow);
    expect([...seen].sort()).toEqual(['claws', 'orbs']);
    boss.hp = boss.maxHp * 0.5;
    run(scene, 12, follow);
    expect(seen.has('rifts')).toBe(true);
    expect(seen.has('eclipse')).toBe(false);
    boss.hp = boss.maxHp * 0.2;
    run(scene, 12, follow);
    expect(seen.has('eclipse')).toBe(true);
  });

  it('Griffes : seulement devant lui ; toujours annoncées avant le coup', () => {
    for (const [side, hit] of [
      [1, true],
      [-1, false],
    ] as const) {
      const { scene, boss } = fight();
      const { prince, player, abyss } = scene;
      prince['nextAt'].orbs = Infinity;
      prince['restUntil'] = 0;
      const target = { ...bodyOf(player), x: boss.x + 120, y: boss.y };
      prince.update(DT, 0, boss, target, abyss, scene.enemyShots);
      expect(prince.attack).toBe('claws');
      target.x = boss.x + 120 * side; // il a le temps de passer derrière
      let damage = 0;
      for (let t = 0; t < PRINCE.claws.windup + 0.05; t += DT) {
        prince.update(DT, 0, boss, target, abyss, scene.enemyShots);
        damage += prince.physicalDamage;
      }
      expect(damage).toBe(hit ? PRINCE.claws.damage : 0);
      expect(boss.attackFrame).toBeGreaterThanOrEqual(4); // griffes abattues : le coup est parti
    }
  });

  it('dernière phase : enragé, mais il ne garde pas la pose d’attaque en marchant', () => {
    const { scene, boss } = fight();
    boss.enraged = true;
    const look = ENEMY_SPRITES.demonPrince;
    expect(isRearing(boss)).toBe(false);
    expect(look && poseOf(look, false, true).run).toBe('demon_prince_rage_run_anim');
    expect(scene.isAway).toBe(true);
  });

  it('Orbes : on peut passer entre deux boules à 200 px', () => {
    const { count, shot } = PRINCE.orbs;
    const chord = 2 * 200 * Math.sin(Math.PI / count);
    expect(chord - 2 * shot.radius).toBeGreaterThan(2 * 16 + 20);
  });
});

function bodyOf(p: GameScene['player']) {
  return { x: p.x, y: p.y, radius: p.radius, facingX: p.facingX, facingY: p.facingY };
}
