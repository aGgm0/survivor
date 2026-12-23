import { describe, expect, it } from 'vitest';
import { fakeCanvasContext } from '../sim/fakeCanvas';
import { makeHeadlessDeps } from '../sim/headlessDeps';
import { Rng } from '../src/core/math';
import { CHALLENGES, KEY_CHESTS, QUEST, SHRINES, SITES } from '../src/data/quest';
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
    for (const id of SHRINES) q.done.add(id);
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

describe('défis', () => {
  const open = (seed = 3) => {
    const q = new Quest();
    q.open(0, 0, new Rng(seed), 0);
    return q;
  };
  const at = (p: { x: number; y: number }, hitsTaken = 0) => ({ x: p.x, y: p.y, hitsTaken });

  it('Fontaines : on porte l’eau, un coup en renverse, sous la moitié c’est raté', () => {
    const q = open();
    const spring = q.startOf('fountains');
    const { distance, doses, needed } = CHALLENGES.fountains;
    expect(Math.hypot(q.blood.x - spring.x, q.blood.y - spring.y)).toBeCloseTo(distance);
    expect(q.updateChallenges(DT, at(spring), 0)).toBe('started');
    expect(q.target('fountains')).toBe(q.blood);
    const road = { x: (spring.x + q.blood.x) / 2, y: (spring.y + q.blood.y) / 2 };
    for (let hit = 1; hit <= doses - needed; hit++) {
      expect(q.updateChallenges(DT, at(road, hit), hit)).toBe('spilled');
    }
    // Un coup trop tôt après le dernier ne renverse rien
    expect(q.updateChallenges(DT, at(road, 9), doses - needed + 0.1)).toBeNull();
    expect(q.updateChallenges(DT, at(road, 10), 20)).toBe('failed');
    expect(q.updateChallenges(DT, at(spring), 20.1)).toBeNull(); // un court délai
    expect(q.updateChallenges(DT, at(spring), 30)).toBe('started');
    expect(q.updateChallenges(DT, at(q.blood), 31)).toBe('done');
    expect(q.candles).toBe(1);
    expect(q.target('fountains')).toBeNull();
    expect(q.updateChallenges(DT, at(spring), 40)).toBeNull();
  });

  it('Dalles : dans l’ordre et à temps', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const q = open(seed);
      const { count, stepMin, stepMax, time } = CHALLENGES.slabs;
      expect(q.slabs).toHaveLength(count);
      let length = 0;
      q.slabs.slice(1).forEach((s, i) => {
        const p = q.slabs[i];
        if (!p) throw new Error();
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        expect(d).toBeGreaterThanOrEqual(stepMin);
        expect(d).toBeLessThanOrEqual(stepMax);
        length += d;
      });
      // Faisable même par le plus lent (185 px/s), avec de la marge pour contourner la horde
      expect(length / 185).toBeLessThan(time * 0.7);
      const events = q.slabs.map((s) => q.updateChallenges(DT, at(s), 0));
      expect(events).toEqual(['started', 'step', 'step', 'step', 'step', 'done']);
    }
    const late = open();
    late.updateChallenges(DT, at(late.startOf('slabs')), 0);
    const last = late.slabs[5];
    if (!last) throw new Error();
    expect(late.updateChallenges(DT, at(last), 0)).toBeNull(); // pas la suivante
    expect(late.updateChallenges(CHALLENGES.slabs.time, at(last), 0)).toBe('failed');
  });

  it('coffres scellés : après les 3 défis, un seul a la clé, les autres mordent', () => {
    const keys = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const q = open(seed);
      const crypt = q.crypt;
      if (!crypt) throw new Error();
      expect(q.chests).toHaveLength(KEY_CHESTS.count);
      const first = q.chests[0];
      if (!first) throw new Error();
      expect(q.openChest(first, 0)).toBeNull(); // pas encore là
      for (const id of SHRINES) q.done.add(id);
      let opened = 0;
      for (const chest of q.chests) {
        expect(Math.hypot(chest.x - crypt.x, chest.y - crypt.y)).toBeCloseTo(KEY_CHESTS.distance);
        const found = q.openChest(chest, 5);
        if (found === 'key') {
          keys.add(opened);
          break;
        }
        expect(found).toBe(chest);
        expect(q.openChest(chest, 5)).toBeNull(); // une seule fois
        opened++;
      }
      expect(q.hasKey).toBe(true);
      expect(q.chestsOut).toBe(false);
      expect(q.keyHolder).toBe(q.chests[opened]);
    }
    expect(keys.size).toBe(KEY_CHESTS.count); // jamais toujours le même
  });

  it('un faux coffre lâche une Mimique qui attaque', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 7, {});
    scene.enter();
    scene.applyDevAction({ kind: 'chests' });
    const { quest, player } = scene;
    let traps = 0;
    for (const chest of quest.chests) {
      if (quest.hasKey) break;
      player.x = chest.x;
      player.y = chest.y;
      scene.update(DT);
      if (!quest.hasKey) traps++;
      const biters = scene.enemies.items.filter((e) => e.active && e.type.id === 'mimicBiter');
      expect(biters).toHaveLength(traps);
      expect(() => scene.render(fakeCanvasContext(), 1)).not.toThrow();
    }
    expect(quest.hasKey).toBe(true);
  });

  it('Mimique : elle fuit, on la rattrape ; ratée, elle rentre ; tuée, une bougie', () => {
    const scene = new GameScene(makeHeadlessDeps().deps, 7, {});
    scene.enter();
    scene.applyDevAction({ kind: 'god' });
    scene.applyDevAction({ kind: 'shrine', id: 'lair' });
    const { quest, player } = scene;
    // Sans arme : pas d'XP, donc pas d'écran de level up qui figerait la partie
    (scene.weapons as unknown[]).length = 0;
    const mimic = () => scene.enemies.items.find((e) => e.active && e.type.id === 'mimic');
    const chest = { ...quest.chest };
    scene.update(DT);
    expect(mimic()).toBeUndefined();
    player.x = chest.x;
    player.y = chest.y + 90;
    scene.update(DT);
    const e = mimic();
    if (!e) throw new Error('pas de Mimique');
    expect(quest.active).toBe('lair');
    e.maxHp = e.hp = 1e9;
    // Poursuite à 200 px/s : au contact avant la fin
    let closest = Infinity;
    let farthest = 0;
    for (let i = 0; i < 40 * 60; i++) {
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      player.x += (dx / d) * 200 * DT;
      player.y += (dy / d) * 200 * DT;
      scene.update(DT);
      if (i > 60) closest = Math.min(closest, d);
      farthest = Math.max(farthest, Math.hypot(e.x - chest.x, e.y - chest.y));
    }
    expect(farthest).toBeGreaterThan(400);
    expect(farthest).toBeLessThan(1500);
    expect(closest).toBeLessThan(60);
    for (let i = 0; i < 21 * 60; i++) scene.update(DT);
    expect(quest.active).toBeNull();
    expect(mimic()).toBeUndefined();
    player.x = chest.x;
    player.y = chest.y + 60;
    for (let i = 0; i < 200 && !mimic(); i++) scene.update(DT);
    const again = mimic();
    if (!again) throw new Error();
    again.hp = 0.001;
    scene.applyDevAction({ kind: 'rare', item: 'bomb', drop: false });
    expect(quest.done.has('lair')).toBe(true);
    expect(() => scene.render(fakeCanvasContext(), 1)).not.toThrow();
  });
});
