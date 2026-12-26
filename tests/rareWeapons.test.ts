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
import { damageEnemy } from '../src/systems/damage';
import { buildDamageReport } from '../src/systems/runReport';
import {
  applyUpgrade,
  availableUpgrades,
  missingDamageType,
  rareWeaponChoices,
  replaceWeaponChoices,
} from '../src/systems/upgrades';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { harvestBonus, SOUL_STRIDE, soulCount, soulFromDeath } from '../src/weapons/scythe';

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

  it('prise : elle arrive au niveau 1', () => {
    const b = build([new Weapon(WEAPONS.arcaneBolt)]);
    const [card] = rareWeaponChoices(WEAPONS.soulScythe);
    if (!card) throw new Error('pas de carte');
    applyUpgrade(card, b);
    expect(b.weapons.map((w) => [w.def.id, w.level])).toEqual([
      ['arcaneBolt', 1],
      ['soulScythe', 1],
    ]);
    expect(b.weapons[1]?.canMutate).toBe(false);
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

  /** Un ennemi déjà illuminé prend 20 % de plus */
  const LIT = 1 + DEF.light.amount;

  it('charge : ×2,5 après 3 s ; l’ennemi illuminé prend 20 % de plus', () => {
    const w = make(DEF);
    const { hits, run } = world(w, [[100, 0, 'basic']]);
    run(4);
    expect(hits[0]?.[0]).toBe(Math.ceil(w.damage));
    expect(hits[0]?.at(-1)).toBe(Math.ceil(w.damage * 2.5 * LIT));
    expect(hits[0]?.length).toBeCloseTo(16, -1);
  });

  it('illuminé : les autres armes en profitent aussi, 2 s', () => {
    const { list, run } = world(make(DEF), [[100, 0, 'basic']]);
    run(0.05);
    const e = list[0];
    if (!e) throw new Error('pas d’ennemi');
    const bow = make(WEAPONS.bow);
    const dealt: number[] = [];
    const events = { onHit: (_: Enemy, d: number) => dealt.push(d), onKill: () => {} };
    for (const now of [1, 3]) {
      bow.now = now;
      damageEnemy(bow, e, 100, events, 1, 0);
    }
    expect(dealt).toEqual([120, 100]);
  });

  it('traverse toute sa ligne à pleins dégâts, et se divise vers 2 voisins à la moitié', () => {
    const w = make(DEF);
    const { hits, run } = world(w, [
      [100, 0, 'basic'],
      [350, 0, 'basic'],
      [120, 90, 'basic'],
      [120, -90, 'basic'],
      [-260, 0, 'basic'],
      [600, 0, 'basic'],
    ]);
    run(0.1);
    const [full, half] = [[Math.ceil(w.damage)], [Math.ceil(w.damage / 2)]];
    expect(hits).toEqual([full, full, half, half, [], []]);
  });

  it('un ennemi tué du premier coup laisse la trace du rayon qui l’a touché', () => {
    const w = make(WEAPONS.prismaticBeam);
    // La cible et sa voisine, hors de la ligne, meurent toutes les deux à la première brûlure
    const { run } = world(w, [
      [100, 0, 'basic', 1],
      [100, 100, 'basic', 1],
    ]);
    run(DT);
    expect(w.kills).toBe(2);
    const traces = w.beam?.traces ?? new Float64Array();
    expect([...traces.slice(0, 4)]).toEqual([0, 0, w.range, 0]);
    expect([...traces.slice(8, 12)]).toEqual([100, 0, 100, 100]);
    expect(traces[14]).toBe(0);
    expect(traces[22]).toBe(-Infinity);
  });

  it('nouvelle cible : la charge est gardée ; elle redescend quand il n’y a personne', () => {
    const w = make(DEF);
    const { hits, run, list } = world(w, [
      [60, 0, 'basic', 60],
      [-200, 0, 'basic'],
    ]);
    run(3);
    expect(hits[1]?.[0]).toBeGreaterThan(w.damage * 1.2);
    expect(w.beam?.heldFor).toBeCloseTo(3, 1);
    if (list[1]) list[1].x = -900;
    run(1);
    expect(w.beam?.heldFor).toBeCloseTo(1, 1);
    run(1);
    expect(w.beam?.heldFor).toBe(0);
  });

  it('Prisme : 3 rayons dans 3 directions ; Aurore ajoute des divisions ; jamais deux coups', () => {
    const around: Placed[] = [
      [100, 0, 'basic'],
      [130, 5, 'basic'],
      [-150, 0, 'basic'],
      [0, 160, 'basic'],
    ];
    const w = make(DEF, 0);
    world(w, around).run(0.1);
    const aimed = w.beam?.targets.slice(0, 3).map((e) => [e?.x, e?.y]);
    expect(aimed).toEqual([
      [100, 0],
      [-150, 0],
      [0, 160],
    ]);
    const crowd = Array.from({ length: 60 }, (_, i): Placed => {
      const a = i * 2.4;
      const r = 60 + i * 4;
      return [Math.cos(a) * r, Math.sin(a) * r, 'basic'];
    });
    const touched = [false, true].map((superMutation) => {
      const { hits, run } = world(make(DEF, 0, superMutation), crowd);
      run(0.1);
      expect(Math.max(...hits.map((h) => h.length))).toBe(1);
      return hits.filter((h) => h.length > 0).length;
    });
    expect(touched[0]).toBeGreaterThanOrEqual(12);
    expect(touched[1]).toBeGreaterThan(touched[0] ?? 0);
  });

  it('Prisme : un rayon qui change de cible montre ses divisions sans attendre la brûlure', () => {
    const w = make(DEF, 0);
    // La cible la plus proche meurt au premier coup ; la suivante a deux voisines
    const { run, hits } = world(w, [
      [60, 0, 'basic', 1],
      [-200, 0, 'basic'],
      [-200, 90, 'basic'],
      [-200, -90, 'basic'],
      [200, 200, 'basic'],
      [260, 120, 'basic'],
      [120, 260, 'basic'],
    ]);
    run(DT);
    const before = hits.map((h) => h.length);
    run(DT * 2);
    expect(hits.map((h) => h.length)).toEqual(before);
    const beam = w.beam;
    const parents = [...(beam?.parents ?? [])].slice(3, beam?.size);
    const split = [0, 1, 2].filter((m) => beam?.targets[m]?.active);
    expect(parents.length).toBeGreaterThan(0);
    // Chaque ennemi libre est relié à un rayon, et toutes les cibles affichées sont vivantes
    expect(beam?.targets.slice(0, beam.size).every((e) => e?.active)).toBe(true);
    expect(split.length).toBe(3);
  });

  it('Focalisé : un seul rayon de 60 px malgré le Duplicateur, lâche un petit pour un boss', () => {
    const w = make(DEF, 1, false, { extraCount: 4 });
    expect([w.count, w.beamCount, w.beamWidth]).toEqual([0, 1, 60]);
    const { hits, run, list } = world(w, [
      [50, 0, 'basic'],
      [0, 700, 'boss'],
      [200, 40, 'basic'],
    ]);
    run(1);
    expect(hits[1]).toHaveLength(0);
    // À 40 px de la ligne : le laser géant le touche, pas le rayon de base
    expect(hits[2]?.length).toBe(hits[0]?.length);
    const boss = list[1];
    if (boss) boss.y = 200;
    run(1);
    const before = hits[0]?.length;
    run(1);
    expect(hits[0]?.length).toBe(before);
    expect(hits[1]?.length).toBeGreaterThan(2);
  });

  it('Focalisé : pivote vers sa cible sans s’éteindre, brûle ce qu’il balaie, s’éteint sans personne', () => {
    const w = make(DEF, 1);
    const rate = w.mutation?.turnRate ?? 0;
    const { hits, run, list } = world(w, [
      [200, 0, 'basic'],
      [0, 700, 'boss'],
      [150, 150, 'basic'],
    ]);
    run(0.5);
    expect(w.beam?.angle).toBeCloseTo(0);
    expect(hits[2]).toHaveLength(0);
    const [small, boss, between] = list;
    if (!small || !boss || !between) throw new Error('ennemis absents');
    boss.y = 200;
    run(0.2);
    // Un quart de tour ne se fait pas d'un coup
    expect(w.beam?.angle).toBeGreaterThan(0.1);
    expect(w.beam?.angle).toBeLessThan(rate * 0.25);
    run(1);
    expect(w.beam?.angle).toBeCloseTo(Math.PI / 2, 1);
    expect(hits[2]?.length).toBeGreaterThan(0);
    // Plus personne à portée : il s'éteint, mais pas entre deux cibles
    for (const e of list) e.x = 5000;
    run(0.1);
    expect(w.beam?.size).toBe(1);
    run(0.5);
    expect(w.beam?.size).toBe(0);
    small.x = -200;
    run(0.1);
    expect(w.beam?.size).toBe(1);
  });

  it('Zénith : une colonne toutes les 2 s à pleine charge, même si les cibles meurent', () => {
    const w = make(DEF, 1, true);
    const { seen, run, hits } = world(w, [
      [100, 0, 'basic', 60],
      [110, 0, 'basic'],
      [110, 70, 'basic'],
    ]);
    run(3.9);
    expect(seen.zenith).toBe(0);
    run(0.6);
    expect(seen.zenith).toBe(1);
    // Hors du rayon, dans la colonne : 10 brûlures à pleine charge
    expect(hits[2]).toEqual([Math.ceil(w.damage * 50)]);
    run(4);
    expect(seen.zenith).toBe(3);
  });
});

describe('Faux des âmes', () => {
  const DEF = WEAPONS.soulScythe;

  it('large coup vers le plus proche ; attend sans ennemi à portée', () => {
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

  it('un mort libère une âme ; une âme qui tue en libère une autre, 2 fois de suite au plus', () => {
    const w = make(DEF);
    const { hits, run } = world(w, [
      [60, 0, 'basic', 1],
      [250, 0, 'basic', 1],
      [330, 0, 'basic', 1],
      [410, 0, 'basic', 1],
      [490, 0, 'basic', 1],
    ]);
    run(0.1);
    expect(soulCount(w)).toBe(1);
    run(5);
    // Âme du mort, puis 2 de la chaîne : le 5e reste en vie
    expect(hits.map((h) => h.length)).toEqual([1, 1, 1, 1, 0]);
    expect(w.soulsHarvested).toBe(3);
  });

  it('mort d’une autre arme près du joueur : une âme 1 fois sur 3, jamais au loin', () => {
    const w = make(DEF);
    const sword = make(WEAPONS.sword);
    let freed = 0;
    for (let i = 0; i < 600; i++) if (soulFromDeath(w, sword, 100, 0, 0, 0, 0)) freed++;
    expect(freed / 600).toBeCloseTo(1 / 3, 1);
    expect(soulFromDeath(w, w, 100, 0, 0, 0, 0)).toBe(false);
    for (let i = 0; i < 50; i++) expect(soulFromDeath(w, sword, 260, 0, 0, 0, 0)).toBe(false);
    expect(soulFromDeath(sword, null, 0, 0, 0, 0, 0)).toBe(false);
  });

  it('Récolte : +1 % de dégâts toutes les 25 âmes, +100 % au plus', () => {
    const w = make(DEF);
    const at = (souls: number) => {
      w.soulsHarvested = souls;
      return harvestBonus(w, DEF);
    };
    expect([0, 24, 25, 1250, 99999].map(at)).toEqual([0, 0, 0.01, 0.5, 1]);
    const { hits, run } = world(w, [[60, 0, 'boss']]);
    run(0.02);
    expect(hits[0]?.[0]).toBe(Math.ceil(w.damage * 2));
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
      const [x = 0, y = 0] = army.souls?.subarray(i * SOUL_STRIDE, i * SOUL_STRIDE + 2) ?? [];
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
