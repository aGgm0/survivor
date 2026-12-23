import type { Camera } from '../core/Camera';
import { clipFrameIndex } from '../core/EffectSheet';
import { clamp, lerp } from '../core/math';
import type { Pool } from '../core/Pool';
import type { BreathDef } from '../data/enemies';
import { BREATH_LOOK, LEAP_TELEGRAPH } from '../data/feel';
import { BREATH_FX } from '../data/sprites';
import type { Enemy } from '../entities/Enemy';
import { drawEmberRing } from '../scenes/game/embers';
import type { CircleBody } from './CollisionSystem';
import type { GroundFireSystem } from './GroundFireSystem';
import type { WeaponRenderContext } from '../weapons/WeaponBehavior';

/** Bonds qui retombent dans la même update au plus (une Bête de feu à la fois en pratique) */
const MAX_LANDINGS = 4;
const DEG = Math.PI / 180;

/** Ramène un angle (rad) entre -π et π. */
function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Ouverture du cône (degrés) : plus large enragée. */
export function breathAngle(e: Enemy, b: BreathDef): number {
  return e.enraged ? b.rage.angle : b.angle;
}

/** Point de départ du cône : la gueule, devant le centre dans la direction du souffle. */
export function breathOriginX(e: Enemy, b: BreathDef): number {
  return e.x + Math.cos(e.breathDir) * b.mouth.forward;
}
export function breathOriginY(e: Enemy, b: BreathDef): number {
  return e.y - b.mouth.up + Math.sin(e.breathDir) * b.mouth.forward;
}

/**
 * Le joueur est-il dans le cône ? Assez près de la gueule (longueur + son rayon), et dans
 * l'ouverture, élargie de la place qu'il occupe vu de la gueule (son bord suffit).
 */
export function breathHits(
  e: Enemy,
  b: BreathDef,
  playerX: number,
  playerY: number,
  playerRadius: number,
): boolean {
  const dx = playerX - breathOriginX(e, b);
  const dy = playerY - breathOriginY(e, b);
  const dist = Math.hypot(dx, dy);
  if (dist > b.length + playerRadius) return false;
  if (dist <= playerRadius) return true;
  const half = (breathAngle(e, b) / 2) * DEG + Math.asin(playerRadius / dist);
  return Math.abs(wrapAngle(Math.atan2(dy, dx) - e.breathDir)) <= half;
}

/** Bête de feu cabrée (bond, souffle) ou enragée : pose cabrée. */
export function isRearing(e: Enemy): boolean {
  return e.leapState !== 'none' || e.breathState !== 'none' || (e.enraged && !!e.type.breath);
}

/**
 * Attaques de feu de la Bête : traînée de flammes au sol, bond (cercle marqué puis impact et
 * flaque), souffle de feu en cône qui balaie vers le joueur, rage sous 50 % des PV. Comme les
 * autres capacités de boss, chaque attaque est ANNONCÉE avant d'agir. Les règles s'arrêtent là :
 * la scène applique les dégâts (`damage`) et joue le ressenti (compteurs de la dernière update).
 */
export class FireAbilitySystem {
  /** Compteurs de la dernière update (sons, tremblement) */
  leapWarnings = 0;
  breathWarnings = 0;
  breathStarts = 0;
  rageStarts = 0;
  /** Bonds retombés pendant la dernière update (effet d'impact à leur point d'arrivée) */
  readonly landings: Enemy[] = new Array<Enemy>(MAX_LANDINGS);
  landingCount = 0;
  /** Dégâts reçus par le joueur pendant la dernière update (bonds et souffles) */
  damage = 0;
  /** Leur part physique (impact des bonds) ; le reste (souffle) est magique */
  leapDamage = 0;

  update(
    enemies: Pool<Enemy>,
    now: number,
    player: Pick<CircleBody, 'x' | 'y' | 'radius'>,
    fires: GroundFireSystem,
  ): void {
    this.leapWarnings = 0;
    this.breathWarnings = 0;
    this.breathStarts = 0;
    this.rageStarts = 0;
    this.landingCount = 0;
    this.damage = 0;
    this.leapDamage = 0;
    for (const e of enemies.items) {
      if (!e.active || e.isFrozen(now)) continue;
      const breath = e.type.breath;
      if (breath && !e.enraged && e.hp < e.maxHp * breath.rage.below) {
        e.enraged = true;
        this.rageStarts++;
      }
      if (e.type.leap) this.updateLeap(e, now, player, fires);
      if (breath) this.updateBreath(e, breath, now, player, fires);
      if (e.type.trail) this.updateTrail(e, now, fires);
    }
  }

  /** Une flamme sous ses pattes toutes les `every` s, seulement quand elle marche. */
  private updateTrail(e: Enemy, now: number, fires: GroundFireSystem): void {
    const trail = e.type.trail;
    if (!trail || e.leapState !== 'none' || e.breathState !== 'none' || now < e.trailAt) return;
    fires.spawn(trail.fire, e.x, e.y, now, e.damageMult);
    e.trailAt = now + trail.every;
  }

  /** none → crouch (sur place, cercle marqué) → air (saut vers le cercle) → impact → none. */
  private updateLeap(
    e: Enemy,
    now: number,
    player: Pick<CircleBody, 'x' | 'y' | 'radius'>,
    fires: GroundFireSystem,
  ): void {
    const leap = e.type.leap;
    if (!leap) return;
    if (Number.isNaN(e.nextLeapAt)) e.nextLeapAt = now + leap.firstDelay;
    switch (e.leapState) {
      case 'none':
        if (now < e.nextLeapAt || e.breathState !== 'none') return;
        if (Math.hypot(player.x - e.x, player.y - e.y) > leap.triggerRange) return;
        // Point d'arrivée figé MAINTENANT : le cercle montre exactement où elle retombe
        e.leapToX = player.x;
        e.leapToY = player.y;
        e.leapState = 'crouch';
        e.leapAirAt = now + leap.crouch;
        e.leapUntil = now + leap.windup;
        this.leapWarnings++;
        return;
      case 'crouch': {
        if (now < e.leapAirAt) return;
        e.leapState = 'air';
        const air = Math.max(1e-3, e.leapUntil - now);
        e.leapVx = (e.leapToX - e.x) / air;
        e.leapVy = (e.leapToY - e.y) / air;
        return;
      }
      case 'air': {
        if (now < e.leapUntil) return;
        // Pile au centre du cercle annoncé (le pas de temps ne tombe pas juste)
        e.x = e.leapToX;
        e.y = e.leapToY;
        e.vx = 0;
        e.vy = 0;
        e.leapState = 'none';
        e.nextLeapAt = now + leap.interval * e.abilityRate;
        if (Math.hypot(player.x - e.x, player.y - e.y) < leap.radius + player.radius)
          this.damage += leap.damage * e.damageMult;
        this.leapDamage += leap.damage * e.damageMult;
        fires.spawn(leap.puddle, e.x, e.y, now, e.damageMult);
        if (this.landingCount < MAX_LANDINGS) this.landings[this.landingCount++] = e;
      }
    }
  }

  /**
   * none → aim (le cône suit le joueur) → lock (figé, clignote) → fire (souffle qui balaie) →
   * none. Jamais pendant un bond. Enragée : des flammes au sol le long du cône à la fin.
   */
  private updateBreath(
    e: Enemy,
    b: BreathDef,
    now: number,
    player: Pick<CircleBody, 'x' | 'y' | 'radius'>,
    fires: GroundFireSystem,
  ): void {
    if (Number.isNaN(e.nextBreathAt)) e.nextBreathAt = now + b.firstDelay;
    switch (e.breathState) {
      case 'none':
        if (now < e.nextBreathAt || e.leapState !== 'none') return;
        e.breathState = 'aim';
        e.breathUntil = now + b.aim;
        this.aimBreath(e, b, player);
        this.breathWarnings++;
        return;
      case 'aim':
        this.aimBreath(e, b, player);
        if (now < e.breathUntil) return;
        e.breathState = 'lock';
        e.breathUntil = now + b.lock;
        return;
      case 'lock':
        if (now < e.breathUntil) return;
        e.breathState = 'fire';
        e.breathUntil = now + b.duration;
        e.breathLast = now;
        e.breathHitAt = now;
        this.breathStarts++;
        return;
      case 'fire': {
        // Balayage : le cône pivote vers le joueur, sans dépasser `turnSpeed`
        const turn = (e.enraged ? b.rage.turnSpeed : b.turnSpeed) * DEG * (now - e.breathLast);
        const target = Math.atan2(player.y - (e.y - b.mouth.up), player.x - e.x);
        e.breathDir += clamp(wrapAngle(target - e.breathDir), -turn, turn);
        e.breathLast = now;
        if (now >= e.breathHitAt && breathHits(e, b, player.x, player.y, player.radius)) {
          this.damage += b.damage * e.damageMult;
          e.breathHitAt = now + b.tick;
        }
        if (now < e.breathUntil) return;
        e.breathState = 'none';
        e.nextBreathAt = now + b.interval * e.abilityRate;
        if (e.enraged) this.leaveFlames(e, b, now, fires);
      }
    }
  }

  /** Le cône part de la gueule vers le joueur. */
  private aimBreath(e: Enemy, b: BreathDef, player: Pick<CircleBody, 'x' | 'y'>): void {
    e.breathDir = Math.atan2(player.y - (e.y - b.mouth.up), player.x - e.x);
  }

  /** Rage : flammes au sol régulièrement espacées sur l'axe du cône. */
  private leaveFlames(e: Enemy, b: BreathDef, now: number, fires: GroundFireSystem): void {
    const n = b.rage.flames;
    const ox = breathOriginX(e, b);
    // Au sol : la gueule est plus haut que les pattes
    const oy = breathOriginY(e, b) + b.mouth.up;
    for (let k = 1; k <= n; k++) {
      const d = (b.length * k) / (n + 1);
      fires.spawn(
        b.rage.fire,
        ox + Math.cos(e.breathDir) * d,
        oy + Math.sin(e.breathDir) * d,
        now,
        e.damageMult,
      );
    }
  }

  /**
   * Au sol : cercles des bonds et cônes des souffles (annonce puis flammes). Dessin seul (rien
   * n'est modifié).
   */
  render(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    rc: Pick<WeaponRenderContext, 'effects'>,
    enemies: Pool<Enemy>,
    now: number,
  ): void {
    for (const e of enemies.items) {
      if (!e.active) continue;
      const leap = e.leapState !== 'none' ? e.type.leap : undefined;
      if (leap) this.renderLeapTelegraph(ctx, e, leap.radius, leap.windup, now);
      const breath = e.breathState !== 'none' ? e.type.breath : undefined;
      if (!breath) continue;
      const ox = breathOriginX(e, breath);
      const oy = breathOriginY(e, breath);
      if (!this.coneOnScreen(camera, ox, oy, breath.length)) continue;
      if (e.breathState === 'fire') this.renderBreath(ctx, rc, e, breath, ox, oy, now);
      else this.renderBreathTelegraph(ctx, e, breath, ox, oy, now);
    }
    ctx.globalAlpha = 1;
  }

  private coneOnScreen(camera: Camera, x: number, y: number, length: number): boolean {
    return !(
      x + length < camera.left ||
      x - length > camera.right ||
      y + length < camera.top ||
      y - length > camera.bottom
    );
  }

  private renderLeapTelegraph(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    radius: number,
    windup: number,
    now: number,
  ): void {
    const t = LEAP_TELEGRAPH;
    const progress = clamp(1 - (e.leapUntil - now) / windup, 0, 1);
    const x = e.leapToX;
    const y = e.leapToY;
    ctx.globalAlpha = t.fillAlpha;
    ctx.fillStyle = t.fillColor;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    drawEmberRing(ctx, x, y, radius, t.look, now, lerp(t.startAlpha, 1, progress));
    drawEmberRing(ctx, x, y, Math.max(8, radius * progress), t.look, now);
  }

  /** Cône teinté de `alpha` (la zone qui brûle). */
  private fillCone(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    b: BreathDef,
    ox: number,
    oy: number,
    alpha: number,
  ): void {
    const half = (breathAngle(e, b) / 2) * DEG;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = BREATH_LOOK.fillColor;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.arc(ox, oy, b.length, e.breathDir - half, e.breathDir + half);
    ctx.closePath();
    ctx.fill();
  }

  /**
   * Annonce : bords et bout du cône en pointillés de braises, qui suivent le joueur (visée) puis
   * se figent et clignotent (verrou). Pixels calés sur une grille de 2 px, comme les sprites ×2.
   */
  private renderBreathTelegraph(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    b: BreathDef,
    ox: number,
    oy: number,
    now: number,
  ): void {
    const t = BREATH_LOOK;
    const locked = e.breathState === 'lock';
    if (locked && Math.floor(now * t.lockBlink * 2) % 2 === 1) return; // clignote
    this.fillCone(ctx, e, b, ox, oy, t.aimFillAlpha);
    ctx.globalAlpha = locked ? 1 : t.aimAlpha;
    ctx.fillStyle = locked ? t.colors[0] : t.colors[1];
    const half = (breathAngle(e, b) / 2) * DEG;
    const size = t.pixel;
    // Les deux bords
    for (let side = -1; side <= 1; side += 2) {
      const a = e.breathDir + side * half;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      for (let d = t.dotSpacing; d <= b.length; d += t.dotSpacing) {
        this.dot(ctx, ox + cos * d, oy + sin * d, size);
      }
    }
    // L'arc du bout
    const step = t.dotSpacing / b.length;
    for (let a = -half; a <= half; a += step) {
      this.dot(
        ctx,
        ox + Math.cos(e.breathDir + a) * b.length,
        oy + Math.sin(e.breathDir + a) * b.length,
        size,
      );
    }
  }

  private dot(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
    ctx.fillRect(
      Math.round((x - size / 2) / 2) * 2,
      Math.round((y - size / 2) / 2) * 2,
      size,
      size,
    );
  }

  /**
   * Souffle : jets `flamethrower` en éventail de la gueule au bout du cône, et la bouffée
   * `fire-breath` au début (pas de cône teinté dessous : retour de jeu). Sans les effets : le cône
   * teinté, pour voir quand même la zone.
   */
  private renderBreath(
    ctx: CanvasRenderingContext2D,
    rc: Pick<WeaponRenderContext, 'effects'>,
    e: Enemy,
    b: BreathDef,
    ox: number,
    oy: number,
    now: number,
  ): void {
    const fx = BREATH_FX;
    const age = now - (e.breathUntil - b.duration);
    const angle = breathAngle(e, b);
    const jet = rc.effects?.[fx.jet];
    // Sans l'effet (pas encore chargé) : le cône teinté seul
    if (!jet) this.fillCone(ctx, e, b, ox, oy, BREATH_LOOK.fireFillAlpha);
    ctx.globalAlpha = fx.alpha;
    if (jet) {
      const count = Math.max(2, Math.round(angle / fx.jetEvery));
      const reach = jet.clip.bounds[2] - jet.clip.pivotX || 1;
      const thickness = (b.length / reach) * fx.thickness;
      for (let j = 0; j < count; j++) {
        const a = e.breathDir + (-angle / 2 + ((j + 0.5) * angle) / count) * DEG;
        // Chaque jet part d'une image différente, sinon ils ondulent tous ensemble
        const index = clipFrameIndex(jet.clip, age * 1000 + j * 137);
        jet.drawStretched(
          ctx,
          index,
          ox,
          oy,
          ox + Math.cos(a) * b.length,
          oy + Math.sin(a) * b.length,
          thickness,
        );
      }
    }
    const puff = rc.effects?.[fx.puff];
    if (puff && age < fx.puffTime) {
      const reach = puff.clip.bounds[2] - puff.clip.pivotX || 1;
      const index = clipFrameIndex(puff.clip, age * 1000, puff.clip.totalMs / 1000 / fx.puffTime);
      puff.drawStretched(
        ctx,
        index,
        ox,
        oy,
        ox + Math.cos(e.breathDir) * b.length,
        oy + Math.sin(e.breathDir) * b.length,
        (b.length / reach) * fx.thickness,
      );
    }
  }
}
