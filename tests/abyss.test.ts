import { WEAPONS } from '../src/data/weapons';
import { Weapon } from '../src/entities/Weapon';
import { damageEnemy } from '../src/systems/damage';
import { PRINCE_ATTACKS, sliceOf, type PrinceAttack } from '../src/systems/PrinceAbilitySystem';
import { describe, expect, it } from 'vitest';
import { makeHeadlessDeps } from '../sim/headlessDeps';
import { fakeCanvasContext } from '../sim/fakeCanvas';
import { ABYSS, PRINCE } from '../src/data/abyss';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { BOSS_DAMAGE_MULT } from '../src/data/combat';
import { ENEMY_TYPES } from '../src/data/enemies';
import { PLAYER_DEATH } from '../src/data/feel';
import { QUEST } from '../src/data/quest';
import { ENEMY_SPRITES, poseOf } from '../src/data/sprites';
import { isRearing } from '../src/systems/FireAbilitySystem';
import type { Enemy } from '../src/entities/Enemy';
import { GameScene } from '../src/scenes/GameScene';
import { Abyss } from '../src/scenes/game/Abyss';

const DT = 1 / 60;

function fight(god = true): { scene: GameScene; boss: Enemy } {
  const scene = new GameScene(makeHeadlessDeps().deps, 7, {});
  scene.enter();
  (scene.weapons as unknown[]).length = 0; // on règle les PV du boss à la main
  scene['god'] = god;
  scene.applyDevAction({ kind: 'abyss' });
  const boss = scene.enemies.items.find((e) => e.active);
  if (!boss) throw new Error();
  return { scene, boss };
}

function run(scene: GameScene, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    scene.update(DT);
    each?.();
  }
}

interface Point {
  x: number;
  y: number;
}

describe('L’autre monde (cran IV)', () => {
  it('le bord se referme peu à peu et garde le joueur dedans', () => {
    const abyss = new Abyss();
    const player = { x: 10, y: 20 };
    expect(abyss.enter(player)).toBe(true);
    expect(abyss.radius).toBe(620);
    abyss.time = 10;
    abyss.startPhase(1);
    expect(abyss.radius).toBe(620);
    abyss.time += ABYSS.collapse / 2;
    expect(abyss.radius).toBeCloseTo(560);
    abyss.time += ABYSS.collapse;
    expect(abyss.radius).toBe(500);
    player.x = ABYSS.x + 2000;
    player.y = ABYSS.y;
    abyss.keepIn(player, 16);
    expect(player.x).toBeCloseTo(ABYSS.x + 484);
    abyss.leave(player);
    expect(player).toEqual({ x: 10, y: 20 });
    expect(abyss.enter(player)).toBe(false); // une fois par partie
  });

  it('seul contre le Prince, le temps de partie est figé, puis retour avec l’or', () => {
    const { scene, boss } = fight();
    const time = scene.stageTime;
    expect(boss.type).toBe(ENEMY_TYPES.demonPrince);
    run(scene, 5);
    expect(scene.enemies.activeCount).toBe(1);
    expect(scene.stageTime).toBeCloseTo(time, 5);
    expect(() => scene.render(fakeCanvasContext(), 1)).not.toThrow();
    const gold = scene.goldEarned;
    scene['killEnemy'](boss);
    scene.update(DT);
    expect(scene.goldEarned).toBeGreaterThanOrEqual(gold + ABYSS.gold);
    expect(scene.abyss.state).toBe('won');
    run(scene, ABYSS.leaveAfter + 0.1);
    expect(scene.isAway).toBe(false);
    expect(Math.abs(scene.player.x)).toBeLessThan(5000);
  });

  it('phases : intouchable pendant l’effondrement, une seule à la fois', () => {
    const { scene, boss } = fight();
    run(scene, 0.5);
    boss.hp = boss.maxHp * 0.1; // un coup énorme passe sous les deux seuils
    scene.update(DT);
    expect(scene.prince.phase).toBe(1);
    expect(boss.untouchable).toBe(true);
    run(scene, ABYSS.collapse - 0.2);
    expect(scene.prince.phase).toBe(1);
    run(scene, 0.4);
    expect(scene.prince.phase).toBe(2);
    run(scene, ABYSS.collapse + 0.1);
    expect(boss.untouchable).toBe(false);
    expect(scene.abyss.radius).toBe(380);
  });

  it('chaque attaque sort à sa phase, et tout se dessine', () => {
    const { scene, boss } = fight();
    const ctx = fakeCanvasContext();
    const seen = new Set<string>();
    const note = () => {
      if (scene.prince.attack) seen.add(scene.prince.attack);
      scene.render(ctx, 1);
    };
    const follow = () => {
      scene.player.x = boss.x + 100;
      scene.player.y = boss.y;
      note();
    };
    run(scene, 14, follow);
    expect([...seen].sort()).toEqual(['claws', 'orbs', 'wall']); // collé à lui : pas de Harpon
    boss.hp = boss.maxHp * 0.5;
    run(scene, 24, follow);
    for (const name of ['rifts', 'scythes', 'mirrors']) expect(seen).toContain(name);
    expect(seen.has('eclipse')).toBe(false);
    boss.hp = boss.maxHp * 0.2;
    run(scene, 30, follow);
    for (const name of ['eclipse', 'blackHole', 'judgment']) expect(seen).toContain(name);
  });

  it('Griffes : seulement devant lui ; toujours annoncées avant le coup', () => {
    for (const [side, hit] of [
      [1, true],
      [-1, false],
    ] as const) {
      const { scene, boss } = fight();
      const { prince, player, abyss } = scene;
      prince['nextAt'].orbs = prince['nextAt'].wall = Infinity;
      prince['restUntil'] = 0;
      const target = { ...bodyOf(player), x: boss.x + 120, y: boss.y };
      prince.update(DT, 0, boss, target, abyss, scene.enemyShots);
      expect(prince.attack).toBe('claws');
      target.x = boss.x + 120 * side; // il a le temps de passer derrière
      let damage = 0;
      for (let t = 0; t < PRINCE.claws.windup + 0.05; t += DT) {
        prince.update(DT, 0, boss, target, abyss, scene.enemyShots);
        damage += prince.physicalDamage;
      }
      expect(damage).toBeCloseTo(hit ? PRINCE.claws.damage * BOSS_DAMAGE_MULT : 0);
      expect(boss.attackFrame).toBeGreaterThanOrEqual(4); // griffes abattues : le coup est parti
    }
  });

  /** Lance un seul sort sur un joueur placé et déplacé par `move` ; dégâts reçus en tout. */
  function cast(
    name: PrinceAttack,
    at: (boss: Point) => Point,
    move: (p: Point, s: GameScene, t: number) => void = () => undefined,
    seconds = 9,
  ) {
    const { scene, boss } = fight();
    const { prince, abyss } = scene;
    boss.x = ABYSS.x;
    boss.y = ABYSS.y - 100;
    prince['restUntil'] = 0;
    prince.force(name);
    const target = { ...bodyOf(scene.player), ...at(boss) };
    let physical = 0;
    let magical = 0;
    for (let t = 0; t < seconds; t += DT) {
      prince.update(DT, 0, boss, target, abyss, scene.enemyShots);
      if (prince.attack === null) prince['restUntil'] = Infinity; // rien d'autre ensuite
      physical += prince.physicalDamage;
      magical += prince.magicalDamage;
      target.x += prince.pullX;
      target.y += prince.pullY;
      move(target, scene, t);
    }
    const unit = BOSS_DAMAGE_MULT;
    return { physical: physical / unit, magical: magical / unit, target, boss };
  }
  const right = (d: number) => (b: Point) => ({ x: b.x + d, y: b.y });

  it('Harpon : touché, on est tiré jusqu’à lui et griffé ; un pas de côté l’évite', () => {
    const { harpoon, claws } = PRINCE;
    const hit = cast('harpoon', right(400));
    expect(hit.physical).toBeCloseTo(harpoon.damage + claws.damage);
    expect(hit.target.x - hit.boss.x).toBeLessThanOrEqual(harpoon.pullTo + 1);
    const dodged = cast('harpoon', right(400), (p, _s, t) => {
      if (t < 0.5) p.y += 170 * DT;
    });
    expect(dodged.physical).toBe(0);
  });

  it('Mur : un seul coup, rien dans le trou, et le trou s’atteint à pied', () => {
    expect(cast('wall', right(0)).magical).toBeCloseTo(PRINCE.wall.damage);
    const walk = cast('wall', right(150), (p, s) => {
      const { wallDirX: dx, wallDirY: dy, wallGap } = s.prince;
      const off = wallGap - ((p.y - ABYSS.y) * dx - (p.x - ABYSS.x) * dy);
      const step = Math.sign(off) * Math.min(Math.abs(off), 170 * DT);
      p.x -= dy * step;
      p.y += dx * step;
    });
    expect(walk.magical).toBe(0);
  });

  it('Faux : immobile on est fauché ; en courant près de lui, jamais', () => {
    expect(cast('scythes', right(150)).magical).toBeGreaterThan(0);
    const run = cast('scythes', right(150), (p, s) => {
      if (!s.prince.spinning) return;
      const { x, y } = ABYSS;
      const a = Math.atan2(p.y - (y - 100), p.x - x) + (s.prince.scytheSpin * 170 * DT) / 150;
      p.x = x + Math.cos(a) * 150;
      p.y = y - 100 + Math.sin(a) * 150;
    });
    expect(run.magical).toBe(0);
  });

  it('Reflets : fuir le vrai sauve ; aller vers lui coûte ses griffes', () => {
    const go = (way: number) => (p: Point, s: GameScene, t: number) => {
      const b = s.enemies.items.find((e) => e.active);
      if (!b || t < 0.3 || t > 1) return; // 0,3 s pour trouver le bon
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      p.x += ((p.x - b.x) / d) * way * 170 * DT;
      p.y += ((p.y - b.y) / d) * way * 170 * DT;
    };
    const away = cast('mirrors', right(0), go(1));
    expect(away.physical + away.magical).toBe(0);
    expect(cast('mirrors', right(0), go(-1)).physical).toBeCloseTo(PRINCE.claws.damage);
  });

  it('Trou noir : il aspire ; immobile on y passe, en courant vers le bord on en sort', () => {
    const still = cast('blackHole', () => ({ x: ABYSS.x + 200, y: ABYSS.y }));
    expect(still.magical).toBeCloseTo(PRINCE.blackHole.damage);
    expect(still.target.x).toBeCloseTo(ABYSS.x);
    const flee = cast(
      'blackHole',
      () => ({ x: ABYSS.x + 100, y: ABYSS.y }),
      (p) => {
        p.x = Math.min(ABYSS.x + 360, p.x + 185 * DT); // l'île la plus petite, le perso le plus lent
      },
    );
    expect(flee.magical).toBe(0);
  });

  it('Jugement : une part sur deux, puis les autres', () => {
    expect(cast('judgment', () => ({ x: ABYSS.x + 200, y: ABYSS.y })).magical).toBeCloseTo(
      PRINCE.judgment.damage, // immobile : touché par la 1re moitié seulement
    );
    const hop = cast(
      'judgment',
      () => ({ x: ABYSS.x + 200, y: ABYSS.y }),
      (p, s) => {
        if (
          s.prince.attack !== 'judgment' ||
          sliceOf(s.prince.sliceAngle, p) % 2 !== s.prince.sliceTurn
        )
          return;
        const a = Math.atan2(p.y - ABYSS.y, p.x - ABYSS.x) + (170 * DT) / 200;
        p.x = ABYSS.x + Math.cos(a) * 200;
        p.y = ABYSS.y + Math.sin(a) * 200;
      },
    );
    expect(hop.magical).toBe(0);
  });

  it('à 0 PV, il se relève une fois : moitié de ses PV, dégâts ×1,5, sorts rapprochés', () => {
    const { scene, boss } = fight();
    const { prince } = scene;
    const weapon = new Weapon(WEAPONS.arcaneBolt);
    const strike = () =>
      damageEnemy(
        weapon,
        boss,
        1e9,
        { onHit: () => undefined, onKill: (e) => scene['killEnemy'](e) },
        1,
        0,
      );
    run(scene, 0.5);
    const before = boss.damageMult;
    strike(); // d'un seul coup, avant ses phases : il les finit d'abord
    strike(); // plus rien ne le touche
    expect(boss.active).toBe(true);
    expect(boss.untouchable).toBe(true);
    expect(weapon.kills).toBe(0);
    run(scene, 2 * ABYSS.collapse + 0.1);
    expect(prince.rebirthAt).toBeGreaterThan(0);
    expect(prince.reborn).toBe(false);
    run(scene, PRINCE.rebirth.duration, () => {
      expect(boss.untouchable).toBe(!prince.reborn);
      scene.render(fakeCanvasContext(), 1);
    });
    expect(prince.reborn).toBe(true);
    expect(boss.hp).toBeCloseTo(boss.maxHp * PRINCE.rebirth.hp);
    expect(boss.damageMult).toBeCloseTo(before * PRINCE.rebirth.damageMult);
    let casts = 0;
    run(scene, 20, () => {
      casts += prince.events.filter((e) => PRINCE_ATTACKS.some(([name]) => name === e)).length;
    });
    expect(casts).toBeGreaterThan(9);
    strike();
    expect(boss.active).toBe(false); // cette fois, c'est fini
    scene.update(DT);
    expect(scene.abyss.state).toBe('won');
  });

  it('dernière phase : enragé, mais il ne garde pas la pose d’attaque en marchant', () => {
    const { scene, boss } = fight();
    boss.enraged = true;
    const look = ENEMY_SPRITES.demonPrince;
    expect(isRearing(boss)).toBe(false);
    expect(look && poseOf(look, false, true).run).toBe('demon_prince_rage_run_anim');
    expect(scene.isAway).toBe(true);
  });

  it('Orbes : on peut passer entre deux boules à 200 px', () => {
    const { count, shot } = PRINCE.orbs;
    const chord = 2 * 200 * Math.sin(Math.PI / count);
    expect(chord - 2 * shot.radius).toBeGreaterThan(2 * 16 + 20);
  });
});

function bodyOf(p: GameScene['player']) {
  return { x: p.x, y: p.y, radius: p.radius, facingX: p.facingX, facingY: p.facingY };
}

describe('Fin de partie au cran IV', () => {
  /** 20:00 passé, boss de fin mort, quête ouverte ; aucun ennemi ne gêne */
  function afterEye() {
    const { deps } = makeHeadlessDeps();
    const scene = new GameScene(deps, 7, { curse: 4 });
    scene.enter();
    scene.applyDevAction({ kind: 'god' });
    scene.applyDevAction({ kind: 'questKey', eyeDead: false });
    scene.applyDevAction({ kind: 'time', seconds: 1205 });
    scene.update(DT);
    return scene;
  }

  function killPrince(scene: GameScene): void {
    scene.applyDevAction({ kind: 'abyss' });
    const boss = scene.enemies.items.find((e) => e.active);
    if (!boss) throw new Error();
    scene['killEnemy'](boss);
    for (let t = 0; t < ABYSS.leaveAfter + 0.2; t += DT) scene.update(DT);
  }

  it('boss de 20:00 mort : pas de victoire, même après 25:00, mais le rituel est possible', () => {
    const scene = afterEye();
    expect(scene.isOver).toBe(false);
    expect(scene.quest.eyeDead).toBe(true);
    scene.applyDevAction({ kind: 'time', seconds: QUEST.endAt + 5 });
    scene.update(DT);
    expect(scene.isOver).toBe(false);
  });

  it('Prince tué : la partie continue, puis victoire à 25:00 et sans fin possible', () => {
    const scene = afterEye();
    killPrince(scene);
    expect(scene.isAway).toBe(false);
    expect(scene.isOver).toBe(false);
    scene.applyDevAction({ kind: 'time', seconds: QUEST.endAt });
    scene.update(DT);
    expect(scene.result).toMatchObject({ victory: true, endless: false });
    expect(scene['flow'].canContinueEndless).toBe(true);
  });

  it('Prince tué : l’arme prête s’éveille tout de suite, sans level up', () => {
    const scene = afterEye();
    const weapon = scene.weapons[0];
    if (!weapon) throw new Error();
    expect(scene.awakeningUnlocked).toBe(false);
    weapon.level = 8;
    weapon.setMutation(weapon.def.mutations?.[0] ?? null);
    weapon.setSuperMutation(weapon.mutation?.superMutation ?? null);
    weapon.setEnchantment(ENCHANTMENTS[0] ?? null);
    expect(weapon.canAwaken).toBe(true);
    const level = scene.progression.level;
    killPrince(scene);
    expect(scene.awakeningUnlocked).toBe(true);
    expect(scene.isChoosingUpgrade).toBe(true);
    expect(scene.canReroll).toBe(false);
    scene.chooseUpgrade(0);
    expect(weapon.awakening).not.toBeNull();
    expect(scene.isChoosingUpgrade).toBe(false);
    expect(scene.progression.level).toBe(level);
  });

  it('mourir après le Prince garde la victoire, sans proposer le sans fin', () => {
    const scene = afterEye();
    killPrince(scene);
    scene['flow'].playerDied();
    scene['flow'].updateDying(PLAYER_DEATH.duration);
    expect(scene.result?.victory).toBe(true);
    expect(scene['flow'].canContinueEndless).toBe(false);
  });
});
