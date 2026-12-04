import { describe, expect, it } from 'vitest';
import { PLAYER_BASE } from '../src/data/player';
import { PASSIVES, passiveAmountTotal } from '../src/data/upgrades';
import {
  POST_MUTATION_LEVELS,
  POST_MUTATION_UNLOCK_TIME,
  WEAPONS,
  weaponFinalLevel,
  weaponMaxLevel,
} from '../src/data/weapons';
import { Player } from '../src/entities/Player';
import { Weapon } from '../src/entities/Weapon';
import { applyUpgrade, availableUpgrades, type Build } from '../src/systems/upgrades';

/** Trait arcanique muté (niv 6) dans un build vide */
function mutatedBolt(): { build: Build; bolt: Weapon } {
  const bolt = new Weapon(WEAPONS.arcaneBolt);
  bolt.level = weaponMaxLevel(WEAPONS.arcaneBolt) + 1;
  bolt.mutation = WEAPONS.arcaneBolt.mutations[0];
  const build: Build = { player: new Player(), weapons: [bolt], passiveLevels: new Map() };
  bolt.recompute(build.player);
  return { build, bolt };
}

describe('Niveaux 7 et 8 des armes (après la mutation)', () => {
  it('arme mutée : une carte pour le niveau 7, puis le 8, puis plus rien', () => {
    const { build, bolt } = mutatedBolt();
    expect(weaponFinalLevel(WEAPONS.arcaneBolt)).toBe(8);
    for (const level of [7, 8]) {
      const card = availableUpgrades(build).find((o) => o.kind === 'weaponLevel');
      if (!card) throw new Error(`pas de carte niv ${level}`);
      expect(card.levelText).toBe(`Niv ${level}`);
      applyUpgrade(card, build);
      expect(bolt.level).toBe(level);
    }
    expect(availableUpgrades(build).some((o) => o.kind === 'weaponLevel')).toBe(false);
  });

  it('pas de niveau 7 avant 10:00 (le build n’est pas compté complet pour autant)', () => {
    const { build } = mutatedBolt();
    const late = (t?: number): boolean =>
      availableUpgrades(build, t).some((o) => o.kind === 'weaponLevel');
    expect(late(POST_MUTATION_UNLOCK_TIME - 1)).toBe(false);
    expect(late(POST_MUTATION_UNLOCK_TIME)).toBe(true);
    expect(late()).toBe(true);
  });

  it('niv 7 : dégâts +20 % ; niv 8 : +40 % en tout et taille +10 %', () => {
    const { build, bolt } = mutatedBolt();
    const damage6 = bolt.damage;
    const size6 = bolt.projectileRadius;
    bolt.level = 7;
    bolt.recompute(build.player);
    expect(bolt.damage).toBeCloseTo(damage6 * (1 + (POST_MUTATION_LEVELS[0]?.damagePct ?? 0)));
    bolt.level = 8;
    bolt.recompute(build.player);
    expect(bolt.damage).toBeCloseTo(damage6 * 1.4);
    expect(bolt.projectileRadius).toBeCloseTo(size6 * 1.1);
  });
});

describe('Niveaux 6 à 8 des passifs', () => {
  it('Célérité et Hâte : moitié moins à partir du niveau 6 (+52 % au niveau 8)', () => {
    for (const id of ['swiftness', 'haste']) {
      const p = PASSIVES.find((x) => x.id === id);
      if (!p) throw new Error();
      expect(p.maxLevel).toBe(8);
      expect(passiveAmountTotal(p, 5)).toBeCloseTo(0.4);
      expect(passiveAmountTotal(p, 8)).toBeCloseTo(0.52);
    }
  });

  it('les autres gardent leur bonus : Puissance +80 % au niveau 8', () => {
    const build: Build = { player: new Player(), weapons: [], passiveLevels: new Map() };
    for (let i = 0; i < 8; i++) {
      const card = availableUpgrades(build).find(
        (o) => o.kind === 'passive' && o.passive.id === 'power',
      );
      if (!card) throw new Error();
      applyUpgrade(card, build);
    }
    expect(build.player.damageMult).toBeCloseTo(1.8);
  });

  it('Célérité au niveau 8 : vitesse +52 %', () => {
    const build: Build = { player: new Player(), weapons: [], passiveLevels: new Map() };
    for (let i = 0; i < 8; i++) {
      const card = availableUpgrades(build).find(
        (o) => o.kind === 'passive' && o.passive.id === 'swiftness',
      );
      if (!card) throw new Error();
      applyUpgrade(card, build);
    }
    expect(build.player.speed).toBeCloseTo(PLAYER_BASE.speed * 1.52);
  });
});
