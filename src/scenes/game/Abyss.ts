import { ABYSS } from '../../data/abyss';

interface Point {
  x: number;
  y: number;
}

/**
 * L'autre monde (règles seules, testées sans partie) : outside → fight (contre le Prince des
 * démons) → won (quelques secondes de victoire) → done. Une fois par partie. Comme pour le duel,
 * la scène téléporte et gèle le reste ; ici, on dit où est le bord de l'île et quand c'est fini.
 */
export class Abyss {
  state: 'outside' | 'fight' | 'won' | 'done' = 'outside';
  returnX = 0;
  returnY = 0;
  /** s passées dans l'autre monde : le temps de partie ne les compte pas */
  time = 0;
  /** Phase du boss, 0 à 2 : quelle île est dessinée */
  phase = 0;
  /** `time` où l'effondrement en cours a commencé (-Infinity : aucun) */
  collapseAt = -Infinity;
  private wonAt = 0;

  get inside(): boolean {
    return this.state === 'fight' || this.state === 'won';
  }

  /** Avancement de l'effondrement : 0 à 1 (1 : fini, ou pas commencé) */
  get collapse(): number {
    return Math.min(1, (this.time - this.collapseAt) / ABYSS.collapse);
  }

  /**
   * Rayon jouable. Il se referme peu à peu pendant l'effondrement : le bord repousse le joueur
   * doucement, sinon il serait déplacé de 120 px d'un coup.
   */
  get radius(): number {
    const to = ABYSS.radii[this.phase] ?? 0;
    const from = ABYSS.radii[this.phase - 1] ?? to;
    return from + (to - from) * this.collapse;
  }

  enter(player: Point): boolean {
    if (this.state !== 'outside') return false;
    this.returnX = player.x;
    this.returnY = player.y;
    player.x = ABYSS.x + ABYSS.playerStart.x;
    player.y = ABYSS.y + ABYSS.playerStart.y;
    this.state = 'fight';
    return true;
  }

  /** Le boss change de phase : l'île s'effondre jusqu'au rayon suivant. */
  startPhase(phase: number): void {
    this.phase = phase;
    this.collapseAt = this.time;
  }

  win(): void {
    this.state = 'won';
    this.wonAt = this.time;
  }

  /** Vrai une fois la victoire savourée : la scène ramène le joueur. */
  get isLeaving(): boolean {
    return this.state === 'won' && this.time - this.wonAt >= ABYSS.leaveAfter;
  }

  leave(player: Point): void {
    player.x = this.returnX;
    player.y = this.returnY;
    this.state = 'done';
  }

  /** Bord de l'île : remet un corps à l'intérieur. */
  keepIn(body: Point, bodyRadius: number): void {
    const dx = body.x - ABYSS.x;
    const dy = body.y - ABYSS.y;
    const max = this.radius - bodyRadius;
    const dist = Math.hypot(dx, dy);
    if (dist <= max || dist === 0) return;
    body.x = ABYSS.x + (dx / dist) * max;
    body.y = ABYSS.y + (dy / dist) * max;
  }

  contains(x: number, y: number): boolean {
    return Math.hypot(x - ABYSS.x, y - ABYSS.y) <= this.radius;
  }
}
