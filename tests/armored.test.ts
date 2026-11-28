import { describe, expect, it } from 'vitest';
import { resistReduction } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { DUNGEON } from '../src/data/stages';
import { ENEMY_SPRITES } from '../src/data/sprites';

const ARMORED = ENEMY_TYPES.armored;

describe('Blindé (0.4, bloc B)', () => {
  it('fiche validée : vitesse du tank, costaud, armure physique 50, recul réduit', () => {
    expect(ARMORED).toMatchObject({
      hp: 110,
      speed: 72,
      contactDamage: 10,
      xp: 6,
      radius: 22,
      knockbackFactor: 0.3,
      big: true,
    });
    expect(ARMORED.resistances).toEqual({ physical: 50 });
  });

  it('l’inverse du tank : −33 % contre le physique, rien contre la magie', () => {
    expect(resistReduction(ARMORED.resistances.physical, 0)).toBeCloseTo(1 / 3);
    expect('magical' in ARMORED.resistances).toBe(false);
  });

  it('pas encore dans les vagues ; golem orange, démon en armure fait maison en secours', () => {
    expect(DUNGEON.waves.some((w) => w.weights.some(([t]) => t === ARMORED))).toBe(false);
    expect(ENEMY_SPRITES.armored?.idle).toBe('golem_idle_anim');
    expect(ENEMY_SPRITES.armored?.fallback?.idle).toBe('armored_demon_idle_anim');
  });
});
