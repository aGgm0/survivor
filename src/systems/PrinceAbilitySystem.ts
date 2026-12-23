import { ABYSS, PRINCE } from '../data/abyss';
import type { Enemy } from '../entities/Enemy';
import type { Abyss } from '../scenes/game/Abyss';
import type { EnemyShotSystem } from './EnemyShotSystem';

type Attack = 'claws' | 'orbs' | 'rifts' | 'eclipse';
/** Attaques à partir de chaque phase, de la plus rare à la plus courante */
const ATTACKS: readonly (readonly [Attack, number])[] = [
  ['eclipse', 2],
  ['rifts', 1],
  ['orbs', 0],
  ['claws', 0],
];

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
  'claws' | 'slash' | 'orbs' | 'ring' | 'rifts' | 'burst' | 'eclipse' | 'phase';

/**
 * Attaques du Prince des démons. Il n'y en a qu'un : son état vit ici plutôt que sur chaque
 * ennemi de la horde. Une attaque à la fois, toujours annoncée ; `clock` est sa propre horloge,
 * arrêtée quand il est figé. La scène applique les dégâts et joue le ressenti.
 */
export class PrinceAbilitySystem {
  clock = 0;
  phase = 0;
  attack: Attack | null = null;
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
  private ringsLeft = 0;
  private ringAngle = 0;
  private shieldUntil = -Infinity;
  private restUntil = 0;
  private readonly nextAt: Record<Attack, number> = { claws: 0, orbs: 0, rifts: 0, eclipse: 0 };

  physicalDamage = 0;
  magicalDamage = 0;
  readonly events: PrinceEvent[] = [];

  start(): void {
    this.clock = 0;
    this.phase = 0;
    this.attack = null;
    this.ringsLeft = 0;
    this.burnUntil = this.shieldUntil = this.slashedAt = -Infinity;
    this.restUntil = PRINCE.firstAttack;
    for (const [name] of ATTACKS) this.nextAt[name] = 0;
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
    if (!e || e.isFrozen(now)) return;
    this.clock += dt;
    this.updateBurn(player);
    this.updatePhase(e, abyss);
    e.shielded = this.clock < this.shieldUntil;
    if (!e.shielded) {
      if (this.attack) this.advance(e, player, abyss, shots);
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

  /** Une phase à la fois : même un énorme coup ne saute pas la suivante. */
  private updatePhase(e: Enemy, abyss: Abyss): void {
    const below = PRINCE.phases[this.phase];
    if (below === undefined || this.clock < this.shieldUntil || e.hp >= e.maxHp * below) return;
    this.phase++;
    this.attack = null;
    this.ringsLeft = 0;
    this.shieldUntil = this.clock + ABYSS.collapse;
    this.restUntil = this.shieldUntil + PRINCE.rest;
    abyss.startPhase(this.phase);
    this.events.push('phase');
  }

  private get rate(): number {
    return this.phase >= PRINCE.phases.length ? PRINCE.lastPhaseRate : 1;
  }

  private choose(e: Enemy, player: Target, abyss: Abyss): void {
    for (const [name, from] of ATTACKS) {
      if (this.phase < from || this.clock < this.nextAt[name]) continue;
      if (name === 'claws') {
        const dist = Math.hypot(player.x - e.x, player.y - e.y);
        if (dist > PRINCE.claws.triggerRange) continue;
      }
      this.begin(name, e, player, abyss);
      return;
    }
  }

  private begin(name: Attack, e: Enemy, player: Target, abyss: Abyss): void {
    this.attack = name;
    this.startedAt = this.clock;
    this.strikeAt = this.clock + PRINCE[name].windup;
    this.nextAt[name] = this.clock + PRINCE[name].interval * this.rate;
    this.events.push(name);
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
    } else {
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

  private advance(e: Enemy, player: Target, abyss: Abyss, shots: EnemyShotSystem): void {
    if (this.clock < this.strikeAt) return;
    switch (this.attack) {
      case 'claws': {
        const dx = player.x - e.x;
        const dy = player.y - e.y;
        const reach = PRINCE.claws.range + player.radius;
        const inFront = dx * this.clawDirX + dy * this.clawDirY >= 0;
        if (inFront && Math.hypot(dx, dy) < reach)
          this.physicalDamage += PRINCE.claws.damage * e.damageMult;
        this.slashedAt = this.clock;
        this.events.push('slash');
        break;
      }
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
      case null:
        return;
    }
    this.attack = null;
    this.restUntil = this.clock + PRINCE.rest * this.rate;
  }

  private updateBurn(player: Target): void {
    if (this.clock >= this.burnUntil || this.clock < this.nextBurnAt || !this.onRift(player))
      return;
    this.nextBurnAt = this.clock + PRINCE.rifts.tick;
    this.magicalDamage += PRINCE.rifts.burnDamage;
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
