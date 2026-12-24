import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Rng } from '../src/core/math';
import { Pool } from '../src/core/Pool';
import { rareTypeMult } from '../src/data/combat';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { MAX_WEAPONS } from '../src/data/progression';
import { RARE_WEAPONS } from '../src/data/rareWeapons';
import { COMMON_WEAPONS, WEAPONS, type WeaponDef } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Player } from '../src/entities/Player';
import { Projectile } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { buildDamageReport } from '../src/systems/runReport';
import {
  applyUpgrade,
  availableUpgrades,
  missingDamageType,
  rareWeaponChoices,
  replaceWeaponChoices,
} from '../src/systems/upgrades';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { soulCount } from '../src/weapons/scythe';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;

/** Arme au niveau 5, ou 6 avec sa mutation (0 ou 1) et sa super mutation */
function make(def: WeaponDef, mutation = -1, superMutation = false, mods = {}): Weapon {
  const w = new Weapon(def);
  w.level = 5;
  if (mutation >= 0) {
    w.level = 6;
    w.setMutation(def.mutations?.[mutation] ?? null);
    if (superMutation) w.setSuperMutation(w.mutation?.superMutation ?? null);
  }
  w.recompute({ ...NO_MODS, ...mods });
  return w;
}

type Placed = readonly [number, number, keyof typeof ENEMY_TYPES, number?];

/** Ennemis immobiles autour du joueur (0, 0) ; le 4e nombre est leurs PV */
function world(w: Weapon, placed: readonly Placed[], respawnAt?: readonly [number, number]) {
  const pool = new Pool(64, (i) => new Enemy(i));
  const list = placed.map(([x, y, type, hp = 1e6]) => {
    const e = pool.acquire();
    if (!e) throw new Error('réserve pleine');
    e.spawn(ENEMY_TYPES[type], x, y);
    e.hp = e.maxHp = hp;
    return e;
  });
  const collisions = new CollisionSystem(64);
  const hits = list.map((): number[] => []);
  const seen = { zenith: 0, bursts: 0, reaper: 0, souls: 0 };
  const system = new WeaponSystem(
    64,
    collisions,
    new Pool(1, () => new Projectile()),
    {
      onHit: (e, damage) => hits[list.indexOf(e)]?.push(damage),
      onKill: (e) => {
        pool.release(e);
        // Comme un Diviseur : la place du mort resservie dans la même update
        if (respawnAt) pool.acquire()?.spawn(ENEMY_TYPES.basic, ...respawnAt);
      },
      onZenith: () => seen.zenith++,
      onSoulBurst: () => seen.bursts++,
      onReaper: () => seen.reaper++,
      onSoul: () => seen.souls++,
    },
    new Rng(1),
  );
  let now = 0;
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      collisions.rebuild(pool);
      system.update(DT, [w], 0, 0, now);
      now += DT;
    }
  };
  return { list, hits, run, seen };
}

const sum = (n: readonly number[] = []) => n.reduce((a, b) => a + b, 0);

describe('types Lumière et Ténèbres', () => {
  it('+25 % sur les gros ou sur les autres, jamais les deux', () => {
    expect(rareTypeMult('light', true)).toBe(1.25);
    expect(rareTypeMult('light', false)).toBe(1);
    expect(rareTypeMult('dark', true)).toBe(1);
    expect(rareTypeMult('dark', false)).toBe(1.25);
    expect(rareTypeMult('physical', true)).toBe(1);
  });

  it('ni Pénétration ni bonus de type ; la Puissance compte', () => {
    const mods = {
      penetration: 40,
      typePenetration: { physical: 10, magical: 10 },
      ultiTypeDamage: { physical: 0.6, magical: 0.6 },
    };
    const w = make(WEAPONS.prismaticBeam, -1, false, mods);
    expect(w.penetration).toBe(0);
    expect(w.damage).toBeCloseTo(make(WEAPONS.prismaticBeam).damage);
    expect(make(WEAPONS.prismaticBeam, -1, false, { damageMult: 1.5 }).damage).toBeCloseTo(
      w.damage * 1.5,
    );
  });

  it('une arme rare ne remplace aucun des deux types du build', () => {
    const [bolt, beam] = [new Weapon(WEAPONS.arcaneBolt), new Weapon(WEAPONS.prismaticBeam)];
    expect(missingDamageType([bolt, beam])).toBe('physical');
    expect(missingDamageType([bolt, beam, new Weapon(WEAPONS.sword)])).toBeNull();
  });
});

describe('obtention', () => {
  const build = (weapons: Weapon[]) => ({
    weapons,
    passiveLevels: new Map<string, number>(),
    player: new Player(),
  });

  it('2 armes rares, jamais proposées au level up', () => {
    expect(RARE_WEAPONS.map((w) => w.id)).toEqual(['prismaticBeam', 'soulScythe']);
    expect(COMMON_WEAPONS.some((w) => w.rare)).toBe(false);
    const offered = availableUpgrades(build([new Weapon(WEAPONS.arcaneBolt)]));
    const ids = offered.flatMap((c) => (c.kind === 'newWeapon' ? [c.def.id] : []));
    expect(ids.length).toBeGreaterThan(0);
    for (const def of RARE_WEAPONS) expect(ids).not.toContain(def.id);
  });

  it('prise : elle arrive au niveau 5, prête à muter', () => {
    const b = build([new Weapon(WEAPONS.arcaneBolt)]);
    const [card] = rareWeaponChoices(WEAPONS.soulScythe);
    if (!card) throw new Error('pas de carte');
    applyUpgrade(card, b);
    expect(b.weapons.map((w) => [w.def.id, w.level])).toEqual([
      ['arcaneBolt', 1],
      ['soulScythe', 5],
    ]);
    expect(b.weapons[1]?.canMutate).toBe(true);
  });

  it('échange : même case, enchantement perdu mais de nouveau disponible, dégâts au bilan', () => {
    const weapons = COMMON_WEAPONS.slice(0, MAX_WEAPONS).map((d) => new Weapon(d));
    const old = weapons[2];
    if (!old) throw new Error('build trop petit');
    old.setEnchantment(ENCHANTMENTS[0] ?? null);
    old.totalDamage = 100;
    const b = build(weapons);
    const cards = replaceWeaponChoices(weapons, WEAPONS.prismaticBeam);
    expect(cards).toHaveLength(MAX_WEAPONS);
    const card = cards[2];
    if (!card) throw new Error('pas de carte');
    applyUpgrade(card, b);
    expect(weapons).toHaveLength(MAX_WEAPONS);
    expect(weapons[2]?.def.id).toBe('prismaticBeam');
    expect(weapons.some((w) => w.enchantment)).toBe(false);
    const report = buildDamageReport(weapons, 0, [old]);
    expect(report).toHaveLength(MAX_WEAPONS + 1);
    expect(report[0]).toMatchObject({ id: old.def.id, replaced: true, damage: 100, share: 1 });
  });
});

describe('Rayon prismatique', () => {
  const DEF = WEAPONS.prismaticBeam;

  it('charge sur la même cible : ×2,5 après 3 s', () => {
    const w = make(DEF);
    const { hits, run } = world(w, [[100, 0, 'basic']]);
    run(4);
    const first = hits[0]?.[0] ?? 0;
    expect(first).toBe(Math.ceil(w.damage));
    expect(hits[0]?.at(-1)).toBe(Math.ceil(w.damage * 2.5));
    expect(hits[0]?.length).toBeCloseTo(16, -1);
  });

  it('se divise vers 2 voisins à la moitié des dégâts, pas vers les ennemis trop loin', () => {
    const w = make(DEF);
    const { hits, run } = world(w, [
      [100, 0, 'basic'],
      [180, 0, 'basic'],
      [100, 120, 'basic'],
      [-260, 0, 'basic'],
    ]);
    run(0.1);
    expect(hits.map((h) => h.length)).toEqual([1, 1, 1, 0]);
    expect(hits[1]?.[0]).toBe(Math.ceil(w.damage / 2));
  });

  it('nouvelle cible : la charge repart de zéro', () => {
    const w = make(DEF);
    const { hits, run } = world(w, [
      [60, 0, 'basic', 60],
      [-200, 0, 'basic'],
    ]);
    run(3);
    expect(hits[0]?.length).toBeGreaterThan(1);
    expect(hits[1]?.[0]).toBe(Math.ceil(w.damage));
  });

  it('Prisme : 5 divisions ; Aurore : 2 de plus par division ; jamais deux fois le même', () => {
    const crowd = Array.from({ length: 40 }, (_, i): Placed => [40 + i * 6, (i % 5) * 20, 'basic']);
    for (const [superMutation, expected] of [
      [false, 6],
      [true, 16],
    ] as const) {
      const { hits, run } = world(make(DEF, 0, superMutation), crowd);
      run(0.1);
      expect(hits.filter((h) => h.length > 0)).toHaveLength(expected);
      expect(Math.max(...hits.map((h) => h.length))).toBe(1);
    }
  });

  it('Focalisé : un seul rayon malgré le Duplicateur, lâche un petit pour un boss', () => {
    const w = make(DEF, 1, false, { extraCount: 4 });
    expect(w.count).toBe(0);
    const { hits, run, list } = world(w, [
      [50, 0, 'basic'],
      [700, 0, 'boss'],
    ]);
    run(1);
    expect(hits[1]).toHaveLength(0);
    const boss = list[1];
    if (boss) boss.x = 200;
    const before = hits[0]?.length;
    run(1);
    expect(hits[0]?.length).toBe(before);
    expect(hits[1]?.length).toBeGreaterThan(2);
  });

  it('Zénith : une colonne toutes les 2 s, seulement à pleine charge', () => {
    const w = make(DEF, 1, true);
    const { seen, run, hits } = world(w, [
      [100, 0, 'basic'],
      [140, 0, 'basic'],
    ]);
    run(3.9);
    expect(seen.zenith).toBe(0);
    run(0.6);
    expect(seen.zenith).toBe(1);
    expect(hits[1]).toEqual([Math.ceil(w.damage * 50)]);
    run(4);
    expect(seen.zenith).toBe(3);
  });
});

describe('Faux des âmes', () => {
  const DEF = WEAPONS.soulScythe;

  it('demi-cercle vers le plus proche ; attend sans ennemi à portée', () => {
    const w = make(DEF);
    const near = world(w, [
      [60, 0, 'basic'],
      [0, 100, 'basic'],
      [-100, 0, 'basic'],
    ]);
    near.run(0.1);
    expect(near.hits.map((h) => h.length)).toEqual([1, 1, 0]);
    const far = make(DEF);
    const none = world(far, [[400, 0, 'basic']]);
    none.run(1);
    expect(none.hits[0]).toHaveLength(0);
    expect(far.cooldownTimer).toBeLessThanOrEqual(0);
  });

  it('un mort libère une âme, qui touche un autre ennemi ; l’âme qui tue n’en libère pas', () => {
    const w = make(DEF);
    const { hits, run, seen } = world(w, [
      [60, 0, 'basic', 1],
      [250, 0, 'basic', 1],
      [330, 0, 'basic'],
    ]);
    run(0.1);
    expect(soulCount(w)).toBe(1);
    run(3);
    expect(hits[1]).toHaveLength(1);
    expect(hits[2]).toHaveLength(0);
    expect(seen.souls).toBe(1);
    expect(w.kills).toBe(2);
  });

  it('la place du mort déjà reprise par un autre ennemi : l’âme part quand même', () => {
    const w = make(DEF);
    const { run } = world(w, [[60, 0, 'basic', 1]], [500, 0]);
    run(0.1);
    expect(w.kills).toBe(1);
    expect(soulCount(w)).toBe(1);
  });

  it('un boss touché libère aussi une âme ; +25 % seulement sur les ordinaires', () => {
    const w = make(DEF);
    const { hits, seen, run } = world(w, [
      [60, 0, 'boss'],
      [0, 100, 'basic'],
    ]);
    run(0.02);
    expect(seen.souls).toBe(1);
    expect(hits[0]?.[0]).toBe(Math.ceil(w.damage));
    expect(hits[1]?.[0]).toBe(Math.ceil(w.damage * 1.25));
  });

  it('Duplicateur : une âme de plus tous les 2 niveaux ; Légion : 3', () => {
    const counts = [0, 1, 2, 3, 4].map((n) => make(DEF, -1, false, { extraCount: n }).count);
    expect(counts).toEqual([1, 2, 2, 3, 3]);
    expect(make(DEF, 0).count).toBe(3);
  });

  it('sans cible, une âme s’éteint ; Armée des morts : elle reste près du joueur', () => {
    const plain = make(DEF);
    const a = world(plain, [[60, 0, 'basic', 1]]);
    a.run(3);
    expect(soulCount(plain)).toBe(0);
    const army = make(DEF, 0, true);
    const b = world(army, [[60, 0, 'basic', 1]]);
    b.run(6);
    expect(soulCount(army)).toBe(3);
    for (let i = 0; i < 3; i++) {
      const [x = 0, y = 0] = army.souls?.subarray(i * 9, i * 9 + 2) ?? [];
      expect(Math.hypot(x, y)).toBeLessThan(130);
      expect(Math.hypot(x, y)).toBeGreaterThan(40);
    }
  });

  it('Armée des morts : chaque âme frappe 3 fois', () => {
    const w = make(DEF, 0, true);
    const { hits, run } = world(w, [
      [60, 0, 'basic', 1],
      [-170, 0, 'basic'],
    ]);
    run(6);
    expect(hits[1]).toHaveLength(9);
    expect(soulCount(w)).toBe(0);
  });

  it('Moissonneuse : l’âme explose et blesse les voisins', () => {
    const w = make(DEF, 1);
    const { hits, run, seen } = world(w, [
      [60, 0, 'basic', 1],
      [260, 0, 'basic'],
      [260, 50, 'basic'],
    ]);
    run(2);
    expect(seen.bursts).toBe(1);
    expect(hits[1]).toHaveLength(1);
    expect(hits[2]).toHaveLength(1);
  });

  it('La Faucheuse : 10 âmes, un coup de 300 px ×4, qui n’en libère pas', () => {
    const w = make(DEF, 1, true);
    const crowd = Array.from({ length: 10 }, (_, i): Placed => [50, i * 8 - 40, 'basic', 1]);
    const { hits, run, seen } = world(w, [...crowd, [-280, 0, 'basic']]);
    run(0.1);
    expect(seen.reaper).toBe(1);
    expect(sum(hits[10])).toBe(Math.ceil(w.damage * 4 * 1.25));
    run(1);
    expect(seen.reaper).toBe(1);
  });
});
