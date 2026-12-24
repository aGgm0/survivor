// Zéro absolu éveillé (bowling de glace) : marcher dans un ennemi gelé par l'aura le lance. Il
// glisse, blesse et gèle ce qu'il touche, puis éclate en bout de course ou contre une élite ou un
// boss. Ceux qu'il a gelés peuvent être lancés à leur tour.

import type { Pool } from '../core/Pool';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import { MAX_ENEMY_RADIUS, type CollisionSystem } from './CollisionSystem';
import { canFreeze, damageEnemy, type HitEvents } from './damage';
import { GRID_STALENESS_MARGIN } from './ProjectileSystem';

/** Quilles en glissade en même temps au plus : au-delà, on ne lit plus rien */
export const MAX_SLIDES = 12;

export class IceBowlSystem {
  private readonly candidates: Enemy[];
  private sliding = 0;

  constructor(
    capacity: number,
    private readonly collisions: CollisionSystem,
    private readonly events: HitEvents,
    /** Un ennemi gelé est lancé (son) */
    private readonly onLaunch: (x: number, y: number) => void,
    /** Une glissade se termine sans avoir tué le lancé : il éclate quand même */
    private readonly onEnd: (e: Enemy) => void,
  ) {
    this.candidates = new Array<Enemy>(capacity);
  }

  /** `touching` : les `count` ennemis au contact du joueur dans cette update. */
  update(
    enemies: Pool<Enemy>,
    touching: readonly Enemy[],
    count: number,
    player: Player,
    dt: number,
    now: number,
  ): void {
    this.launch(touching, count, player, now);
    if (this.sliding === 0) return;
    this.sliding = 0;
    for (const e of enemies.items) {
      if (!e.active || e.slideUntil === -Infinity) continue;
      if (this.slide(e, dt, now)) this.sliding++;
    }
  }

  private launch(touching: readonly Enemy[], count: number, player: Player, now: number): void {
    const speed = Math.hypot(player.vx, player.vy);
    if (speed === 0) return;
    for (let i = 0; i < count && this.sliding < MAX_SLIDES; i++) {
      const e = touching[i];
      const bowl = e?.shatterBy?.awakening?.bowling;
      if (!e?.active || !bowl || !e.isFrozen(now) || e.slideUntil !== -Infinity) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y) || 1;
      const nx = (e.x - player.x) / d;
      const ny = (e.y - player.y) / d;
      const mx = player.vx / speed;
      const my = player.vy / speed;
      if (nx * mx + ny * my <= 0) continue; // il est derrière : on ne le pousse pas
      // Surtout la direction de marche (on vise), un peu celle du choc (comme au billard)
      const dirX = mx + nx * bowl.angle;
      const dirY = my + ny * bowl.angle;
      const norm = Math.hypot(dirX, dirY) || 1;
      e.slideVx = (dirX / norm) * bowl.speed;
      e.slideVy = (dirY / norm) * bowl.speed;
      e.slideUntil = now + bowl.duration;
      e.freeze(now, bowl.duration + bowl.freeze);
      this.sliding++;
      this.onLaunch(e.x, e.y);
    }
  }

  /** Avance un lancé et frappe ce qu'il touche. Renvoie faux quand sa course est finie. */
  private slide(e: Enemy, dt: number, now: number): boolean {
    const source = e.shatterBy;
    const bowl = source?.awakening?.bowling;
    if (!source || !bowl) {
      e.slideUntil = -Infinity;
      return false;
    }
    e.x += e.slideVx * dt;
    e.y += e.slideVy * dt;
    let stopped = now >= e.slideUntil;
    const reach = e.type.radius * bowl.radiusMult;
    const dirX = e.slideVx / bowl.speed;
    const dirY = e.slideVy / bowl.speed;
    const n = this.collisions.queryNeighbors(
      e.x,
      e.y,
      // La grille date d'avant la glissade de cette update
      reach + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN + bowl.speed * dt,
      this.candidates,
    );
    for (let i = 0; i < n; i++) {
      const o = this.candidates[i];
      if (!o?.active || o === e || o.untouchable || o.slideUntil !== -Infinity) continue;
      if (now < o.nextSlideHitAt) continue;
      const touch = reach + o.type.radius;
      if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 > touch * touch) continue;
      o.nextSlideHitAt = now + bowl.rehit;
      if (o.type.elite || o.type.boss) stopped = true;
      // Gelé d'abord : s'il meurt du choc, il éclate
      if (canFreeze(o)) {
        o.freeze(now, bowl.freeze);
        o.shatterBy = source;
      }
      damageEnemy(source, o, source.damage * bowl.damageMult, this.events, dirX, dirY);
    }
    if (!stopped) return true;
    e.slideUntil = -Infinity;
    // Mort du choc : son éclat est mis en file comme pour tout gelé. Compté par les kills : sa
    // place peut déjà resservir (Diviseur).
    const kills = source.kills;
    damageEnemy(source, e, source.damage * bowl.endMult, this.events, dirX, dirY, 'direct', 0);
    if (source.kills === kills) this.onEnd(e);
    return false;
  }
}
