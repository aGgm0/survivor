import { describe, expect, it } from 'vitest';
import { ENCHANTMENTS, ENCHANT_BY_PASSIVE } from '../src/data/enchantments';
import { PASSIVES } from '../src/data/upgrades';
import { WEAPONS } from '../src/data/weapons';
import { Player } from '../src/entities/Player';
import { Enemy } from '../src/entities/Enemy';
import { Weapon } from '../src/entities/Weapon';
import { damageEnemy, type HitEvents } from '../src/systems/damage';
import { slowFactor } from '../src/systems/status';
import { KillEnchantments } from '../src/systems/KillEnchantments';
import { ENEMY_TYPES as REAL_TYPES, type EnemyType } from '../src/data/enemies';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import {
  applyUpgrade,
  availableUpgrades,
  enchantWeaponChoices,
  type Build,
} from '../src/systems/upgrades';

function build(passives: [string, number][]): Build {
  return {
    player: new Player(),
    weapons: [new Weapon(WEAPONS.arcaneBolt), new Weapon(WEAPONS.sword)],
    passiveLevels: new Map(passives),
  };
}

const maxOf = (id: string): number => PASSIVES.find((p) => p.id === id)?.maxLevel ?? 0;
const enchantCards = (b: Build) => availableUpgrades(b).filter((c) => c.kind === 'enchant');

describe('enchantements', () => {
  it('un enchantement par passif, chacun lié à un passif qui existe', () => {
    expect(ENCHANTMENTS).toHaveLength(PASSIVES.length);
    for (const p of PASSIVES) expect(ENCHANT_BY_PASSIVE.get(p.id)?.passiveId).toBe(p.id);
  });

  it('la carte n’apparaît qu’au niveau max du passif', () => {
    expect(enchantCards(build([['power', maxOf('power') - 1]]))).toHaveLength(0);
    const cards = enchantCards(build([['power', maxOf('power')]]));
    expect(cards).toHaveLength(1);
    expect(cards[0]?.title).toBe('Critique');
    // Duplicateur : niveau max 4
    expect(enchantCards(build([['duplicator', maxOf('duplicator')]]))).toHaveLength(1);
  });

  it('2e écran : une carte par arme sans enchantement, le choix enchante cette arme', () => {
    const b = build([['power', maxOf('power')]]);
    const enchant = ENCHANT_BY_PASSIVE.get('power');
    if (!enchant) throw new Error('pas de Critique');
    const picks = enchantWeaponChoices(b.weapons, enchant);
    expect(picks).toHaveLength(2);
    const second = picks[1];
    if (!second) throw new Error('pas de 2e carte');
    applyUpgrade(second, b);
    expect(b.weapons[1]?.enchantment).toBe(enchant);
    expect(b.weapons[0]?.enchantment).toBeNull();
    // Arme déjà enchantée : plus proposée
    expect(enchantWeaponChoices(b.weapons, enchant)).toHaveLength(1);
  });

  it('un passif n’enchante qu’une arme ; plus de carte si toutes les armes sont enchantées', () => {
    const b = build([
      ['power', maxOf('power')],
      ['haste', maxOf('haste')],
      ['size', maxOf('size')],
    ]);
    const [w0, w1] = b.weapons;
    if (!w0 || !w1) throw new Error('armes');
    w0.enchantment = ENCHANT_BY_PASSIVE.get('power') ?? null;
    expect(enchantCards(b).map((c) => c.title)).toEqual(['Frénésie', 'Gigantisme']);
    w1.enchantment = ENCHANT_BY_PASSIVE.get('haste') ?? null;
    expect(enchantCards(b)).toHaveLength(0);
  });
});

describe('effets des enchantements (étape 2)', () => {
  const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
  const enchant = (id: string) => ENCHANTMENTS.find((e) => e.id === id) ?? null;

  /** Une arme enchantée (ou pas), stats recalculées */
  function weapon(def: (typeof WEAPONS)[keyof typeof WEAPONS], id: string | null): Weapon {
    const w = new Weapon(def);
    w.enchantment = id ? enchant(id) : null;
    w.recompute(NO_MODS);
    return w;
  }

  /** `n` coups de `amount` sur un ennemi sans résistance et aux PV infinis : les dégâts reçus */
  function hits(w: Weapon, amount: number, n: number): number[] {
    const e = new Enemy(0);
    e.spawn(ENEMY_TYPES.fast, 0, 0);
    e.hp = e.maxHp = 1e9;
    const seen: number[] = [];
    const events: HitEvents = { onHit: (_e, d) => seen.push(d), onKill: () => {} };
    for (let i = 0; i < n; i++) damageEnemy(w, e, amount, events, 1, 0);
    return seen;
  }

  it('Frénésie : délai ×0,85 ; sur les orbes, le délai de re-touche', () => {
    expect(weapon(WEAPONS.arcaneBolt, 'frenzy').cooldown).toBeCloseTo(
      weapon(WEAPONS.arcaneBolt, null).cooldown * 0.85,
    );
    expect(weapon(WEAPONS.runicOrbs, 'frenzy').rehitDelay).toBeCloseTo(
      WEAPONS.runicOrbs.rehitCooldown * 0.85,
    );
    expect(weapon(WEAPONS.runicOrbs, null).rehitDelay).toBe(WEAPONS.runicOrbs.rehitCooldown);
  });

  it('Gigantisme : taille ×1,25', () => {
    expect(weapon(WEAPONS.burningAura, 'giant').radius).toBeCloseTo(
      weapon(WEAPONS.burningAura, null).radius * 1.25,
    );
    expect(weapon(WEAPONS.sword, 'giant').range).toBeCloseTo(
      weapon(WEAPONS.sword, null).range * 1.25,
    );
  });

  it('Critique : environ 15 % des coups à ×2,5', () => {
    const seen = hits(weapon(WEAPONS.sword, 'crit'), 100, 4000);
    const crits = seen.filter((d) => d === 250).length;
    expect(seen.every((d) => d === 100 || d === 250)).toBe(true);
    expect(crits / seen.length).toBeGreaterThan(0.12);
    expect(crits / seen.length).toBeLessThan(0.18);
  });

  it('les critiques et les échos arrivent marqués à l’affichage', () => {
    const kindsOf = (id: string) => {
      const w = weapon(WEAPONS.sword, id);
      const e = new Enemy(0);
      e.spawn(ENEMY_TYPES.fast, 0, 0);
      e.hp = e.maxHp = 1e9;
      const seen = new Map<string, number>();
      const events: HitEvents = {
        onHit: (_e, d, kind) => seen.set(`${kind}:${d}`, 1),
        onKill: () => {},
      };
      for (let i = 0; i < 400; i++) damageEnemy(w, e, 100, events, 1, 0);
      return [...seen.keys()].sort();
    };
    expect(kindsOf('crit')).toEqual(['crit:250', 'direct:100']);
    expect(kindsOf('echo')).toEqual(['direct:100', 'echo:60']);
  });

  it('Élan : +20 % seulement quand le joueur bouge', () => {
    const w = weapon(WEAPONS.sword, 'momentum');
    expect(hits(w, 100, 1)).toEqual([100]);
    w.ownerMoving = true;
    expect(hits(w, 100, 1)).toEqual([120]);
  });

  it('Écho : environ 25 % des coups frappent une 2e fois à ×0,6, sans recul, jamais en chaîne', () => {
    const w = weapon(WEAPONS.sword, 'echo');
    const seen = hits(w, 100, 4000);
    const echoes = seen.filter((d) => d === 60).length;
    expect(seen.every((d) => d === 100 || d === 60)).toBe(true);
    expect(seen.length).toBe(4000 + echoes); // un écho au plus par coup
    expect(echoes / 4000).toBeGreaterThan(0.22);
    expect(echoes / 4000).toBeLessThan(0.28);
  });

  it('sans enchantement : rien ne change, et l’aléatoire de l’arme n’est pas touché', () => {
    const w = weapon(WEAPONS.sword, null);
    const before = w.procRng.next();
    const w2 = weapon(WEAPONS.sword, null);
    w2.ownerMoving = true;
    expect(hits(w2, 100, 50).every((d) => d === 100)).toBe(true);
    expect(w2.procRng.next()).toBe(before);
  });
});

describe('effets des enchantements (étape 3)', () => {
  const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
  const events: HitEvents = { onHit: () => {}, onKill: () => {} };

  function weapon(id: string, now: number): Weapon {
    const w = new Weapon(WEAPONS.sword);
    w.enchantment = ENCHANTMENTS.find((e) => e.id === id) ?? null;
    w.recompute(NO_MODS);
    w.now = now;
    return w;
  }

  function enemy(type: EnemyType = ENEMY_TYPES.fast): Enemy {
    const e = new Enemy(0);
    e.spawn(type, 0, 0);
    e.hp = e.maxHp = 1e9;
    return e;
  }

  it('Étourdissement : fige 0,3 s, puis plus avant 2 s ; jamais les élites', () => {
    const e = enemy();
    damageEnemy(weapon('stun', 10), e, 1, events, 1, 0);
    expect(e.isFrozen(10.2)).toBe(true);
    expect(e.isFrozen(10.31)).toBe(false);
    damageEnemy(weapon('stun', 11), e, 1, events, 1, 0); // trop tôt
    expect(e.isFrozen(11.1)).toBe(false);
    damageEnemy(weapon('stun', 12), e, 1, events, 1, 0);
    expect(e.isFrozen(12.1)).toBe(true);
    const elite = enemy(REAL_TYPES.basicElite);
    damageEnemy(weapon('stun', 10), elite, 1, events, 1, 0);
    expect(elite.isFrozen(10.1)).toBe(false);
  });

  it('Entrave : ralentit de 20 % pendant 1 s ; pas les élites', () => {
    const e = enemy();
    damageEnemy(weapon('snare', 5), e, 1, events, 1, 0);
    expect(slowFactor(e, 5.5)).toBeCloseTo(0.8);
    expect(slowFactor(e, 6.1)).toBe(1);
    const elite = enemy(REAL_TYPES.basicElite);
    damageEnemy(weapon('snare', 5), elite, 1, events, 1, 0);
    expect(slowFactor(elite, 5.5)).toBe(1);
  });

  it('Brise-armure : −10 par coup, −30 au plus, 3 s ; compte pour toutes les armes', () => {
    const e = enemy(REAL_TYPES.tank); // 0 / 50
    const breaker = weapon('armorBreak', 0);
    for (let i = 0; i < 5; i++) damageEnemy(breaker, e, 1, events, 1, 0);
    expect(e.armorBroken(0)).toBe(30);
    expect(e.armorBroken(3.1)).toBe(0);
    // Une autre arme magique profite de la résistance baissée (50 → 20)
    const bolt = new Weapon(WEAPONS.arcaneBolt);
    bolt.recompute(NO_MODS);
    bolt.now = 1;
    const seen: number[] = [];
    damageEnemy(bolt, e, 120, { onHit: (_e, d) => seen.push(d), onKill: () => {} }, 1, 0);
    expect(seen[0]).toBe(100); // 120 × (1 − 20 / 120)
  });
});

describe('effets des enchantements (étape 4)', () => {
  function weapon(id: string | null): Weapon {
    const w = new Weapon(WEAPONS.arcaneBolt);
    w.enchantment = id ? (ENCHANTMENTS.find((e) => e.id === id) ?? null) : null;
    return w;
  }

  it("l'arme du coup fatal est notée sur l'ennemi", () => {
    const w = weapon(null);
    const e = new Enemy(0);
    e.spawn(ENEMY_TYPES.fast, 0, 0);
    damageEnemy(w, e, 1e6, { onHit: () => {}, onKill: () => {} }, 1, 0);
    expect(e.killedBy).toBe(w);
    e.spawn(ENEMY_TYPES.fast, 0, 0);
    expect(e.killedBy).toBeNull();
  });

  it('Vampirisme : +0,5 PV par kill, 3 PV par seconde de partie au plus', () => {
    const k = new KillEnchantments();
    const vamp = weapon('lifesteal');
    let healed = 0;
    for (let i = 0; i < 10; i++) healed += k.lifesteal(vamp, 4.2);
    expect(healed).toBe(3);
    expect(k.lifesteal(vamp, 5.0)).toBe(0.5); // nouvelle seconde
    expect(k.lifesteal(weapon(null), 6)).toBe(0);
    expect(k.lifesteal(null, 6)).toBe(0); // tué sans arme (Bombe)
  });

  it('Moisson : XP ×1,15 sur les kills de son arme seulement', () => {
    const k = new KillEnchantments();
    expect(k.xpMult(weapon('harvest'))).toBe(1.15);
    expect(k.xpMult(weapon('crit'))).toBe(1);
    expect(k.xpMult(null)).toBe(1);
  });
});
