import type { Pool } from '../core/Pool';
import type { Weapon } from '../entities/Weapon';
import type { Enemy } from '../entities/Enemy';
import type { Projectile } from '../entities/Projectile';
import { MAX_ENEMY_RADIUS, type CollisionSystem } from './CollisionSystem';
import { damageEnemy, type HitEvents } from './damage';

/**
 * Marge de recherche : la grille a été construite avant que les ennemis bougent dans cette
 * update (quelques px au plus). On cherche un peu plus large, puis on vérifie la vraie distance.
 */
export const GRID_STALENESS_MARGIN = 8;

/** px : largeur visible de l'effet d'impact d'un projectile (flèche fichée et poussière) */
const IMPACT_SIZE = 44;

/**
 * Déplace les projectiles, gère leurs impacts sur les ennemis et leur fin de vie.
 * Mutations : un projectile perforant traverse plusieurs ennemis ; un projectile
 * explosif blesse aussi les ennemis autour du point d'impact.
 */
export class ProjectileSystem {
  private readonly candidates: Enemy[];

  constructor(
    capacity: number,
    private readonly collisions: CollisionSystem,
    private readonly events: HitEvents,
  ) {
    this.candidates = new Array<Enemy>(capacity);
  }

  update(dt: number, projectiles: Pool<Projectile>): void {
    const items = projectiles.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p?.active) continue;

      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      // Étincelle du Feu d'artifice : elle éclate aussi en fin de vol, même sans rien toucher
      if (p.generation > 0) {
        if (p.life <= 0 || this.sparkTouches(p)) {
          this.burstSpark(p, projectiles);
          projectiles.release(p);
        }
        continue;
      }
      if (p.life <= 0 || this.hitEnemy(p, projectiles)) {
        this.impact(p);
        projectiles.release(p);
      }
    }
  }

  /**
   * Touche un ennemi en contact (jamais deux fois le même). Renvoie vrai si le projectile
   * a fini sa course : plus de perforation restante, ou explosion.
   */
  private hitEnemy(p: Projectile, projectiles: Pool<Projectile>): boolean {
    const reach = p.radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const count = this.collisions.queryNeighbors(p.x, p.y, reach, this.candidates);
    for (let j = 0; j < count; j++) {
      const e = this.candidates[j];
      // `active` : un ennemi tué plus tôt dans cette update est encore dans la grille.
      // Un ennemi intouchable (Kamikaze mèche allumée) ne bloque pas les projectiles : ils le traversent.
      if (!e?.active || e.untouchable || p.hasHit(e)) continue;
      const minDist = p.radius + e.type.radius;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy > minDist * minDist) continue;
      const source = p.source;
      if (!source) return true;

      // Recul dans le sens du projectile.
      const speed = Math.hypot(p.vx, p.vy) || 1;
      // Lance du néant : plus elle a traversé d'ennemis, plus elle fait mal (plafonné)
      const lance = source.superMutation?.lance;
      const damage = lance
        ? p.damage * Math.min(lance.maxMult, 1 + lance.gainPerHit * p.hitCount)
        : p.damage;
      // Feu d'artifice : le trait pousse moins (recul ×0,5)
      const push = source.superMutation?.fireworks?.knockbackMult ?? 1;
      damageEnemy(source, e, damage, this.events, p.vx / speed, p.vy / speed, 'direct', push);

      const explosion = source.mutation?.explosion;
      if (explosion) {
        // Rayon de l'arme (passif Taille compris), pas celui de base.
        this.explode(
          p,
          e,
          source.explosionRadius,
          p.damage * explosion.damageRatio,
          undefined,
          push,
        );
        const fireworks = source.superMutation?.fireworks;
        if (fireworks) {
          this.events.onFireworks?.();
          this.launchSparks(projectiles, source, p.x, p.y, Math.atan2(p.vy, p.vx), 1);
        }
        return true;
      }
      p.hitEnemies[p.hitCount++] = e;
      p.pierceLeft--;
      // Un seul ennemi par update : un perforant en traverse un autre à l'update suivante.
      return p.pierceLeft <= 0;
    }
    return false;
  }

  /**
   * Le projectile s'arrête (dernier ennemi traversé, ou bout de course) : son effet d'impact,
   * s'il en a un (Arc : la flèche se fiche), tourné dans le sens du tir.
   */
  private impact(p: Projectile): void {
    const def = p.source?.def;
    if (def?.kind !== 'projectile' || !def.impactEffect) return;
    const size = IMPACT_SIZE * (p.source?.mutation?.lookScale ?? 1);
    this.events.onEffect?.(def.impactEffect, p.x, p.y, size, Math.atan2(p.vy, p.vx));
  }

  /**
   * Feu d'artifice : lance les étincelles de la génération `generation` (1 = première) en (x, y),
   * en gerbe régulière autour du sens du parent. Réserve pleine : les étincelles en trop sont sautées.
   */
  private launchSparks(
    projectiles: Pool<Projectile>,
    source: Weapon,
    x: number,
    y: number,
    parentAngle: number,
    generation: number,
  ): void {
    const fireworks = source.superMutation?.fireworks;
    const gen = fireworks?.generations[generation - 1];
    if (!fireworks || !gen) return;
    // Passif Taille : les explosions des étincelles grossissent comme celle du trait
    const size = source.explosionRadius / (source.mutation?.explosion?.radius || 1);
    const step = (Math.PI * 2) / fireworks.sparks;
    const offset = (gen.angleOffsetDeg * Math.PI) / 180;
    for (let k = 0; k < fireworks.sparks; k++) {
      const spark = projectiles.acquire();
      if (!spark) return;
      const angle = parentAngle + offset + k * step;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      spark.launch(source, gen.lifetime, x, y, dirX, dirY, source.damage * gen.damageRatio, 1);
      spark.vx = dirX * gen.speed;
      spark.vy = dirY * gen.speed;
      spark.radius = gen.radius;
      spark.color = gen.color;
      spark.generation = generation;
      spark.burstRadius = gen.explosionRadius * size;
      spark.knockbackMult = gen.knockbackMult;
    }
  }

  /** Vrai si l'étincelle touche un ennemi (elle éclate alors sur place). */
  private sparkTouches(p: Projectile): boolean {
    const reach = p.radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const count = this.collisions.queryNeighbors(p.x, p.y, reach, this.candidates);
    for (let j = 0; j < count; j++) {
      const e = this.candidates[j];
      if (!e?.active || e.untouchable) continue;
      const minDist = p.radius + e.type.radius;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy <= minDist * minDist) return true;
    }
    return false;
  }

  /** L'étincelle éclate : son explosion (tous les ennemis autour), puis la génération suivante. */
  private burstSpark(p: Projectile, projectiles: Pool<Projectile>): void {
    const source = p.source;
    if (!source) return;
    this.explode(p, null, p.burstRadius, p.damage, p.color, p.knockbackMult);
    this.launchSparks(projectiles, source, p.x, p.y, Math.atan2(p.vy, p.vx), p.generation + 1);
  }

  /** Explosion au point d'impact : blesse tous les ennemis proches, sauf celui déjà touché. */
  private explode(
    p: Projectile,
    primary: Enemy | null,
    radius: number,
    damage: number,
    color?: string,
    knockbackMult = 1,
  ): void {
    const source = p.source;
    if (!source) return;
    this.events.onExplosion?.(p.x, p.y, radius, color ?? source.color);
    const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const count = this.collisions.queryNeighbors(p.x, p.y, reach, this.candidates);
    for (let j = 0; j < count; j++) {
      const e = this.candidates[j];
      if (!e?.active || e === primary) continue;
      const touch = radius + e.type.radius; // le souffle touche le bord de l'ennemi
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > touch * touch) continue;
      // Recul depuis le centre de l'explosion.
      const dist = Math.sqrt(distSq) || 1;
      damageEnemy(source, e, damage, this.events, dx / dist, dy / dist, 'direct', knockbackMult);
    }
  }
}
