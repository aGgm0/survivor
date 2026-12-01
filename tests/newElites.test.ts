import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/Pool';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ELITE_TINT, ENEMY_SPRITES } from '../src/data/sprites';
import { DUNGEON } from '../src/data/stages';
import { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { BossAbilitySystem, chargeDistance } from '../src/systems/BossAbilitySystem';
import { EnemyShotSystem } from '../src/systems/EnemyShotSystem';
import { GroundFireSystem } from '../src/systems/GroundFireSystem';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const DT = 1 / 60;
const ELITES = [
  ENEMY_TYPES.shamanElite,
  ENEMY_TYPES.chargerElite,
  ENEMY_TYPES.kamikazeElite,
  ENEMY_TYPES.splitterElite,
] as const;
const noSummon = { summonAround: () => {} };

/** Un ennemi de `type` à `distance` px à droite du joueur (en 0, 0). */
function setup(type: (typeof ELITES)[number], distance: number) {
  const pool = new Pool(2, (i) => new Enemy(i));
  const e = pool.acquire();
  if (!e) throw new Error();
  e.spawn(type, distance, 0);
  return { pool, e };
}

describe('Élites des nouveaux ennemis (0.4, bloc B)', () => {
  it('règles des élites : élite, insensibles au ralentissement, recul réduit, XP 20', () => {
    for (const t of ELITES) {
      expect(t).toMatchObject({ elite: true, big: true, slowResist: 1, xp: 20, preview: true });
      expect(t.knockbackFactor).toBeLessThan(1);
      expect(DUNGEON.waves.some((w) => w.weights.some(([x]) => x === t))).toBe(false);
      expect(ENEMY_SPRITES[t.id]?.scale).toBe(3);
      expect(ENEMY_SPRITES[t.id]?.tint).toBe(ELITE_TINT);
    }
  });

  it('Chaman élite : 2 grosses boules d’affilée (rayon ×3, vitesse ×2)', () => {
    const caster = ENEMY_TYPES.shamanElite.caster;
    expect(caster.shot.radius).toBe(ENEMY_TYPES.shaman.caster.shot.radius * 3);
    expect(caster.shot.speed).toBe(ENEMY_TYPES.shaman.caster.shot.speed * 2);
    const shots = new EnemyShotSystem();
    const { pool } = setup(ENEMY_TYPES.shamanElite, 300);
    const player = { x: 0, y: 0 };
    shots.updateCasters(pool, 0, player);
    shots.updateCasters(pool, caster.windup, player);
    expect(shots.shots.activeCount).toBe(1);
    shots.updateCasters(pool, caster.windup + caster.burst.gap - 0.01, player);
    expect(shots.shots.activeCount).toBe(1);
    shots.updateCasters(pool, caster.windup + caster.burst.gap, player);
    expect(shots.shots.activeCount).toBe(2);
    shots.updateCasters(pool, caster.windup + caster.burst.gap * 3, player);
    expect(shots.shots.activeCount).toBe(2); // pas de 3e
  });

  it('Chargeur élite : 2 charges enchaînées, plus rapides, même distance', () => {
    const elite = ENEMY_TYPES.chargerElite.charges;
    const base = ENEMY_TYPES.charger.charges;
    expect(elite.windup).toBe(base.windup / 2);
    expect(elite.speed).toBe(700);
    const { pool, e } = setup(ENEMY_TYPES.chargerElite, 200);
    expect(chargeDistance(e)).toBeCloseTo(base.speed * base.duration, -1);
    const abilities = new BossAbilitySystem();
    let warnings = 0;
    let dashes = 0;
    let wasDash = false;
    for (let t = 0; t < 3; t += DT) {
      abilities.update(pool, t, 0, 0, noSummon);
      warnings += abilities.chargeWarnings;
      if (e.chargeState === 'dash' && !wasDash) dashes++;
      wasDash = e.chargeState === 'dash';
    }
    expect(warnings).toBe(2);
    expect(dashes).toBe(2);
  });

  it('Kamikaze élite : mèche à 100 px, grand cercle, mèche esquivable, flammes au sol', () => {
    const blast = ENEMY_TYPES.kamikazeElite.explodes;
    expect(blast.triggerRange).toBe(ENEMY_TYPES.kamikaze.explodes.triggerRange);
    expect(blast.radius).toBe(160);
    // À 200 px/s, le joueur sort du cercle avant la fin de la mèche
    expect((blast.radius + 16 - blast.triggerRange) / 200).toBeLessThan(blast.fuse);

    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene.enter();
    const e = scene.enemies.acquire();
    if (!e) throw new Error();
    e.spawn(ENEMY_TYPES.kamikazeElite, scene.player.x + 30, scene.player.y);
    const hp = scene.player.hp;
    for (let t = 0; t < blast.fuse + 0.1; t += DT) scene.update(DT);
    expect(e.active).toBe(false);
    expect(hp - scene.player.hp).toBeGreaterThanOrEqual(blast.damage);
    expect(scene.groundFires.fires.activeCount).toBe(1);
  });

  it('flammes au sol : brûlent dès l’entrée puis toutes les 0,5 s, s’éteignent après 3 s', () => {
    const fire = ENEMY_TYPES.kamikazeElite.explodes.fire;
    const fires = new GroundFireSystem();
    fires.spawn(fire, 0, 0, 10, 1);
    const inside = { x: 50, y: 0, radius: 16 };
    let damage = 0;
    for (let t = 10; t < 11 - 1e-9; t += DT) damage += fires.update(t, inside);
    expect(damage).toBe(fire.damage * 2); // 0 s et 0,5 s
    expect(fires.update(10.2, { x: 500, y: 0, radius: 16 })).toBe(0);
    fires.update(10 + fire.duration, inside);
    expect(fires.fires.activeCount).toBe(0);
  });

  it('Diviseur élite : 6 Diviseurs, puis 12 petits', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene.enter();
    const e = scene.enemies.acquire();
    if (!e) throw new Error();
    e.spawn(ENEMY_TYPES.splitterElite, scene.player.x + 400, scene.player.y);
    scene['killEnemy'](e);
    const splitters = scene.enemies.items.filter(
      (x) => x.active && x.type === ENEMY_TYPES.splitter,
    );
    expect(splitters).toHaveLength(6);
    for (const s of splitters) scene['killEnemy'](s);
    const kids = scene.enemies.items.filter(
      (x) => x.active && x.type === ENEMY_TYPES.splitterChild,
    );
    expect(kids).toHaveLength(12);
  });
});

describe('Fin de charge', () => {
  it('le Chargeur élite s’arrête net : il ne glisse pas après sa charge', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
    scene.weapons.length = 0;
    scene['god'] = true;
    scene.enter();
    const e = scene.enemies.acquire();
    if (!e) throw new Error();
    e.spawn(ENEMY_TYPES.chargerElite, scene.player.x + 250, scene.player.y);
    let maxAfter = 0;
    let wasDash = false;
    for (let t = 0; t < 2; t += DT) {
      scene.update(DT);
      if (wasDash && e.chargeState !== 'dash')
        maxAfter = Math.max(maxAfter, Math.hypot(e.vx, e.vy));
      wasDash = e.chargeState === 'dash';
    }
    // Juste après la charge : il repart de l'arrêt (au plus un pas d'accélération)
    expect(maxAfter).toBeLessThan(100);
  });
});
