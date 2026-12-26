import { describe, expect, it } from 'vitest';
import { PLAIN_ENEMY_TYPES as ENEMY_TYPES } from '../sim/plainEnemies';
import { Pool } from '../src/core/Pool';
import { WEAPONS } from '../src/data/weapons';
import { Enemy } from '../src/entities/Enemy';
import { Player } from '../src/entities/Player';
import { Projectile, SPLINTER } from '../src/entities/Projectile';
import { Weapon } from '../src/entities/Weapon';
import { CollisionSystem } from '../src/systems/CollisionSystem';
import { IceBowlSystem } from '../src/systems/IceBowlSystem';
import { ProjectileSystem } from '../src/systems/ProjectileSystem';
import { WeaponSystem } from '../src/systems/WeaponSystem';
import { sacrificeSoul, soulCount } from '../src/weapons/scythe';

const NO_MODS = { damageMult: 1, cooldownMult: 1, knockbackMult: 1 };
const DT = 1 / 60;

function awakened(id: keyof typeof WEAPONS, index: number, awake = true): Weapon {
  const def = WEAPONS[id];
  const w = new Weapon(def);
  w.level = 8;
  const mutation = def.mutations[index]!;
  w.setMutation(mutation);
  w.setSuperMutation(mutation.superMutation);
  w.awakened = awake;
  w.recompute(NO_MODS);
  return w;
}

/** Une petite partie : ennemis immortels aux positions données, joueur en (0, 0) */
function world(placed: readonly (readonly [number, number])[]) {
  const enemies = new Pool(100, (i) => new Enemy(i));
  for (const [x, y] of placed) {
    const e = enemies.acquire()!;
    e.spawn(ENEMY_TYPES.basic, x, y);
    e.hp = e.maxHp = 1e9;
  }
  const collisions = new CollisionSystem(100);
  collisions.rebuild(enemies);
  const projectiles = new Pool(20, () => new Projectile());
  const log = { rush: 0, blast: 0 };
  const events = {
    onHit: () => {},
    onKill: () => {},
    onRushHit: () => void log.rush++,
    onOverloadBlast: () => void log.blast++,
  };
  const weapons = new WeaponSystem(100, collisions, projectiles, events);
  const shots = new ProjectileSystem(100, collisions, events);
  return {
    enemies,
    list: enemies.items.filter((e) => e.active),
    collisions,
    weapons,
    shots,
    projectiles,
    log,
    events,
  };
}

describe('Éveils', () => {
  it('Lance du néant : retraverse au retour, avec un bonus plus fort', () => {
    const run = (awake: boolean) => {
      const g = world([[200, 0]]);
      const w = awakened('arcaneBolt', 0, awake);
      const p = g.projectiles.acquire()!;
      p.launch(w, 1, 0, 0, 1, 0);
      const e = g.list[0]!;
      const lost: number[] = [];
      for (let t = 0; t < 3; t += DT) {
        const before = e.hp;
        g.shots.update(DT, g.projectiles);
        if (e.hp < before) lost.push(before - e.hp);
      }
      expect(p.active).toBe(false);
      return lost;
    };
    expect(run(false)).toHaveLength(1);
    const both = run(true);
    expect(both).toHaveLength(2);
    expect(both[1]).toBeGreaterThan(both[0]!);
  });

  it('Surcharge : explose au bout de ses 40 sauts, pas avant', () => {
    const blasts = (count: number) => {
      const g = world(
        Array.from({ length: count }, (_, i) => [60 + (i % 10) * 30, i * 8] as const),
      );
      g.weapons.update(DT, [awakened('chainLightning', 1)], 0, 0, 1);
      return g.log.blast;
    };
    expect(blasts(30)).toBe(0);
    expect(blasts(60)).toBe(1);
  });

  it('Hydre : ruée à 12 têtes, puis retour aux boules de base', () => {
    const g = world(
      Array.from({ length: 12 }, (_, i) => [200 * Math.cos(i), 200 * Math.sin(i)] as const),
    );
    const w = awakened('flail', 1);
    let max = 0;
    let now = 1;
    w.kills = 90; // assez pour toutes les têtes
    for (let t = 0; t < 1.5; t += DT) {
      g.weapons.update(DT, [w], 0, 0, now);
      max = Math.max(max, w.rushHeads);
      now += DT;
    }
    expect(max).toBe(12);
    expect(g.log.rush).toBe(12);
    expect([...w.hydraUntil].every((t) => t === 0)).toBe(true);
  });

  it('Armée des morts : une âme bloque un gros coup, puis plus rien pendant 5 s', () => {
    const w = awakened('soulScythe', 0);
    const g = world([[60, 0]]);
    const { soulGuard } = w.awakening!;
    const e = g.list[0]!;
    e.hp = 1; // tué : ses âmes restent autour du joueur
    g.weapons.update(DT, [w], 0, 0, 1);
    const souls = soulCount(w);
    expect(souls).toBeGreaterThan(0);
    const player = new Player();
    player.soulGuard.effect = soulGuard!;
    player.soulGuard.now = 10;
    player.soulGuard.hit();
    expect(player.takeHit(5, 'physical')).toBe(true); // petit coup : elle attend mieux
    expect(player.takeHit(20, 'physical')).toBe(false);
    expect(sacrificeSoul(w, 0, 0)).toBeGreaterThanOrEqual(0);
    expect(soulCount(w)).toBe(souls - 1);
    player.soulGuard.now = 12;
    player.soulGuard.hit();
    expect(player.takeHit(20, 'physical')).toBe(true);
    player.soulGuard.now = 15.1;
    expect(player.takeHit(20, 'physical')).toBe(false);
  });

  describe('Zéro absolu : bowling', () => {
    function bowl(awake: boolean, moving: boolean) {
      const g = world([
        [30, 0],
        [200, 0],
        [0, 200],
      ]);
      const w = awakened('burningAura', 0, awake);
      const ends: Enemy[] = [];
      let launches = 0;
      const system = new IceBowlSystem(
        100,
        g.collisions,
        g.events,
        () => launches++,
        (e) => ends.push(e),
      );
      const [thrown, pin, aside] = g.list as [Enemy, Enemy, Enemy];
      thrown.freeze(1, 1.5);
      thrown.shatterBy = w;
      const player = new Player();
      player.vx = moving ? 200 : 0;
      for (let t = 1; t < 2.5; t += DT) {
        g.collisions.rebuild(g.enemies);
        system.update(g.enemies, [thrown], t === 1 ? 1 : 0, player, DT, t);
      }
      return { launches, ends, thrown, pin, aside };
    }

    it('marcher dans un gelé le lance : il gèle ce qu’il touche et éclate au bout', () => {
      const { launches, ends, thrown, pin, aside } = bowl(true, true);
      expect(launches).toBe(1);
      expect(thrown.x).toBeGreaterThan(400);
      expect(pin.hp).toBeLessThan(1e9);
      expect(pin.shatterBy).not.toBeNull();
      expect(aside.hp).toBe(1e9);
      expect(ends).toEqual([thrown]);
    });

    it('ni à l’arrêt, ni sans l’Éveil', () => {
      expect(bowl(true, false).launches).toBe(0);
      expect(bowl(false, true).launches).toBe(0);
    });
  });

  it('Feu d’artifice : un ennemi tué par une étincelle en relance, 20 au plus par trait', () => {
    const run = (awake: boolean) => {
      const enemies = new Pool(400, (i) => new Enemy(i));
      for (let i = 0; i < 400; i++) {
        const e = enemies.acquire()!;
        e.spawn(ENEMY_TYPES.basic, (i % 20) * 22, Math.floor(i / 20) * 22 - 220);
        e.hp = 1;
      }
      const collisions = new CollisionSystem(400);
      const projectiles = new Pool(500, () => new Projectile());
      const events = { onHit: () => {}, onKill: (e: Enemy) => enemies.release(e) };
      const shots = new ProjectileSystem(400, collisions, events);
      const w = awakened('arcaneBolt', 1, awake);
      projectiles.acquire()!.launch(w, 1, 0, 0, 1, 0);
      const relaunched = new Set<Projectile>();
      let count = 0;
      for (let t = 0; t < 4; t += DT) {
        collisions.rebuild(enemies);
        shots.update(DT, projectiles);
        for (const p of projectiles.items) {
          const mine = p.active && p.generation > 2;
          if (mine && !relaunched.has(p)) count++;
          if (mine) relaunched.add(p);
          else relaunched.delete(p);
        }
      }
      expect(projectiles.items.some((p) => p.active)).toBe(false); // la chaîne s'arrête
      return count;
    };
    expect(run(false)).toBe(0);
    expect(run(true)).toBeGreaterThan(5);
    expect(run(true)).toBeLessThanOrEqual(20);
  });

  it('Baliste : 6 flèches en étoile à l’explosion', () => {
    const g = world([[5000, 0]]);
    const p = g.projectiles.acquire()!;
    p.launch(awakened('bow', 0), 0.05, 0, 0, 1, 0);
    for (let t = 0; t < 0.1; t += DT) g.shots.update(DT, g.projectiles);
    const star = g.projectiles.items.filter((a) => a.active);
    expect(star).toHaveLength(6);
    expect(star.every((a) => a.generation === SPLINTER)).toBe(true);
  });

  it('Ciel de flèches : les flèches plantées reviennent au joueur', () => {
    const g = world([[150, 0]]);
    const w = awakened('bow', 1);
    let back = 0;
    for (let t = 1; t < 4; t += DT) {
      g.weapons.update(DT, [w], 0, 0, t);
      back = Math.max(back, g.projectiles.items.filter((p) => p.active && p.generation < 0).length);
      for (const p of g.projectiles.items)
        if (p.active && p.generation === 0) g.projectiles.release(p);
      g.shots.update(DT, g.projectiles);
    }
    expect(back).toBeGreaterThan(10);
    expect(g.projectiles.items.some((p) => p.active && p.generation < 0)).toBe(false);
  });

  it('Ogive : aspire 0,5 s avant d’exploser', () => {
    const g = world([[250, 0]]);
    const w = awakened('caltrops', 0);
    let pulled = false;
    let boom = -1;
    let start = -1;
    const weapons = new WeaponSystem(100, g.collisions, g.projectiles, {
      onHit: () => {},
      onKill: () => {},
      onOgivePull: () => void (start = now),
      onOgive: () => void (boom = now),
    });
    let now = 1;
    for (; now < 30 && boom < 0; now += DT) {
      weapons.update(DT, [w], 0, 0, now);
      if (start > 0 && boom < 0 && g.list[0]!.vx < -600) pulled = true;
    }
    expect(pulled).toBe(true);
    expect(boom - start).toBeCloseTo(0.5, 1);
  });

  it('Tempête de fer : les haches en orbite frappent même sans lancer', () => {
    const hits = (awake: boolean) => {
      const g = world([[90, 0]]);
      const w = awakened('throwingAxe', 0, awake);
      w.cooldownTimer = 999;
      for (let t = 1; t < 3; t += DT) g.weapons.update(DT, [w], 0, 0, t);
      return 1e9 - g.list[0]!.hp;
    };
    expect(hits(false)).toBe(0);
    expect(hits(true)).toBeGreaterThan(0);
  });

  it('Forêt vivante : une ronce qui disparaît blesse tout autour d’elle', () => {
    const lost = (awake: boolean) => {
      const w = awakened('caltrops', 1, awake);
      const g = world([[w.radius + 60, 0]]); // hors de la ronce, à portée des épines
      let now = 1;
      for (; now < 1 + w.duration + 1; now += DT) {
        g.weapons.update(DT, [w], 0, 0, now);
        w.cooldownTimer = 999; // une seule ronce
      }
      return 1e9 - g.list[0]!.hp;
    };
    expect(lost(false)).toBe(0);
    expect(lost(true)).toBeGreaterThan(0);
  });

  it('Jugement : toutes les 10 foudres du nuage, toutes les zones sont frappées', () => {
    const g = world(Array.from({ length: 20 }, (_, i) => [i * 15 - 150, 60] as const));
    let bursts = 0;
    const system = new WeaponSystem(100, g.collisions, g.projectiles, {
      onHit: () => {},
      onKill: () => {},
      onStormBurst: () => void bursts++,
    });
    const w = awakened('chainLightning', 0);
    for (let t = 1; t < 8; t += DT) system.update(DT, [w], 0, 0, t); // 7 s à 3 foudres/s
    expect(bursts).toBe(2);
  });

  it('Cœur de soleil : 3 coups par onde au lieu de 2, le 3e à moitié', () => {
    const hits = (awake: boolean) => {
      const g = world([[100, 0]]);
      const w = awakened('burningAura', 1, awake);
      const lost: number[] = [];
      for (let t = 1; t < 1 + w.cooldown + 0.35; t += DT) {
        const before = g.list[0]!.hp;
        g.weapons.update(DT, [w], 0, 0, t);
        if (g.list[0]!.hp < before && w.pulseIndex === 1) lost.push(before - g.list[0]!.hp);
      }
      return lost;
    };
    const plain = hits(false);
    const both = hits(true);
    expect(both.length).toBe(plain.length + 1);
    expect(both[2]! / both[0]!).toBeCloseTo(0.5, 1);
  });

  it('Système solaire : les lunes se jettent sur les ennemis toutes les 6 s', () => {
    const g = world([[300, 0]]);
    const w = awakened('runicOrbs', 0);
    for (let t = 1; t < 9; t += DT) g.weapons.update(DT, [w], 0, 0, t);
    expect(g.log.rush).toBe(2 * w.count * 2); // 2 ruées, 2 lunes par orbe
    expect(g.list[0]!.hp).toBeLessThan(1e9);
  });

  it('Ceinture runique : un trait par orbe, une fois par sortie', () => {
    const g = world([[2000, 0]]);
    const w = awakened('runicOrbs', 1);
    for (let t = 1; t < 3.5; t += DT) g.weapons.update(DT, [w], 0, 0, t);
    const bolts = g.projectiles.items.filter((p) => p.active);
    expect(bolts).toHaveLength(w.count);
    // Vers le joueur, pas vers le bord de l'écran
    expect(bolts.every((p) => p.x * p.vx + p.y * p.vy < 0)).toBe(true);
  });

  /** Une arme de l'Éveil jouée `seconds` s, joueur en (0, 0) tourné vers +x */
  const play = (g: ReturnType<typeof world>, w: Weapon, seconds: number, each = () => {}) => {
    for (let t = 1; t < 1 + seconds; t += DT) {
      g.weapons.update(DT, [w], 0, 0, t, 1, 0);
      each();
    }
  };

  it('Ouragan d’acier : deux tornades qui se touchent en font une géante, qui avale les autres', () => {
    const run = (awake: boolean) => {
      const g = world([]);
      const w = awakened('sword', 0, awake);
      let giants = 0;
      let flying = 0;
      play(g, w, 2.5, () => {
        giants = Math.max(
          giants,
          w.tornadoGiant.reduce((n, v) => n + v, 0),
        );
        flying = [0, 1, 2, 3].filter((i) => w.tornadoes[i * 7 + 6] !== -Infinity).length;
      });
      return [giants, flying];
    };
    expect(run(false)[0]).toBe(0);
    expect(run(true)).toEqual([1, 1]);
  });

  it('Percée céleste : 5 tués d’un coup, le suivant part aussitôt, une fois par seconde', () => {
    const strikes = (killed: number) => {
      const g = world(Array.from({ length: killed }, (_, i) => [60 + i * 20, 0] as const));
      const boss = g.enemies.acquire()!; // reste en vie : il y a toujours une cible
      boss.spawn(ENEMY_TYPES.basic, 300, 0);
      boss.hp = boss.maxHp = 1e9;
      g.collisions.rebuild(g.enemies);
      for (const e of g.list) if (e !== boss) e.hp = 1;
      const w = awakened('sword', 1);
      let n = 0;
      const system = new WeaponSystem(100, g.collisions, g.projectiles, {
        onHit: () => {},
        onKill: (e) => void (e.active = false),
        onCelestial: () => void n++,
      });
      for (let t = 1; t < 1.4; t += DT) system.update(DT, [w], 0, 0, t);
      return n;
    };
    expect(strikes(4)).toBe(1);
    expect(strikes(6)).toBe(2);
  });

  it('Cataclysme : les cercles se referment et touchent de nouveau', () => {
    const hits = (awake: boolean) => {
      const g = world([[100, 0]]);
      const w = awakened('seismicHammer', 0, awake);
      let n = 0;
      let last = g.list[0]!.hp;
      play(g, w, 2.6, () => {
        w.cooldownTimer = 99; // un seul coup de marteau
        if (g.list[0]!.hp < last) n++;
        last = g.list[0]!.hp;
      });
      return n;
    };
    expect(hits(false)).toBe(3);
    expect(hits(true)).toBe(6);
  });

  it('Gouffre : en se refermant, une petite crevasse s’ouvre de chaque côté, une seule fois', () => {
    const closed = (awake: boolean) => {
      const g = world([[200, 0]]);
      let n = 0;
      const system = new WeaponSystem(100, g.collisions, g.projectiles, {
        onHit: () => {},
        onKill: () => {},
        onRiftClose: () => void n++,
      });
      const w = awakened('seismicHammer', 1, awake);
      for (let t = 1; t < 9; t += DT) {
        system.update(DT, [w], 0, 0, t);
        w.cooldownTimer = 99;
      }
      return n;
    };
    expect(closed(false)).toBe(1);
    expect(closed(true)).toBe(3);
  });

  it('Comète : le cratère brûle 4 s là où elle est tombée', () => {
    const lost = (awake: boolean) => {
      const g = world([[400, 0]]); // hors de portée de la boule
      const w = awakened('flail', 0, awake);
      let n = 0;
      let last = g.list[0]!.hp;
      play(g, w, 3.9, () => {
        if (g.list[0]!.hp < last) n++;
        last = g.list[0]!.hp;
      });
      return n;
    };
    expect(lost(false)).toBe(1);
    expect(lost(true)).toBeGreaterThanOrEqual(7);
  });

  it('Aurore : un ennemi tué par le rayon éclate sur ses voisins, sans réaction en chaîne', () => {
    const g = world([[100, 0]]);
    let bursts = 0;
    const system = new WeaponSystem(100, g.collisions, g.projectiles, {
      onHit: () => {},
      onKill: (e) => void (e.active = false),
      onLightBurst: () => void bursts++,
    });
    g.list[0]!.hp = 1;
    const w = awakened('prismaticBeam', 0);
    w.count = 0;
    system.update(DT, [w], 0, 0, 1);
    expect(bursts).toBe(1);
  });

  it('Zénith : la colonne reste 1,5 s et suit sa cible', () => {
    const hits = (awake: boolean) => {
      const g = world([[100, 0]]);
      const w = awakened('prismaticBeam', 1, awake);
      play(g, w, 8, () => {
        g.list[0]!.x = 100; // la cible ne bouge pas
      });
      return { lost: 1e9 - g.list[0]!.hp, x: w.beam!.zenithX };
    };
    expect(hits(true).lost).toBeGreaterThan(hits(false).lost * 1.3);
    // Cible déplacée : la colonne la rejoint
    const g = world([[100, 0]]);
    const w = awakened('prismaticBeam', 1);
    let started = false;
    play(g, w, 4.6, () => {
      if (!started && w.beam!.zenithAt > 0) {
        started = true;
        g.list[0]!.x = 180;
        g.collisions.rebuild(g.enemies);
      }
    });
    expect(started).toBe(true);
    expect(w.beam!.zenithX).toBeCloseTo(180, 0);
  });

  it('La Faucheuse : la faux géante libère des âmes, pas comptées pour la suivante', () => {
    const run = (awake: boolean) => {
      const g = world([[250, 0]]);
      g.list[0]!.hp = 1;
      const w = awakened('soulScythe', 1, awake);
      w.soulsFreed = 10;
      const system = new WeaponSystem(100, g.collisions, g.projectiles, {
        onHit: () => {},
        onKill: (e) => void (e.active = false),
      });
      system.update(DT, [w], 0, 0, 5);
      return [soulCount(w) > 0, w.soulsFreed];
    };
    expect(run(false)).toEqual([false, 0]);
    expect(run(true)).toEqual([true, 0]);
  });

  it('les 24 super mutations ont leur Éveil', () => {
    for (const def of Object.values(WEAPONS))
      for (const m of def.mutations) expect(m.superMutation.awakening, m.name).toBeDefined();
  });
});
