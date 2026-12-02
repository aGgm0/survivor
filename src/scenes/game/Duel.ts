import { DUEL_ARENA, DUEL_PORTAL } from '../../data/duel';

/** Ce qui a une position et un rayon (joueur, ennemi) */
interface Body {
  x: number;
  y: number;
  readonly radius: number;
}

/**
 * Étapes du donjon du duel (règles seules, testées sans partie) :
 * idle → portal (ouvert devant le joueur) → arena (1 contre 1) → done. Un portail pas pris se
 * referme (done aussi) : un seul duel par partie. C'est la scène qui téléporte le joueur, change
 * de réserve d'ennemis et gèle le reste ; ici, on ne fait que dire quand.
 */
export class Duel {
  state: 'idle' | 'portal' | 'arena' | 'done' = 'idle';
  portalX = 0;
  portalY = 0;
  /** Temps de partie où le portail se referme */
  portalUntil = 0;
  /** Où le joueur était en entrant : il y revient à la sortie */
  returnX = 0;
  returnY = 0;
  /** s passées dans l'arène : le temps de partie ne les compte pas (dehors, tout est figé) */
  time = 0;

  get inArena(): boolean {
    return this.state === 'arena';
  }

  /** Ouvre le portail à `distance` px devant le joueur (dans la direction où il regarde). */
  openPortal(
    playerX: number,
    playerY: number,
    dirX: number,
    dirY: number,
    stageTime: number,
  ): boolean {
    if (this.state !== 'idle') return false;
    const d = Math.hypot(dirX, dirY) || 1;
    this.portalX = playerX + (dirX / d) * DUEL_PORTAL.distance;
    this.portalY = playerY + (dirY / d) * DUEL_PORTAL.distance;
    this.portalUntil = stageTime + DUEL_PORTAL.open;
    this.state = 'portal';
    return true;
  }

  /**
   * Portail ouvert : renvoie 'enter' quand le joueur le touche, 'closed' quand il se referme sans
   * lui. Rien sinon.
   */
  updatePortal(stageTime: number, player: Body): 'enter' | 'closed' | null {
    if (this.state !== 'portal') return null;
    if (stageTime >= this.portalUntil) {
      this.state = 'done';
      return 'closed';
    }
    const reach = DUEL_PORTAL.radius + player.radius;
    return Math.hypot(player.x - this.portalX, player.y - this.portalY) < reach ? 'enter' : null;
  }

  /** Le joueur entre : sa position est gardée, il est posé dans l'arène. */
  enter(player: Body): void {
    this.returnX = player.x;
    this.returnY = player.y;
    player.x = DUEL_ARENA.x + DUEL_ARENA.playerStart.x;
    player.y = DUEL_ARENA.y + DUEL_ARENA.playerStart.y;
    this.state = 'arena';
  }

  /** Le joueur sort : il revient là où il était. */
  leave(player: Body): void {
    player.x = this.returnX;
    player.y = this.returnY;
    this.state = 'done';
  }
}

/** Mur de l'arène : remet un corps de rayon `radius` à l'intérieur du cercle (bord compris). */
export function keepInArena(body: { x: number; y: number }, radius: number): void {
  const dx = body.x - DUEL_ARENA.x;
  const dy = body.y - DUEL_ARENA.y;
  const max = DUEL_ARENA.radius - radius;
  const dist = Math.hypot(dx, dy);
  if (dist <= max || dist === 0) return;
  body.x = DUEL_ARENA.x + (dx / dist) * max;
  body.y = DUEL_ARENA.y + (dy / dist) * max;
}

/** Le point est-il dans l'arène (mur compris) ? */
export function insideArena(x: number, y: number): boolean {
  return Math.hypot(x - DUEL_ARENA.x, y - DUEL_ARENA.y) <= DUEL_ARENA.radius;
}
