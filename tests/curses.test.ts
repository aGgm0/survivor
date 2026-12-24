import { describe, expect, it } from 'vitest';
import { makeHeadlessDeps } from '../sim/headlessDeps';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import {
  CURSES,
  NO_CURSE,
  curseEffects,
  curseLines,
  curseSummary,
  unlockedCurse,
} from '../src/data/curses';
import { ENEMY_TYPES } from '../src/data/enemies';
import { newlyUnlocked } from '../src/data/feats';
import { emptyProfile, recordRun } from '../src/data/profile';
import { Enemy } from '../src/entities/Enemy';
import { parseProfile, serializeProfile } from '../src/save/profileSave';
import { GameScene } from '../src/scenes/GameScene';
import { SpawnSystem } from '../src/systems/SpawnSystem';
import type { RunReport } from '../src/types/RunReport';

const win = (curse: number, victory = true): RunReport => ({
  character: 'arcanist',
  curse,
  victory,
  endless: false,
  time: 1200,
  kills: 0,
  enemyKills: {},
  gold: 0,
  level: 1,
  maxedAt: null,
  weapons: [],
  passives: [],
});

describe('malédictions — données', () => {
  it('détail en pause : un malus par cran, puis l’or en bonus', () => {
    expect(curseLines(0)).toEqual([]);
    expect(curseLines(2)).toEqual([
      { text: 'PV des ennemis +20 %', good: false },
      { text: 'dégâts reçus +25 %', good: false },
      { text: 'nombre d’ennemis +10 %', good: false },
      { text: 'or +30 %', good: true },
    ]);
  });

  it('chaque cran garde les effets du précédent, et donne plus d’or', () => {
    const keys = ['hpMult', 'bossHpMult', 'damageMult', 'speedMult', 'spawnMult'] as const;
    let before = NO_CURSE;
    for (const { effects } of CURSES) {
      for (const k of keys) expect(effects[k]).toBeGreaterThanOrEqual(before[k]);
      expect(effects.goldPct).toBeGreaterThan(before.goldPct);
      before = effects;
    }
    expect(curseEffects(0)).toBe(NO_CURSE);
    expect(curseSummary(2)).toBe(
      'PV des ennemis +20 % · dégâts reçus +25 % · nombre d’ennemis +10 % · or +30 %',
    );
    expect(CURSES.map((c) => c.effects.spawnMult)).toEqual([1.05, 1.1, 1.15, 1.2]);
  });

  it('un cran après l’autre ; une victoire d’avant ouvre le I ; une défaite n’ouvre rien', () => {
    const profile = emptyProfile();
    expect(unlockedCurse(profile)).toBe(0);
    recordRun(profile, win(0));
    expect(unlockedCurse(profile)).toBe(1);
    recordRun(profile, win(1, false));
    expect(unlockedCurse(profile)).toBe(1);
    expect(newlyUnlocked(profile, win(1)).map((u) => u.name)).toContain('Malédiction II');
    recordRun(profile, win(1));
    expect(unlockedCurse(profile)).toBe(2);
    // Regagner un cran plus bas ne fait pas reculer
    recordRun(profile, win(0));
    expect(unlockedCurse(profile)).toBe(2);
    profile.bestCurse = 4;
    expect(unlockedCurse(profile)).toBe(4);
  });

  it('sauvegarde : relue, bornée, et 0 dans une sauvegarde d’avant', () => {
    const saved = serializeProfile({ ...emptyProfile(), bestCurse: 3 });
    expect(parseProfile(saved).bestCurse).toBe(3);
    expect(parseProfile({ ...saved, bestCurse: 99 }).bestCurse).toBe(4);
    expect(parseProfile({ ...saved, bestCurse: undefined }).bestCurse).toBe(0);
  });
});

describe('malédictions — ennemis', () => {
  const spawned = (type: keyof typeof ENEMY_TYPES, level: number) => {
    const e = new Enemy(0);
    e.curse = curseEffects(level);
    e.spawn(ENEMY_TYPES[type], 0, 0, 2, 1.5);
    return e;
  };

  it('ordinaires : PV et vitesse, mais pas plus d’XP ; vitesse de vague gardée à part', () => {
    const plain = spawned('basic', 0);
    const cursed = spawned('basic', 3);
    expect(cursed.maxHp).toBeCloseTo(plain.maxHp * 1.2);
    expect(cursed.speedMult).toBeCloseTo(plain.speedMult * 1.1);
    expect(cursed.xpMult).toBe(plain.xpMult);
    expect(cursed.waveSpeedMult).toBe(1.5);
  });

  it('boss : seulement leurs PV, au cran IV ; coffres : rien', () => {
    const plain = spawned('eyeBoss', 0);
    expect(spawned('eyeBoss', 3).maxHp).toBe(plain.maxHp);
    const cursed = spawned('eyeBoss', 4);
    expect(cursed.maxHp).toBeCloseTo(plain.maxHp * 1.5);
    expect(cursed.speedMult).toBe(plain.speedMult);
    expect(spawned('crate', 4).maxHp).toBe(spawned('crate', 0).maxHp);
    // Le Champion du duel est un boss lui aussi
    expect(spawned('champion', 4).maxHp).toBeCloseTo(spawned('champion', 0).maxHp * 1.5);
  });
});

describe('malédictions — en partie', () => {
  it('+20 % d’apparitions au cran IV', () => {
    const count = (level: number) => {
      const pool = new Pool(600, (i) => new Enemy(i));
      const spawner = new SpawnSystem(pool, new Rng(1));
      spawner.spawnMult = curseEffects(level).spawnMult;
      for (let i = 0; i < 100 * 60; i++) spawner.update(1 / 60, 40, 0, 0);
      return pool.items.filter((e) => e.active && !e.type.prop).length;
    };
    expect(count(4) / count(0)).toBeCloseTo(1.2, 1);
  });

  const scene = (curse: number) => new GameScene(makeHeadlessDeps().deps, 1, { curse });

  it('dégâts reçus et or ; tous les ennemis de la partie sont maudits', () => {
    const normal = scene(0);
    const cursed = scene(4);
    normal.player.takeHit(20, 'physical');
    cursed.player.takeHit(20, 'physical');
    expect(normal.player.maxHp - normal.player.hp).toBe(20);
    expect(cursed.player.maxHp - cursed.player.hp).toBe(25);
    normal.gold = cursed.gold = 100;
    expect(normal.goldEarned).toBe(100);
    expect(cursed.goldEarned).toBe(175);
    expect(cursed.enemies.items.every((e) => e.curse === curseEffects(4))).toBe(true);
  });
});
