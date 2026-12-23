import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { RULES, type RuleId } from '../src/data/feats';
import {
  BANISHES_PER_RUN,
  BONUS_REROLLS,
  REROLLS_PER_RUN,
  UPGRADE_CHOICE_COUNT,
} from '../src/data/progression';
import { WEAPONS } from '../src/data/weapons';
import { Player } from '../src/entities/Player';
import { Weapon } from '../src/entities/Weapon';
import { GameScene } from '../src/scenes/GameScene';
import { availableUpgrades, choiceKey, rollReplacement } from '../src/systems/upgrades';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const DT = 1 / 60;
const ALL: ReadonlySet<RuleId> = new Set(RULES.map((r) => r.id));

/** Partie arrêtée sur son 1er level up */
function atLevelUp(rules: ReadonlySet<RuleId>, fourthCard = true) {
  const ctx = makeHeadlessDeps();
  ctx.deps.settings.fourthCard = fourthCard;
  const scene = new GameScene(ctx.deps, 1234, { rules });
  scene.enter();
  scene.gems.drop(scene.player.x, scene.player.y, 15, scene.player.x, scene.player.y);
  for (let i = 0; i < 30 && !scene.isChoosingUpgrade; i++) scene.update(DT);
  expect(scene.isChoosingUpgrade).toBe(true);
  const keys = () => scene.currentChoices.map(choiceKey);
  const banish = (index: number) => {
    ctx.ui.banishClick = true;
    scene.update(DT);
    ctx.ui.click = index;
    scene.update(DT);
  };
  return { ...ctx, scene, keys, banish };
}

describe('règles débloquées — en partie', () => {
  it('sans exploit : 3 cartes, pas de bannissement, relances normales', () => {
    const { scene, ui, keys } = atLevelUp(new Set());
    expect(keys()).toHaveLength(UPGRADE_CHOICE_COUNT);
    expect(scene.rerollsLeft).toBe(REROLLS_PER_RUN);
    expect(ui.banishes).toBeNull();
    // Bannir ne répond pas : le clic prend la carte
    ui.banishClick = true;
    scene.update(DT);
    ui.click = 0;
    scene.update(DT);
    expect(scene.isChoosingUpgrade).toBe(false);
  });

  it('4e carte et relance bonus ; la 4e carte se coupe dans les Options', () => {
    const on = atLevelUp(ALL);
    expect(on.keys()).toHaveLength(4);
    expect(on.scene.rerollsLeft).toBe(REROLLS_PER_RUN + BONUS_REROLLS);
    expect(atLevelUp(ALL, false).keys()).toHaveLength(3);
  });

  it('bannir : la carte est remplacée, les voisines restent, le level up aussi', () => {
    const { scene, ui, keys, banish } = atLevelUp(ALL);
    const before = keys();
    banish(1);
    const after = keys();
    expect(scene.isChoosingUpgrade).toBe(true);
    expect(after).toHaveLength(4);
    expect([after[0], after[2], after[3]]).toEqual([before[0], before[2], before[3]]);
    expect(new Set([...after, before[1]]).size).toBe(5);
    expect(ui.banishes).toEqual({ left: BANISHES_PER_RUN - 1, enabled: true, active: false });
    // Elle ne revient ni à la relance, ni plus tard
    expect(availableUpgrades(scene).map(choiceKey)).not.toContain(before[1]);
  });

  it('2 fois par partie ; ensuite le clic prend la carte', () => {
    const { scene, ui, banish } = atLevelUp(ALL);
    banish(0);
    banish(0);
    expect(scene.banishesLeft).toBe(0);
    expect(ui.banishes?.enabled).toBe(false);
    banish(0);
    expect(scene.banished.size).toBe(BANISHES_PER_RUN);
    expect(scene.isChoosingUpgrade).toBe(false);
  });

  it('recliquer sur Bannir annule : rien n’est retiré', () => {
    const { scene, ui } = atLevelUp(ALL);
    ui.banishClick = true;
    scene.update(DT);
    expect(ui.banishes?.active).toBe(true);
    ui.banishClick = true;
    scene.update(DT);
    expect(ui.banishes?.active).toBe(false);
    ui.click = 0;
    scene.update(DT);
    expect(scene.banished.size).toBe(0);
    expect(scene.isChoosingUpgrade).toBe(false);
  });
});

describe('rollReplacement', () => {
  const build = {
    player: new Player(),
    weapons: [new Weapon(WEAPONS.arcaneBolt)],
    passiveLevels: new Map<string, number>(),
  };
  const options = availableUpgrades(build);
  const passives = options.filter((c) => c.kind === 'passive');

  it('garanties : nouvelle arme, de l’autre type si le build n’en a qu’un', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const others = passives.slice(0, 2);
      const weapon = rollReplacement(options, others, new Rng(seed), true, 1, null);
      expect(weapon?.kind).toBe('newWeapon');
      const typed = rollReplacement(options, others, new Rng(seed), true, 1, 'physical');
      expect(typed?.kind === 'newWeapon' && typed.def.damageType).toBe('physical');
    }
  });

  it('plus rien d’autre que les cartes affichées : null', () => {
    const others = options.slice(0, 2);
    expect(rollReplacement(others, others, new Rng(1), true, 1, null)).toBeNull();
  });
});
