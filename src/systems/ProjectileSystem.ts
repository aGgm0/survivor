import type { Pool } from '../core/Pool';
import type { Weapon } from '../entities/Weapon';
import type { Enemy } from '../entities/Enemy';
import { SPLINTER, type Projectile } from '../entities/Projectile';
import { MAX_ENEMY_RADIUS, type CollisionSystem } from './CollisionSystem';
import type { SuperMutationDef } from '../data/weapons';
import { applyKnockback, damageEnemy, type HitEvents } from './damage';

type BallistaDef = NonNullable<SuperMutationDef['ballista']>;

/**
 * Marge de recherche : la grille a été construite avant que les ennemis bougent dans cette
 * update (quelques px au plus). On cherche un peu plus large, puis on vérifie la vraie distance.
 */
export const GRID_STALENESS_MARGIN = 8;

/** px : largeur visible de l'effet d'impact d'un projectile (flèche fichée et poussière) */
const IMPACT_SIZE = 44;

/** Baliste : ouverture (rad) de l'éventail des embrochés relâchés */
const RELEASE_FAN = 2;

/** Feu d'artifice éveillé : traits suivis en même temps (un compteur de relances chacun) */
const SPARK_BUDGETS = 256;
/** Génération d'une étincelle relancée : au-delà de celles de la gerbe, elle n'en lance pas */
const RELAUNCHED = 100;
/** Morts retenus par explosion d'étincelle */
const MAX_SPARK_KILLS = 20;
const killedX = new Float64Array(MAX_SPARK_KILLS);
const killedY = new Float64Array(MAX_SPARK_KILLS);

/**
 * Déplace les projectiles, gère leurs impacts sur les ennemis et leur fin de vie.
 * Mutations : un projectile perforant traverse plusieurs ennemis ; un projectile
 * explosif blesse aussi les ennemis autour du point d'impact.
 */
export class ProjectileSystem {
  private readonly candidates: Enemy[];
  /** Relances restantes par trait, en boucle (Projectile.budget = index) */
  private readonly budgets = new Uint8Array(SPARK_BUDGETS);
  private nextBudget = 0;
  /** Morts de la dernière explosion (positions dans killedX / killedY) */
  private killed = 0;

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

      // Baliste : embroche, traîne, puis explose (bout de course, élite ou boss)
      const ballista = p.generation === 0 ? p.source?.superMutation?.ballista : undefined;
      if (ballista) {
        const done = p.life <= 0 || this.ballistaHits(p, ballista);
        this.carrySkewered(p, ballista);
        if (done) {
          this.ballistaBurst(p, ballista);
          this.launchStar(p, projectiles);
          projectiles.release(p);
        }
        continue;
      }
      // Super mutation retirée en vol (menu F2) : on relâche ce qu'il tenait
      if (p.skewerCount > 0) this.releaseSkewered(p, 0);
      // Étincelle du Feu d'artifice : elle éclate aussi en fin de vol, même sans rien toucher
      if (p.generation > 0) {
        if (p.life <= 0 || this.sparkTouches(p)) {
          this.burstSpark(p, projectiles);
          projectiles.release(p);
        }
        continue;
      }
      if (p.life <= 0 || this.hitEnemy(p, projectiles)) {
        if (!p.returning && p.source?.awakening?.turnBack) {
          p.turnBack();
          continue;
        }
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
        ? p.damage * Math.min(lance.maxMult, 1 + lance.gainPerHit * (p.carriedHits + p.hitCount))
        : p.damage;
      // Feu d'artifice : le trait pousse moins (recul ×0,5)
      const push = (source.superMutation?.fireworks?.knockbackMult ?? 1) * p.knockbackMult;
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
          this.nextBudget = (this.nextBudget + 1) % SPARK_BUDGETS;
          this.budgets[this.nextBudget] = source.awakening?.sparkChain?.max ?? 0;
          p.budget = this.nextBudget;
          this.launchSparks(projectiles, source, p, 1);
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
   * Baliste : touche chaque ennemi au contact (une fois), embroche les ennemis ordinaires qui
   * survivent. Renvoie vrai s'il heurte une élite ou un boss : il explose alors sur place.
   */
  private ballistaHits(p: Projectile, ballista: BallistaDef): boolean {
    const source = p.source;
    if (!source) return true;
    const reach = p.radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const count = this.collisions.queryNeighbors(p.x, p.y, reach, this.candidates);
    const speed = Math.hypot(p.vx, p.vy) || 1;
    for (let j = 0; j < count; j++) {
      const e = this.candidates[j];
      if (!e?.active || e.untouchable || e.skeweredBy === p || p.hasHit(e)) continue;
      const minDist = p.radius + e.type.radius;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy > minDist * minDist) continue;
      const before = source.totalDamage;
      // Sans recul : il est embroché, ou il bloque le carreau
      damageEnemy(source, e, p.damage, this.events, p.vx / speed, p.vy / speed, 'direct', 0);
      p.dealt += source.totalDamage - before;
      if (e.type.elite || e.type.boss) return true;
      if (p.hitCount < p.hitEnemies.length) p.hitEnemies[p.hitCount++] = e;
      if (e.active && !e.type.prop && p.skewerCount < ballista.skewerMax) {
        p.skewered[p.skewerCount++] = e;
        e.skeweredBy = p;
        e.frozenAt = 0;
        e.frozenSpeedSq = 0;
        e.frozenFacing = 0;
      }
    }
    return false;
  }

  /** Baliste : les embrochés suivent la pointe, empilés le long du carreau. */
  private carrySkewered(p: Projectile, ballista: BallistaDef): void {
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const dirX = p.vx / speed;
    const dirY = p.vy / speed;
    for (let k = 0; k < p.skewerCount; k++) {
      const e = p.skewered[k];
      // Tué entre-temps (ou recyclé pour un autre ennemi) : il n'est plus à nous
      if (!e?.active || e.skeweredBy !== p) continue;
      const back = k * ballista.skewerSpacing;
      e.x = p.x - dirX * back;
      e.y = p.y - dirY * back;
      e.vx = 0;
      e.vy = 0;
    }
  }

  /** Baliste : explosion des dégâts cumulés, puis les survivants sont relâchés et projetés. */
  private ballistaBurst(p: Projectile, ballista: BallistaDef): void {
    const source = p.source;
    if (!source) return;
    const radius = source.explosionRadius;
    const damage = Math.min(p.dealt * ballista.burstRatio, p.damage * ballista.burstCap);
    this.events.onBallista?.(p.x, p.y, radius);
    if (damage > 0) this.explode(p, null, radius, damage, undefined, 0);
    this.releaseSkewered(p, ballista.releaseKnockback);
  }

  /** Relâche les embrochés encore vivants, projetés en éventail vers l'avant. */
  private releaseSkewered(p: Projectile, knockback: number): void {
    const angle = Math.atan2(p.vy, p.vx);
    const n = p.skewerCount;
    for (let k = 0; k < n; k++) {
      const e = p.skewered[k];
      p.skewered[k] = null;
      if (!e || e.skeweredBy !== p) continue;
      e.skeweredBy = null;
      if (!e.active || knockback <= 0) continue;
      const a = angle + (n > 1 ? (k / (n - 1) - 0.5) * RELEASE_FAN : 0);
      applyKnockback(e, knockback, Math.cos(a), Math.sin(a));
    }
    p.skewerCount = 0;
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
    parent: Projectile,
    generation: number,
  ): void {
    const fireworks = source.superMutation?.fireworks;
    const gen = fireworks?.generations[generation - 1];
    if (!fireworks || !gen) return;
    const { x, y } = parent;
    const parentAngle = Math.atan2(parent.vy, parent.vx);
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
      spark.budget = parent.budget;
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
    this.relaunchSparks(p, source, projectiles);
    this.launchSparks(projectiles, source, p, p.generation + 1);
  }

  /** Feu d'artifice éveillé : chaque mort de cette explosion relance une étincelle vers l'extérieur. */
  private relaunchSparks(p: Projectile, source: Weapon, projectiles: Pool<Projectile>): void {
    const chain = source.awakening?.sparkChain;
    const gen = source.superMutation?.fireworks?.generations[0];
    if (!chain || !gen) return;
    const size = source.explosionRadius / (source.mutation?.explosion?.radius || 1);
    for (let k = 0; k < this.killed; k++) {
      const left = this.budgets[p.budget] ?? 0;
      const spark = left > 0 ? projectiles.acquire() : null;
      if (!spark) return;
      this.budgets[p.budget] = left - 1;
      const x = killedX[k] ?? 0;
      const y = killedY[k] ?? 0;
      const angle = Math.atan2(y - p.y, x - p.x);
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      spark.launch(source, gen.lifetime, x, y, dirX, dirY, source.damage * gen.damageRatio, 1);
      spark.vx = dirX * gen.speed;
      spark.vy = dirY * gen.speed;
      spark.radius = gen.radius;
      spark.color = chain.color;
      spark.generation = RELAUNCHED;
      spark.burstRadius = gen.explosionRadius * size;
      spark.knockbackMult = gen.knockbackMult;
      spark.budget = p.budget;
    }
  }

  /** Baliste éveillée : flèches en étoile depuis l'explosion, la 1re dans le sens du carreau. */
  private launchStar(p: Projectile, projectiles: Pool<Projectile>): void {
    const source = p.source;
    const star = source?.awakening?.starArrows;
    if (!source || !star) return;
    const base = Math.atan2(p.vy, p.vx);
    for (let k = 0; k < star.count; k++) {
      const arrow = projectiles.acquire();
      if (!arrow) return;
      const a = base + (k / star.count) * Math.PI * 2;
      const dirX = Math.cos(a);
      const dirY = Math.sin(a);
      const damage = p.damage * star.damageMult;
      arrow.launch(source, star.lifetime, p.x, p.y, dirX, dirY, damage, star.pierce);
      arrow.vx = dirX * star.speed;
      arrow.vy = dirY * star.speed;
      arrow.generation = SPLINTER;
    }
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
    const look = source.superMutation?.fireworks
      ? 'bloom'
      : source.mutation?.explosion
        ? 'shards'
        : undefined;
    this.events.onExplosion?.(p.x, p.y, radius, color ?? source.color, look);
    this.killed = 0;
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
      const kills = source.kills;
      damageEnemy(source, e, damage, this.events, dx / dist, dy / dist, 'direct', knockbackMult);
      if (source.kills > kills && this.killed < MAX_SPARK_KILLS) {
        killedX[this.killed] = p.x + dx;
        killedY[this.killed++] = p.y + dy;
      }
    }
  }
}
