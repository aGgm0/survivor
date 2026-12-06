import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import { resistReduction } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ENEMY_SPRITES } from '../src/data/sprites';
import { DUNGEON } from '../src/data/stages';
import { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { EnemyShotSystem } from '../src/systems/EnemyShotSystem';
import { MovementSystem } from '../src/systems/MovementSystem';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const SHAMAN = ENEMY_TYPES.shaman;
const CASTER = SHAMAN.caster;
const SHOT = CASTER.shot;
const DT = 1 / 60;
const PLAYER = { x: 0, y: 0, radius: 16 };

/** Un Chaman à `distance` px à droite du joueur (en 0, 0). */
function setup(distance: number) {
  const pool = new Pool(2, (i) => new Enemy(i));
  const e = pool.acquire();
  if (!e) throw new Error();
  e.spawn(SHAMAN, distance, 0);
  return { pool, e };
}

/** Vitesse horizontale du Chaman après 0,5 s de marche (négatif = vers le joueur). */
function walk(distance: number): number {
  const { pool, e } = setup(distance);
  const collisions = new CollisionSystem(2);
  const movement = new MovementSystem(2, collisions);
  for (let i = 0; i < 30; i++) {
    collisions.rebuild(pool);
    movement.update(pool, 0, 0, DT, 0);
    e.x = distance; // on mesure l'envie à cette distance, pas le trajet
  }
  return e.vx;
}

describe('Chaman (0.4, bloc B)', () => {
  it('fiche validée : 40 PV, 0 / 30, boule de 12 à 180 px/s toutes les 3 s', () => {
    expect(SHAMAN).toMatchObject({ hp: 40, speed: 85, contactDamage: 5, xp: 3, radius: 13 });
    expect(resistReduction(SHAMAN.resistances.magical, 0)).toBeCloseTo(30 / 130);
    expect(CASTER).toMatchObject({
      keepMin: 240,
      keepMax: 320,
      retreatSpeed: 60,
      castRange: 400,
      interval: 3,
      windup: 0.5,
    });
    expect(SHOT).toMatchObject({ speed: 180, radius: 8, damage: 12, life: 3 });
  });

  it('par fenêtres d’une minute dès 4:00 ; orc chaman au bâton, orc_shaman du pack en secours', () => {
    // Fenêtres d'une minute (2026-12-06), jamais dans les vagues
    expect(DUNGEON.waves.some((w) => w.weights.some(([t]) => t === SHAMAN))).toBe(false);
    const windows = DUNGEON.bonusWaves.filter((b) => b.type === SHAMAN);
    expect(windows.length).toBeGreaterThanOrEqual(3);
    for (const b of windows) expect(b.end - b.start).toBe(60);
    expect(windows[0]?.start).toBe(240);
    expect(ENEMY_SPRITES.shaman?.idle).toBe('shaman_demon_idle_anim');
    expect(ENEMY_SPRITES.shaman?.fallback?.idle).toBe('orc_shaman_idle_anim');
  });

  it('garde ses distances : avance de loin, reste sur place, recule de près', () => {
    expect(walk(CASTER.keepMax + 50)).toBeLessThan(-40);
    expect(Math.abs(walk((CASTER.keepMin + CASTER.keepMax) / 2))).toBeLessThan(1);
    const back = walk(CASTER.keepMin - 50);
    expect(back).toBeGreaterThan(30);
    expect(back).toBeLessThanOrEqual(CASTER.retreatSpeed + 1);
  });

  it('annonce son sort à portée seulement, puis lance une boule vers le joueur', () => {
    const shots = new EnemyShotSystem();
    const far = setup(CASTER.castRange + 1);
    shots.updateCasters(far.pool, 0, PLAYER);
    expect(far.e.castAt).toBe(0);

    const { pool, e } = setup(300);
    shots.updateCasters(pool, 0, PLAYER);
    expect(shots.castWarnings).toBe(1);
    expect(e.castAt).toBeCloseTo(CASTER.windup);
    shots.updateCasters(pool, CASTER.windup, PLAYER);
    expect(e.castAt).toBe(0);
    expect(e.nextCastAt).toBeCloseTo(CASTER.windup + CASTER.interval);
    const shot = shots.shots.items.find((s) => s.active);
    expect(shot?.vx).toBeLessThan(0); // vers le joueur, à gauche
    expect(Math.hypot(shot?.vx ?? 0, shot?.vy ?? 0)).toBeCloseTo(SHOT.speed);
  });

  it('la boule blesse le joueur une fois, puis disparaît ; ratée, elle s’éteint au bout de 3 s', () => {
    const shots = new EnemyShotSystem();
    const { pool } = setup(300);
    shots.updateCasters(pool, 0, PLAYER);
    shots.updateCasters(pool, CASTER.windup, PLAYER);
    let damage = 0;
    for (let t = 0; t < SHOT.life + 0.1; t += DT) damage += shots.update(DT, PLAYER);
    expect(damage).toBe(SHOT.damage);
    expect(shots.shots.activeCount).toBe(0);

    const missed = new EnemyShotSystem();
    const again = setup(300);
    missed.updateCasters(again.pool, 0, PLAYER);
    missed.updateCasters(again.pool, CASTER.windup, PLAYER);
    const away = { x: 0, y: 500, radius: 16 }; // le joueur s'est écarté
    let steps = 0;
    while (missed.shots.activeCount > 0 && steps < 1000) {
      expect(missed.update(DT, away)).toBe(0);
      steps++;
    }
    expect(steps * DT).toBeCloseTo(SHOT.life, 1);
  });

  it('en partie : la boule fait 12 dégâts au joueur immobile', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene.enter();
    const e = scene.enemies.acquire();
    if (!e) throw new Error();
    e.spawn(SHAMAN, scene.player.x + 280, scene.player.y);
    const hp = scene.player.hp;
    for (let i = 0; i < 180 && scene.player.hp >= hp - 1; i++) scene.update(DT);
    expect(hp - scene.player.hp).toBeCloseTo(SHOT.damage, 0);
  });
});
