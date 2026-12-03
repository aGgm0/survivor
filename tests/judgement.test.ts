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
const POOL = 100;

/** Orage niv 6 ; avec ou sans sa super mutation (le Jugement) */
function storm(judgement: boolean): Weapon {
  const w = new Weapon(WEAPONS.chainLightning);
  w.level = 5;
  w.setMutation(WEAPONS.chainLightning.mutations[0] ?? null);
  w.recompute(NO_MODS);
  if (judgement) w.setSuperMutation(w.mutation?.superMutation ?? null);
  return w;
}

/** Ennemis solides aux positions données */
function setup(positions: readonly [number, number][]) {
  const enemies = new Pool(POOL, (i) => new Enemy(i));
  const list: Enemy[] = [];
  for (const [x, y] of positions) {
    const e = enemies.acquire();
    if (!e) continue;
    e.spawn(ENEMY_TYPES.basic, x, y);
    e.hp = 100_000;
    list.push(e);
  }
  const collisions = new CollisionSystem(POOL);
  collisions.rebuild(enemies);
  const seen = { hits: [] as Enemy[], strikes: 0, clouds: 0 };
  const system = new WeaponSystem(
    POOL,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (e) => seen.hits.push(e),
      onKill: () => {},
      onEffect: (name) => {
        if (name === 'strike') seen.strikes++;
      },
      onStormCloud: () => seen.clouds++,
    },
    new Rng(1),
  );
  return { system, seen, list };
}

/** Pose une zone électrique à la main (x, y), qui dure longtemps */
function field(w: Weapon, slot: number, x: number, y: number): void {
  const f = w.fields;
  if (!f) throw new Error('pas de zones');
  f[slot * 4] = x;
  f[slot * 4 + 1] = y;
  f[slot * 4 + 2] = 0;
  f[slot * 4 + 3] = 1000;
}

/** `seconds` d'updates à 60 par seconde ; la décharge normale de l'Orage est bloquée */
function run(system: WeaponSystem, w: Weapon, seconds: number): void {
  for (let i = 0; i < seconds * 60; i++) {
    w.cooldownTimer = 1000;
    system.update(1 / 60, [w], 0, 0, i / 60);
  }
}

describe('Jugement (super mutation de l’Orage)', () => {
  it('le nuage lâche 3 foudres par seconde', () => {
    const w = storm(true);
    const ring: [number, number][] = [];
    for (let k = 0; k < 12; k++) ring.push([Math.cos(k) * 200, Math.sin(k) * 200]);
    const { system, seen } = setup(ring);
    run(system, w, 1);
    expect(seen.strikes).toBe(3);
    run(system, w, 2);
    expect(seen.strikes).toBe(9);
  });

  it('sans le Jugement, pas de nuage', () => {
    const { system, seen } = setup([[200, 0]]);
    run(system, storm(false), 1);
    expect(seen.strikes).toBe(0);
    expect(seen.clouds).toBe(0);
  });

  it('ne frappe personne au-delà de 400 px, et reste prêt', () => {
    const w = storm(true);
    const { system, seen } = setup([[450, 0]]);
    run(system, w, 1);
    expect(seen.strikes).toBe(0);
    expect(w.cloudTimer).toBe(0);
  });

  it('le nuage s’annonce une seule fois', () => {
    const { system, seen } = setup([[200, 0]]);
    run(system, storm(true), 2);
    expect(seen.clouds).toBe(1);
  });

  it('un arc entre deux zones proches frappe un ennemi hors des zones', () => {
    // Loin du joueur (600 px) : le nuage ne le vise pas ; à 70 px de chaque zone (rayon 50).
    for (const judgement of [false, true]) {
      const w = storm(judgement);
      field(w, 0, -70, 600);
      field(w, 1, 70, 600);
      const { system, seen, list } = setup([[0, 600]]);
      run(system, w, 0.1);
      expect(seen.hits.includes(list[0] as Enemy)).toBe(judgement);
    }
  });

  it('pas d’arc entre deux zones à plus de 160 px', () => {
    const w = storm(true);
    field(w, 0, -90, 600);
    field(w, 1, 90, 600);
    const { system, seen } = setup([[0, 600]]);
    run(system, w, 0.1);
    expect(seen.hits).toHaveLength(0);
  });

  it('une zone écartée se relie quand même à sa plus proche', () => {
    // Zone centrale, 2 voisines à 60 px, une 3e à 120 px : ennemi sur la ligne vers la 3e.
    const w = storm(true);
    field(w, 0, 0, 600);
    field(w, 1, 0, 540);
    field(w, 2, 0, 660);
    field(w, 3, 120, 600);
    const { system, seen } = setup([[95, 600]]);
    run(system, w, 0.1);
    // La zone écartée relie la centrale (sa plus proche) : l'arc existe, depuis elle.
    expect(seen.hits).toHaveLength(1);
  });

  it('un ennemi sur un arc n’est frappé qu’une fois par 0,5 s (horloge des zones)', () => {
    const w = storm(true);
    field(w, 0, -70, 600);
    field(w, 1, 70, 600);
    const { system, seen } = setup([[0, 600]]);
    run(system, w, 1);
    expect(seen.hits).toHaveLength(2);
  });
});
