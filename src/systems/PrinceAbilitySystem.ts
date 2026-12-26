import { ABYSS, PRINCE } from '../data/abyss';
import type { Enemy } from '../entities/Enemy';
import type { Abyss } from '../scenes/game/Abyss';
import type { EnemyShotSystem } from './EnemyShotSystem';

export type PrinceAttack =
  | 'claws'
  | 'orbs'
  | 'harpoon'
  | 'wall'
  | 'rifts'
  | 'scythes'
  | 'mirrors'
  | 'eclipse'
  | 'blackHole'
  | 'judgment';
/** Attaques à partir de chaque phase. Prêtes en même temps : la plus nouvelle passe d'abord. */
export const PRINCE_ATTACKS: readonly (readonly [PrinceAttack, number])[] = [
  ['judgment', 2],
  ['blackHole', 2],
  ['eclipse', 2],
  ['mirrors', 1],
  ['scythes', 1],
  ['rifts', 1],
  ['wall', 0],
  ['harpoon', 0],
  ['orbs', 0],
  ['claws', 0],
];
/** Elles demandent toute l'île : jamais pendant qu'un mur la traverse ou que des failles brûlent */
const NEEDS_ROOM: ReadonlySet<PrinceAttack> = new Set([
  'rifts',
  'wall',
  'scythes',
  'blackHole',
  'judgment',
]);

export interface Rift {
  dirX: number;
  dirY: number;
  length: number;
}

interface Target {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly facingX: number;
  readonly facingY: number;
}

/** Ce que la scène doit faire sentir après une update */
export type PrinceEvent =
  | PrinceAttack
  | 'slash'
  | 'ring'
  | 'burst'
  | 'phase'
  | 'rebirth'
  | 'reborn'
  | 'hook'
  | 'sweep'
  | 'spin'
  | 'shatter'
  | 'implode'
  | 'smite';

/**
 * Attaques du Prince des démons. Il n'y en a qu'un : son état vit ici plutôt que sur chaque
 * ennemi de la horde. Une attaque à la fois, toujours annoncée ; `clock` est sa propre horloge,
 * arrêtée quand il est figé. La scène applique les dégâts et joue le ressenti.
 */
export class PrinceAbilitySystem {
  clock = 0;
  phase = 0;
  attack: PrinceAttack | null = null;
  /** Début de l'annonce en cours, et moment du coup */
  startedAt = 0;
  strikeAt = 0;
  clawDirX = 0;
  clawDirY = 1;
  /** Dernier coup de griffes (dessin de l'entaille) */
  slashedAt = -Infinity;
  readonly rifts: readonly Rift[] = Array.from({ length: PRINCE.rifts.count }, () => ({
    dirX: 0,
    dirY: 0,
    length: 0,
  }));
  riftX = 0;
  riftY = 0;
  /** Les fissures brûlent jusque-là */
  burnUntil = -Infinity;
  private nextBurnAt = 0;
  /** Où il réapparaît (Éclipse) */
  backX = 0;
  backY = 0;
  /** Harpon : direction, bout de la chaîne, et fin de son dessin ; `hooked` : le joueur est tiré */
  hookDirX = 1;
  hookDirY = 0;
  hookX = 0;
  hookY = 0;
  hookUntil = -Infinity;
  hooked = false;
  /** Mur : sens de la marche, place du trou (px de côté depuis le centre), et sa course */
  wallDirX = 1;
  wallDirY = 0;
  wallGap = 0;
  wallAt = 0;
  wallActive = false;
  private wallHit = false;
  /** Faux : angle de la 1re lame, sens, et si elles tournent déjà (sinon : annonce) */
  scytheAngle = 0;
  scytheSpin = 1;
  spinning = false;
  private nextScytheHitAt = 0;
  /** Reflets : les faux Princes (le vrai est l'ennemi lui-même), et leur éclat */
  readonly mirrors = Array.from({ length: PRINCE.mirrors.count - 1 }, () => ({ x: 0, y: 0 }));
  shatteredAt = -Infinity;
  /** Il se relève depuis cette date (−∞ : jamais tombé) ; `reborn` : c'est fait */
  rebirthAt = -Infinity;
  reborn = false;
  /** Trou noir : il aspire (sinon : annonce) ; date de son explosion */
  pulling = false;
  implodedAt = -Infinity;
  /** Jugement : angle de la 1re part, lesquelles brûlent (0 : paires, 1 : impaires), dernier coup */
  sliceAngle = 0;
  sliceTurn = 0;
  smittenAt = -Infinity;
  /** px : déplacement imposé au joueur par cette update (Harpon, Trou noir), appliqué par la scène */
  pullX = 0;
  pullY = 0;
  /** Change la direction d'une attaque à l'autre sans rien tirer au hasard */
  private turn = 0;
  private forced: PrinceAttack | null = null;
  private ringsLeft = 0;
  private ringAngle = 0;
  private shieldUntil = -Infinity;
  private restUntil = 0;
  private readonly nextAt: Record<PrinceAttack, number> = {
    claws: 0,
    orbs: 0,
    harpoon: 0,
    wall: 0,
    rifts: 0,
    scythes: 0,
    mirrors: 0,
    eclipse: 0,
    blackHole: 0,
    judgment: 0,
  };

  physicalDamage = 0;
  magicalDamage = 0;
  readonly events: PrinceEvent[] = [];

  start(): void {
    this.clock = 0;
    this.phase = 0;
    this.attack = null;
    this.turn = 0;
    this.forced = null;
    this.stopSpells();
    this.burnUntil = this.shieldUntil = this.slashedAt = -Infinity;
    this.rebirthAt = -Infinity;
    this.reborn = false;
    this.shatteredAt = this.implodedAt = this.smittenAt = -Infinity;
    this.restUntil = PRINCE.firstAttack;
    for (const [name] of PRINCE_ATTACKS) this.nextAt[name] = 0;
  }

  /** Menu de test : ce sort part dès que possible, quelle que soit la phase. */
  force(name: PrinceAttack): void {
    this.forced = name;
  }

  private stopSpells(): void {
    this.ringsLeft = 0;
    this.hooked = this.wallActive = this.spinning = this.pulling = false;
    this.hookUntil = -Infinity;
  }

  update(
    dt: number,
    now: number,
    e: Enemy | null,
    player: Target,
    abyss: Abyss,
    shots: EnemyShotSystem,
  ): void {
    this.physicalDamage = 0;
    this.magicalDamage = 0;
    this.events.length = 0;
    this.pullX = this.pullY = 0;
    if (!e || e.isFrozen(now)) return;
    this.clock += dt;
    this.updateBurn(player, e.damageMult);
    this.updateWall(dt, e, player, abyss);
    this.updatePhase(e, abyss);
    this.updateRebirth(e);
    e.shielded = this.clock < this.shieldUntil;
    if (!e.shielded) {
      if (this.attack) this.advance(dt, e, player, abyss, shots);
      else if (this.clock >= this.restUntil) this.choose(e, player, abyss);
    }
    const recovering = this.clock - this.slashedAt < PRINCE.claws.recover;
    e.held = e.shielded || this.attack !== null || recovering;
    e.hidden = this.attack === 'eclipse';
    e.enraged = this.phase >= PRINCE.phases.length;
    e.attackFrame = e.held ? this.poseFrame() : -1;
  }

  /** Pose d'attaque : images 0 à 3, griffes qui se lèvent pendant l'annonce ; 4 à 7, le coup. */
  private poseFrame(): number {
    if (this.attack) {
      const progress = (this.clock - this.startedAt) / PRINCE[this.attack].windup;
      return Math.min(3, Math.floor(progress * 4));
    }
    const since = (this.clock - this.slashedAt) / PRINCE.claws.recover;
    return since < 1 ? 4 + Math.floor(since * 4) : 3; // sinon : effondrement, griffes levées
  }

  /**
   * Tombé à 0 PV : il se relève, plus fort. Tombé avant sa dernière phase (un build démesuré) :
   * `updatePhase` lui fait d'abord finir les siennes, l'île rétrécit normalement.
   */
  private updateRebirth(e: Enemy): void {
    const { duration, hp, damageMult } = PRINCE.rebirth;
    if (e.fallen && this.phase >= PRINCE.phases.length && this.clock >= this.shieldUntil) {
      e.fallen = false;
      this.rebirthAt = this.clock;
      this.attack = null;
      this.stopSpells();
      this.burnUntil = -Infinity;
      this.shieldUntil = this.clock + duration;
      this.restUntil = this.shieldUntil + PRINCE.rest * PRINCE.rebirth.rate;
      this.events.push('rebirth');
    }
    if (this.reborn || this.rebirthAt === -Infinity) return;
    const progress = Math.min(1, (this.clock - this.rebirthAt) / duration);
    e.hp = Math.max(1, e.maxHp * hp * progress); // sa barre se remplit sous nos yeux
    if (progress < 1) return;
    this.reborn = true;
    e.damageMult *= damageMult;
    for (const [name] of PRINCE_ATTACKS) this.nextAt[name] = 0; // tous ses sorts sont prêts
    this.events.push('reborn');
  }

  /** Une phase à la fois : même un énorme coup ne saute pas la suivante. */
  private updatePhase(e: Enemy, abyss: Abyss): void {
    const below = PRINCE.phases[this.phase];
    if (below === undefined || this.clock < this.shieldUntil || e.hp >= e.maxHp * below) return;
    this.phase++;
    this.attack = null;
    this.stopSpells();
    this.shieldUntil = this.clock + ABYSS.collapse;
    this.restUntil = this.shieldUntil + PRINCE.rest;
    abyss.startPhase(this.phase);
    this.events.push('phase');
  }

  private get rate(): number {
    if (this.reborn) return PRINCE.rebirth.rate;
    return this.phase >= PRINCE.phases.length ? PRINCE.lastPhaseRate : 1;
  }

  /** Parmi les attaques prêtes, celle qui attend depuis le plus longtemps : elles tournent toutes. */
  private choose(e: Enemy, player: Target, abyss: Abyss): void {
    if (this.forced) {
      const name = this.forced;
      this.forced = null;
      this.begin(name, e, player, abyss);
      return;
    }
    const busy = this.wallActive || this.clock < this.burnUntil;
    const dist = Math.hypot(player.x - e.x, player.y - e.y);
    let best: PrinceAttack | null = null;
    for (const [name, from] of PRINCE_ATTACKS) {
      if (this.phase < from || this.clock < this.nextAt[name]) continue;
      if (busy && NEEDS_ROOM.has(name)) continue;
      if (name === 'claws' && dist > PRINCE.claws.triggerRange) continue;
      if (name === 'harpoon' && (dist < PRINCE.harpoon.minRange || dist > PRINCE.harpoon.range))
        continue;
      if (best === null || this.nextAt[name] < this.nextAt[best]) best = name;
    }
    if (best) this.begin(best, e, player, abyss);
  }

  private begin(name: PrinceAttack, e: Enemy, player: Target, abyss: Abyss): void {
    this.attack = name;
    this.startedAt = this.clock;
    this.strikeAt = this.clock + PRINCE[name].windup;
    this.nextAt[name] = this.clock + PRINCE[name].interval * this.rate;
    this.events.push(name);
    this.turn++;
    const aim = Math.atan2(player.y - e.y, player.x - e.x);
    if (name === 'claws') {
      this.clawDirX = Math.cos(aim);
      this.clawDirY = Math.sin(aim);
    } else if (name === 'orbs') {
      this.ringsLeft = PRINCE.orbs.rings;
      this.ringAngle = aim;
    } else if (name === 'rifts') {
      this.riftX = e.x;
      this.riftY = e.y;
      this.burnUntil = -Infinity;
      for (let i = 0; i < this.rifts.length; i++) {
        const rift = this.rifts[i];
        if (!rift) continue;
        const a = aim + (i / this.rifts.length) * Math.PI * 2;
        rift.dirX = Math.cos(a);
        rift.dirY = Math.sin(a);
        rift.length = toEdge(e.x - ABYSS.x, e.y - ABYSS.y, rift.dirX, rift.dirY, abyss.radius);
      }
    } else if (name === 'harpoon') {
      this.hookDirX = Math.cos(aim);
      this.hookDirY = Math.sin(aim);
      this.hooked = false;
    } else if (name === 'wall') {
      // Angle d'or : jamais deux fois de suite le même bord
      const a = this.turn * 2.4 + 0.6;
      this.wallDirX = Math.cos(a);
      this.wallDirY = Math.sin(a);
      // Trou à côté du joueur, du côté du centre : toujours atteignable à pied
      const across = this.acrossWall(player);
      const side = across > 0 ? -1 : 1;
      this.wallGap = across + side * PRINCE.wall.gapShift;
      this.wallAt = -abyss.radius - PRINCE.wall.thickness;
    } else if (name === 'scythes') {
      // Le joueur part entre les deux lames
      this.scytheAngle = aim + Math.PI / PRINCE.scythes.arms;
      this.scytheSpin = this.turn % 2 === 0 ? 1 : -1;
      this.spinning = false;
    } else if (name === 'mirrors') {
      this.placeMirrors(e, player, abyss);
    } else if (name === 'blackHole') {
      this.pulling = false;
    } else if (name === 'judgment') {
      // Le joueur est au milieu d'une part qui brûle d'abord
      const at = Math.atan2(player.y - ABYSS.y, player.x - ABYSS.x);
      this.sliceAngle = at - Math.PI / PRINCE.judgment.slices;
      this.sliceTurn = 0;
    } else if (name === 'eclipse') {
      const f = Math.hypot(player.facingX, player.facingY) || 1;
      const back = {
        x: player.x - (player.facingX / f) * PRINCE.eclipse.behind,
        y: player.y - (player.facingY / f) * PRINCE.eclipse.behind,
      };
      abyss.keepIn(back, e.type.radius);
      this.backX = back.x;
      this.backY = back.y;
    }
  }

  /** Les 3 Princes tout autour du joueur ; la place du vrai change à chaque fois. */
  private placeMirrors(e: Enemy, player: Target, abyss: Abyss): void {
    const { count, distance } = PRINCE.mirrors;
    const real = (this.turn * 2) % count;
    let fake = 0;
    for (let i = 0; i < count; i++) {
      const a = this.turn * 1.3 + (i / count) * Math.PI * 2;
      const at = { x: player.x + Math.cos(a) * distance, y: player.y + Math.sin(a) * distance };
      abyss.keepIn(at, e.type.radius);
      if (i === real) {
        e.x = at.x;
        e.y = at.y;
        e.syncPrevious();
      } else {
        const mirror = this.mirrors[fake++];
        if (mirror) Object.assign(mirror, at);
      }
    }
    const aim = Math.atan2(player.y - e.y, player.x - e.x);
    this.clawDirX = Math.cos(aim);
    this.clawDirY = Math.sin(aim);
  }

  /** px de côté du joueur par rapport à l'axe du mur */
  private acrossWall(player: Target): number {
    return (player.y - ABYSS.y) * this.wallDirX - (player.x - ABYSS.x) * this.wallDirY;
  }

  /** Mur lancé : il avance tout seul jusqu'à l'autre bord, un seul coup par passage. */
  private updateWall(dt: number, e: Enemy, player: Target, abyss: Abyss): void {
    if (!this.wallActive) return;
    const { speed, thickness, gap, damage } = PRINCE.wall;
    this.wallAt += speed * dt;
    if (this.wallAt > abyss.radius + thickness) {
      this.wallActive = false;
      return;
    }
    const along =
      (player.x - ABYSS.x) * this.wallDirX + (player.y - ABYSS.y) * this.wallDirY - this.wallAt;
    if (this.wallHit || Math.abs(along) > thickness / 2 + player.radius) return;
    // Le centre du joueur dans le trou suffit : frôler un bord n'est pas puni
    if (Math.abs(this.acrossWall(player) - this.wallGap) < gap / 2) return;
    this.wallHit = true;
    this.magicalDamage += damage * e.damageMult;
  }

  /** Griffes : demi-cercle devant lui */
  private strikeClaws(e: Enemy, player: Target): void {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const inFront = dx * this.clawDirX + dy * this.clawDirY >= 0;
    if (inFront && Math.hypot(dx, dy) < PRINCE.claws.range + player.radius)
      this.physicalDamage += PRINCE.claws.damage * e.damageMult;
    this.slashedAt = this.clock;
    this.events.push('slash');
  }

  private advance(
    dt: number,
    e: Enemy,
    player: Target,
    abyss: Abyss,
    shots: EnemyShotSystem,
  ): void {
    if (this.clock < this.strikeAt) return;
    switch (this.attack) {
      case 'claws':
        this.strikeClaws(e, player);
        break;
      case 'orbs': {
        const { count, gap, shot: def } = PRINCE.orbs;
        const step = (Math.PI * 2) / count;
        for (let k = 0; k < count; k++) {
          const shot = shots.shots.acquire();
          const a = this.ringAngle + k * step;
          shot?.fire(def, e.x, e.y, Math.cos(a), Math.sin(a), e.damageMult);
        }
        this.events.push('ring');
        this.ringAngle += step / 2;
        this.ringsLeft--;
        this.strikeAt += gap;
        if (this.ringsLeft > 0) return;
        break;
      }
      case 'rifts':
        if (this.onRift(player)) this.magicalDamage += PRINCE.rifts.damage * e.damageMult;
        this.burnUntil = this.clock + PRINCE.rifts.burn;
        this.nextBurnAt = this.clock + PRINCE.rifts.tick;
        this.events.push('burst');
        break;
      case 'eclipse':
        e.x = this.backX;
        e.y = this.backY;
        e.syncPrevious();
        this.begin('claws', e, player, abyss); // il frappe dès qu'il revient
        return;
      case 'harpoon': {
        const h = PRINCE.harpoon;
        if (!this.hooked) {
          if (this.clock < this.hookUntil) return; // raté : la chaîne revient
          if (this.hookUntil >= this.startedAt) break;
          const dx = player.x - e.x;
          const dy = player.y - e.y;
          const along = dx * this.hookDirX + dy * this.hookDirY;
          const off = Math.abs(dy * this.hookDirX - dx * this.hookDirY);
          this.hooked =
            along > 0 && along < h.range + player.radius && off < h.width / 2 + player.radius;
          const reach = this.hooked
            ? along
            : Math.min(
                h.range,
                toEdge(e.x - ABYSS.x, e.y - ABYSS.y, this.hookDirX, this.hookDirY, abyss.radius),
              );
          this.hookX = e.x + this.hookDirX * reach;
          this.hookY = e.y + this.hookDirY * reach;
          this.hookUntil = this.clock + h.linger;
          this.events.push('hook');
          if (this.hooked) this.physicalDamage += h.damage * e.damageMult;
          return;
        }
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.hypot(dx, dy);
        const step = Math.min(h.pullSpeed * dt, dist - h.pullTo);
        if (step > 0) {
          this.pullX = (dx / dist) * step;
          this.pullY = (dy / dist) * step;
          this.hookX = player.x + this.pullX;
          this.hookY = player.y + this.pullY;
          return;
        }
        this.hooked = false;
        this.hookUntil = -Infinity;
        this.begin('claws', e, player, abyss); // annoncées : on a le temps de repartir
        return;
      }
      case 'wall':
        this.wallActive = true;
        this.wallHit = false;
        this.events.push('sweep');
        break;
      case 'scythes': {
        const s = PRINCE.scythes;
        if (!this.spinning) {
          this.spinning = true;
          this.nextScytheHitAt = this.clock;
          this.events.push('spin');
        }
        this.scytheAngle += s.spin * this.scytheSpin * dt;
        if (this.clock >= this.nextScytheHitAt && this.onScythe(e, player)) {
          this.nextScytheHitAt = this.clock + s.tick;
          this.magicalDamage += s.damage * e.damageMult;
        }
        if (this.clock < this.strikeAt + s.duration) return;
        this.spinning = false;
        break;
      }
      case 'mirrors':
        for (const m of this.mirrors) {
          if (Math.hypot(player.x - m.x, player.y - m.y) < PRINCE.mirrors.radius + player.radius)
            this.magicalDamage += PRINCE.mirrors.damage * e.damageMult;
        }
        this.shatteredAt = this.clock;
        this.events.push('shatter');
        this.strikeClaws(e, player);
        break;
      case 'blackHole': {
        const hole = PRINCE.blackHole;
        this.pulling = true;
        const dx = ABYSS.x - player.x;
        const dy = ABYSS.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (this.clock < this.strikeAt + hole.duration) {
          const step = Math.min(dist, hole.pull * dt);
          this.pullX = dist > 0 ? (dx / dist) * step : 0;
          this.pullY = dist > 0 ? (dy / dist) * step : 0;
          return;
        }
        this.pulling = false;
        this.implodedAt = this.clock;
        this.events.push('implode');
        if (dist < hole.radius + player.radius) this.magicalDamage += hole.damage * e.damageMult;
        break;
      }
      case 'judgment':
        this.smittenAt = this.clock;
        this.events.push('smite');
        if (sliceOf(this.sliceAngle, player) % 2 === this.sliceTurn)
          this.magicalDamage += PRINCE.judgment.damage * e.damageMult;
        if (this.sliceTurn === 0) {
          this.sliceTurn = 1;
          this.startedAt = this.clock;
          this.strikeAt = this.clock + PRINCE.judgment.windup;
          this.events.push('judgment');
          return;
        }
        break;
      case null:
        return;
    }
    this.attack = null;
    this.restUntil = this.clock + PRINCE.rest * this.rate;
  }

  private onScythe(e: Enemy, player: Target): boolean {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const { arms, width } = PRINCE.scythes;
    for (let i = 0; i < arms; i++) {
      const a = this.scytheAngle + (i / arms) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      if (dx * cos + dy * sin > 0 && Math.abs(dy * cos - dx * sin) < width / 2 + player.radius)
        return true;
    }
    return false;
  }

  private updateBurn(player: Target, damageMult: number): void {
    if (this.clock >= this.burnUntil || this.clock < this.nextBurnAt || !this.onRift(player))
      return;
    this.nextBurnAt = this.clock + PRINCE.rifts.tick;
    this.magicalDamage += PRINCE.rifts.burnDamage * damageMult;
  }

  private onRift(player: Target): boolean {
    const reach = PRINCE.rifts.width / 2 + player.radius;
    const dx = player.x - this.riftX;
    const dy = player.y - this.riftY;
    for (const r of this.rifts) {
      const along = Math.min(r.length, Math.max(0, dx * r.dirX + dy * r.dirY));
      if (Math.hypot(dx - r.dirX * along, dy - r.dirY * along) < reach) return true;
    }
    return false;
  }
}

/** Distance de (x, y) au cercle de rayon `radius` centré en 0, dans la direction (dx, dy). */
function toEdge(x: number, y: number, dx: number, dy: number, radius: number): number {
  const b = x * dx + y * dy;
  return Math.max(0, -b + Math.sqrt(Math.max(0, b * b - (x * x + y * y - radius * radius))));
}

/** Part de l'île (0 à `slices` − 1) où se trouve le joueur, à partir de `angle` */
export function sliceOf(angle: number, at: { readonly x: number; readonly y: number }): number {
  const { slices } = PRINCE.judgment;
  const turn = (Math.atan2(at.y - ABYSS.y, at.x - ABYSS.x) - angle) / (Math.PI * 2);
  return Math.floor((turn - Math.floor(turn)) * slices) % slices;
}
