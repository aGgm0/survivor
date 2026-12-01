import { Pool } from '../core/Pool';
import type { Camera } from '../core/Camera';
import type { GroundFireDef } from '../data/enemies';
import type { WeaponRenderContext } from '../weapons/WeaponBehavior';
import { renderFire } from '../weapons/zone';
import type { CircleBody } from './CollisionSystem';

/** Flammes au sol en même temps au plus (réserve fixe) */
export const GROUND_FIRE_POOL_SIZE = 64;

/** Flammes laissées au sol par un ennemi (Kamikaze élite) : elles brûlent le joueur. */
export class GroundFire {
  active = false;
  x = 0;
  y = 0;
  radius = 0;
  born = 0;
  until = 0;
  tick = 0;
  damage = 0;
}

/**
 * Flammes au sol qui blessent le joueur : la première brûlure dès qu'il entre, puis toutes les
 * `tick` s tant qu'il reste dedans. Une seule horloge pour toutes les flammes : debout dans
 * plusieurs flammes qui se chevauchent (traînée de la Bête de feu), il ne brûle qu'une fois par
 * tick, de la plus forte. Comme les autres dangers, les règles (dégâts) sont dans la
 * scène : `update` renvoie les dégâts reçus pendant cette update. Les boss du bloc C (zones au
 * sol) pourront s'en servir.
 */
export class GroundFireSystem {
  readonly fires = new Pool(GROUND_FIRE_POOL_SIZE, () => new GroundFire());
  /** Prochaine brûlure possible du joueur */
  private nextHitAt = 0;

  /** Pose des flammes en (x, y). `damageMult` : vague de l'ennemi qui les laisse. */
  spawn(def: GroundFireDef, x: number, y: number, now: number, damageMult: number): void {
    const f = this.fires.acquire();
    if (!f) return; // réserve pleine : pas de flammes
    f.x = x;
    f.y = y;
    f.radius = def.radius;
    f.born = now;
    f.until = now + def.duration;
    f.tick = def.tick;
    f.damage = def.damage * damageMult;
  }

  /** Éteint les flammes finies ; renvoie les dégâts reçus par le joueur pendant cette update. */
  update(now: number, player: Pick<CircleBody, 'x' | 'y' | 'radius'>): number {
    let damage = 0;
    let tick = 0;
    const canBurn = now >= this.nextHitAt;
    for (const f of this.fires.items) {
      if (!f.active) continue;
      if (now >= f.until) {
        this.fires.release(f);
        continue;
      }
      if (!canBurn || f.damage <= damage) continue;
      if (Math.hypot(player.x - f.x, player.y - f.y) >= f.radius + player.radius) continue;
      damage = f.damage;
      tick = f.tick;
    }
    if (damage > 0) this.nextHitAt = now + tick;
    return damage;
  }

  /** Les mêmes flammes que celles des Mines. */
  render(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    rc: Pick<WeaponRenderContext, 'effects'>,
    now: number,
  ): void {
    const items = this.fires.items;
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!f?.active) continue;
      const r = f.radius;
      if (f.x + r < camera.left || f.x - r > camera.right) continue;
      if (f.y + r < camera.top || f.y - r > camera.bottom) continue;
      renderFire(ctx, rc, f.x, f.y, r, now - f.born, f.until - now, i);
    }
  }
}
