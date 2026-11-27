import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { ENEMY_TYPES } from '../src/data/enemies';
import { DUNGEON } from '../src/data/stages';
import { ENEMY_SPRITES } from '../src/data/sprites';
import { Enemy } from '../src/entities/Enemy';
import { SPAWN_RADIUS, SpawnSystem } from '../src/systems/SpawnSystem';

const SWARM = ENEMY_TYPES.swarm;

function setup(seed = 1) {
  const pool = new Pool(200, (i) => new Enemy(i));
  const spawner = new SpawnSystem(pool, new Rng(seed));
  const swarm = () => pool.items.filter((e) => e.active && e.type === SWARM);
  return { spawner, swarm };
}

describe('Essaim (0.4, bloc B)', () => {
  it('fiche validée : 3 PV, aussi rapide que le joueur, petit, sans or ni résistance', () => {
    expect(SWARM).toMatchObject({ hp: 3, speed: 200, contactDamage: 2, xp: 0.4, radius: 7 });
    expect('goldChance' in SWARM).toBe(false);
    expect('resistances' in SWARM).toBe(false);
  });

  it('arrive en paquet de 8 à 10, groupé au même endroit, hors écran', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { spawner, swarm } = setup(seed);
      spawner.spawnType(SWARM, 0, 0, 0);
      const pack = swarm();
      expect(pack.length).toBeGreaterThanOrEqual(8);
      expect(pack.length).toBeLessThanOrEqual(10);
      const cx = pack.reduce((s, e) => s + e.x, 0) / pack.length;
      const cy = pack.reduce((s, e) => s + e.y, 0) / pack.length;
      for (const e of pack) {
        expect(Math.hypot(e.x - cx, e.y - cy)).toBeLessThanOrEqual(2 * SWARM.pack.spread);
        expect(Math.hypot(e.x, e.y)).toBeGreaterThan(SPAWN_RADIUS - SWARM.pack.spread);
      }
    }
  });

  it('pas encore dans les vagues du donjon (seulement par le menu de test)', () => {
    const inWaves = DUNGEON.waves.some((w) => w.weights.some(([t]) => t === SWARM));
    expect(inWaves).toBe(false);
    expect(SWARM.preview).toBe(true);
  });

  it('a son sprite (atlas des monstres), avec l’imp du pack en secours', () => {
    expect(ENEMY_SPRITES.swarm?.idle).toBe('swarm_demon_idle_anim');
    expect(ENEMY_SPRITES.swarm?.fallback?.idle).toBe('imp_idle_anim');
  });
});
