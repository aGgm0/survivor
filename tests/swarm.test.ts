import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { ENEMY_TYPES } from '../src/data/enemies';
import { DUNGEON } from '../src/data/stages';
import { ENEMY_SPRITES } from '../src/data/sprites';
import { Enemy } from '../src/entities/Enemy';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { MovementSystem } from '../src/systems/MovementSystem';
import { SPAWN_RADIUS, SpawnSystem } from '../src/systems/SpawnSystem';

const SWARM = ENEMY_TYPES.swarm;

function setup(seed = 1) {
  const pool = new Pool(200, (i) => new Enemy(i));
  const spawner = new SpawnSystem(pool, new Rng(seed));
  const swarm = () => pool.items.filter((e) => e.active && e.type === SWARM);
  return { spawner, swarm };
}

describe('Essaim (0.4, bloc B)', () => {
  it('fiche validée : 3 PV, plus rapide que le joueur, petit, sans or ni résistance', () => {
    expect(SWARM).toMatchObject({ hp: 3, speed: 220, contactDamage: 2, xp: 0.4, radius: 7 });
    expect('goldChance' in SWARM).toBe(false);
    expect('resistances' in SWARM).toBe(false);
  });

  it('arrive en paquet de 12 à 15, groupé au même endroit, hors écran', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { spawner, swarm } = setup(seed);
      spawner.spawnType(SWARM, 0, 0, 0);
      const pack = swarm();
      expect(pack.length).toBeGreaterThanOrEqual(12);
      expect(pack.length).toBeLessThanOrEqual(15);
      const cx = pack.reduce((s, e) => s + e.x, 0) / pack.length;
      const cy = pack.reduce((s, e) => s + e.y, 0) / pack.length;
      for (const e of pack) {
        expect(Math.hypot(e.x - cx, e.y - cy)).toBeLessThanOrEqual(2 * SWARM.pack.spread);
        expect(Math.hypot(e.x, e.y)).toBeGreaterThan(SPAWN_RADIUS - SWARM.pack.spread);
      }
    }
  });

  it('dans les vagues dès 14:00, en paquets (poids ≈ 1 : un paquet toutes les 5 à 10 s)', () => {
    const inWaves = DUNGEON.waves.some((w) => w.weights.some(([t]) => t === SWARM));
    expect(inWaves).toBe(true);
    expect(DUNGEON.waves.find((w) => w.weights.some(([t]) => t === SWARM))?.start).toBe(840);
  });

  it('a son sprite (atlas des monstres), avec l’imp du pack en secours', () => {
    expect(ENEMY_SPRITES.swarm?.idle).toBe('swarm_demon_idle_anim');
    expect(ENEMY_SPRITES.swarm?.fallback?.idle).toBe('imp_idle_anim');
  });
});

describe('Essaim : bouscule la horde', () => {
  /** Un Essaim juste derrière `blocker`, tous deux en route vers un joueur loin à gauche. */
  function race(blocker: (typeof ENEMY_TYPES)[keyof typeof ENEMY_TYPES]) {
    const pool = new Pool(4, (i) => new Enemy(i));
    const front = pool.acquire();
    const swarm = pool.acquire();
    if (!front || !swarm) throw new Error();
    front.spawn(blocker, 300, 0);
    swarm.spawn(SWARM, 300 + blocker.radius + SWARM.radius - 4, 0);
    const collisions = new CollisionSystem(4);
    const movement = new MovementSystem(4, collisions);
    for (let t = 0; t < 1; t += 1 / 60) {
      collisions.rebuild(pool);
      movement.update(pool, -10_000, 0, 1 / 60, t);
    }
    return { front, swarm };
  }

  it('passe à travers un basique ou un tank', () => {
    for (const type of [ENEMY_TYPES.basic, ENEMY_TYPES.tank]) {
      const { front, swarm } = race(type);
      expect(swarm.x).toBeLessThan(front.x);
    }
  });

  it('ne traverse pas une élite (elle le bloque)', () => {
    const { front, swarm } = race(ENEMY_TYPES.basicElite);
    expect(swarm.x).toBeGreaterThan(front.x);
  });
});
