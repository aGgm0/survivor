import type { Camera } from '../core/Camera';
import { clamp, lerp } from '../core/math';
import { Pool } from '../core/Pool';
import { BLADE_RAIN_LOOK } from '../data/feel';
import type { Enemy } from '../entities/Enemy';
import { drawEmberRing } from '../scenes/game/embers';
import type { CircleBody } from './CollisionSystem';

/** Cercles de la pluie de lames en même temps au plus (réserve fixe) */
export const BLADE_STRIKE_POOL_SIZE = 16;
/** Lames tombées dans la même update au plus (effet d'impact) */
const MAX_LANDED = 8;

/** Un cercle marqué au sol : il frappe à `at`. */
export class BladeStrike {
  active = false;
  x = 0;
  y = 0;
  radius = 0;
  /** Marqué à (début de l'annonce), frappe à */
  born = 0;
  at = 0;
  damage = 0;
}

/**
 * Attaques du Champion (donjon du duel) qui ne passent pas par les systèmes déjà là : la pluie de
 * lames (cercles marqués sous le joueur, qui frappent un peu plus tard) et le passage en phase 2
 * (délais raccourcis ; fentes et éventail plus fournis, lus par BossAbilitySystem et
 * EnemyShotSystem). Les règles s'arrêtent là : la scène applique `damage` et joue le ressenti.
 */
export class DuelAbilitySystem {
  readonly strikes = new Pool(BLADE_STRIKE_POOL_SIZE, () => new BladeStrike());
  /** Compteurs de la dernière update (sons, tremblement) */
  rainWarnings = 0;
  phase2Starts = 0;
  /** Lames tombées pendant la dernière update (effet d'impact là où elles tombent) */
  readonly landed: BladeStrike[] = new Array<BladeStrike>(MAX_LANDED);
  landedCount = 0;
  /** Dégâts reçus par le joueur pendant la dernière update */
  damage = 0;

  update(enemies: Pool<Enemy>, now: number, player: Pick<CircleBody, 'x' | 'y' | 'radius'>): void {
    this.rainWarnings = 0;
    this.phase2Starts = 0;
    this.landedCount = 0;
    this.damage = 0;
    for (const e of enemies.items) {
      if (!e.active) continue;
      const phase2 = e.type.phase2;
      if (phase2 && !e.phase2 && e.hp < e.maxHp * phase2.below) {
        e.phase2 = true;
        e.abilityRate = phase2.rate;
        this.phase2Starts++;
      }
      if (e.type.bladeRain) this.updateRain(e, now, player);
    }
    this.updateStrikes(now, player);
  }

  /** Les cercles sont marqués l'un après l'autre là où est le joueur ; jamais pendant une charge. */
  private updateRain(e: Enemy, now: number, player: Pick<CircleBody, 'x' | 'y'>): void {
    const rain = e.type.bladeRain;
    if (!rain) return;
    if (Number.isNaN(e.nextRainAt)) e.nextRainAt = now + rain.firstDelay;
    if (e.rainLeft === 0) {
      if (now < e.nextRainAt || e.chargeState !== 'none' || e.castAt > 0 || e.burstLeft > 0) return;
      e.rainLeft = rain.count;
      e.rainAt = now;
      this.rainWarnings++;
    }
    while (e.rainLeft > 0 && now >= e.rainAt) {
      const s = this.strikes.acquire();
      if (s) {
        s.x = player.x;
        s.y = player.y;
        s.radius = rain.radius;
        s.born = now;
        s.at = now + rain.delay;
        s.damage = rain.damage * e.damageMult;
      }
      e.rainLeft--;
      e.rainAt += rain.gap;
    }
    if (e.rainLeft === 0) e.nextRainAt = now + rain.interval * e.abilityRate;
  }

  private updateStrikes(now: number, player: Pick<CircleBody, 'x' | 'y' | 'radius'>): void {
    for (const s of this.strikes.items) {
      if (!s.active || now < s.at) continue;
      if (Math.hypot(player.x - s.x, player.y - s.y) < s.radius + player.radius)
        this.damage += s.damage;
      if (this.landedCount < MAX_LANDED) this.landed[this.landedCount++] = s;
      this.strikes.release(s);
    }
  }

  /**
   * Cercles marqués, au sol : disque léger, anneau fixe au bord, et un 2e anneau qui grandit
   * jusqu'au bord à l'impact. Dessin seul.
   */
  render(ctx: CanvasRenderingContext2D, camera: Camera, now: number): void {
    const t = BLADE_RAIN_LOOK;
    for (const s of this.strikes.items) {
      if (!s.active) continue;
      if (s.x + s.radius < camera.left || s.x - s.radius > camera.right) continue;
      if (s.y + s.radius < camera.top || s.y - s.radius > camera.bottom) continue;
      const progress = clamp((now - s.born) / (s.at - s.born || 1), 0, 1);
      ctx.globalAlpha = t.fillAlpha;
      ctx.fillStyle = t.fillColor;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      drawEmberRing(ctx, s.x, s.y, s.radius, t.look, now, lerp(t.startAlpha, 1, progress));
      drawEmberRing(ctx, s.x, s.y, Math.max(6, s.radius * progress), t.look, now);
    }
    ctx.globalAlpha = 1;
  }
}
