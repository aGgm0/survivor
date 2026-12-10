import { lerp } from '../core/math';
import type { Poolable } from '../core/Pool';
import type { EnemyShotDef } from '../data/enemies';

/** Projectile lancé par un ennemi (boule du Chaman). Vit dans un Pool : jamais créé en partie. */
export class EnemyShot implements Poolable {
  active = false;
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  vx = 0;
  vy = 0;
  /** s restantes */
  life = 0;
  radius = 0;
  damage = 0;
  damageType: EnemyShotDef['damageType'] = 'magical';
  colors: EnemyShotDef['colors'] = ['#000000', '#000000', '#000000'];

  /** Lance depuis (x, y) dans la direction (dx, dy) de longueur 1. `damageMult` : vague du lanceur. */
  fire(def: EnemyShotDef, x: number, y: number, dx: number, dy: number, damageMult: number): void {
    this.x = this.prevX = x;
    this.y = this.prevY = y;
    this.vx = dx * def.speed;
    this.vy = dy * def.speed;
    this.life = def.life;
    this.radius = def.radius;
    this.damage = def.damage * damageMult;
    this.damageType = def.damageType;
    this.colors = def.colors;
  }

  renderX(alpha: number): number {
    return lerp(this.prevX, this.x, alpha);
  }

  renderY(alpha: number): number {
    return lerp(this.prevY, this.y, alpha);
  }
}
