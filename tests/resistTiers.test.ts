import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import {
  ENEMY_TYPE_LIST,
  ENEMY_TYPES,
  RESIST_TIERS,
  resistTierAt,
  tieredResistances,
} from '../src/data/enemies';
import { Rng } from '../src/core/math';
import { DUNGEON } from '../src/data/stages';
import { Enemy } from '../src/entities/Enemy';
import { SpawnSystem } from '../src/systems/SpawnSystem';

describe('Résistances par palier (0.4, bloc B)', () => {
  it('paliers 0-10, 10-20, 20-30 min, le dernier gardé ensuite', () => {
    expect(resistTierAt(0)).toBe(0);
    expect(resistTierAt(599)).toBe(0);
    expect(resistTierAt(600)).toBe(1);
    expect(resistTierAt(1200)).toBe(2);
    expect(resistTierAt(5000)).toBe(RESIST_TIERS.count - 1);
  });

  it('+10 par palier aux résistances que le type a déjà, jamais aux autres', () => {
    expect(tieredResistances(ENEMY_TYPES.tank, 0)).toEqual({ magical: 50 });
    expect(tieredResistances(ENEMY_TYPES.tank, 1)).toEqual({ magical: 60 });
    expect(tieredResistances(ENEMY_TYPES.tank, 2)).toEqual({ magical: 70 });
    // Chargeur 55 / 40 : +20 au 3e palier, plafonné à 70
    expect(tieredResistances(ENEMY_TYPES.charger, 2)).toEqual({ physical: 70, magical: 60 });
    // Le rapide n'a aucune résistance : il n'en gagne pas
    expect(tieredResistances(ENEMY_TYPES.fast, 2)).toBeUndefined();
  });

  it('plafond de 70', () => {
    expect(tieredResistances(ENEMY_TYPES.armored, 2)).toEqual({ physical: 70 });
    for (const t of ENEMY_TYPE_LIST)
      for (const v of Object.values(tieredResistances(t, 2) ?? {}))
        expect(v).toBeLessThanOrEqual(
          Math.max(RESIST_TIERS.cap, ...Object.values(t.resistances ?? {})),
        );
  });

  it('les boss gardent leurs résistances', () => {
    expect(tieredResistances(ENEMY_TYPES.boss, 2)).toEqual(ENEMY_TYPES.boss.resistances);
  });

  it('un ennemi apparu après 10:00 est au palier 1 ; même objet partagé (rien créé en jeu)', () => {
    const pool = new Pool(4, (i) => new Enemy(i));
    const spawner = new SpawnSystem(pool, new Rng(1), DUNGEON);
    spawner.spawnType(ENEMY_TYPES.tank, 0, 0, 650);
    const e = pool.items.find((x) => x.active);
    expect(e?.resistTier).toBe(1);
    expect(e?.resistances).toEqual({ magical: 60 });
    expect(e?.resistances).toBe(tieredResistances(ENEMY_TYPES.tank, 1));
  });
});
