import { Pool } from '../core/Pool';
import type { Camera } from '../core/Camera';
import type { CasterDef } from '../data/enemies';
import type { Enemy } from '../entities/Enemy';
import { EnemyShot } from '../entities/EnemyShot';
import type { CircleBody } from './CollisionSystem';

/** Projectiles ennemis en même temps au plus (réserve fixe) */
export const ENEMY_SHOT_POOL_SIZE = 200;
/** Traînée : nombre de boules plus petites dessinées derrière, et leur écart (s de trajet) */
const TRAIL = { count: 2, step: 0.04 };

/**
 * Sorts des lanceurs (Chaman) et projectiles ennemis. Un lanceur à portée s'arrête et annonce son
 * sort (`castAt`, dessiné par WorldRenderer), puis lance un projectile vers la position du joueur
 * à ce moment-là. Les projectiles vont tout droit, traversent la horde, et disparaissent au premier
 * contact avec le joueur ou au bout de leur durée. Les règles qui en découlent (dégâts au joueur)
 * sont dans la scène : `update` renvoie les dégâts reçus pendant cette update.
 */
export class EnemyShotSystem {
  readonly shots = new Pool(ENEMY_SHOT_POOL_SIZE, () => new EnemyShot());
  /** Sorts annoncés pendant la dernière update (la scène joue le son) */
  castWarnings = 0;
  /** Type du dernier ennemi qui a annoncé un sort (son propre au Champion) */
  castWarner = '';
  /** Projectiles qui ont touché le joueur pendant la dernière update */
  hits = 0;
  /** Part physique des dégâts renvoyés par la dernière update (lames du Champion) */
  physicalDamage = 0;

  /** Annonces et lancers des lanceurs de sorts. */
  updateCasters(enemies: Pool<Enemy>, now: number, player: Pick<CircleBody, 'x' | 'y'>): void {
    this.castWarnings = 0;
    for (const e of enemies.items) {
      const caster = e.active && !e.isFrozen(now) ? e.type.caster : undefined;
      if (!caster) continue;
      // Rafale en cours (Chaman élite) : les tirs suivants, visés sur le joueur à chaque fois
      if (e.burstLeft > 0 && now >= e.burstAt) {
        e.burstLeft--;
        e.burstAt += caster.burst?.gap ?? 0;
        this.fire(e, caster, player);
      }
      if (e.castAt === 0) {
        // Jamais pendant une charge ni une pluie de lames (Champion) : une attaque à la fois
        if (now < e.nextCastAt || e.chargeState !== 'none' || e.rainLeft > 0) continue;
        if (Math.hypot(player.x - e.x, player.y - e.y) > caster.castRange) continue;
        e.castAt = now + caster.windup;
        this.castWarnings++;
        this.castWarner = e.type.id;
        continue;
      }
      if (now < e.castAt) continue;
      e.castAt = 0;
      e.nextCastAt = now + caster.interval * e.abilityRate;
      e.burstLeft = (caster.burst?.count ?? 1) - 1;
      e.burstAt = now + (caster.burst?.gap ?? 0);
      this.fire(e, caster, player);
    }
  }

  /**
   * Un tir depuis le bout du bâton, vers la position du joueur maintenant. En éventail (Champion) :
   * `fan.count` projectiles étalés sur `fan.spread` degrés, celui du milieu sur le joueur.
   */
  private fire(e: Enemy, caster: CasterDef, player: Pick<CircleBody, 'x' | 'y'>): void {
    const ox = orbX(e, player.x);
    const oy = e.y + caster.orb.y;
    const aim = Math.atan2(player.y - oy, player.x - ox);
    const fan = caster.fan;
    const count = fan ? (e.phase2 && e.type.phase2 ? e.type.phase2.fanCount : fan.count) : 1;
    const spread = fan && count > 1 ? (fan.spread * Math.PI) / 180 : 0;
    for (let k = 0; k < count; k++) {
      const shot = this.shots.acquire();
      if (!shot) return; // réserve pleine : le sort fait long feu
      const a = count > 1 ? aim - spread / 2 + (spread * k) / (count - 1) : aim;
      shot.fire(caster.shot, ox, oy, Math.cos(a), Math.sin(a), e.damageMult);
    }
  }

  /** Déplace les projectiles ; renvoie les dégâts reçus par le joueur pendant cette update. */
  update(dt: number, player: Pick<CircleBody, 'x' | 'y' | 'radius'>): number {
    this.hits = 0;
    this.physicalDamage = 0;
    let damage = 0;
    for (const s of this.shots.items) {
      if (!s.active) continue;
      s.prevX = s.x;
      s.prevY = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (Math.hypot(player.x - s.x, player.y - s.y) < s.radius + player.radius) {
        damage += s.damage;
        if (s.damageType === 'physical') this.physicalDamage += s.damage;
        this.hits++;
        this.shots.release(s);
      } else if (s.life <= 0) {
        this.shots.release(s);
      }
    }
    return damage;
  }

  /** Boules en pixels (contour sombre, corps, cœur clair) avec une petite traînée. */
  render(ctx: CanvasRenderingContext2D, alpha: number, camera: Camera): void {
    for (const s of this.shots.items) {
      if (!s.active) continue;
      const x = s.renderX(alpha);
      const y = s.renderY(alpha);
      const m = s.radius * 2;
      if (
        x + m < camera.left ||
        x - m > camera.right ||
        y + m < camera.top ||
        y - m > camera.bottom
      )
        continue;
      const [ink, body, core] = s.colors;
      for (let k = TRAIL.count; k >= 1; k--) {
        const r = s.radius * (1 - k * 0.3);
        ctx.globalAlpha = 0.5 - k * 0.15;
        square(ctx, x - s.vx * TRAIL.step * k, y - s.vy * TRAIL.step * k, r, body);
      }
      ctx.globalAlpha = 1;
      square(ctx, x, y, s.radius + 2, ink);
      square(ctx, x, y, s.radius, body);
      square(ctx, x - s.radius * 0.25, y - s.radius * 0.25, s.radius * 0.45, core);
    }
  }
}

/** x du bout du bâton : du côté du joueur (le sprite se retourne vers lui). */
export function orbX(e: Enemy, playerX: number): number {
  const ox = e.type.caster?.orb.x ?? 0;
  return e.x + (playerX < e.x ? -ox : ox);
}

/**
 * Disque « pixel » : un carré aux coins coupés, calé sur une grille de 2 px (comme les sprites ×2).
 * `r` = demi-largeur.
 */
export function square(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  const half = Math.max(2, Math.round(r / 2) * 2);
  const cut = Math.max(2, Math.round(half / 4) * 2);
  const x0 = Math.round((x - half) / 2) * 2;
  const y0 = Math.round((y - half) / 2) * 2;
  ctx.fillStyle = color;
  ctx.fillRect(x0 + cut, y0, half * 2 - cut * 2, half * 2);
  ctx.fillRect(x0, y0 + cut, half * 2, half * 2 - cut * 2);
}
