import { describe, expect, it } from 'vitest';
import { Camera } from '../src/core/Camera';
import { Rng } from '../src/core/math';
import type { SfxName } from '../src/data/audio';
import { ENEMY_TYPES } from '../src/data/enemies';
import { PARTICLES, PROC_NUMBERS, RESISTED_NUMBERS } from '../src/data/feel';
import { DEFAULT_SETTINGS } from '../src/data/settings';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Weapon } from '../src/entities/Weapon';
import { Feedback } from '../src/scenes/game/Feedback';
import { DamageNumberSystem } from '../src/systems/DamageNumberSystem';
import { EffectsSystem } from '../src/systems/EffectsSystem';
import { ParticleSystem } from '../src/systems/ParticleSystem';

function setup() {
  const played: SfxName[] = [];
  const held: SfxName[] = [];
  const camera = new Camera();
  const particles = new ParticleSystem(PARTICLES.poolSize, new Rng(1), PARTICLES.drag);
  const damageNumbers = new DamageNumberSystem(new Rng(2));
  const settings = { ...DEFAULT_SETTINGS, damageNumbers: true };
  const feedback = new Feedback(
    {
      camera,
      particles,
      effects: new EffectsSystem(null, null),
      damageNumbers,
      settings: () => settings,
      sfx: { play: (name) => played.push(name), sustain: (name) => held.push(name) },
      now: () => 10,
    },
    3,
  );
  return { feedback, played, held, camera, particles, damageNumbers, settings };
}

describe('Feedback (son, tremblement, particules)', () => {
  it('un coup : son de l’arme, flash et nombre de dégâts', () => {
    const { feedback, played, damageNumbers } = setup();
    const e = new Enemy();
    e.type = ENEMY_TYPES.basic;
    feedback.enemyHit(e, 12, 'direct', new Weapon(WEAPONS.runicOrbs), 0);
    expect(played).toEqual(['orb-hit']);
    expect(e.flashUntil).toBeGreaterThan(10);
    expect(damageNumbers.numbers.activeCount).toBe(1);
  });

  it('Rayon prismatique : bourdonnement tenu avec une cible, à la note de sa forme, rien sans', () => {
    const { feedback, held } = setup();
    const w = new Weapon(WEAPONS.prismaticBeam);
    w.recompute({ damageMult: 1, cooldownMult: 1, knockbackMult: 1 });
    feedback.update(1 / 60, [w], 0, 0);
    expect(held).toEqual([]);
    if (!w.beam) throw new Error('pas de rayon');
    w.beam.mains = 1;
    w.beam.targets[0] = new Enemy();
    feedback.update(1 / 60, [w], 0, 0);
    w.setMutation(WEAPONS.prismaticBeam.mutations[1]);
    feedback.update(1 / 60, [w], 0, 0);
    expect(held).toEqual(['beam-hum', 'focus-hum']);
  });

  it('le poison : ni son ni flash ; nombres coupés dans les Options', () => {
    const { feedback, played, damageNumbers, settings } = setup();
    const e = new Enemy();
    feedback.enemyHit(e, 3, 'poison', new Weapon(WEAPONS.burningAura), 0);
    expect(played).toEqual([]);
    expect(e.flashUntil).toBeLessThan(10);
    settings.damageNumbers = false;
    feedback.enemyHit(e, 3, 'poison', new Weapon(WEAPONS.burningAura), 0);
    expect(damageNumbers.numbers.activeCount).toBe(1);
  });

  it('un coup bien réduit par la résistance : nombre gris ; un coup à peine réduit : blanc', () => {
    const { feedback, damageNumbers } = setup();
    const e = new Enemy();
    const bolt = new Weapon(WEAPONS.arcaneBolt);
    feedback.enemyHit(e, 12, 'direct', bolt, 0.33);
    feedback.enemyHit(e, 12, 'direct', bolt, 0.09);
    const colors = damageNumbers.numbers.items.filter((n) => n.active).map((n) => n.color);
    expect(colors).toEqual([RESISTED_NUMBERS.color, '#ffffff']);
  });

  it('critique : gros nombre rouge, son et gerbe ; écho : petit nombre violet, sans son', () => {
    const { feedback, played, damageNumbers, particles } = setup();
    const e = new Enemy();
    e.type = ENEMY_TYPES.basic;
    const orbs = new Weapon(WEAPONS.runicOrbs);
    feedback.enemyHit(e, 48, 'crit', orbs, 0);
    feedback.enemyHit(e, 12, 'echo', orbs, 0);
    expect(played).toEqual(['orb-hit']);
    expect(particles.activeCount).toBeGreaterThan(0);
    const shown = damageNumbers.numbers.items
      .filter((n) => n.active)
      .map((n) => [n.text, n.color, n.style]);
    expect(shown).toEqual([
      ['48', PROC_NUMBERS.crit.color, 'crit'],
      ['12', PROC_NUMBERS.echo.color, 'echo'],
    ]);
  });

  it('la mort du boss : son du boss, gros tremblement, gerbe d’éclats', () => {
    const { feedback, played, camera, particles } = setup();
    const boss = new Enemy();
    boss.type = ENEMY_TYPES.boss;
    feedback.enemyKilled(boss);
    expect(played).toEqual(['boss-death']);
    expect(camera.trauma).toBeGreaterThan(0.5);
    expect(particles.activeCount).toBeGreaterThan(0);
  });
});
