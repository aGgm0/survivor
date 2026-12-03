import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { MAX_TORNADOES, WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;
const HURRICANE = WEAPONS.sword.mutations[0]?.superMutation?.hurricane;

/** Tourbillon niv 6 ; avec ou sans sa super mutation (l'Ouragan d'acier) */
function whirlwind(hurricane: boolean, sizeMult = 1): Weapon {
  const w = new Weapon(WEAPONS.sword);
  w.level = 5;
  w.setMutation(WEAPONS.sword.mutations[0] ?? null);
  if (hurricane) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute({ ...NO_MODS, sizeMult });
  return w;
}

/** Tornades en vol (place prise) */
function alive(w: Weapon): number {
  let n = 0;
  for (let i = 0; i < MAX_TORNADOES; i++) if (w.tornadoes[i * 7 + 6] !== -Infinity) n++;
  return n;
}

/** Ennemis costauds aux positions données ; le joueur en (0, 0) regarde vers +x */
function setup(positions: readonly [number, number][]) {
  const pool = new Pool(32, (i) => new Enemy(i));
  const list: Enemy[] = [];
  for (const [x, y] of positions) {
    const e = pool.acquire();
    if (!e) continue;
    e.spawn(ENEMY_TYPES.basic, x, y);
    e.hp = 100_000;
    list.push(e);
  }
  const collisions = new CollisionSystem(32);
  const hits = new Map<Enemy, number>();
  let tornadoes = 0;
  let slashes = 0;
  let clock = 0;
  const system = new WeaponSystem(
    32,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (e) => hits.set(e, (hits.get(e) ?? 0) + 1),
      onKill: () => {},
      onTornado: () => tornadoes++,
      onSlash: () => slashes++,
    },
    new Rng(1),
  );
  /** `strikes` : coups laissés à l'arme (après, le délai est bloqué) */
  const run = (w: Weapon, seconds: number, strikes = 1, hold = true): void => {
    const until = slashes + strikes;
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      if (hold)
        list.forEach((e, k) => {
          const [x, y] = positions[k] ?? [0, 0];
          e.x = x;
          e.y = y;
        });
      collisions.rebuild(pool);
      system.update(DT, [w], 0, 0, clock, 1, 0);
      clock += DT;
      if (slashes >= until) w.cooldownTimer = 1000;
    }
  };
  return { list, hits, run, tornadoes: () => tornadoes };
}

describe('Ouragan d’acier (super mutation du Tourbillon)', () => {
  it('chaque coup lance une tornade, qui vit 3 s', () => {
    const { run, tornadoes } = setup([]);
    const w = whirlwind(true);
    expect(w.superDamageMult).toBe(1);
    run(w, 1);
    expect(tornadoes()).toBe(1);
    expect(alive(w)).toBe(1);
    run(w, 2.2, 0);
    expect(alive(w)).toBe(0);
  });

  it('avance dans la direction de marche et frappe ×0,5 toutes les 0,4 s', () => {
    // Un ennemi sur la route (à 250 px, hors du coup de 125 px), un autre derrière le joueur
    const { list, hits, run } = setup([
      [250, 0],
      [-250, 0],
    ]);
    const w = whirlwind(true);
    run(w, 3);
    const ahead = hits.get(list[0] as Enemy) ?? 0;
    // ~0,7 s dans la tornade (110 px de diamètre + l'ennemi, à 160 px/s) : 2 coups
    expect(ahead).toBeGreaterThanOrEqual(2);
    expect(ahead).toBeLessThanOrEqual(3);
    expect(hits.has(list[1] as Enemy)).toBe(false);
  });

  it('aspire vers son centre au lieu de repousser', () => {
    const { list, run } = setup([[300, 40]]);
    const w = whirlwind(true);
    run(w, 1.9, 1, false); // la tornade arrive vers 300 px à ~1,9 s : l'ennemi est libre de bouger
    const e = list[0] as Enemy;
    expect(e.vy).toBeLessThan(0); // tiré vers l'axe de la tornade (y = 0)
  });

  it('plusieurs tornades sur le même ennemi ne frappent pas plus vite', () => {
    const { list, hits, run } = setup([[150, 0]]);
    const w = whirlwind(true);
    run(w, 1.2, 1);
    const one = hits.get(list[0] as Enemy) ?? 0;
    const multi = setup([[150, 0]]);
    const w2 = whirlwind(true);
    w2.cooldown = 0.1; // une tornade toutes les 0,1 s
    multi.run(w2, 1.2, 6);
    const many = multi.hits.get(multi.list[0] as Enemy) ?? 0;
    // Les coups d'Épée en plus (6 au lieu de 1) comptent ; les tornades, elles, gardent leur rythme
    expect(many - 6).toBeLessThanOrEqual(one - 1 + 1);
  });

  it(`une tornade toutes les ${HURRICANE?.minGap} s au plus, ${MAX_TORNADOES} en vol au plus ; la Taille les grossit`, () => {
    const { run, tornadoes } = setup([]);
    const w = whirlwind(true);
    w.cooldown = 0.1; // Hâte démesurée : un coup toutes les 0,1 s
    run(w, 2.9, 40);
    // Départs à 0 ; 0,8 ; 1,6 ; 2,4 s : pas une tornade par coup
    expect(tornadoes()).toBe(4);
    expect(alive(w)).toBeLessThanOrEqual(MAX_TORNADOES);
    expect(whirlwind(true, 1.2).radius).toBeCloseTo((HURRICANE?.radius ?? 0) * 1.2);
  });

  it('sans la super mutation, pas de tornade', () => {
    const { run, tornadoes } = setup([]);
    run(whirlwind(false), 1);
    expect(tornadoes()).toBe(0);
  });
});
