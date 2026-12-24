import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { ENEMY_TYPES } from '../src/data/enemies';
import {
  ENDLESS,
  endlessBossHpMult,
  endlessWave,
  spawnGrowth,
  waveAt,
  type MutableWave,
} from '../src/data/waves';
import { DUNGEON } from '../src/data/stages';
import { Enemy } from '../src/entities/Enemy';
import { SPAWN_RADIUS, SpawnSystem } from '../src/systems/SpawnSystem';

const BOSS_TIMES = DUNGEON.bosses.map((b) => b.time);

function setup(capacity = 1000) {
  const pool = new Pool(capacity, (i) => new Enemy(i));
  const spawner = new SpawnSystem(pool, new Rng(42));
  return { pool, spawner };
}

function activeEnemies(pool: Pool<Enemy>): Enemy[] {
  return pool.items.filter((e) => e.active);
}

/** Simule de `from` à `to` secondes par pas de 1 s. Renvoie les ennemis apparus pendant ce temps. */
function runBetween(spawner: SpawnSystem, pool: Pool<Enemy>, from: number, to: number): Enemy[] {
  const before = new Set(activeEnemies(pool));
  for (let t = from; t < to; t++) spawner.update(1, t + 1, 0, 0);
  return activeEnemies(pool).filter((e) => !before.has(e));
}

describe('waveAt', () => {
  it('renvoie la vague de chaque tranche de temps', () => {
    expect(waveAt(DUNGEON.waves, 0)).toBe(DUNGEON.waves[0]);
    expect(waveAt(DUNGEON.waves, 29.9)).toBe(DUNGEON.waves[0]);
    expect(waveAt(DUNGEON.waves, 30)).toBe(DUNGEON.waves[1]);
    expect(waveAt(DUNGEON.waves, 119.9)).toBe(DUNGEON.waves[1]);
    expect(waveAt(DUNGEON.waves, 120)).toBe(DUNGEON.waves[2]);
    expect(waveAt(DUNGEON.waves, 599)?.start).toBe(480); // 8:00 – 10:00
    expect(waveAt(DUNGEON.waves, 600)?.start).toBe(600); // 10:00 : la 2e moitié commence
    expect(waveAt(DUNGEON.waves, 5000)).toBe(DUNGEON.waves[DUNGEON.waves.length - 1]); // après 20 min : la dernière
  });
});

describe('SpawnSystem — vagues', () => {
  it('suit le rythme de la vague en cours', () => {
    const { pool, spawner } = setup();
    const first = runBetween(spawner, pool, 0, 10);
    expect(first.filter((e) => e.type !== ENEMY_TYPES.boss)).toHaveLength(
      Math.round(waveAt(DUNGEON.waves, 0).perSecond * 10),
    );
  });

  it('+2 % d’apparitions par minute : +2 % à 1:00, +40 % à 20:00', () => {
    expect(spawnGrowth(0)).toBe(1);
    expect(spawnGrowth(60)).toBeCloseTo(1.02);
    expect(spawnGrowth(1200)).toBeCloseTo(1.4);
    const { pool, spawner } = setup(3000);
    // 18:40 à 18:50 : pas de rush ni d'élite ; un paquet d'Essaim compte pour une apparition
    const base = waveAt(DUNGEON.waves, 1120).perSecond * 10;
    expect(runBetween(spawner, pool, 1120, 1130).length).toBeGreaterThan(base * 1.3);
  });

  it('ouverture calme : moins d’ennemis pendant les 30 premières secondes', () => {
    expect(waveAt(DUNGEON.waves, 0).perSecond).toBeLessThan(waveAt(DUNGEON.waves, 30).perSecond);
  });

  it('pas de tanks pendant les 4 premières minutes, puis ils arrivent', () => {
    const { pool, spawner } = setup();
    const early = runBetween(spawner, pool, 0, 239);
    expect(early.some((e) => e.type === ENEMY_TYPES.tank)).toBe(false);
    pool.releaseAll();
    const later = runBetween(spawner, pool, 240, 330);
    expect(later.some((e) => e.type === ENEMY_TYPES.tank)).toBe(true);
  });

  it('paliers de vitesse : normaux avant 6:00, puis de plus en plus rapides', () => {
    expect(waveAt(DUNGEON.waves, 300).speedMult).toBe(1);
    expect(waveAt(DUNGEON.waves, 360).speedMult).toBeGreaterThan(1);
    expect(waveAt(DUNGEON.waves, 480).speedMult).toBeGreaterThan(
      waveAt(DUNGEON.waves, 360).speedMult,
    );
    const { pool, spawner } = setup();
    // (En sautant à 8:00, le boss de 5:00 pas encore envoyé apparaît aussi : on l'écarte.)
    const late = runBetween(spawner, pool, 480, 482).filter((e) => e.type !== ENEMY_TYPES.boss);
    expect(late.length).toBeGreaterThan(0);
    expect(late.every((e) => e.speedMult === waveAt(DUNGEON.waves, 480).speedMult)).toBe(true);
  });

  it('rush de 2:00 : des rapides en plus de la vague normale, puis plus rien après 2:30', () => {
    const rush = DUNGEON.bonusWaves[0];
    if (!rush) throw new Error();
    const { pool, spawner } = setup(2000);
    const during = runBetween(spawner, pool, rush.start, rush.start + 10);
    const fast = during.filter((e) => e.type === rush.type).length;
    // 10 s : ≈ 80 du rush + une partie des 25 de la vague normale
    expect(fast).toBeGreaterThanOrEqual(rush.perSecond * 10);
    expect(during.length).toBeGreaterThanOrEqual(
      (rush.perSecond + waveAt(DUNGEON.waves, rush.start).perSecond) * 10 - 2,
    );

    const after = runBetween(spawner, pool, rush.end, rush.end + 10);
    // + 1 : apparition en attente au changement de tranche ; +2 % d'ennemis par minute
    expect(after.length).toBeLessThanOrEqual(
      waveAt(DUNGEON.waves, rush.end).perSecond * 10 * spawnGrowth(rush.end + 10) + 1,
    );
  });

  it('les rushs prennent les PV de la vague en cours', () => {
    const rush = DUNGEON.bonusWaves[1];
    if (!rush) throw new Error();
    const { pool, spawner } = setup(2000);
    const spawned = runBetween(spawner, pool, rush.start, rush.start + 5);
    const rushers = spawned.filter((e) => e.type === rush.type);
    expect(rushers.length).toBeGreaterThan(0);
    expect(rushers.every((e) => e.xpMult === waveAt(DUNGEON.waves, rush.start).hpMult)).toBe(true);
  });

  it('chaque boss a ses propres multiplicateurs, pas ceux de la vague', () => {
    const { pool, spawner } = setup();
    spawner.update(1 / 60, DUNGEON.bosses[0]?.time ?? 0, 0, 0);
    spawner.update(1 / 60, DUNGEON.bosses[1]?.time ?? 0, 0, 0);
    const bosses = activeEnemies(pool).filter((e) => e.type === ENEMY_TYPES.boss);
    expect(bosses.map((b) => b.maxHp)).toEqual([3000, 9000]);
    expect(bosses.map((b) => b.speedMult)).toEqual([1, 2]);
    // Boss de 9:00 : annonce de charge plus courte, charge calculée sur une vitesse à part.
    expect(bosses.map((b) => b.chargeWindup)).toEqual([0, 0.5]);
    expect(bosses.map((b) => b.dashSpeedMult)).toEqual([0, 1.2]);
    // Boss de 9:00 : armure 60 / 60 ; celui de 5:00 garde celle du type (30 / 30).
    expect(bosses.map((b) => b.resistances)).toEqual([
      { physical: 30, magical: 30 },
      { physical: 60, magical: 60 },
    ]);
  });

  it('la fin de partie envoie surtout des petits, de plus en plus vite', () => {
    // Le rythme ne baisse jamais, sauf aux 2 respirations voulues : 10:00 (après le rush de
    // 8:00 – 10:00) et 12:30 (pendant la Bête de feu)
    const breathers = new Set([600, 750]);
    for (let i = 1; i < DUNGEON.waves.length; i++) {
      const w = DUNGEON.waves[i];
      if (!w || breathers.has(w.start)) continue;
      expect(w.perSecond).toBeGreaterThanOrEqual(DUNGEON.waves[i - 1]?.perSecond ?? 0);
    }
    // Les PV, eux, montent toujours
    for (let i = 1; i < DUNGEON.waves.length; i++) {
      expect(DUNGEON.waves[i]?.hpMult).toBeGreaterThanOrEqual(DUNGEON.waves[i - 1]?.hpMult ?? 0);
    }
    const last = DUNGEON.waves[DUNGEON.waves.length - 1];
    const tankShare =
      (last?.weights.find(([t]) => t === ENEMY_TYPES.tank)?.[1] ?? 0) /
      (last?.weights.reduce((s, [, w]) => s + w, 0) ?? 1);
    expect(tankShare).toBeLessThanOrEqual(0.1);
  });

  it('les PV suivent le multiplicateur de la vague', () => {
    const { pool, spawner } = setup();
    const late = runBetween(spawner, pool, 480, 490);
    const basic = late.find((e) => e.type === ENEMY_TYPES.basic);
    expect(basic?.maxHp).toBe(ENEMY_TYPES.basic.hp * waveAt(DUNGEON.waves, 480).hpMult);
    expect(basic?.hp).toBe(basic?.maxHp);
  });

  it('F4 (debug) tire selon la vague en cours', () => {
    const { pool, spawner } = setup();
    spawner.spawnBatch(200, 0, 0, 0);
    expect(activeEnemies(pool).some((e) => e.type === ENEMY_TYPES.tank)).toBe(false);
  });
});

describe('SpawnSystem — boss', () => {
  it('un boss apparaît à chaque instant prévu, une seule fois', () => {
    const { pool, spawner } = setup();
    const bosses = () => activeEnemies(pool).filter((e) => e.type === ENEMY_TYPES.boss);
    runBetween(spawner, pool, 0, (BOSS_TIMES[0] ?? 0) - 1);
    expect(bosses()).toHaveLength(0);
    pool.releaseAll(); // on vide pour ne pas saturer la réserve
    runBetween(spawner, pool, (BOSS_TIMES[0] ?? 0) - 1, (BOSS_TIMES[0] ?? 0) + 30);
    expect(bosses()).toHaveLength(1);
    expect(bosses()[0]?.hp).toBe(ENEMY_TYPES.boss.hp * (DUNGEON.bosses[0]?.hpMult ?? 1));
    pool.releaseAll();
    runBetween(spawner, pool, (BOSS_TIMES[1] ?? 0) - 1, (BOSS_TIMES[1] ?? 0) + 1);
    expect(bosses()).toHaveLength(1);
  });

  it('le boss apparaît même si la limite d’ennemis est atteinte', () => {
    const { pool, spawner } = setup();
    spawner.spawnBatch(600, 0, 0, 0);
    spawner.update(1 / 60, BOSS_TIMES[0] ?? 0, 0, 0);
    expect(activeEnemies(pool).some((e) => e.type === ENEMY_TYPES.boss)).toBe(true);
  });
});

describe('SpawnSystem — placement', () => {
  it('fait apparaître les ennemis sur le cercle hors écran', () => {
    const { pool, spawner } = setup();
    spawner.spawnBatch(20, 0, 100, -50);
    for (const e of activeEnemies(pool)) {
      expect(Math.hypot(e.x - 100, e.y + 50)).toBeCloseTo(SPAWN_RADIUS);
    }
  });

  it('respecte la capacité du pool', () => {
    const { pool, spawner } = setup(10);
    spawner.spawnBatch(100, 0, 0, 0);
    expect(pool.activeCount).toBe(10);
  });

  it('replace les ennemis trop lointains tout autour du joueur, hors écran', () => {
    const { pool, spawner } = setup();
    spawner.spawnBatch(40, 0, 0, 0);
    const enemies = activeEnemies(pool);
    // Toute la horde est restée loin derrière, à gauche (le joueur a fui vers la droite).
    for (const e of enemies) e.teleport(-5000, 0);
    spawner.update(0, 0, 0, 0);
    let ahead = 0;
    let behind = 0;
    for (const e of enemies) {
      expect(Math.hypot(e.x, e.y)).toBeCloseTo(SPAWN_RADIUS); // sur le cercle, hors écran
      if (e.x > 0) ahead++;
      else behind++;
    }
    // Redistribués de tous les côtés, pas tous en face.
    expect(ahead).toBeGreaterThan(5);
    expect(behind).toBeGreaterThan(5);
  });

  it('un boss ou un élite trop lointain revient pile en face (menace jamais perdue de vue)', () => {
    const { pool, spawner } = setup();
    for (const type of [ENEMY_TYPES.boss, ENEMY_TYPES.basicElite]) {
      const e = pool.acquire();
      if (!e) throw new Error();
      e.spawn(type, -5000, 0);
      spawner.update(0, 0, 0, 0);
      expect(e.x).toBeCloseTo(SPAWN_RADIUS);
      expect(e.y).toBeCloseTo(0);
    }
  });

  it('ne replace pas un ennemi juste hors écran', () => {
    const { pool, spawner } = setup();
    const e = pool.acquire();
    if (!e) throw new Error();
    e.spawn(ENEMY_TYPES.basic, -SPAWN_RADIUS * 1.2, 0);
    spawner.update(0, 0, 0, 0);
    expect(e.x).toBeCloseTo(-SPAWN_RADIUS * 1.2);
  });

  it('la même seed donne les mêmes spawns', () => {
    const a = setup();
    const b = setup();
    a.spawner.spawnBatch(10, 0, 0, 0);
    b.spawner.spawnBatch(10, 0, 0, 0);
    const pos = (p: Pool<Enemy>) => activeEnemies(p).map((e) => [e.x, e.y, e.type.id]);
    expect(pos(a.pool)).toEqual(pos(b.pool));
  });
});

describe('mode sans fin', () => {
  const last = DUNGEON.waves[DUNGEON.waves.length - 1]!;
  const out = (): MutableWave => ({
    perSecond: 0,
    weights: [],
    hpMult: 0,
    slowResist: 0,
    speedMult: 0,
    damageMult: 1,
    knockbackResist: 0,
  });

  it('au début du sans fin : la dernière vague telle quelle', () => {
    const w = endlessWave(last, 0, out());
    expect(w.perSecond).toBe(last.perSecond);
    expect(w.hpMult).toBe(last.hpMult);
    expect(w.speedMult).toBe(last.speedMult);
    expect(w.weights).toBe(last.weights);
  });

  it('toutes les 2 min : PV, dégâts et apparitions +50 %, cumulés', () => {
    const slow = { ...last, speedMult: 1 };
    for (const [minutes, growth] of [
      [2, 1.5],
      [4, 2.25],
    ] as const) {
      const w = endlessWave(slow, minutes, out());
      expect(w.hpMult).toBeCloseTo(slow.hpMult * growth);
      expect(w.damageMult).toBeCloseTo(growth);
      expect(w.perSecond).toBeCloseTo(slow.perSecond * growth);
    }
    const w = endlessWave(slow, 2, out());
    expect(w.knockbackResist).toBeCloseTo(0.16);
    expect(w.slowResist).toBeCloseTo(0.2); // +10 % par minute
  });

  it('vitesse : ×1,5 à 2 min, puis de moins en moins vite, sans jamais s’arrêter', () => {
    const at = (m: number) => endlessWave(last, m, out()).speedMult / last.speedMult;
    expect(at(2)).toBeCloseTo(1.5, 1);
    expect(at(14)).toBeGreaterThan(2.5);
    expect(at(14)).toBeLessThan(3.2);
    expect(at(4) - at(2)).toBeLessThan(at(2) - at(0));
    expect(at(40)).toBeGreaterThan(at(30));
  });

  it('la montée est continue : quelques % après 10 s', () => {
    expect(endlessWave(last, 10 / 60, out()).damageMult).toBeCloseTo(1.034, 2);
  });

  it('résistances au recul et au ralentissement plafonnées à 80 %', () => {
    const w = endlessWave(last, 20, out());
    expect(w.perSecond).toBe(ENDLESS.maxPerSecond);
    expect(w.knockbackResist).toBe(0.8);
    expect(w.slowResist).toBe(0.8); // plafond, comme le recul
  });

  it('un boss toutes les 3 min, 50 % plus résistant à chaque fois', () => {
    const lastBoss = DUNGEON.bosses[DUNGEON.bosses.length - 1];
    if (!lastBoss) throw new Error();
    expect(endlessBossHpMult(lastBoss, 1)).toBeCloseTo(lastBoss.hpMult * 1.5);
    expect(endlessBossHpMult(DUNGEON.bosses[DUNGEON.bosses.length - 1], 2)).toBeCloseTo(
      endlessBossHpMult(DUNGEON.bosses[DUNGEON.bosses.length - 1], 1) * 1.5,
    );

    const { pool, spawner } = setup(2000);
    // On saute après les boss normaux (un par update), puis on lance le sans fin à 20:00.
    // Les boss du sans fin reprennent le dernier du niveau (l'Œil).
    const end = DUNGEON.duration;
    for (let i = 0; i < DUNGEON.bosses.length; i++) spawner.update(1 / 60, end, 0, 0);
    spawner.startEndless(end);
    const isLast = (e: Enemy) => e.type === lastBoss.type;
    const bossesBefore = activeEnemies(pool).filter(isLast).length;
    spawner.update(1 / 60, end + ENDLESS.bossInterval - 1, 0, 0);
    expect(activeEnemies(pool).filter(isLast).length).toBe(bossesBefore);
    spawner.update(1 / 60, end + ENDLESS.bossInterval, 0, 0);
    const bosses = activeEnemies(pool).filter(isLast);
    expect(bosses.length).toBe(bossesBefore + 1);
    expect(bosses.some((b) => b.maxHp === lastBoss.type.hp * endlessBossHpMult(lastBoss, 1))).toBe(
      true,
    );
  });
});

describe('Rush d’Essaims (11:30 – 12:00)', () => {
  it('chaque apparition du rush est un paquet de 12 à 15', () => {
    const pool = new Pool(3000, (i) => new Enemy(i));
    const spawner = new SpawnSystem(pool, new Rng(5));
    spawner.jumpTo(690);
    spawner.update(1 / 60, 690, 0, 0);
    // 6 s du rush = 1 paquet (la vague normale ne tire presque jamais d’Essaim à 11:30)
    for (let t = 690; t < 696.1; t += 1 / 60) spawner.update(1 / 60, t, 0, 0);
    const swarm = pool.items.filter((e) => e.active && e.type === ENEMY_TYPES.swarm).length;
    expect(swarm).toBeGreaterThanOrEqual(12);
    expect(swarm).toBeLessThanOrEqual(15 * 2);
  });
});
