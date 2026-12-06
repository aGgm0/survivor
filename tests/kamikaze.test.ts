import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import { resistReduction } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ENEMY_SPRITES } from '../src/data/sprites';
import { DUNGEON } from '../src/data/stages';
import { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { FuseSystem, blastHits } from '../src/systems/FuseSystem';
import { MovementSystem } from '../src/systems/MovementSystem';
import { makeHeadlessDeps } from '../sim/headlessDeps';
import { WEAPONS } from '../src/data/weapons';
import { Weapon } from '../src/entities/Weapon';
import { damageEnemy } from '../src/systems/damage';

const KAMIKAZE = ENEMY_TYPES.kamikaze;
const BLAST = KAMIKAZE.explodes;
const DT = 1 / 60;

/** Partie sans armes (rien ne tue le Kamikaze), avec un Kamikaze à `distance` px à droite du joueur. */
function sceneWithKamikaze(distance: number) {
  const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
  scene.weapons.length = 0;
  scene.enter();
  const e = scene.enemies.acquire();
  if (!e) throw new Error();
  e.spawn(KAMIKAZE, scene.player.x + distance, scene.player.y);
  return { scene, e };
}

function run(scene: GameScene, seconds: number) {
  for (let i = 0; i < Math.round(seconds / DT); i++) scene.update(DT);
}

describe('Kamikaze (0.4, bloc B)', () => {
  it('fiche validée : rapide, solide, résistances 25 / 25, traverse la horde', () => {
    expect(KAMIKAZE).toMatchObject({
      hp: 50,
      speed: 170,
      contactDamage: 0,
      xp: 2,
      radius: 11,
      knockbackFactor: 0.5,
      shoves: true,
    });
    // Explose à 100 px, avant de toucher le joueur (retour du 2026-11-29) ; mèche 1 s (2026-12-04)
    expect(BLAST).toEqual({ triggerRange: 100, fuse: 1, radius: 120, damage: 25 });
    expect(KAMIKAZE.maxSpeedMult).toBe(1.2);
    expect(resistReduction(KAMIKAZE.resistances.physical, 0)).toBeCloseTo(0.2);
    expect(resistReduction(KAMIKAZE.resistances.magical, 0)).toBeCloseTo(0.2);
  });

  it('par fenêtres d’une minute dès 8:00 ; wogol à la bombe, le wogol du pack en secours', () => {
    // Fenêtres d'une minute (2026-12-06), jamais dans les vagues
    expect(DUNGEON.waves.some((w) => w.weights.some(([t]) => t === KAMIKAZE))).toBe(false);
    const windows = DUNGEON.bonusWaves.filter((b) => b.type === KAMIKAZE);
    expect(windows.length).toBeGreaterThanOrEqual(3);
    for (const b of windows) expect(b.end - b.start).toBe(60);
    expect(windows[0]?.start).toBe(480);
    expect(ENEMY_SPRITES.kamikaze?.idle).toBe('kamikaze_demon_idle_anim');
    expect(ENEMY_SPRITES.kamikaze?.fallback?.idle).toBe('wogol_idle_anim');
  });

  it('immobile au déclenchement, le joueur est touché (déclenchement < portée + corps)', () => {
    const e = new Enemy();
    e.spawn(KAMIKAZE, BLAST.triggerRange, 0);
    expect(blastHits(e, { x: 0, y: 0, radius: 16 })).toBe(true);
    e.spawn(KAMIKAZE, BLAST.radius + 16 + 1, 0);
    expect(blastHits(e, { x: 0, y: 0, radius: 16 })).toBe(false);
  });

  it('allume sa mèche à portée seulement, explose à la fin de la mèche', () => {
    const pool = new Pool(4, (i) => new Enemy(i));
    const near = pool.acquire();
    const far = pool.acquire();
    if (!near || !far) throw new Error();
    near.spawn(KAMIKAZE, BLAST.triggerRange - 1, 0);
    far.spawn(KAMIKAZE, BLAST.triggerRange + 1, 0);
    const fuses = new FuseSystem(4);
    fuses.update(pool, 10, { x: 0, y: 0 });
    expect(fuses.lit).toBe(1);
    expect(near.fuseAt).toBeCloseTo(10 + BLAST.fuse);
    expect(far.fuseAt).toBe(0);
    fuses.update(pool, 10 + BLAST.fuse - 0.01, { x: 0, y: 0 });
    expect(fuses.blastCount).toBe(0);
    fuses.update(pool, 10 + BLAST.fuse, { x: 0, y: 0 });
    expect(fuses.blastCount).toBe(1);
    expect(fuses.blasts[0]).toBe(near);
  });

  it('mèche allumée : ne bouge plus, même repoussé', () => {
    const pool = new Pool(2, (i) => new Enemy(i));
    const e = pool.acquire();
    if (!e) throw new Error();
    e.spawn(KAMIKAZE, 50, 0);
    e.fuseAt = 1;
    e.vx = 300; // recul d'une arme
    const collisions = new CollisionSystem(2);
    collisions.rebuild(pool);
    new MovementSystem(2, collisions).update(pool, 0, 0, DT, 0.5);
    expect(e.x).toBe(50);
  });

  it('en partie : explose sur le joueur (25 dégâts), meurt sans XP ni kill', () => {
    const { scene, e } = sceneWithKamikaze(200);
    const hp = scene.player.hp;
    // Il fonce, arrive à portée et s'arrête
    for (let i = 0; i < 120 && e.fuseAt === 0; i++) scene.update(DT);
    expect(e.fuseAt).toBeGreaterThan(0);
    expect(Math.hypot(e.x - scene.player.x, e.y - scene.player.y)).toBeLessThanOrEqual(
      BLAST.triggerRange,
    );
    run(scene, BLAST.fuse + 0.05);
    expect(e.active).toBe(false);
    expect(scene.player.hp).toBeLessThanOrEqual(hp - BLAST.damage + 1);
    expect(scene.kills).toBe(0);
  });

  it('en partie : on s’éloigne pendant la mèche, pas de dégâts', () => {
    const { scene, e } = sceneWithKamikaze(BLAST.triggerRange - 1);
    scene.update(DT);
    expect(e.fuseAt).toBeGreaterThan(0);
    scene.player.x -= 200; // hors du cercle
    const hp = scene.player.hp;
    run(scene, BLAST.fuse + 0.05);
    expect(e.active).toBe(false);
    expect(scene.player.hp).toBeGreaterThanOrEqual(hp);
  });

  it('touchable en approche : on peut le tuer avant sa mèche (XP, kill)', () => {
    const { scene, e } = sceneWithKamikaze(400);
    scene.update(DT); // grille des ennemis à jour
    expect(e.untouchable).toBe(false);
    const trait = new Weapon(WEAPONS.arcaneBolt);
    const events = { onHit: () => {}, onKill: () => {} };
    damageEnemy(trait, e, 10, events, 1, 0);
    expect(e.hp).toBeLessThan(KAMIKAZE.hp);
    expect(scene['weaponSystem'].findNearest(e.x, e.y, 50)).toBe(e);
  });

  it('mèche allumée : intouchable, ignoré par la visée, il explose forcément', () => {
    const { scene, e } = sceneWithKamikaze(BLAST.triggerRange - 1);
    scene.update(DT);
    expect(e.fuseAt).toBeGreaterThan(0);
    expect(e.untouchable).toBe(true);
    const trait = new Weapon(WEAPONS.arcaneBolt);
    const events = { onHit: () => {}, onKill: () => {} };
    const hpBefore = e.hp;
    damageEnemy(trait, e, 9999, events, 1, 0);
    expect(e.hp).toBe(hpBefore);
    expect(trait.totalDamage).toBe(0);
    expect(scene['weaponSystem'].findNearest(e.x, e.y, 50)).not.toBe(e);
    const hp = scene.player.hp;
    run(scene, BLAST.fuse + 0.05);
    expect(e.active).toBe(false);
    expect(scene.player.hp).toBeLessThan(hp);
  });
});

describe('Kamikaze — vitesse plafonnée (2026-12-04)', () => {
  it('la vitesse des vagues ne dépasse pas ×1,2 (≈ 205 px/s à 18:30)', () => {
    const e = new Enemy();
    e.spawn(ENEMY_TYPES.kamikaze, 0, 0, 1, 1.65);
    expect(e.speedMult).toBe(1.2);
    e.spawn(ENEMY_TYPES.basic, 0, 0, 1, 1.65);
    expect(e.speedMult).toBe(1.65);
  });
});
