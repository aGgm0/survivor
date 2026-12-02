import type { Pool } from '../core/Pool';
import type { Enemy } from '../entities/Enemy';
import type { CircleBody } from './CollisionSystem';

/**
 * Mèche des Kamikazes (`explodes` dans data/enemies.ts) : assez près du joueur, il s'arrête et
 * allume sa mèche (MovementSystem le garde immobile, WorldRenderer dessine le cercle annoncé) ;
 * à la fin de la mèche, il explose. Les règles de l'explosion (dégâts, mort) sont dans la scène :
 * ce système dit seulement qui explose, rangé dans un tableau fixe (aucune allocation).
 */
export class FuseSystem {
  /** Mèches allumées pendant la dernière update (la scène joue le son d'avertissement) */
  lit = 0;
  /** Kamikazes qui explosent pendant la dernière update (les `blastCount` premiers) */
  readonly blasts: Enemy[];
  blastCount = 0;

  constructor(capacity: number) {
    this.blasts = new Array<Enemy>(capacity);
  }

  update(enemies: Pool<Enemy>, now: number, player: Pick<CircleBody, 'x' | 'y'>): void {
    this.lit = 0;
    this.blastCount = 0;
    for (const e of enemies.items) {
      const fuse = e.active && !e.isFrozen(now) ? e.type.explodes : undefined;
      if (!fuse) continue;
      if (e.fuseAt === 0) {
        if (Math.hypot(player.x - e.x, player.y - e.y) > fuse.triggerRange) continue;
        e.fuseAt = now + fuse.fuse;
        this.lit++;
      } else if (now >= e.fuseAt && this.blastCount < this.blasts.length) {
        this.blasts[this.blastCount++] = e;
      }
    }
  }
}

/** Vrai si le corps du joueur chevauche le cercle de l'explosion de `e`. */
export function blastHits(e: Enemy, player: Pick<CircleBody, 'x' | 'y' | 'radius'>): boolean {
  const radius = e.type.explodes?.radius ?? 0;
  return Math.hypot(player.x - e.x, player.y - e.y) < radius + player.radius;
}
