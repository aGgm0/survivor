// Zéro absolu (super mutation de l'Aura de givre) : un ennemi gelé par l'aura qui meurt éclate.
// L'éclat blesse et gèle ses voisins ; un voisin gelé qui meurt éclate à son tour (réaction en
// chaîne). Les éclats sont mis en file plutôt que joués tout de suite : un éclat qui tue
// déclencherait sinon un autre éclat au milieu du premier (appels imbriqués sans fin).

import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import { canFreeze } from './damage';
import { MAX_ENEMY_RADIUS, type CollisionSystem } from './CollisionSystem';
import { damageEnemy, type HitEvents } from './damage';
import { GRID_STALENESS_MARGIN } from './ProjectileSystem';

/** Éclats en attente au plus dans une update (le surplus est perdu, rare : file vidée à chaque fois) */
export const MAX_SHATTERS = 512;

export class ShatterSystem {
  private readonly xs = new Float64Array(MAX_SHATTERS);
  private readonly ys = new Float64Array(MAX_SHATTERS);
  private readonly sources: (Weapon | null)[] = new Array<Weapon | null>(MAX_SHATTERS).fill(null);
  private count = 0;
  private readonly candidates: Enemy[];

  constructor(
    capacity: number,
    private readonly collisions: CollisionSystem,
    private readonly events: HitEvents,
    /** Un éclat a lieu (effet, son) */
    private readonly onShatter: (x: number, y: number, radius: number) => void,
  ) {
    this.candidates = new Array<Enemy>(capacity);
  }

  /** À appeler quand un ennemi meurt : s'il était gelé par le Zéro absolu, son éclat est mis en file. */
  enemyDied(e: Enemy, now: number): void {
    const source = e.shatterBy;
    if (!source?.superMutation?.absoluteZero || !e.isFrozen(now)) return;
    this.burst(e);
  }

  /** Met en file l'éclat d'un ennemi gelé par le Zéro absolu, mort ou vif (bout d'une glissade). */
  burst(e: Enemy): void {
    if (this.count >= MAX_SHATTERS) return;
    this.xs[this.count] = e.x;
    this.ys[this.count] = e.y;
    this.sources[this.count] = e.shatterBy;
    this.count++;
  }

  /**
   * Joue les éclats en file, y compris ceux qu'ils déclenchent (la file grandit pendant qu'on la
   * parcourt), puis la vide.
   */
  update(now: number): void {
    for (let i = 0; i < this.count; i++) {
      const source = this.sources[i];
      const zero = source?.superMutation?.absoluteZero;
      if (!source || !zero) continue;
      const x = this.xs[i] ?? 0;
      const y = this.ys[i] ?? 0;
      const radius = zero.shatterRadius;
      this.onShatter(x, y, radius);
      const n = this.collisions.queryNeighbors(
        x,
        y,
        radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
        this.candidates,
      );
      for (let j = 0; j < n; j++) {
        const e = this.candidates[j];
        if (!e?.active || e.untouchable) continue;
        const dx = e.x - x;
        const dy = e.y - y;
        const touch = radius + e.type.radius;
        if (dx * dx + dy * dy > touch * touch) continue;
        // Gelé d'abord : s'il meurt de l'éclat, il éclate à son tour
        if (canFreeze(e)) {
          e.freeze(now, zero.shatterFreeze);
          e.shatterBy = source;
        }
        damageEnemy(
          source,
          e,
          source.damage * zero.shatterDamageRatio,
          this.events,
          0,
          0,
          'direct',
          0,
        );
      }
      this.sources[i] = null;
    }
    this.count = 0;
  }
}
