import { describe, expect, it } from 'vitest';
import {
  HISTORY_SIZE,
  NO_MUTATION,
  awakeningKey,
  emptyProfile,
  favoriteWeapon,
  recordRun,
  superKey,
} from '../src/data/profile';
import { PROFILE_VERSION, parseProfile, serializeProfile } from '../src/save/profileSave';
import { WEAPONS } from '../src/data/weapons';
import { Weapon } from '../src/entities/Weapon';
import { buildDamageReport } from '../src/systems/runReport';
import { isAwakeningPlayed, variantsOf } from '../src/systems/weaponSheet';
import type { RunReport } from '../src/types/RunReport';

function report(overrides: Partial<RunReport> = {}): RunReport {
  return {
    character: '',
    passives: [],
    victory: false,
    endless: false,
    time: 300,
    kills: 1000,
    enemyKills: { basic: 900, tank: 100 },
    gold: 0,
    level: 20,
    maxedAt: null,
    weapons: [
      {
        id: 'burningAura',
        name: 'Aura de givre',
        icon: 'frostAura',
        mutation: 'frostAura',
        damageBeforeMutation: 0,
        killsBeforeMutation: 0,
        enchantment: null,
        superMutation: false,
        damageBeforeSuper: 0,
        killsBeforeSuper: 0,
        damageBeforeEnchant: 0,
        killsBeforeEnchant: 0,
        short: 'Gv',
        color: '',
        level: 5,
        damage: 5000,
        kills: 700,
        share: 0.7,
      },
      {
        id: 'arcaneBolt',
        name: 'Trait',
        icon: 'arcaneBolt',
        mutation: null,
        damageBeforeMutation: 0,
        killsBeforeMutation: 0,
        enchantment: null,
        superMutation: false,
        damageBeforeSuper: 0,
        killsBeforeSuper: 0,
        damageBeforeEnchant: 0,
        killsBeforeEnchant: 0,
        short: 'Ta',
        color: '',
        level: 3,
        damage: 2000,
        kills: 300,
        share: 0.3,
      },
    ],
    ...overrides,
  };
}

describe('recordRun', () => {
  it('cumule parties, victoires, temps, kills et garde les records', () => {
    const profile = emptyProfile();
    recordRun(profile, report({ time: 300, level: 20 }));
    recordRun(profile, report({ victory: true, time: 600, level: 35 }));
    expect(profile.runs).toBe(2);
    expect(profile.victories).toBe(1);
    expect(profile.totalTime).toBe(900);
    expect(profile.bestTime).toBe(600);
    expect(profile.bestLevel).toBe(35);
    expect(profile.totalKills).toBe(2000);
  });

  it('cumule par arme (une arme mutée compte sous son arme de base)', () => {
    const profile = emptyProfile();
    recordRun(profile, report());
    recordRun(profile, report());
    expect(profile.weapons.burningAura).toEqual({
      runs: 2,
      damage: 10000,
      kills: 1400,
      variants: { frostAura: { runs: 2, damage: 10000, kills: 1400 } },
      enchantments: {},
    });
    expect(profile.weapons.arcaneBolt?.runs).toBe(2);
  });

  it('détail par variante : avant la mutation = sans mutation, après = la mutation', () => {
    const profile = emptyProfile();
    const aura = (mutation: string | null, damage: number, before = 0): RunReport =>
      report({
        weapons: [
          {
            id: 'burningAura',
            name: '',
            icon: mutation ?? 'burningAura',
            mutation,
            damageBeforeMutation: before,
            killsBeforeMutation: before / 100,
            enchantment: null,
            superMutation: false,
            damageBeforeSuper: 0,
            killsBeforeSuper: 0,
            damageBeforeEnchant: 0,
            killsBeforeEnchant: 0,
            short: '',
            color: '',
            level: 5,
            damage,
            kills: damage / 100,
            share: 1,
          },
        ],
      });
    // Partie sans mutation, puis l'exemple : 10 000 avant la Fournaise, 30 000 après.
    recordRun(profile, aura(null, 5000));
    recordRun(profile, aura('furnace', 40000, 10000));
    const stats = profile.weapons.burningAura;
    const v = stats?.variants;
    expect(v?.[NO_MUTATION]).toEqual({ runs: 2, damage: 15000, kills: 150 });
    expect(v?.furnace).toEqual({ runs: 1, damage: 30000, kills: 300 });
    expect(v?.frostAura).toBeUndefined();
    // Les totaux de l'arme ne changent pas
    expect(stats?.damage).toBe(45000);
    // Mutation donnée d'entrée (rien avant) : la partie ne compte pas « sans mutation »
    recordRun(profile, aura('furnace', 1000, 0));
    expect(v?.[NO_MUTATION]?.runs).toBe(2);
  });
});

describe('recordRun — sans fin', () => {
  it('le meilleur temps compte le temps passé en sans fin', () => {
    const profile = emptyProfile();
    recordRun(profile, report({ victory: true, time: 600 }));
    expect(profile.bestTime).toBe(600);
    recordRun(profile, report({ victory: true, endless: true, time: 812 }));
    expect(profile.bestTime).toBe(812);
    expect(profile.runs).toBe(2);
  });
});

describe('favoriteWeapon', () => {
  it('aucune partie : null', () => {
    expect(favoriteWeapon(emptyProfile())).toBeNull();
  });

  it('le plus de parties, puis le plus de dégâts en cas d’égalité', () => {
    const profile = emptyProfile();
    recordRun(profile, report());
    expect(favoriteWeapon(profile)).toBe('burningAura'); // égalité de parties, plus de dégâts
    recordRun(profile, report({ weapons: [{ ...report().weapons[1]!, damage: 1 }] }));
    expect(favoriteWeapon(profile)).toBe('arcaneBolt'); // 2 parties contre 1
  });
});

describe('parseProfile', () => {
  it('rien ou n’importe quoi : profil vide', () => {
    for (const raw of [undefined, null, 'texte', 3, []])
      expect(parseProfile(raw)).toEqual(emptyProfile());
  });

  it('valeurs négatives, NaN ou du mauvais type : remises à 0', () => {
    const profile = parseProfile({
      version: 1,
      runs: -5,
      victories: 'beaucoup',
      totalKills: NaN,
      bestTime: 120,
    });
    expect(profile.runs).toBe(0);
    expect(profile.victories).toBe(0);
    expect(profile.totalKills).toBe(0);
    expect(profile.bestTime).toBe(120);
  });

  it('ignore les armes inconnues', () => {
    const profile = parseProfile({
      weapons: { epeeInventee: { runs: 99 }, runicOrbs: { runs: 2 } },
    });
    expect(Object.keys(profile.weapons)).toEqual(['runicOrbs']);
    expect(profile.weapons.runicOrbs).toEqual({
      runs: 2,
      damage: 0,
      kills: 0,
      variants: {},
      enchantments: {},
    });
  });

  it('détail par variante relu sans confiance : mutation d’une autre arme ou inventée ignorée', () => {
    const profile = parseProfile({
      weapons: {
        runicOrbs: {
          runs: 3,
          variants: {
            base: { runs: 1, kills: 5 },
            giantOrbs: { runs: 2, damage: -4 },
            furnace: { runs: 9 },
            inventee: { runs: 9 },
          },
        },
      },
    });
    expect(profile.weapons.runicOrbs?.variants).toEqual({
      base: { runs: 1, damage: 0, kills: 5 },
      giantOrbs: { runs: 2, damage: 0, kills: 0 },
    });
  });

  it('déblocages : persos et armes connus seulement, ceux de départ toujours là', () => {
    const profile = parseProfile({
      version: PROFILE_VERSION,
      unlockedCharacters: ['runist', 'nope', 42, 'runist'],
      unlockedWeapons: ['caltrops', 'laser', null],
    });
    expect(profile.unlockedCharacters).toEqual(['arcanist', 'runist']);
    expect(profile.unlockedWeapons).toEqual([
      'arcaneBolt',
      'burningAura',
      'runicOrbs',
      'sword',
      'caltrops',
    ]);
    expect(parseProfile({ version: PROFILE_VERSION, unlockedCharacters: 'x' })).toEqual(
      emptyProfile(),
    );
  });

  it('un perso débloqué a toujours son arme, même si la sauvegarde l’a perdue', () => {
    const profile = parseProfile({ version: PROFILE_VERSION, unlockedCharacters: ['archer'] });
    expect(profile.unlockedWeapons).toContain('bow');
  });

  it('migration v1 → v2 : un défi réussi reste un perso débloqué, une arme jouée reste débloquée', () => {
    const profile = parseProfile({
      version: 1,
      challenges: ['berserkerBoss'],
      weapons: {
        burningAura: { runs: 40, kills: 5000 },
        sword: { runs: 3, kills: 2999 },
        bow: { runs: 1, kills: 10 },
      },
    });
    expect(profile.unlockedCharacters.sort()).toEqual(['arcanist', 'berserker', 'pyromancer']);
    // Arc joué, Hache du Berserker ; pas les Chausse-trapes ni l'Éclair
    expect(profile.unlockedWeapons.sort()).toEqual([
      'arcaneBolt',
      'bow',
      'burningAura',
      'runicOrbs',
      'sword',
      'throwingAxe',
    ]);
    expect('challenges' in profile).toBe(false);
  });

  it('kills par type : cumulés, un type jamais tué reste absent', () => {
    const profile = emptyProfile();
    recordRun(profile, report());
    recordRun(profile, report({ enemyKills: { basic: 10, champion: 1 } }));
    expect(profile.enemyKills).toEqual({ basic: 910, tank: 100, champion: 1 });
  });

  it('kills par type relus sans confiance : mobilier, inconnus et valeurs abîmées', () => {
    const profile = parseProfile({
      version: PROFILE_VERSION,
      enemyKills: { basic: 12, tank: 0, fast: 'x', crate: 5, dragon: 3 },
    });
    expect(profile.enemyKills).toEqual({ basic: 12, tank: 0, fast: 0 });
  });

  it('migration v2 → v3 : les ennemis arrivés avant le meilleur temps sont révélés, à 0', () => {
    const profile = parseProfile({ version: 2, runs: 4, bestTime: 310 });
    expect(profile.enemyKills).toEqual({
      basic: 0,
      fast: 0,
      swarm: 0,
      fastElite: 0,
      tank: 0,
      shaman: 0,
      boss: 0,
    });
    // Jamais joué : rien ; même après 20 min, pas le Champion (duel facultatif)
    expect(parseProfile({ version: 2 }).enemyKills).toEqual({});
    const long = parseProfile({ version: 2, bestTime: 1300 }).enemyKills;
    expect(long.eyeBoss).toBe(0);
    expect('champion' in long).toBe(false);
  });

  it('version plus récente que le jeu : profil vide', () => {
    expect(parseProfile({ version: PROFILE_VERSION + 1, runs: 10 })).toEqual(emptyProfile());
  });

  it('aller-retour : ce qui est sauvegardé est relu à l’identique', () => {
    const profile = recordRun(emptyProfile(), report({ victory: true }));
    expect(parseProfile(JSON.parse(JSON.stringify(serializeProfile(profile))))).toEqual(profile);
  });
});

describe('historique des parties', () => {
  it('garde les 5 dernières parties, la plus récente en premier', () => {
    const profile = emptyProfile();
    for (let i = 1; i <= HISTORY_SIZE + 2; i++) recordRun(profile, report({ kills: i }), i * 1000);
    expect(profile.history).toHaveLength(HISTORY_SIZE);
    expect(profile.history.map((h) => h.kills)).toEqual([7, 6, 5, 4, 3]);
    expect(profile.history[0]?.at).toBe(7000);
  });

  it('garde le perso, les armes (icône de mutation, part des dégâts) et les passifs', () => {
    const profile = emptyProfile();
    recordRun(
      profile,
      report({ character: 'pyromancer', passives: [{ id: 'power', level: 3 }], maxedAt: 540 }),
    );
    const entry = profile.history[0];
    expect(entry?.character).toBe('pyromancer');
    expect(entry?.weapons.map((w) => [w.icon, w.level, w.share])).toEqual([
      ['frostAura', 5, 0.7],
      ['arcaneBolt', 3, 0.3],
    ]);
    expect(entry?.passives).toEqual([{ id: 'power', level: 3 }]);
    expect(entry?.maxedAt).toBe(540);
  });

  it('relu sans confiance : ligne abîmée ignorée, armes et passifs inconnus retirés', () => {
    const profile = parseProfile({
      history: [
        'n’importe quoi',
        { victory: 'oui' },
        {
          victory: true,
          time: 600,
          character: 'arcanist',
          weapons: [{ id: 'arcaneBolt', icon: 'inventée', share: 7 }, { id: 'laser' }],
          passives: [
            { id: 'power', level: 2 },
            { id: 'inventé', level: 9 },
          ],
        },
      ],
    });
    expect(profile.history).toHaveLength(1);
    const entry = profile.history[0];
    expect(entry?.weapons).toHaveLength(1);
    expect(entry?.weapons[0]?.icon).toBe('arcaneBolt');
    expect(entry?.weapons[0]?.share).toBe(1);
    expect(entry?.passives).toEqual([{ id: 'power', level: 2 }]);
  });

  it('enchantement et super mutation gardés et relus ; partie d’avant le bloc F : sans', () => {
    const profile = recordRun(
      emptyProfile(),
      report({
        weapons: [
          { ...report().weapons[0]!, enchantment: 'crit', superMutation: true },
          { ...report().weapons[1]!, enchantment: null, superMutation: false },
        ],
      }),
    );
    const reread = parseProfile(JSON.parse(JSON.stringify(profile)));
    const [first, second] = reread.history[0]?.weapons ?? [];
    expect(first).toMatchObject({ enchantment: 'crit', superMutation: true });
    expect(second).toMatchObject({ enchantment: null, superMutation: false });
    const old = parseProfile({
      history: [{ victory: true, weapons: [{ id: 'sword', enchantment: 'inventé' }] }],
    });
    expect(old.history[0]?.weapons[0]).toMatchObject({ enchantment: null, superMutation: false });
  });

  it('super mutation et enchantement : seulement ce qui est fait après, relu sans confiance', () => {
    const base = report().weapons[0]!;
    const profile = recordRun(
      emptyProfile(),
      report({
        weapons: [
          {
            ...base,
            id: 'arcaneBolt',
            mutation: 'piercingBolt',
            damage: 1000,
            kills: 100,
            damageBeforeMutation: 200,
            killsBeforeMutation: 20,
            superMutation: true,
            damageBeforeSuper: 600,
            killsBeforeSuper: 60,
            enchantment: 'crit',
            damageBeforeEnchant: 400,
            killsBeforeEnchant: 40,
          },
        ],
      }),
    );
    const reread = parseProfile(JSON.parse(JSON.stringify(profile)));
    const stats = reread.weapons.arcaneBolt;
    expect(stats?.variants.base).toEqual({ runs: 1, damage: 200, kills: 20 });
    expect(stats?.variants.piercingBolt).toEqual({ runs: 1, damage: 400, kills: 40 });
    expect(stats?.variants['super:piercingBolt']).toEqual({ runs: 1, damage: 400, kills: 40 });
    expect(stats?.enchantments.crit).toEqual({ runs: 1, damage: 600, kills: 60, weaponKills: 100 });
    // Sauvegarde d'avant : pas d'enchantements ; un enchantement inconnu est ignoré
    const old = parseProfile({
      weapons: { sword: { runs: 2, enchantments: { inventé: { runs: 1 } } } },
    });
    expect(old.weapons.sword?.enchantments).toEqual({});
  });

  it('ancienne sauvegarde sans historique : historique vide', () => {
    expect(parseProfile({ version: 1, runs: 3 }).history).toEqual([]);
  });
});

describe('bilan : dégâts avant la mutation', () => {
  it('l’arme note dégâts et kills au moment où elle prend sa mutation', () => {
    const w = new Weapon(WEAPONS.burningAura);
    w.totalDamage = 10000;
    w.kills = 100;
    w.setMutation(WEAPONS.burningAura.mutations?.[1] ?? null);
    w.totalDamage += 30000;
    w.kills += 300;
    const [line] = buildDamageReport([w]);
    expect(line?.damage).toBe(40000);
    expect(line?.damageBeforeMutation).toBe(10000);
    expect(line?.killsBeforeMutation).toBe(100);
  });

  it('sans mutation : rien « avant »', () => {
    const w = new Weapon(WEAPONS.burningAura);
    w.totalDamage = 500;
    const [line] = buildDamageReport([w]);
    expect(line?.mutation).toBeNull();
    expect(line?.damageBeforeMutation).toBe(0);
  });
});

describe('Éveil dans le profil', () => {
  it('Éveil : révélé par une partie terminée, compté à part, et relu dans la sauvegarde', () => {
    const piercing = WEAPONS.arcaneBolt.mutations?.[0];
    if (!piercing) throw new Error();
    const weapon = new Weapon(WEAPONS.arcaneBolt);
    weapon.setMutation(piercing);
    weapon.setSuperMutation(piercing.superMutation);
    weapon.totalDamage = 1000;
    weapon.kills = 10;
    weapon.awaken();
    weapon.totalDamage = 1500;
    weapon.kills = 14;
    const profile = emptyProfile();
    recordRun(profile, report({ weapons: buildDamageReport([weapon]) }));
    const saved = parseProfile(JSON.parse(JSON.stringify(serializeProfile(profile))));
    const sheet = variantsOf(WEAPONS.arcaneBolt).find((v) => v.awakening);
    if (!sheet) throw new Error();
    expect(isAwakeningPlayed(saved, WEAPONS.arcaneBolt, sheet)).toBe(true);
    const variants = saved.weapons.arcaneBolt?.variants ?? {};
    expect(variants[awakeningKey('piercingBolt')]).toEqual({ runs: 1, damage: 500, kills: 4 });
    // La super mutation garde son total : l'Éveil en est une part
    expect(variants[superKey('piercingBolt')]).toEqual({ runs: 1, damage: 1500, kills: 14 });
  });
});
