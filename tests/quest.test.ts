import { describe, expect, it } from 'vitest';
import { fakeCanvasContext } from '../sim/fakeCanvas';
import { makeHeadlessDeps } from '../sim/headlessDeps';
import { Rng } from '../src/core/math';
import { QUEST, SHRINES, SITES } from '../src/data/quest';
import { roofOpacity } from '../src/scenes/game/cryptRender';
import { Quest } from '../src/scenes/game/Quest';
import { GameScene } from '../src/scenes/GameScene';

const DT = 1 / 60;

describe('Quest', () => {
  it('seulement au cran IV, à 6:00, une seule fois', () => {
    const q = new Quest();
    expect(q.isDue(QUEST.curse - 1, QUEST.at)).toBe(false);
    expect(q.isDue(QUEST.curse, QUEST.at - 1)).toBe(false);
    expect(q.isDue(QUEST.curse, QUEST.at)).toBe(true);
    expect(q.open(0, 0, new Rng(1), QUEST.at)).toBe(true);
    expect(q.isDue(QUEST.curse, QUEST.at)).toBe(false);
    expect(q.open(0, 0, new Rng(1), QUEST.at)).toBe(false);
  });

  it('crypte à portée du joueur, sanctuaires loin les uns des autres', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const q = new Quest();
      q.open(500, -300, new Rng(seed), 0);
      const [crypt, ...shrines] = q.sites;
      if (!crypt) throw new Error();
      expect(Math.hypot(crypt.x - 500, crypt.y + 300)).toBeCloseTo(QUEST.cryptDistance);
      expect(shrines.map((s) => s.id)).toEqual(SHRINES);
      for (const s of shrines) {
        expect(Math.hypot(s.x - crypt.x, s.y - crypt.y)).toBeCloseTo(QUEST.shrineDistance);
        for (const o of shrines) {
          if (o !== s) expect(Math.hypot(s.x - o.x, s.y - o.y)).toBeGreaterThan(3000);
        }
      }
    }
  });
});

describe('quête en partie', () => {
  const play = (curse: number) => {
    const scene = new GameScene(makeHeadlessDeps().deps, 7, { curse });
    scene.enter();
    scene.applyDevAction({ kind: 'time', seconds: QUEST.at });
    scene.update(DT);
    return scene;
  };

  it('ouverte au cran IV, pas en dessous ; le rendu passe', () => {
    expect(play(3).quest.isOpen).toBe(false);
    const scene = play(4);
    expect(scene.quest.sites).toHaveLength(4);
    const crypt = scene.quest.sites[0];
    if (!crypt) throw new Error();
    expect(() => scene.render(fakeCanvasContext(), 1)).not.toThrow();
    scene.player.x = crypt.x;
    scene.player.y = crypt.y + 100;
    expect(() => scene.render(fakeCanvasContext(), 1)).not.toThrow();
  });

  it('chaque bâtiment a un nom et des tuiles', () => {
    for (const def of Object.values(SITES)) {
      expect(def.name).not.toBe('');
      // La crypte est peinte à part (data/crypt.ts)
      if (def !== SITES.crypt) expect(def.tiles.length).toBeGreaterThan(0);
    }
  });
});

describe('crypte — murs', () => {
  const open = () => {
    const q = new Quest();
    q.open(0, 0, new Rng(3), 0);
    const crypt = q.sites[0];
    if (!crypt) throw new Error();
    return { q, x: crypt.x, y: crypt.y };
  };
  const RADIUS = 16;

  /** Marche en ligne droite, murs compris ; renvoie l'arrivée. */
  const walk = (from: [number, number], dir: [number, number], steps: number, key = false) => {
    const { q, x, y } = open();
    q.hasKey = key;
    const body = { x: x + from[0], y: y + from[1] };
    for (let i = 0; i < steps; i++) {
      body.x += dir[0] * 3.4;
      body.y += dir[1] * 3.4;
      q.keepOut(body, RADIUS);
    }
    return { x: body.x - x, y: body.y - y };
  };

  const HALF = 32 * 7;

  it('porte fermée : on bute dessus ; avec la clé, on entre jusqu’au mur du fond', () => {
    expect(walk([0, 500], [0, -1], 300).y).toBeCloseTo(HALF + RADIUS);
    const end = walk([0, 500], [0, -1], 300, true);
    expect(end.x).toBeCloseTo(0);
    expect(end.y).toBeCloseTo(-5 * 32 + RADIUS);
  });

  it('un mur arrête', () => {
    expect(walk([-90, 500], [0, -1], 300, true).y).toBeCloseTo(HALF + RADIUS);
    expect(walk([-600, -100], [1, 0], 300).x).toBeCloseTo(-HALF - RADIUS);
  });

  it('rien ne tombe sous la crypte fermée ; ouverte, la salle est permise', () => {
    const { q, x, y } = open();
    const p = { x, y };
    q.keepReachable(p);
    expect(Math.abs(p.x - x) >= 256 || p.y - y >= 256 || y - p.y >= 288).toBe(true);
    q.hasKey = true;
    const p2 = { x, y };
    q.keepReachable(p2);
    expect(p2).toEqual({ x, y });
  });

  it('le toit cache tout de dehors, rien de dedans', () => {
    expect(roofOpacity(0, 0)).toBe(0);
    expect(roofOpacity(0, 240)).toBe(1);
  });

  it('rituel : 3 bougies, la clé et l’Œil mort ; en sortir l’annule, 5 s le finissent', () => {
    const { q, x, y } = open();
    const inside = { x, y };
    const away = { x: x + 300, y };
    expect(q.updateRitual(DT, inside, 0)).toBeNull();
    q.candles = 3;
    q.hasKey = true;
    expect(q.updateRitual(DT, inside, 0)).toBeNull();
    q.eyeDead = true;
    expect(q.updateRitual(DT, inside, 0)).toBe('started');
    expect(q.updateRitual(4, inside, 0)).toBe('running');
    expect(q.updateRitual(DT, away, 0)).toBe('cancelled');
    expect(q.ritualProgress).toBe(0);
    q.updateRitual(4, inside, 0);
    expect(q.updateRitual(2, inside, 9)).toBe('done');
    expect(q.ritualDoneAt).toBe(9);
    expect(q.updateRitual(DT, inside, 10)).toBeNull();
  });
});
