import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/data/characters';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ULTIS, ULTI_RULES, type UltiDef } from '../src/data/ultis';
import { GameScene } from '../src/scenes/GameScene';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const DT = 1 / 60;

/** Partie sans arme du joueur, l'ulti prêt (le bot le lance tout de suite), des basiques autour. */
function setup(ulti: UltiDef, enemies = 24) {
  const scene = new GameScene(makeHeadlessDeps().deps, 4321, { ulti, autoUlti: true });
  scene.weapons.length = 0;
  scene.enter();
  scene.ulti.fill = 1;
  for (let i = 0; i < enemies; i++) {
    const a = (i / enemies) * Math.PI * 2;
    const d = 140 + (i % 4) * 50;
    const e = scene.enemies.acquire();
    e?.spawn(ENEMY_TYPES.tank, scene.player.x + Math.cos(a) * d, scene.player.y + Math.sin(a) * d);
    // Figés : ils ne viennent pas mourir sur le joueur (gemmes ramassées = level up, jeu en pause)
    e?.freeze(0, 1000);
  }
  return scene;
}

function run(scene: GameScene, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) scene.update(DT);
}

describe('Ultis (0.5, bloc C)', () => {
  it('chaque perso a son ulti, tous codés, avec son icône', () => {
    const ids = CHARACTERS.map((c) => c.ulti.id);
    expect(new Set(ids).size).toBe(CHARACTERS.length);
    for (const c of CHARACTERS) {
      expect(c.ulti.effect).toBeDefined();
      expect(c.ulti.icon).toBe(`ulti-${c.ulti.id}`);
    }
  });

  const weaponUltis = Object.values(ULTIS).filter((u) => u.effect.kind === 'weapon');
  for (const ulti of weaponUltis) {
    it(`${ulti.name} : frappe, puis son arme disparaît`, () => {
      const scene = setup(ulti);
      run(scene, 0.1);
      expect(scene.ultiWeapons).toHaveLength(1);
      const effect = ulti.effect;
      if (effect.kind !== 'weapon') throw new Error();
      run(scene, effect.duration + effect.linger + 0.2);
      expect(scene.ultiTotalDamage).toBeGreaterThan(0);
      expect(scene.ultiWeapons).toHaveLength(0);
    });
  }

  it('dégâts × multiplicateur de PV de la vague au lancement', () => {
    const early = setup(ULTIS.runicRampart, 0);
    run(early, 0.05);
    const late = new GameScene(makeHeadlessDeps().deps, 4321, {
      ulti: ULTIS.runicRampart,
      autoUlti: true,
    });
    late.weapons.length = 0;
    late.enter();
    // Saut à 15:00 par le menu de test (PV de la vague ×6 et plus)
    late.applyDevAction({ kind: 'time', seconds: 900 });
    late.ulti.fill = 1;
    run(late, 0.05);
    const a = early.ultiWeapons[0]?.damage ?? 0;
    const b = late.ultiWeapons[0]?.damage ?? 0;
    expect(b / a).toBeGreaterThan(5);
  });

  it('Rempart runique : aucun coup ne porte pendant 5 s', () => {
    const scene = setup(ULTIS.runicRampart, 0);
    for (let i = 0; i < 6; i++) {
      scene.enemies.acquire()?.spawn(ENEMY_TYPES.basic, scene.player.x + 10, scene.player.y);
    }
    run(scene, 0.05);
    const hp = scene.player.hp;
    run(scene, 4.5);
    expect(scene.player.hp).toBeGreaterThanOrEqual(hp);
    run(scene, 1);
    expect(scene.player.invulnerable).toBe(false);
  });

  it('Jugement : les ennemis ordinaires à l’écran sont figés 1 s, pas les élites', () => {
    const scene = setup(ULTIS.judgement, 0);
    const basic = scene.enemies.acquire();
    const elite = scene.enemies.acquire();
    basic?.spawn(ENEMY_TYPES.basic, scene.player.x + 600, scene.player.y);
    elite?.spawn(ENEMY_TYPES.basicElite, scene.player.x + 600, scene.player.y + 50);
    run(scene, DT);
    expect(basic?.isFrozen(scene.runTime)).toBe(true);
    expect(elite?.isFrozen(scene.runTime)).toBe(false);
  });

  it('les boss ne prennent que ×0,25 des dégâts d’un ulti', () => {
    expect(ULTI_RULES.bossDamageMult).toBe(0.25);
    const scene = setup(ULTIS.runicRampart, 0);
    run(scene, DT);
    expect(scene.ultiWeapons[0]?.bossDamageMult).toBe(0.25);
  });

  it('Danse des lames : plus rapide pendant 4 s, puis vitesse normale', () => {
    const scene = setup(ULTIS.bladeDance, 0);
    run(scene, DT);
    expect(scene.player.ultiSpeedMult).toBeCloseTo(1.3);
    run(scene, 4.1);
    expect(scene.player.ultiSpeedMult).toBe(1);
  });
});
