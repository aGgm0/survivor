import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Pool } from '../src/core/Pool';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { ProjectileSystem } from '../src/systems/ProjectileSystem';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const POOL = 200;
const DT = 1 / 60;

/** Trait éclaté niv 6, avec ou sans sa super mutation (le Feu d'artifice) */
function bolt(fireworks: boolean): Weapon {
  const w = new Weapon(WEAPONS.arcaneBolt);
  w.level = 5;
  w.setMutation(WEAPONS.arcaneBolt.mutations[1] ?? null);
  if (fireworks) w.setSuperMutation(w.mutation?.superMutation ?? null);
  w.recompute(NO_MODS);
  return w;
}

interface Burst {
  radius: number;
  color: string;
}

/** Un trait tiré vers la droite sur un ennemi seul à 60 px ; renvoie ses explosions */
function shoot(w: Weapon): { bursts: Burst[]; fireworks: number; projectiles: Pool<Projectile> } {
  const enemies = new Pool(POOL, (i) => new Enemy(i));
  const e = enemies.acquire();
  e?.spawn(ENEMY_TYPES.basic, 60, 0);
  if (e) e.hp = 100_000;
  const collisions = new CollisionSystem(POOL);
  collisions.rebuild(enemies);
  const bursts: Burst[] = [];
  let fireworks = 0;
  const system = new ProjectileSystem(POOL, collisions, {
    onHit: () => {},
    onKill: () => {},
    onExplosion: (_x, _y, radius, color) => bursts.push({ radius, color }),
    onFireworks: () => fireworks++,
  });
  const projectiles = new Pool(64, () => new Projectile());
  projectiles.acquire()?.launch(w, WEAPONS.arcaneBolt.projectileLifetime, 0, 0, 1, 0);
  for (let t = 0; t < 2; t += DT) system.update(DT, projectiles);
  return { bursts, fireworks, projectiles };
}

describe("Feu d'artifice (super mutation du Trait éclaté)", () => {
  it('21 explosions par trait : 1 + 4 + 16, puis plus rien', () => {
    const { bursts, fireworks, projectiles } = shoot(bolt(true));
    expect(bursts).toHaveLength(21);
    expect(fireworks).toBe(1);
    expect(bursts.filter((b) => b.radius === 55)).toHaveLength(4);
    expect(bursts.filter((b) => b.radius === 40)).toHaveLength(16);
    expect(projectiles.items.some((p) => p.active)).toBe(false);
  });

  it('les étincelles éclatent même sans rien toucher, à leur couleur', () => {
    const { bursts } = shoot(bolt(true));
    const def = WEAPONS.arcaneBolt.mutations[1]?.superMutation.fireworks;
    expect(bursts.filter((b) => b.color === def?.generations[0]?.color)).toHaveLength(4);
    expect(bursts.filter((b) => b.color === def?.generations[1]?.color)).toHaveLength(16);
  });

  it('dégâts des étincelles : 60 % puis 40 % des dégâts de l’arme, sur tout ce qui est autour', () => {
    const w = bolt(true);
    const enemies = new Pool(POOL, (i) => new Enemy(i));
    const e = enemies.acquire();
    e?.spawn(ENEMY_TYPES.fast, 60, 0); // rapide : aucune résistance
    if (e) e.hp = 100_000;
    const collisions = new CollisionSystem(POOL);
    const hits: number[] = [];
    const system = new ProjectileSystem(POOL, collisions, {
      onHit: (_e, damage) => hits.push(damage),
      onKill: () => {},
    });
    const projectiles = new Pool(64, () => new Projectile());
    projectiles.acquire()?.launch(w, 1, 0, 0, 1, 0);
    for (let t = 0; t < 2; t += DT) {
      collisions.rebuild(enemies);
      system.update(DT, projectiles);
    }
    // Le coup direct, puis les étincelles qui éclatent près de lui (55 px et 40 px)
    expect(hits[0]).toBe(Math.ceil(w.damage));
    expect(hits).toContain(Math.ceil(w.damage * 0.6));
    expect(hits).toContain(Math.ceil(w.damage * 0.4));
  });

  it('sans la super mutation, le Trait éclaté explose une seule fois', () => {
    const { bursts, fireworks } = shoot(bolt(false));
    expect(bursts).toHaveLength(1);
    expect(fireworks).toBe(0);
  });
});

describe("Feu d'artifice : recul", () => {
  it('les étincelles ne poussent pas, le trait pousse 2 fois moins', () => {
    const def = WEAPONS.arcaneBolt.mutations[1]?.superMutation.fireworks;
    expect(def?.generations[0]?.knockbackMult).toBe(0);
    expect(def?.generations[1]?.knockbackMult).toBe(0);
    expect(def?.knockbackMult).toBe(0.5);
    // Un ennemi pris dans toute la gerbe (sans frein : élan cumulé) : 2 fois moins poussé que
    // par le seul Trait éclaté
    const plain = pushOf(bolt(false));
    const fireworks = pushOf(bolt(true));
    expect(fireworks.hits).toBeGreaterThan(3);
    expect(fireworks.speed).toBeCloseTo(plain.speed * 0.5);
  });
});

/** Élan cumulé d'un rapide pris sous un trait (aucun frein), et nombre de coups reçus */
function pushOf(w: Weapon): { speed: number; hits: number } {
  const enemies = new Pool(POOL, (i) => new Enemy(i));
  const e = enemies.acquire();
  e?.spawn(ENEMY_TYPES.fast, 60, 0);
  if (!e) throw new Error();
  e.hp = 100_000;
  const collisions = new CollisionSystem(POOL);
  collisions.rebuild(enemies);
  let hits = 0;
  const system = new ProjectileSystem(POOL, collisions, {
    onHit: () => hits++,
    onKill: () => {},
  });
  const projectiles = new Pool(64, () => new Projectile());
  projectiles.acquire()?.launch(w, 1, 0, 0, 1, 0);
  for (let t = 0; t < 2; t += DT) system.update(DT, projectiles);
  return { speed: Math.hypot(e.vx, e.vy), hits };
}
