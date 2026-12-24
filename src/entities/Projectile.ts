import { lerp } from '../core/math';
import type { Poolable } from '../core/Pool';
import { MAX_SKEWERED } from '../data/weapons';
import type { Enemy } from './Enemy';
import type { Weapon } from './Weapon';

/**
 * Nombre max d'ennemis qu'un projectile peut traverser (taille du tableau `hitEnemies`,
 * créé une fois avec le projectile : aucune allocation au tir).
 */
export const MAX_PIERCE = 60; // Lance du néant (8 avant)

/** `generation` d'une flèche lancée par un Éveil */
export const SPLINTER = -1;

/** Un projectile. Vit dans un Pool : jamais créé en cours de partie. */
export class Projectile implements Poolable {
  active = false;
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  vx = 0;
  vy = 0;
  /** s restantes avant de disparaître */
  life = 0;
  damage = 0;
  /** s : durée de vol prévue (Lance éveillée : elle revient pendant le temps déjà volé) */
  lifetime = 0;
  /** Lance éveillée : sur le retour, et ennemis traversés à l'aller (son bonus est gardé) */
  returning = false;
  carriedHits = 0;
  radius = 0;
  color = '';
  /** Arme qui l'a tiré : pour lui attribuer ses dégâts et ses kills. */
  source: Weapon | null = null;
  /** Ennemis qu'il peut encore toucher avant de disparaître (1 = normal, plus = perforant) */
  pierceLeft = 1;
  /** Ennemis déjà touchés : un projectile perforant ne frappe jamais deux fois le même */
  readonly hitEnemies: (Enemy | null)[] = new Array<Enemy | null>(MAX_PIERCE).fill(null);
  hitCount = 0;
  /**
   * Feu d'artifice : 0 = trait tiré par l'arme, 1 et plus = étincelle de cette génération.
   * SPLINTER (-1) : flèche lancée par un Éveil (Baliste, Ciel de flèches), qui traverse simplement.
   */
  generation = 0;
  /** Feu d'artifice éveillé : compteur de relances du trait d'où vient l'étincelle */
  budget = 0;
  /** Étincelle : rayon de son explosion (px) */
  burstRadius = 0;
  /** Étincelle : part du recul de l'arme */
  knockbackMult = 1;
  /** Baliste : ennemis embrochés (traînés à la pointe), et dégâts faits par le carreau */
  readonly skewered: (Enemy | null)[] = new Array<Enemy | null>(MAX_SKEWERED).fill(null);
  skewerCount = 0;
  dealt = 0;

  /**
   * Réinitialise TOUT l'état (un projectile recyclé ne garde rien de sa vie précédente).
   * `lifetime` en s ; `damage` et `pierce` : ceux de l'arme par défaut.
   */
  launch(
    source: Weapon,
    lifetime: number,
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    damage: number = source.damage,
    pierce: number = source.pierce,
  ): void {
    this.source = source;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    // Vitesse et taille actuelles de l'arme (passifs Vélocité et Taille compris).
    this.vx = dirX * source.projectileSpeed;
    this.vy = dirY * source.projectileSpeed;
    this.life = lifetime;
    this.lifetime = lifetime;
    this.returning = false;
    this.carriedHits = 0;
    // Dégâts actuels de l'arme (niveau + mutation + passifs), pas ceux de base.
    this.damage = damage;
    this.radius = source.projectileRadius;
    this.color = source.color;
    this.pierceLeft = Math.min(MAX_PIERCE, pierce);
    this.hitCount = 0;
    this.hitEnemies.fill(null);
    this.generation = 0;
    this.budget = 0;
    this.burstRadius = 0;
    this.knockbackMult = 1;
    this.skewered.fill(null);
    this.skewerCount = 0;
    this.dealt = 0;
  }

  /** Lance éveillée : demi-tour ; elle peut retoucher tout le monde, son bonus continue de monter. */
  turnBack(): void {
    this.returning = true;
    this.vx = -this.vx;
    this.vy = -this.vy;
    this.life = this.lifetime - Math.max(0, this.life);
    this.carriedHits = this.hitCount;
    this.hitCount = 0;
    this.hitEnemies.fill(null);
    this.pierceLeft = MAX_PIERCE;
  }

  hasHit(enemy: Enemy): boolean {
    for (let i = 0; i < this.hitCount; i++) if (this.hitEnemies[i] === enemy) return true;
    return false;
  }

  renderX(alpha: number): number {
    return lerp(this.prevX, this.x, alpha);
  }

  renderY(alpha: number): number {
    return lerp(this.prevY, this.y, alpha);
  }
}
