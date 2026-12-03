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
  radius = 0;
  color = '';
  /** Arme qui l'a tiré : pour lui attribuer ses dégâts et ses kills. */
  source: Weapon | null = null;
  /** Ennemis qu'il peut encore toucher avant de disparaître (1 = normal, plus = perforant) */
  pierceLeft = 1;
  /** Ennemis déjà touchés : un projectile perforant ne frappe jamais deux fois le même */
  readonly hitEnemies: (Enemy | null)[] = new Array<Enemy | null>(MAX_PIERCE).fill(null);
  hitCount = 0;
  /** Feu d'artifice : 0 = trait tiré par l'arme, 1 et plus = étincelle de cette génération */
  generation = 0;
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
    // Dégâts actuels de l'arme (niveau + mutation + passifs), pas ceux de base.
    this.damage = damage;
    this.radius = source.projectileRadius;
    this.color = source.color;
    this.pierceLeft = Math.min(MAX_PIERCE, pierce);
    this.hitCount = 0;
    this.hitEnemies.fill(null);
    this.generation = 0;
    this.burstRadius = 0;
    this.knockbackMult = 1;
    this.skewered.fill(null);
    this.skewerCount = 0;
    this.dealt = 0;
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
