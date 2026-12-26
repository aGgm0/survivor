import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import { BOSS_DAMAGE_MULT } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ENEMY_SPRITES, poseOf } from '../src/data/sprites';
import { DUNGEON } from '../src/data/stages';
import { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { BossAbilitySystem } from '../src/systems/BossAbilitySystem';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import {
  breathHits,
  breathOriginX,
  breathOriginY,
  FireAbilitySystem,
  isRearing,
} from '../src/systems/FireAbilitySystem';
import { GroundFireSystem } from '../src/systems/GroundFireSystem';
import { MovementSystem } from '../src/systems/MovementSystem';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const BEAST = ENEMY_TYPES.fireBeast;
const LEAP = BEAST.leap;
const BREATH = BEAST.breath;
const DT = 1 / 60;
const DEG = Math.PI / 180;

/** Une Bête de feu en (0, 0), attaques coupées (on rallume celle qu'on teste). */
function setup() {
  const pool = new Pool(2, (i) => new Enemy(i));
  const e = pool.acquire();
  if (!e) throw new Error();
  e.spawn(BEAST, 0, 0);
  e.nextLeapAt = Infinity;
  e.nextBreathAt = Infinity;
  return { pool, e, fire: new FireAbilitySystem(), fires: new GroundFireSystem() };
}

describe('Bête de feu (0.4, bloc C)', () => {
  it('fiche validée : boss, 12 000 PV, 40 / 60, à 12:30', () => {
    expect(BEAST).toMatchObject({
      boss: true,
      hp: 12000,
      speed: 90,
      contactDamage: 25,
      radius: 44,
      knockbackImmune: true,
      slowResist: 1,
      resistances: { physical: 40, magical: 60 },
      preview: true,
    });
    expect(DUNGEON.bosses.find((b) => b.type === BEAST)?.time).toBe(750);
  });

  it('sprite : marche et pose cabrée pour la rage', () => {
    const look = ENEMY_SPRITES.fireBeast;
    if (!look) throw new Error();
    expect(poseOf(look, false).run).toBe('fire_beast_run_anim');
    expect(poseOf(look, true).run).toBe('fire_beast_rage_run_anim');
  });

  it('ni la charge ni l’invocation communes des boss', () => {
    const pool = new Pool(2, (i) => new Enemy(i));
    const e = pool.acquire();
    if (!e) throw new Error();
    e.spawn(BEAST, 200, 0);
    e.nextChargeAt = 0;
    e.nextSummonAt = 0;
    const abilities = new BossAbilitySystem();
    for (let t = 0; t < 20; t += 0.5) abilities.update(pool, t, 0, 0, { summonAround: () => {} });
    expect(e.chargeState).toBe('none');
    expect(e.summonAt).toBe(0);
  });

  it('traînée : une flamme toutes les 0,4 s en marchant, aucune sur place', () => {
    const { pool, e, fire, fires } = setup();
    for (let t = 0; t < 1.95; t += DT) fire.update(pool, t, { x: 1000, y: 0, radius: 16 }, fires);
    expect(fires.fires.activeCount).toBe(5); // 0 ; 0,4 ; 0,8 ; 1,2 ; 1,6
    e.breathState = 'aim'; // elle souffle : elle ne marche pas
    e.breathUntil = Infinity;
    fire.update(pool, 2.5, { x: 1000, y: 0, radius: 16 }, fires);
    expect(fires.fires.activeCount).toBe(5);
  });

  it('flammes qui se chevauchent : une seule brûlure par tick', () => {
    const fires = new GroundFireSystem();
    const trail = BEAST.trail.fire;
    for (let i = 0; i < 3; i++) fires.spawn(trail, i * 10, 0, 0, 1);
    expect(fires.update(0, { x: 10, y: 0, radius: 16 })).toBe(trail.damage);
    expect(fires.update(0.1, { x: 10, y: 0, radius: 16 })).toBe(0);
    expect(fires.update(trail.tick, { x: 10, y: 0, radius: 16 })).toBe(trail.damage);
  });

  it('bond : cercle figé sous le joueur, sur place, saut, impact au centre, flaque', () => {
    const { pool, e, fire, fires } = setup();
    e.nextLeapAt = 0;
    const collisions = new CollisionSystem(2);
    const movement = new MovementSystem(2, collisions);
    const player = { x: 300, y: 0, radius: 16 };
    fire.update(pool, 0, player, fires);
    expect(e.leapState).toBe('crouch');
    expect(fire.leapWarnings).toBe(1);
    expect(isRearing(e)).toBe(true);
    player.x = 1000; // le joueur s'en va : le cercle ne bouge pas
    let damage = 0;
    let landed = 0;
    let landX = NaN;
    for (let t = DT; t < LEAP.windup + 0.05; t += DT) {
      fire.update(pool, t, player, fires);
      damage += fire.damage;
      landed += fire.landingCount;
      if (fire.landingCount > 0) landX = e.x;
      if (t < LEAP.crouch - DT) expect(e.x).toBe(0);
      if (e.leapState === 'air') expect(e.untouchable).toBe(true);
      collisions.rebuild(pool);
      movement.update(pool, player.x, player.y, DT, t);
    }
    expect(landed).toBe(1);
    expect(e.leapState).toBe('none');
    expect(landX).toBe(300);
    expect(damage).toBe(0); // esquivé
    expect(fires.fires.items.some((f) => f.active && f.radius === LEAP.puddle.radius)).toBe(true);
  });

  it('bond : touche le joueur resté dans le cercle (25)', () => {
    const { pool, e, fire, fires } = setup();
    e.nextLeapAt = 0;
    const player = { x: 300, y: 0, radius: 16 };
    let damage = 0;
    for (let t = 0; t < LEAP.windup + 0.05; t += DT) {
      fire.update(pool, t, player, fires);
      damage += fire.damage;
    }
    expect(damage).toBeCloseTo(LEAP.damage * BOSS_DAMAGE_MULT);
  });

  it('pas de bond si le joueur est trop loin', () => {
    const { pool, e, fire, fires } = setup();
    e.nextLeapAt = 0;
    fire.update(pool, 0, { x: LEAP.triggerRange + 50, y: 0, radius: 16 }, fires);
    expect(e.leapState).toBe('none');
  });

  it('souffle : le cône suit le joueur, se fige, puis souffle immobile', () => {
    const { pool, e, fire, fires } = setup();
    e.nextBreathAt = 0;
    const player = { x: 200, y: -BREATH.mouth.up, radius: 16 };
    fire.update(pool, 0, player, fires);
    expect(e.breathState).toBe('aim');
    expect(fire.breathWarnings).toBe(1);
    expect(isRearing(e)).toBe(true);
    // Visée : le cône suit le joueur
    player.x = 0;
    player.y = 200;
    fire.update(pool, BREATH.aim / 2, player, fires);
    expect(e.breathDir).toBeCloseTo(Math.atan2(200 + BREATH.mouth.up, 0));
    fire.update(pool, BREATH.aim, player, fires);
    expect(e.breathState).toBe('lock');
    // Verrou : figé
    const locked = e.breathDir;
    fire.update(pool, BREATH.aim + 0.1, { x: -300, y: 0, radius: 16 }, fires);
    expect(e.breathDir).toBe(locked);
    fire.update(pool, BREATH.aim + BREATH.lock, player, fires);
    expect(e.breathState).toBe('fire');
    expect(fire.breathStarts).toBe(1);
    const collisions = new CollisionSystem(2);
    collisions.rebuild(pool);
    new MovementSystem(2, collisions).update(pool, 300, 0, DT, 1);
    expect(e.x).toBe(0);
  });

  it('cône : 300 px sur 50°, le bord du joueur suffit', () => {
    const { e } = setup();
    e.breathDir = 0;
    const ox = breathOriginX(e, BREATH);
    const oy = breathOriginY(e, BREATH);
    expect(breathHits(e, BREATH, ox + 200, oy, 16)).toBe(true);
    expect(breathHits(e, BREATH, ox + BREATH.length + 10, oy, 16)).toBe(true); // bord
    expect(breathHits(e, BREATH, ox + BREATH.length + 20, oy, 16)).toBe(false);
    const edge = (BREATH.angle / 2) * DEG;
    expect(
      breathHits(e, BREATH, ox + Math.cos(edge + 0.2) * 200, oy + Math.sin(edge + 0.2) * 200, 16),
    ).toBe(false);
    expect(breathHits(e, BREATH, ox - 100, oy, 16)).toBe(false); // derrière
  });

  it('souffle : 8 toutes les 0,3 s au joueur immobile dedans, et il balaie vers lui', () => {
    const { pool, e, fire, fires } = setup();
    e.nextBreathAt = 0;
    const player = { x: 200, y: -BREATH.mouth.up, radius: 16 };
    let damage = 0;
    let t = 0;
    for (; t < BREATH.aim + BREATH.lock - 1e-9; t += DT) fire.update(pool, t, player, fires);
    // Le joueur passe sur le côté : le cône tourne vers lui, au plus à 35°/s
    player.x = 0;
    player.y = 200;
    const from = e.breathDir;
    for (; t < BREATH.aim + BREATH.lock + 1; t += DT) {
      fire.update(pool, t, player, fires);
      damage += fire.damage;
    }
    expect(e.breathDir - from).toBeGreaterThan(30 * DEG);
    expect(e.breathDir - from).toBeLessThan(37 * DEG);
    // Hors du cône pendant le souffle : pas brûlé
    expect(damage).toBe(0);
    // Joueur devant : 1,5 s de souffle = 5 brûlures (0 ; 0,3 ; 0,6 ; 0,9 ; 1,2)
    const s2 = setup();
    s2.e.nextBreathAt = 0;
    let d2 = 0;
    for (let u = 0; u < BREATH.aim + BREATH.lock + BREATH.duration + 0.1; u += DT) {
      s2.fire.update(s2.pool, u, { x: 200, y: -BREATH.mouth.up, radius: 16 }, s2.fires);
      d2 += s2.fire.damage;
    }
    expect(d2).toBeCloseTo(BREATH.damage * 5 * BOSS_DAMAGE_MULT);
    expect(s2.e.breathState).toBe('none');
  });

  it('rage sous 50 % des PV : annoncée une fois, cône plus large, flammes au sol à la fin', () => {
    const { pool, e, fire, fires } = setup();
    e.hp = e.maxHp * 0.49;
    const far = { x: 2000, y: 0, radius: 16 };
    fire.update(pool, 0, far, fires);
    expect(fire.rageStarts).toBe(1);
    expect(isRearing(e)).toBe(true);
    e.breathDir = 0;
    const ox = breathOriginX(e, BREATH);
    const oy = breathOriginY(e, BREATH);
    const a = 30 * DEG; // hors des 50°, dans les 70°
    expect(breathHits(e, BREATH, ox + Math.cos(a) * 200, oy + Math.sin(a) * 200, 0)).toBe(true);
    e.nextBreathAt = 1;
    let rage = 0;
    for (let t = 1; t < 1 + BREATH.aim + BREATH.lock + BREATH.duration + 0.1; t += DT) {
      fire.update(pool, t, far, fires);
      rage += fire.rageStarts;
    }
    expect(rage).toBe(0);
    const flames = fires.fires.items.filter(
      (f) => f.active && f.radius === BREATH.rage.fire.radius,
    );
    expect(flames).toHaveLength(BREATH.rage.flames);
  });

  it('en partie : le souffle blesse le joueur immobile', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene.enter();
    const e = scene.enemies.acquire();
    if (!e) throw new Error();
    e.spawn(BEAST, scene.player.x + 250, scene.player.y);
    e.nextLeapAt = Infinity;
    e.nextBreathAt = 0;
    const hp = scene.player.hp;
    for (let t = 0; t < BREATH.aim + BREATH.lock + 0.2; t += DT) scene.update(DT);
    expect(hp - scene.player.hp).toBeGreaterThanOrEqual(BREATH.damage - 1);
  });
});
