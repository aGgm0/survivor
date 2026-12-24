import { describe, expect, it } from 'vitest';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { ULTIS } from '../src/data/ultis';
import { WEAPONS } from '../src/data/weapons';
import { Player } from '../src/entities/Player';
import { Weapon } from '../src/entities/Weapon';
import { KillEnchantments } from '../src/systems/KillEnchantments';
import { UltiState } from '../src/systems/UltiState';
import { rebuildPassiveStats } from '../src/systems/upgrades';

const enchant = (id: string) => {
  const def = ENCHANTMENTS.find((e) => e.id === id);
  if (!def) throw new Error(id);
  return def;
};

function guarded(): Player {
  const player = new Player();
  const { effect } = enchant('guard');
  if (effect.kind === 'guard') player.guard.effect = effect;
  return player;
}

const load = (player: Player, hits = 20) => {
  for (let i = 0; i < hits; i++) player.guard.hit();
};

describe('Carapace et Ferveur', () => {
  it('Carapace niveau 8 : +48 aux deux résistances, 32 % de dégâts en moins', () => {
    const player = new Player();
    rebuildPassiveStats(player, new Map([['carapace', 8]]));
    expect(player.physicalResist).toBe(48);
    expect(player.magicalResist).toBe(48);
    player.takeHit(50, 'physical');
    expect(player.maxHp - player.hp).toBeCloseTo(34, 0);
  });

  it('Ferveur niveau 8 : 90 s / 1,4', () => {
    const player = new Player();
    rebuildPassiveStats(player, new Map([['fervor', 8]]));
    const ulti = new UltiState(ULTIS.rage, 0);
    let t = 0;
    while (!ulti.ready(t)) {
      ulti.charge(0.1, 0, t, player.ultiPct);
      t += 0.1;
    }
    expect(t).toBeCloseTo(90 / 1.4, 0);
  });

  it('retirer le passif retire son bonus', () => {
    const player = new Player();
    rebuildPassiveStats(player, new Map([['fervor', 8]]));
    rebuildPassiveStats(player, new Map());
    expect(player.ultiPct).toBe(0);
  });
});

describe('Garde', () => {
  it('se charge en 20 coups, bloque un gros coup, puis protège 0,5 s', () => {
    const player = guarded();
    load(player, 19);
    expect(player.guard.ready).toBe(false);
    load(player, 1);
    expect(player.takeHit(40, 'physical')).toBe(false);
    player.guard.now = 0.4;
    expect(player.takeHit(40, 'magical')).toBe(false);
    player.guard.now = 0.6;
    expect(player.takeHit(40, 'physical')).toBe(true);
    expect(player.guard.blocked).toBe(1);
    expect(player.hitsTaken).toBe(1);
  });

  it('un petit coup passe sans user le bouclier', () => {
    const player = guarded();
    load(player);
    expect(player.takeHit(5, 'physical')).toBe(true);
    expect(player.guard.ready).toBe(true);
  });

  it('une fois toutes les 10 s au plus ; rien sans arme enchantée', () => {
    const player = guarded();
    load(player);
    player.takeHit(40, 'physical');
    load(player);
    player.guard.now = 9.9;
    expect(player.guard.ready).toBe(false);
    player.guard.now = 10;
    expect(player.guard.ready).toBe(true);
    player.guard.effect = null;
    expect(player.takeHit(40, 'physical')).toBe(true);
  });
});

describe('Catalyse', () => {
  it('un kill de l’arme enchantée compte double, les autres non', () => {
    const kills = new KillEnchantments();
    const w = new Weapon(WEAPONS.sword);
    expect(kills.ultiKills(w)).toBe(1);
    w.setEnchantment(enchant('catalyst'));
    expect(kills.ultiKills(w)).toBe(2);
    expect(kills.ultiKills(null)).toBe(1);
  });

  it('le plafond des kills monte à 1,5 s par seconde', () => {
    const plain = new UltiState(ULTIS.rage, 0);
    const boosted = new UltiState(ULTIS.rage, 0);
    plain.charge(1, 100, 0);
    boosted.charge(1, 100, 0, 0, 1.5);
    expect(plain.fill).toBeCloseTo(2 / 90);
    expect(boosted.fill).toBeCloseTo(2.5 / 90);
  });
});
