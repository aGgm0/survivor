import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import { resistReduction } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ENEMY_SPRITES } from '../src/data/sprites';
import { DUNGEON } from '../src/data/stages';
import { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { BossAbilitySystem, chargeDistance } from '../src/systems/BossAbilitySystem';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { MovementSystem } from '../src/systems/MovementSystem';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const CHARGER = ENEMY_TYPES.charger;
const CHARGE = CHARGER.charges;
const DT = 1 / 60;
const noSummon = { summonAround: () => {} };

/** Un Chargeur à `distance` px à droite du joueur (en 0, 0). */
function setup(distance: number) {
  const pool = new Pool(2, (i) => new Enemy(i));
  const e = pool.acquire();
  if (!e) throw new Error();
  e.spawn(CHARGER, distance, 0);
  const collisions = new CollisionSystem(2);
  return { pool, e, abilities: new BossAbilitySystem(), collisions };
}

describe('Chargeur (0.4, bloc B)', () => {
  it('fiche : 160 PV, armure 55 / 40 (2026-12-02), charge de ≈ 250 px, coup de corne à 20', () => {
    expect(CHARGER).toMatchObject({
      hp: 160,
      speed: 95,
      contactDamage: 10,
      xp: 7,
      radius: 20,
      knockbackFactor: 0.4,
    });
    expect(CHARGE).toEqual({
      triggerRange: 260,
      windup: 0.8,
      speed: 380,
      duration: 0.65,
      interval: 4,
      damage: 20,
    });
    expect(resistReduction(CHARGER.resistances.physical, 0)).toBeCloseTo(55 / 155);
    expect(resistReduction(CHARGER.resistances.magical, 0)).toBeCloseTo(40 / 140);
  });

  it('dans les vagues dès 10:00 ; démon à cornes de taureau, big_zombie en secours', () => {
    expect(DUNGEON.waves.some((w) => w.weights.some(([t]) => t === CHARGER))).toBe(true);
    expect(ENEMY_SPRITES.charger?.idle).toBe('charger_demon_idle_anim');
    expect(ENEMY_SPRITES.charger?.fallback?.idle).toBe('big_zombie_idle_anim');
  });

  it('ne charge qu’à portée du joueur', () => {
    const far = setup(CHARGE.triggerRange + 1);
    far.abilities.update(far.pool, 1, 0, 0, noSummon);
    expect(far.e.chargeState).toBe('none');
    const near = setup(CHARGE.triggerRange - 1);
    near.abilities.update(near.pool, 1, 0, 0, noSummon);
    expect(near.e.chargeState).toBe('windup');
    expect(near.abilities.chargeWarnings).toBe(1);
  });

  it('immobile pendant l’annonce, puis parcourt exactement la distance annoncée', () => {
    const { pool, e, abilities, collisions } = setup(200);
    const movement = new MovementSystem(2, collisions);
    let now = 0;
    abilities.update(pool, now, 0, 0, noSummon);
    const announced = chargeDistance(e);
    expect(announced).toBeCloseTo(CHARGE.speed * CHARGE.duration);
    const startX = e.x;
    let dashedFrom = NaN;
    let dashedTo = NaN;
    for (let i = 0; i < 120; i++) {
      now += DT;
      abilities.update(pool, now, 0, 0, noSummon);
      if (e.chargeState === 'windup') e.vx = 300; // un coup d'arme ne le fait pas bouger
      if (e.chargeState === 'dash' && Number.isNaN(dashedFrom)) dashedFrom = e.x;
      collisions.rebuild(pool);
      movement.update(pool, 0, 0, DT, now);
      if (e.chargeState === 'windup') expect(e.x).toBe(startX);
      if (!Number.isNaN(dashedFrom) && Number.isNaN(dashedTo) && e.chargeState === 'none')
        dashedTo = e.x;
    }
    expect(e.chargeState).toBe('none');
    // Il fonce vers l'ancienne position du joueur (vers la gauche), à ±1 pas près
    expect(dashedFrom - dashedTo).toBeGreaterThan(announced - CHARGE.speed * DT * 2);
    expect(dashedFrom - dashedTo).toBeLessThan(announced + CHARGE.speed * DT * 2);
    expect(e.nextChargeAt).toBeGreaterThan(now + CHARGE.interval - 1);
  });

  it('en partie : coup de corne à 20 pendant la charge, 10 au contact sinon', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene.enter();
    const e = scene.enemies.acquire();
    if (!e) throw new Error();
    e.spawn(CHARGER, scene.player.x + 150, scene.player.y);
    const hp = scene.player.hp;
    // Annonce puis charge : il traverse le joueur
    for (let i = 0; i < 90 && scene.player.hp === hp; i++) scene.update(DT);
    expect(hp - scene.player.hp).toBeCloseTo(CHARGE.damage, 0);
  });
});
