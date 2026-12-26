import { describe, expect, it } from 'vitest';
import { makeHeadlessDeps } from '../sim/headlessDeps';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { CURSES, NO_CURSE, curseEffects, curseLines, curseSummary } from '../src/data/curses';
import { ENEMY_TYPES } from '../src/data/enemies';
import {
  isCurseRunUnlocked,
  nextCurse,
  refundCurseRun,
  stakeCurseRun,
  winCurseRun,
} from '../src/data/curseRun';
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
      { text: 'sans les bonus de la Boutique', good: false },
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
      'PV des ennemis +20 % · dégâts reçus +25 % · nombre d’ennemis +10 % · sans les bonus de la Boutique · or +30 %',
    );
    expect(CURSES.map((c) => c.effects.spawnMult)).toEqual([1.05, 1.1, 1.15, 1.2]);
  });

  it('run : une victoire ouvre le cran suivant, une défaite ou un onglet fermé ramène au I', () => {
    const p = emptyProfile();
    expect(isCurseRunUnlocked(p)).toBe(false);
    recordRun(p, win(0));
    expect(isCurseRunUnlocked(p)).toBe(true);
    for (const level of [1, 2, 3]) {
      expect(stakeCurseRun(p)).toBe(level);
      expect(parseProfile(serializeProfile(p)).curseRun).toBe(0); // fermé ici : perdu
      winCurseRun(p, level);
      expect(nextCurse(p)).toBe(level + 1);
    }
    refundCurseRun(p, stakeCurseRun(p)); // partie de test : rien ne bouge
    expect(nextCurse(p)).toBe(4);
    winCurseRun(p, stakeCurseRun(p));
    expect(p).toMatchObject({ curseRun: 0, curseRunsWon: 1 });
    winCurseRun(p, stakeCurseRun(p));
    stakeCurseRun(p); // mort au cran II
    expect(nextCurse(p)).toBe(1);
  });

  it('annonces : la run après la 1re victoire, puis chaque cran ouvert', () => {
    const p = emptyProfile();
    const names = (r: RunReport) => newlyUnlocked(p, r).map((u) => u.name);
    expect(names(win(0))).toContain('Run de malédiction');
    recordRun(p, win(0));
    expect(names(win(1))).toContain('Cran II');
    expect(names(win(4))).toContain('Run gagnée');
    expect(names(win(1, false))).toEqual([]);
    expect(names({ ...win(1), endless: true })).not.toContain('Cran II');
  });

  it('sauvegarde : relue, bornée, et 0 dans une sauvegarde d’avant', () => {
    const saved = serializeProfile({ ...emptyProfile(), bestCurse: 3 });
    expect(parseProfile(saved).bestCurse).toBe(3);
    expect(parseProfile({ ...saved, bestCurse: 99 }).bestCurse).toBe(4);
    expect(parseProfile({ ...saved, bestCurse: undefined }).bestCurse).toBe(0);
    expect(parseProfile({ ...saved, curseRun: 9 }).curseRun).toBe(3);
    expect(parseProfile({ ...saved, curseRun: undefined }).curseRun).toBe(0);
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

  it('run : pas de bonus de la Boutique ; quitter demande confirmation au-delà du cran I', () => {
    const start = (curse: number) => {
      const h = makeHeadlessDeps();
      let left = 0;
      const s = new GameScene({ ...h.deps, onMenu: () => left++ }, 1, {
        curse,
        shopRanks: { startVitality: 5, vitality: 5 },
      });
      s.enter();
      const quit = () => {
        h.ui.pauseClick = 'menu';
        s.update(1 / 60);
        return left;
      };
      s['setPaused'](true);
      return { s, quit };
    };
    expect(start(2).s.player.maxHp).toBe(start(1).s.player.maxHp);
    expect(start(1).quit()).toBe(1); // rien à perdre
    const second = start(2);
    expect(second.quit()).toBe(0);
    expect(second.quit()).toBe(1);
  });

  it('victoire signalée tout de suite, une seule fois', () => {
    const h = makeHeadlessDeps();
    const wins: boolean[] = [];
    const s = new GameScene({ ...h.deps, onWon: (test) => wins.push(test) }, 1, { curse: 1 });
    s.enter();
    s['flow'].secureVictory();
    s['flow'].end(true);
    expect(wins).toEqual([false]);
  });
});
