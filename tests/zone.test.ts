import { describe, expect, it } from 'vitest';
import { fakeCanvasContext } from '../sim/fakeCanvas';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Pool } from '../src/core/Pool';
import { ENEMY_TYPES as REAL_TYPES, type EnemyType } from '../src/data/enemies';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { slowFactor } from '../src/systems/status';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { behaviorOf } from '../src/weapons/registry';
import type { WeaponRenderContext } from '../src/weapons/WeaponBehavior';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;

/** Ennemis immobiles aux positions données ; le joueur pose ses zones en (0, 0) puis s'en va. */
function setup(positions: [number, number][], type: EnemyType = ENEMY_TYPES.basic) {
  const enemies = new Pool(20, (i) => new Enemy(i));
  for (const [x, y] of positions) {
    const e = enemies.acquire();
    e?.spawn(type, x, y);
    if (e) e.hp = 10_000;
  }
  const list = enemies.items.filter((e) => e.active);
  const collisions = new CollisionSystem(20);
  const hits = new Map<Enemy, number>();
  let explosions = 0;
  const system = new WeaponSystem(20, collisions, new Pool(1, () => new Projectile()), {
    onHit: (e) => hits.set(e, (hits.get(e) ?? 0) + 1),
    onKill: () => {},
    onEffect: (name) => {
      if (name === 'blast') explosions++;
    },
  });
  const run = (w: Weapon, from: number, seconds: number, playerX = 0) => {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      list.forEach((e, i) => {
        const [x, y] = positions[i] ?? [0, 0];
        e.x = x; // on les garde en place (le recul les pousserait)
        e.y = y;
      });
      collisions.rebuild(enemies);
      system.update(DT, [w], playerX, 0, from + t);
    }
  };
  return { list, hits, run, explosions: () => explosions };
}

function caltrops(mutation?: 0 | 1): Weapon {
  const w = new Weapon(WEAPONS.caltrops);
  if (mutation !== undefined) w.mutation = WEAPONS.caltrops.mutations[mutation];
  w.recompute(NO_MODS);
  return w;
}

describe('Chausse-trapes', () => {
  it('blesse dès l’entrée puis toutes les 0,5 s, seulement dans la zone, pendant 4 s', () => {
    const { list, hits, run } = setup([
      [20, 0], // dans la zone (rayon 40)
      [200, 0], // loin
    ]);
    const w = caltrops();
    run(w, 0, 1.1); // la zone est posée tout de suite (t = 0) ; le joueur reste là
    expect(hits.get(list[0]!)).toBe(3); // t = 0, ~0,5 et ~1 (à la frame près)
    expect(hits.get(list[1]!)).toBeUndefined();
  });

  it('la zone reste quand le joueur part, puis disparaît au bout de sa durée', () => {
    const { list, hits, run } = setup([[0, 0]]);
    const w = caltrops();
    run(w, 0, DT); // pose en (0, 0)
    hits.clear();
    run(w, DT, 1.5, 1000); // le joueur est loin : la zone, elle, blesse toujours
    expect(hits.get(list[0]!)).toBeGreaterThan(0);
    hits.clear();
    run(w, 5, 1, 1000); // après 4 s : plus rien (les nouvelles zones sont loin, sous le joueur)
    expect(hits.get(list[0]!)).toBeUndefined();
  });

  it('grand pic final : un seul coup fort, 0,83 s avant la fin, aux ennemis dans la zone', () => {
    const enemies = new Pool(4, (i) => new Enemy(i));
    const inside = enemies.acquire()!;
    inside.spawn(ENEMY_TYPES.basic, 20, 0);
    inside.hp = 10_000;
    const collisions = new CollisionSystem(4);
    const damages: [number, number][] = []; // [instant, dégâts]
    let now = 0;
    const system = new WeaponSystem(4, collisions, new Pool(1, () => new Projectile()), {
      onHit: (_e, damage) => damages.push([now, damage]),
      onKill: () => {},
    });
    const w = caltrops();
    // Pose une seule zone en (0, 0), puis le joueur part loin (ses autres zones aussi).
    for (now = 0; now < 4.2; now += DT) {
      inside.x = 20;
      inside.y = 0;
      collisions.rebuild(enemies);
      system.update(DT, [w], now < DT ? 0 : 1000, 0, now);
    }
    const spike = WEAPONS.caltrops.finalSpike;
    const big = damages.filter(([, d]) => d > w.damage * 2);
    expect(big).toHaveLength(1);
    expect(big[0]![1]).toBe(Math.ceil(w.damage * spike.damageMult));
    expect(big[0]![0]).toBeCloseTo(4 - spike.before, 1);
  });

  it('Mines : s’arment en 0,5 s, puis une seule explosion au contact, qui touche tout autour', () => {
    const { list, hits, run, explosions } = setup([
      [10, 0],
      [80, 0], // hors de la mine (40) et des flammes (60), mais dans l'explosion (90)
    ]);
    const w = caltrops(0);
    run(w, 0, 0.45);
    expect(explosions()).toBe(0); // pas encore armée
    run(w, 0.45, 0.2);
    expect(explosions()).toBe(1);
    expect(hits.get(list[0]!)).toBeGreaterThanOrEqual(1); // explosion, puis les flammes
    expect(hits.get(list[1]!)).toBe(1);
  });

  it('Mines : l’explosion laisse des flammes qui brûlent toutes les 0,5 s pendant 3 s', () => {
    const { list, hits, run } = setup([
      [0, 0], // déclenche la mine
      [50, 0], // dans les flammes (60 px)
      [150, 0], // hors de tout
    ]);
    const w = caltrops(0);
    run(w, 0, 0.6); // mine posée en (0, 0), armée à 0,5 s : explosion puis 1re brûlure
    expect(hits.get(list[1]!)).toBe(2);
    run(w, 0.6, 3.5, 1000); // le joueur s'éloigne : la mine suivante tombe loin
    // explosion + 6 brûlures (3 s de flammes, une toutes les 0,5 s), puis plus rien
    expect(hits.get(list[1]!)).toBe(7);
    expect(hits.get(list[2]!)).toBeUndefined();
  });

  it('Duplicateur : une zone de plus par pose et par niveau, la moitié pour le Champ de ronces (Mines : voir ogive.test)', () => {
    for (const [mutation, more] of [
      [undefined, 2],
      [1, 1],
    ] as const) {
      const w = new Weapon(WEAPONS.caltrops);
      if (mutation !== undefined) w.mutation = WEAPONS.caltrops.mutations[mutation];
      w.recompute(NO_MODS);
      const base = w.count;
      w.recompute({ ...NO_MODS, extraCount: 2 });
      expect(w.count).toBe(base + more);
    }
  });

  it('Champ de ronces : ralentit les ennemis, pas les élites', () => {
    const { list, run } = setup([[10, 0]]);
    run(caltrops(1), 0, 0.1);
    expect(slowFactor(list[0]!, 0.05)).toBeCloseTo(0.7);
    const elite = setup([[10, 0]], REAL_TYPES.basicElite);
    elite.run(caltrops(1), 0, 0.1);
    expect(slowFactor(elite.list[0]!, 0.05)).toBe(1);
  });
});

describe('Mines : les flammes ne sont pas effacées par les nouvelles mines', () => {
  it('avec beaucoup de mines (Duplicateur), une flamme brûle ses 3 s en entier', () => {
    // Un ennemi sur la 1re mine (posée en 0, 0) : elle explose et laisse des flammes ; le joueur
    // reste loin ensuite et pose sans arrêt des mines là où il n'y a personne.
    const { list, hits, run } = setup([[0, 0]]);
    const w = new Weapon(WEAPONS.caltrops);
    w.mutation = WEAPONS.caltrops.mutations[0];
    w.recompute({ ...NO_MODS, extraCount: 3, cooldownMult: 0.1 });
    run(w, 0, 0.6, 0); // 1re pose sous l'ennemi : explosion à 0,5 s
    const afterBlast = hits.get(list[0]!) ?? 0;
    run(w, 0.6, 2.8, 5000); // des dizaines de mines posées loin : toutes les places se remplissent
    // Flammes de 3 s, une brûlure / 0,5 s : ~5 brûlures de plus pendant ces 2,8 s
    expect((hits.get(list[0]!) ?? 0) - afterBlast).toBeGreaterThanOrEqual(5);
  });
});

describe('ordre de dessin des zones', () => {
  /** Zones qu'une couche dessine (chacune demande d'abord si elle est à l'écran). */
  const drawn = (w: Weapon, layer: 'renderFloor' | 'renderGround') => {
    let zones = 0;
    const rc: WeaponRenderContext = {
      alpha: 1,
      playerX: 0,
      playerY: 0,
      time: DT,
      fx: null,
      sprites: null,
      effects: null,
      projectiles: new Pool(1, () => new Projectile()),
      isOnScreen: () => {
        zones++;
        return true;
      },
    };
    behaviorOf(w.def)[layer]?.(fakeCanvasContext(), w, w.def, rc);
    return zones;
  };

  it('le Champ de ronces est dessiné avec le décor, les pointes et les Mines au-dessus', () => {
    const cases: [0 | 1 | undefined, number, number][] = [
      [undefined, 0, 1], // sans mutation
      [0, 0, 1], // Mines
      [1, 1, 0], // Champ de ronces
    ];
    for (const [mutation, floor, ground] of cases) {
      const w = caltrops(mutation);
      setup([]).run(w, 0, DT); // une pose
      expect(drawn(w, 'renderFloor')).toBe(floor);
      expect(drawn(w, 'renderGround')).toBe(ground);
    }
  });
});
