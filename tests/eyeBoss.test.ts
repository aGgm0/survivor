import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import { BOSS_DAMAGE_MULT } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ENEMY_SPRITES, poseOf } from '../src/data/sprites';
import { DUNGEON } from '../src/data/stages';
import { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { BossAbilitySystem, gazeHits } from '../src/systems/BossAbilitySystem';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { MovementSystem } from '../src/systems/MovementSystem';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const EYE = ENEMY_TYPES.eyeBoss;
const GAZE = EYE.gaze;
const DT = 1 / 60;
const noSummon = { summonAround: () => {} };

/** Un Œil en (0, 0), charge désactivée pour tester le regard seul. */
function setup() {
  const pool = new Pool(2, (i) => new Enemy(i));
  const e = pool.acquire();
  if (!e) throw new Error();
  e.spawn(EYE, 0, 0);
  e.nextChargeAt = Infinity;
  e.nextSlamAt = Infinity;
  return { pool, e, abilities: new BossAbilitySystem() };
}

describe('Boss à l’œil (0.4, bloc C)', () => {
  it('boss de fin à 20:00 : 45 000 PV, 60 / 60, charge ≈ 280 px, regard long et large', () => {
    expect(EYE).toMatchObject({
      boss: true,
      hp: 45000,
      contactDamage: 30,
      resistances: { physical: 60, magical: 60 },
      speed: 130,
      radius: 40,
      knockbackImmune: true,
      slowResist: 1,
      preview: true,
    });
    expect(EYE.charges.speed * EYE.charges.duration).toBeCloseTo(280);
    expect(GAZE).toMatchObject({
      aim: 1,
      lock: 0.4,
      fire: 1.2,
      width: 40,
      damage: 30,
      interval: 6,
    });
    expect(EYE.charges).toMatchObject({ windup: 0.6, interval: 5, damage: 30 });
    const last = DUNGEON.bosses[DUNGEON.bosses.length - 1];
    expect(last?.type).toBe(EYE);
    expect(last?.time).toBe(DUNGEON.duration);
  });

  it('pose enragée pendant la charge seulement', () => {
    const look = ENEMY_SPRITES.eyeBoss;
    if (!look) throw new Error();
    expect(poseOf(look, false).run).toBe('eye_boss_run_anim');
    expect(poseOf(look, true).run).toBe('eye_boss_rage_run_anim');
    // Un ennemi sans pose enragée garde la sienne
    const basic = ENEMY_SPRITES.basic;
    if (!basic) throw new Error();
    expect(poseOf(basic, true).run).toBe(basic.run);
  });

  it('regard : visée qui suit le joueur, verrou figé, tir, puis attente', () => {
    const { pool, e, abilities } = setup();
    abilities.update(pool, 0, 300, 0, noSummon, 16);
    expect(e.gazeState).toBe('none'); // 1er regard après firstDelay
    let t = GAZE.firstDelay;
    abilities.update(pool, t, 300, 0, noSummon, 16);
    expect(e.gazeState).toBe('aim');
    expect(abilities.gazeWarnings).toBe(1);
    // Pendant la visée, la ligne suit le joueur
    abilities.update(pool, t + 0.5, 0, 300, noSummon, 16);
    expect(e.gazeDirY).toBeGreaterThan(0.9);
    t += GAZE.aim;
    abilities.update(pool, t, 0, 300, noSummon, 16);
    expect(e.gazeState).toBe('lock');
    // Verrou : la ligne ne bouge plus
    abilities.update(pool, t + 0.1, -300, 0, noSummon, 16);
    expect(e.gazeDirY).toBeGreaterThan(0.9);
    t += GAZE.lock;
    abilities.update(pool, t, -300, 0, noSummon, 16);
    expect(e.gazeState).toBe('fire');
    expect(abilities.gazeShots).toBe(1);
    t += GAZE.fire;
    abilities.update(pool, t, -300, 0, noSummon, 16);
    expect(e.gazeState).toBe('none');
    expect(e.nextGazeAt).toBeCloseTo(t + GAZE.interval);
  });

  it('le rayon touche une fois par tir, seulement sur sa ligne', () => {
    const { pool, e, abilities } = setup();
    e.gazeDirX = 1;
    e.gazeDirY = 0;
    const oy = GAZE.origin.y;
    expect(gazeHits(e, GAZE, 300, oy + 30, 16)).toBe(true); // bord du rayon (20 + 16)
    expect(gazeHits(e, GAZE, 300, oy + 40, 16)).toBe(false);
    expect(gazeHits(e, GAZE, GAZE.length + 40, oy, 16)).toBe(false); // au-delà du bout
    expect(gazeHits(e, GAZE, -40, oy, 16)).toBe(false); // derrière l'œil
    e.nextGazeAt = 0;
    let damage = 0;
    for (let t = 0; t < GAZE.aim + GAZE.lock + GAZE.fire + 0.1; t += DT) {
      abilities.update(pool, t, 300, oy, noSummon, 16);
      damage += abilities.gazeDamage;
    }
    expect(damage).toBeCloseTo(GAZE.damage * BOSS_DAMAGE_MULT);
  });

  it('rage sous 50 % des PV : 3 rayons en éventail (±25°)', () => {
    const { pool, e, abilities } = setup();
    const oy = GAZE.origin.y;
    // Au-dessus de 50 % : un seul rayon
    e.nextGazeAt = 0;
    abilities.update(pool, 0, 300, oy, noSummon, 16);
    expect(e.gazeBeams).toBe(1);
    // Sous 50 % : 3 rayons, décidés au début de la visée
    e.gazeState = 'none';
    e.hp = e.maxHp * 0.49;
    e.nextGazeAt = 0;
    abilities.update(pool, 1, 300, oy, noSummon, 16);
    expect(e.gazeBeams).toBe(3);
    e.gazeDirX = 1;
    e.gazeDirY = 0;
    const a = (25 * Math.PI) / 180;
    const d = 400;
    // Joueur sur le rayon de gauche ou de droite : touché ; entre deux rayons : épargné
    expect(gazeHits(e, GAZE, d * Math.cos(a), oy + d * Math.sin(a), 16)).toBe(true);
    expect(gazeHits(e, GAZE, d * Math.cos(a), oy - d * Math.sin(a), 16)).toBe(true);
    const half = a / 2;
    expect(gazeHits(e, GAZE, d * Math.cos(half), oy + d * Math.sin(half), 16)).toBe(false);
  });

  it('immobile pendant le regard ; jamais de charge pendant un regard', () => {
    const { pool, e, abilities } = setup();
    e.nextGazeAt = 0;
    e.nextChargeAt = 0;
    abilities.update(pool, 0, 300, 0, noSummon, 16);
    expect(e.gazeState).toBe('aim');
    expect(e.chargeState).toBe('none');
    const collisions = new CollisionSystem(2);
    collisions.rebuild(pool);
    new MovementSystem(2, collisions).update(pool, 300, 0, DT, 0);
    expect(e.x).toBe(0);
  });

  it('en partie : le regard blesse le joueur immobile (30)', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene.enter();
    const e = scene.enemies.acquire();
    if (!e) throw new Error();
    e.spawn(EYE, scene.player.x + 450, scene.player.y);
    e.nextChargeAt = Infinity; // le regard seul
    e.nextGazeAt = 0;
    const hp = scene.player.hp;
    for (let t = 0; t < GAZE.aim + GAZE.lock + 0.2; t += DT) scene.update(DT);
    expect(hp - scene.player.hp).toBeGreaterThanOrEqual(GAZE.damage - 1);
  });

  it('écrasement : annoncé 0,6 s autour de lui, 35 si le joueur touche le cercle', () => {
    const { pool, e, abilities } = setup();
    const slam = EYE.slam;
    if (!slam) throw new Error();
    expect(slam).toMatchObject({ triggerRange: 140, radius: 160, windup: 0.6, damage: 35 });
    e.nextGazeAt = Infinity;
    e.nextSlamAt = 0;
    // Joueur trop loin : rien
    abilities.update(pool, 0, 300, 0, noSummon, 16);
    expect(e.slamState).toBe('none');
    // À 100 px : annonce, immobile
    abilities.update(pool, 0.1, 100, 0, noSummon, 16);
    expect(e.slamState).toBe('windup');
    expect(abilities.slamWarnings).toBe(1);
    // Pas de charge ni de regard pendant l'annonce
    e.nextChargeAt = 0;
    e.nextGazeAt = 0;
    abilities.update(pool, 0.3, 100, 0, noSummon, 16);
    expect(e.chargeState).toBe('none');
    expect(e.gazeState).toBe('none');
    e.nextChargeAt = Infinity;
    e.nextGazeAt = Infinity;
    // Coup : touché dans le cercle (160 + 16)
    abilities.update(pool, 0.1 + slam.windup, 170, 0, noSummon, 16);
    expect(abilities.slamImpacts).toBe(1);
    expect(abilities.slamDamage).toBeCloseTo(slam.damage * BOSS_DAMAGE_MULT);
    expect(e.slamState).toBe('none');
    expect(e.nextSlamAt).toBeCloseTo(0.1 + slam.windup + slam.interval);
  });

  it('écrasement : esquivé hors du cercle ; en rage, un 2e coup plus large', () => {
    const { pool, e, abilities } = setup();
    const slam = EYE.slam;
    if (!slam?.rage) throw new Error();
    e.nextGazeAt = Infinity;
    e.nextSlamAt = 0;
    abilities.update(pool, 0, 100, 0, noSummon, 16);
    abilities.update(pool, slam.windup, 200, 0, noSummon, 16);
    expect(abilities.slamImpacts).toBe(1);
    expect(abilities.slamDamage).toBe(0);
    // Rage : 2e coup sur 220 px, 0,4 s plus tard
    e.hp = e.maxHp * 0.4;
    e.nextSlamAt = 0;
    let t = 10;
    abilities.update(pool, t, 100, 0, noSummon, 16);
    t += slam.windup;
    abilities.update(pool, t, 200, 0, noSummon, 16);
    expect(abilities.slamDamage).toBe(0); // 1er coup : 160 px, esquivé
    expect(e.slamState).toBe('windup');
    expect(e.slamRadius).toBe(slam.rage.radius);
    t += slam.rage.delay;
    abilities.update(pool, t, 200, 0, noSummon, 16);
    expect(abilities.slamDamage).toBeCloseTo(slam.damage * BOSS_DAMAGE_MULT); // 2e coup : 220 px, touché
    expect(e.slamState).toBe('none');
  });

  it('en partie : l’écrasement blesse le joueur collé à lui', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene.enter();
    const e = scene.enemies.acquire();
    if (!e) throw new Error();
    e.spawn(EYE, scene.player.x + 100, scene.player.y);
    e.nextChargeAt = Infinity;
    e.nextGazeAt = Infinity;
    e.nextSlamAt = 0;
    const hp = scene.player.hp;
    for (let t = 0; t < 0.7; t += DT) scene.update(DT);
    expect(hp - scene.player.hp).toBeGreaterThanOrEqual(34); // moins la régénération
  });
});
