import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;
const HAMMER = WEAPONS.seismicHammer;

/** Marteau ; `mutation` 0 = Séisme, 1 = Faille, -1 = aucune */
function hammer(mutation = -1, superMutation = false, mods = {}): Weapon {
  const w = new Weapon(HAMMER);
  if (mutation >= 0) {
    w.level = 6;
    w.setMutation(HAMMER.mutations[mutation] ?? null);
    if (superMutation) w.setSuperMutation(w.mutation?.superMutation ?? null);
  }
  w.recompute({ ...NO_MODS, ...mods });
  return w;
}

type Placed = readonly [number, number, keyof typeof ENEMY_TYPES];

/** Un seul coup de marteau depuis (0, 0) ; les ennemis restent en place si `hold` */
function strike(w: Weapon, placed: readonly Placed[], seconds: number, hold = true) {
  const pool = new Pool(32, (i) => new Enemy(i));
  const list = placed.map(([x, y, type]) => {
    const e = pool.acquire();
    if (!e) throw new Error('réserve pleine');
    e.spawn(ENEMY_TYPES[type], x, y);
    e.hp = e.maxHp = 100_000;
    return e;
  });
  const collisions = new CollisionSystem(32);
  const hits = list.map((): number[] => []);
  let fired = 0;
  let closed = 0;
  const system = new WeaponSystem(
    32,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (e, damage) => hits[list.indexOf(e)]?.push(damage),
      onKill: () => {},
      onFire: () => fired++,
      onChasmClose: () => closed++,
    },
    new Rng(1),
  );
  const wasFrozen = list.map(() => false);
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    if (hold)
      list.forEach((e, k) => {
        e.x = placed[k]?.[0] ?? 0;
        e.y = placed[k]?.[1] ?? 0;
      });
    collisions.rebuild(pool);
    const now = i * DT;
    system.update(DT, [w], 0, 0, now, 1, 0);
    if (fired > 0) w.cooldownTimer = 1000;
    list.forEach((e, k) => {
      if (e.isFrozen(now)) wasFrozen[k] = true;
    });
  }
  return { list, hits, fired, closed, wasFrozen };
}

describe('Marteau sismique', () => {
  it('attend, prêt, sans ennemi à portée', () => {
    expect(strike(hammer(), [[600, 0, 'basic']], 1).fired).toBe(0);
  });

  it('touche une fois chaque ennemi sur la ligne, et eux seuls', () => {
    const { hits } = strike(
      hammer(),
      [
        [60, 0, 'basic'],
        [280, 30, 'basic'],
        [150, 100, 'basic'], // trop sur le côté
        [-80, 0, 'basic'], // derrière
        [340, 0, 'basic'], // trop loin
      ],
      1,
    );
    expect(hits.map((h) => h.length)).toEqual([1, 1, 0, 0, 0]);
  });

  it('l’onde avance : le plus loin est touché plus tard', () => {
    const placed: Placed[] = [
      [60, 0, 'basic'],
      [280, 0, 'basic'],
    ];
    expect(strike(hammer(), placed, 0.3).hits.map((h) => h.length)).toEqual([1, 0]);
  });

  it('niveau 5 : 42 de base, 1,7 s, 360 × 110 px, une onde', () => {
    const w = new Weapon(HAMMER);
    w.recompute(NO_MODS);
    const first = w.damage;
    w.level = 5;
    w.recompute(NO_MODS);
    expect(w.damage / first).toBeCloseTo(42 / 28);
    expect(w.cooldown).toBeCloseTo(1.7);
    expect(w.range).toBe(360);
    expect(w.radius * 2).toBe(110);
    expect(w.count).toBe(1);
  });
});

describe('Duplicateur sur le Marteau', () => {
  it('une onde de plus par niveau, la moitié pour les mutations', () => {
    const counts = (mutation: number) =>
      [0, 1, 2, 3, 4].map((extraCount) => hammer(mutation, false, { extraCount }).count);
    expect(counts(-1)).toEqual([1, 2, 3, 4, 5]);
    expect(counts(0)).toEqual([1, 2, 2, 3, 3]);
    expect(counts(1)).toEqual([1, 2, 2, 3, 3]);
  });

  it('les ondes partent tout autour, et ne touchent qu’une fois un ennemi au corps à corps', () => {
    const placed: Placed[] = [
      [20, 0, 'basic'], // là où les 4 ondes se chevauchent
      [-200, 0, 'basic'],
      [0, 200, 'basic'],
      [0, -200, 'basic'],
      [150, 150, 'basic'], // entre deux ondes
    ];
    const { hits } = strike(hammer(-1, false, { extraCount: 3 }), placed, 1);
    expect(hits.map((h) => h.length)).toEqual([1, 1, 1, 1, 0]);
  });

  it('Séisme : 2 cercles de plus, à la moitié des dégâts', () => {
    const w = hammer(0, false, { extraCount: 4 });
    const { hits } = strike(w, [[150, 0, 'basic']], 1.5);
    const full = hits[0]?.[0] ?? 0;
    expect(hits[0]).toEqual([full, Math.ceil(w.damage / 2), Math.ceil(w.damage / 2)]);
  });

  it('Cataclysme : ses 3 cercles, plus les 2 du Duplicateur', () => {
    const { hits } = strike(hammer(0, true, { extraCount: 4 }), [[150, 0, 'basic']], 2);
    expect(hits[0]).toHaveLength(5);
  });

  it('Gouffre : 3 crevasses se referment, une seule fermeture par ennemi', () => {
    const w = hammer(1, true, { extraCount: 4 });
    const { hits, closed } = strike(w, [[20, 0, 'basicElite']], 4);
    expect(closed).toBe(3);
    const close = Math.ceil(w.damage * 3);
    expect(hits[0]?.filter((d) => d >= close * 0.6)).toHaveLength(1);
  });
});

describe('Séisme et Cataclysme', () => {
  const around: Placed[] = [
    [150, 0, 'basic'],
    [-150, 0, 'basic'],
    [0, 150, 'basicElite'],
    [300, 0, 'basic'],
    [0, -420, 'basic'],
  ];

  it('touche tout autour et étourdit, sauf les élites', () => {
    const { hits, wasFrozen } = strike(hammer(0), around, 1.5);
    expect(hits.map((h) => h.length)).toEqual([1, 1, 1, 0, 0]);
    expect(wasFrozen).toEqual([true, true, false, false, false]);
  });

  it('Cataclysme : 3 cercles, de plus en plus loin', () => {
    const { hits, fired } = strike(hammer(0, true), around, 1.5);
    expect(hits.map((h) => h.length)).toEqual([3, 3, 3, 2, 1]);
    expect(fired).toBe(3); // un grondement par cercle
  });

  it('n’étourdit pas en continu : une fois par 1,5 s au plus', () => {
    const { list } = strike(hammer(0, true), around, 1.5);
    expect(list[0]?.isFrozen(1.4)).toBe(false);
  });
});

describe('Faille et Gouffre', () => {
  it('la crevasse blesse ×0,2 et ralentit, pas les élites', () => {
    const w = hammer(1);
    const { hits, list } = strike(
      w,
      [
        [200, 0, 'basic'],
        [260, 0, 'basicElite'],
      ],
      1.5,
    );
    const [wave = 0, ...ticks] = hits[0] ?? [];
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect((ticks[0] ?? 0) / wave).toBeCloseTo(0.2, 1);
    expect(list[0]?.slowAmount).toBeCloseTo(0.4);
    expect(list[1]?.slowAmount).toBe(0);
  });

  it('Gouffre : aspire les ordinaires vers la fente, pas les élites', () => {
    const { list } = strike(
      hammer(1, true),
      [
        [100, 0, 'basic'], // la cible : l'onde part vers +x
        [250, 130, 'basic'],
        [350, 130, 'basicElite'],
      ],
      1.5,
      false,
    );
    expect(list[1]?.vy).toBeLessThan(0);
    expect(list[2]?.vy).toBe(0);
  });

  it('Gouffre : se referme une fois, ×3 dégâts à ceux dedans', () => {
    const w = hammer(1, true);
    const { hits, closed } = strike(w, [[200, 0, 'basic']], 4);
    const list = hits[0] ?? [];
    expect(closed).toBe(1);
    expect((list.at(-1) ?? 0) / (list[0] ?? 1)).toBeCloseTo(3, 1);
  });
});
