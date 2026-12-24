import { describe, expect, it } from 'vitest';
import { RARE_RELIC, RARE_WEAPON, RARE_WEAPONS } from '../src/data/rareWeapons';
import { GameScene } from '../src/scenes/GameScene';
import { makeHeadlessDeps } from '../sim/headlessDeps';

const DT = 1 / 60;

function newScene(runDuration?: number) {
  const { deps, ui } = makeHeadlessDeps();
  const scene = new GameScene(deps, 1234, runDuration ? { runDuration } : {});
  scene.weapons.length = 0;
  scene.enter();
  scene.applyDevAction({ kind: 'god' });
  return { scene, ui };
}

const rare = RARE_WEAPONS[0];
if (!rare) throw new Error();
const steps = (scene: GameScene, seconds: number) => {
  for (let t = 0; t < seconds; t += DT) scene.update(DT);
};

describe('Relique : arme rare au sol', () => {
  it('ne coupe pas le combat ; sa carte s’ouvre quand le joueur marche dessus', () => {
    const { scene } = newScene();
    scene['dropRelic'](rare, scene.player.x + 300, scene.player.y);
    steps(scene, 2);
    expect(scene['choices']).toBeNull();
    scene.player.x = scene.relic.x;
    scene.player.y = scene.relic.y;
    scene.update(DT);
    expect(scene['choices']?.[0]?.kind).toBe('rareWeapon');
    expect(scene.relic.def).toBeNull();
    scene.chooseUpgrade(0);
    expect(scene.weapons[0]?.def).toBe(rare);
    expect(scene.weapons[0]?.level).toBe(RARE_WEAPON.level);
  });

  it('posée sur le joueur : il faut d’abord qu’elle soit arrivée', () => {
    const { scene } = newScene();
    scene['dropRelic'](rare, scene.player.x, scene.player.y);
    steps(scene, RARE_RELIC.wake / 2);
    expect(scene['choices']).toBeNull();
    steps(scene, RARE_RELIC.wake);
    expect(scene['choices']?.[0]?.kind).toBe('rareWeapon');
  });

  it('partie gagnée sans l’avoir ramassée : sa carte d’abord, la victoire ensuite', () => {
    const { scene } = newScene(2);
    scene['dropRelic'](rare, scene.player.x + 300, scene.player.y);
    steps(scene, 2.2);
    expect(scene.isOver).toBe(false);
    expect(scene['choices']?.[0]?.kind).toBe('rareWeapon');
    scene.chooseUpgrade(0);
    steps(scene, 0.1);
    expect(scene.isOver).toBe(true);
  });

  it('lâchée dans une arène : elle attend la sortie, devant le joueur', () => {
    const { scene } = newScene();
    scene['rarePending'] = rare;
    scene.update(DT);
    expect(scene['choices']).toBeNull();
    const d = Math.hypot(scene.relic.x - scene.player.x, scene.relic.y - scene.player.y);
    expect(d).toBeCloseTo(RARE_RELIC.ahead);
  });
});
