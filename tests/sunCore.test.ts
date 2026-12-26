import { describe, expect, it } from 'vitest';
import { CLOSE_RANGE } from '../src/data/combat';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Pool } from '../src/core/Pool';
import { WEAPONS, weaponMaxLevel } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { sunReturnTravel } from '../src/weapons/aura';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const AURA = WEAPONS.burningAura;
const FURNACE = AURA.mutations[1]!;
const SUN = FURNACE.superMutation.sunCore!;
const PULSE = FURNACE.pulse!;
const DT = 1 / 60;

function furnace(sun: boolean): Weapon {
  const w = new Weapon(AURA);
  w.level = weaponMaxLevel(AURA);
  w.setMutation(FURNACE);
  if (sun) w.setSuperMutation(FURNACE.superMutation);
  w.recompute(NO_MODS);
  return w;
}

/** Ennemis aux positions données (axe x), joueur en (0, 0) ; coups reçus par ennemi. */
function setup(sun: boolean, placed: [keyof typeof ENEMY_TYPES, number][]) {
  const enemies = new Pool(20, (i) => new Enemy(i));
  for (const [type, x] of placed) {
    const e = enemies.acquire();
    e?.spawn(ENEMY_TYPES[type], x, 0);
    if (e) e.hp = 1e6;
  }
  const collisions = new CollisionSystem(20);
  collisions.rebuild(enemies);
  const hits = new Map<Enemy, number[]>();
  let returns = 0;
  const system = new WeaponSystem(20, collisions, new Pool(1, () => new Projectile()), {
    onHit: (e, damage) => hits.set(e, [...(hits.get(e) ?? []), damage]),
    onKill: () => {},
    onSunReturn: () => returns++,
  });
  const w = furnace(sun);
  const list = enemies.items.filter((e) => e.active);
  let now = 10;
  /** Joue `seconds` s ; les ennemis restent en place (pas de mouvement), on remet leur élan à 0 */
  const run = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      system.update(DT, [w], 0, 0, now);
      now += DT;
    }
  };
  return { w, list, hits, run, returns: () => returns };
}

describe('Cœur de soleil (super mutation de la Fournaise)', () => {
  it('l’onde revient : chaque ennemi de la zone est touché à l’aller puis au retour', () => {
    const { w, list, hits, run, returns } = setup(true, [
      ['tank', 60],
      ['basic', -100],
    ]);
    run(PULSE.travel + 0.02); // aller seulement
    expect(hits.get(list[0]!)).toHaveLength(1);
    run(SUN.returnTravel); // retour
    expect(returns()).toBe(1);
    expect(hits.get(list[0]!)).toEqual([
      Math.ceil(w.damage * PULSE.bigMult * (1 + CLOSE_RANGE.bonus)),
      Math.ceil(w.damage * PULSE.bigMult * (1 + CLOSE_RANGE.bonus)),
    ]);
    expect(hits.get(list[1]!)?.slice(0, 2)).toEqual([
      Math.ceil(w.damage * PULSE.smallMult * (1 + CLOSE_RANGE.bonus)),
      Math.ceil(w.damage * PULSE.smallMult * (1 + CLOSE_RANGE.bonus)),
    ]);
  });

  it('au retour, le recul ramène vers le joueur', () => {
    const { list, run } = setup(true, [['basic', 100]]);
    const e = list[0]!;
    run(PULSE.travel + 0.02);
    expect(e.vx).toBeGreaterThan(0); // aller : poussé vers l'extérieur
    e.vx = 0;
    run(SUN.returnTravel);
    expect(e.vx).toBeLessThan(0); // retour : tiré vers le joueur
  });

  it('anneau de flammes au bout de l’aller : brûle ×0,3 toutes les 0,5 s pendant 3 s', () => {
    const probe = furnace(true);
    const reach = probe.radius * PULSE.reachMult;
    const { w, list, hits, run } = setup(true, [['basic', reach + 5]]);
    run(PULSE.travel + SUN.returnTravel + 0.02);
    // L'onde l'a touché à l'aller (son bord) ; l'anneau brûle ensuite à son rythme
    const ring = Math.ceil(w.damage * SUN.ringDamageRatio);
    const before = (hits.get(list[0]!) ?? []).filter((d) => d === ring).length;
    run(2);
    const after = (hits.get(list[0]!) ?? []).filter((d) => d === ring).length;
    // 2 s d'anneau à 0,5 s par brûlure, ondes suivantes comprises : jamais plus d'une par 0,5 s
    expect(after - before).toBeGreaterThanOrEqual(3);
    expect(after - before).toBeLessThanOrEqual(5);
  });

  it('les anneaux qui se croisent ne brûlent qu’une fois par tick', () => {
    const { w, list, hits, run } = setup(true, [['basic', 400]]);
    const reach = w.radius * PULSE.reachMult;
    // 2 anneaux qui passent tous deux sur l'ennemi
    for (const k of [0, 1]) {
      w.sunRingX[k] = 400 - reach;
      w.sunRingY[k] = 0;
      w.sunRingRadius[k] = reach;
      w.sunRingUntil[k] = 1000;
    }
    run(1.98);
    expect(hits.get(list[0]!)).toHaveLength(4); // 0 ; 0,5 ; 1 ; 1,5
  });

  it('la Hâte raccourcit le retour pour qu’il finisse avant l’onde suivante', () => {
    const w = furnace(true);
    expect(sunReturnTravel(w, PULSE.travel, SUN.returnTravel)).toBe(SUN.returnTravel);
    w.recompute({ ...NO_MODS, cooldownMult: 0.6 });
    expect(w.cooldown).toBeLessThan(PULSE.travel + SUN.returnTravel);
    const back = sunReturnTravel(w, PULSE.travel, SUN.returnTravel);
    expect(back).toBeLessThan(SUN.returnTravel);
    expect(PULSE.travel + back).toBeLessThan(w.cooldown);
  });

  it('sans la super mutation : une seule brûlure par onde, pas d’anneau', () => {
    const { list, hits, run, returns } = setup(false, [['tank', 60]]);
    run(1);
    expect(hits.get(list[0]!)).toHaveLength(1);
    expect(returns()).toBe(0);
  });
});
