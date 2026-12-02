import { describe, expect, it } from 'vitest';
import { ENEMY_TYPES } from '../src/data/enemies';
import { ENEMY_SPRITES } from '../src/data/sprites';
import { DUNGEON } from '../src/data/stages';
import { GameScene } from '../src/scenes/GameScene';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const SPLITTER = ENEMY_TYPES.splitter;
const CHILD = ENEMY_TYPES.splitterChild;

/** Partie sans armes, avec un Diviseur loin du joueur (vague ×`hpMult`). */
function sceneWithSplitter(hpMult = 1) {
  const scene = new GameScene(makeHeadlessDeps().deps, 1234, {});
  scene.weapons.length = 0;
  scene.enter();
  const e = scene.enemies.acquire();
  if (!e) throw new Error();
  e.spawn(SPLITTER, scene.player.x + 300, scene.player.y, hpMult, 1.2, 1.1);
  return { scene, e };
}

/** Tue `e` comme une arme le ferait (règle privée de la partie, appelée par son nom). */
function kill(scene: GameScene, e: (typeof scene.enemies.items)[number]) {
  scene['killEnemy'](e);
  expect(e.active).toBe(false);
}

const children = (scene: GameScene) =>
  scene.enemies.items.filter((x) => x.active && x.type === CHILD);

describe('Diviseur (0.4, bloc B)', () => {
  it('fiche validée : parent 70 PV, 2 enfants de 20 PV plus rapides', () => {
    expect(SPLITTER).toMatchObject({ hp: 70, speed: 80, contactDamage: 8, xp: 2, radius: 18 });
    expect(SPLITTER.splits).toEqual({ into: 'splitterChild', count: 2, burst: 150 });
    expect(CHILD).toMatchObject({ hp: 20, speed: 115, contactDamage: 4, xp: 1, radius: 10 });
    expect('splits' in CHILD).toBe(false);
    expect('goldChance' in CHILD).toBe(false);
  });

  it('le parent dans les vagues dès 14:00, jamais les enfants seuls ; siamois, goblin en secours', () => {
    expect(DUNGEON.waves.some((w) => w.weights.some(([x]) => x === SPLITTER))).toBe(true);
    expect(DUNGEON.waves.some((w) => w.weights.some(([x]) => x === CHILD))).toBe(false);
    expect('preview' in CHILD).toBe(false); // pas de bouton F2 pour les enfants seuls
    expect(ENEMY_SPRITES.splitter?.idle).toBe('splitter_demon_idle_anim');
    expect(ENEMY_SPRITES.splitterChild?.idle).toBe('splitter_child_idle_anim');
  });

  it('à sa mort : 2 enfants avec les multiplicateurs de sa vague, lancés vers l’extérieur', () => {
    const { scene, e } = sceneWithSplitter(2);
    const kills = scene.kills;
    kill(scene, e);
    const kids = children(scene);
    expect(kids).toHaveLength(2);
    for (const k of kids) {
      expect(k.maxHp).toBe(CHILD.hp * 2);
      expect(k.speedMult).toBe(1.2);
      expect(k.damageMult).toBe(1.1);
    }
    const [a, b] = kids;
    if (!a || !b) throw new Error();
    // Partis dans des directions opposées
    expect(a.vx * b.vx + a.vy * b.vy).toBeLessThan(0);
    expect(scene.kills).toBe(kills + 1);
  });

  it('les enfants ne se divisent pas', () => {
    const { scene, e } = sceneWithSplitter();
    kill(scene, e);
    for (const k of children(scene)) kill(scene, k);
    expect(children(scene)).toHaveLength(0);
    expect(scene.enemies.items.some((x) => x.active && x.type === SPLITTER)).toBe(false);
  });
});
