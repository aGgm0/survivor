import type { Rng } from '../../core/math';
import { CRYPT, type CellRect } from '../../data/crypt';
import { QUEST, SHRINES, type SiteId } from '../../data/quest';

/** px entre un mur et un objet écarté */
const DROP_MARGIN = 8;

interface Rect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface QuestSite {
  readonly id: SiteId;
  readonly x: number;
  readonly y: number;
}

/**
 * Quête du cran IV (règles seules, testées sans partie). La crypte et ses 3 sanctuaires
 * apparaissent une fois par partie. Chaque défi réussi allume une bougie, la clé ouvre la crypte,
 * et le rituel (l'Œil mort) mène à l'autre monde. Les murs de la crypte arrêtent le joueur, pas la
 * horde : elle va toujours droit sur lui, elle resterait collée derrière.
 */
export class Quest {
  sites: readonly QuestSite[] = [];
  /** Murs de la crypte (px du monde) */
  private walls: readonly Rect[] = [];
  private door: Rect | null = null;
  private footprint: Rect | null = null;
  /** Défis réussis (0 à 3) : autant de bougies allumées */
  candles = 0;
  /** Clé trouvée : la porte de la crypte est ouverte */
  hasKey = false;
  /** Boss de fin tué (la partie continue en sans fin) : le rituel peut commencer */
  eyeDead = false;
  /** s passées dans le cercle sans en sortir */
  private ritualTime = 0;
  ritualDone = false;
  /** Temps de partie de la fin du rituel (flash) */
  ritualDoneAt = 0;
  /** Temps de partie de leur apparition */
  openedAt = 0;

  get isOpen(): boolean {
    return this.sites.length > 0;
  }

  get crypt(): QuestSite | undefined {
    return this.sites[0];
  }

  get ritualReady(): boolean {
    return this.candles >= SHRINES.length && this.hasKey && this.eyeDead && !this.ritualDone;
  }

  /** 0 à 1 */
  get ritualProgress(): number {
    return this.ritualTime / CRYPT.ritual.hold;
  }

  /**
   * Avance le rituel si le joueur est dans le cercle ; en sortir l'annule (on ne part jamais par
   * accident). Renvoie ce qui vient de se passer.
   */
  updateRitual(
    dt: number,
    player: { readonly x: number; readonly y: number },
    time: number,
  ): 'started' | 'running' | 'cancelled' | 'done' | null {
    const site = this.crypt;
    if (!site || !this.ritualReady) return null;
    const { y, radius, hold } = CRYPT.ritual;
    const inside = Math.hypot(player.x - site.x, player.y - site.y - y * CRYPT.cell) < radius;
    const before = this.ritualTime;
    if (!inside) {
      this.ritualTime = 0;
      return before > 0 ? 'cancelled' : null;
    }
    this.ritualTime = Math.min(hold, before + dt);
    if (this.ritualTime >= hold) {
      this.ritualDone = true;
      this.ritualDoneAt = time;
      return 'done';
    }
    return before === 0 ? 'started' : 'running';
  }

  /** Vrai si la quête doit s'ouvrir maintenant */
  isDue(curse: number, stageTime: number): boolean {
    return !this.isOpen && curse >= QUEST.curse && stageTime >= QUEST.at;
  }

  /** Place la crypte dans une direction au hasard, les sanctuaires tout autour d'elle. */
  open(playerX: number, playerY: number, rng: Rng, stageTime: number): boolean {
    if (this.isOpen) return false;
    const toCrypt = rng.range(0, Math.PI * 2);
    const x = playerX + Math.cos(toCrypt) * QUEST.cryptDistance;
    const y = playerY + Math.sin(toCrypt) * QUEST.cryptDistance;
    // Tirée à part : sinon un sanctuaire serait toujours pile derrière le joueur
    const turn = rng.range(0, Math.PI * 2);
    this.sites = [
      { id: 'crypt', x, y },
      ...SHRINES.map((id, i) => {
        const a = turn + (i / SHRINES.length) * Math.PI * 2;
        return {
          id,
          x: x + Math.cos(a) * QUEST.shrineDistance,
          y: y + Math.sin(a) * QUEST.shrineDistance,
        };
      }),
    ];
    this.openedAt = stageTime;
    this.walls = cryptWalls(x, y);
    this.door = toWorld(x, y, CRYPT.door);
    this.footprint = toWorld(x, y, CRYPT.footprint);
    return true;
  }

  /** Remet un corps hors des murs de la crypte (rien tant qu'elle n'est pas là). */
  keepOut(body: { x: number; y: number }, radius: number): void {
    // 2 passages : sorti d'un mur, on peut être poussé dans son voisin (coin)
    for (let pass = 0; pass < 2; pass++) {
      for (const w of this.walls) pushOut(body, radius, w);
      if (this.door && !this.hasKey) pushOut(body, radius, this.door);
    }
  }

  /**
   * Écarte un objet lâché là où l'on ne pourrait pas le ramasser : sous la crypte fermée, ou dans
   * ses murs une fois ouverte.
   */
  keepReachable(point: { x: number; y: number }): void {
    if (!this.footprint) return;
    if (!this.hasKey) pushOut(point, DROP_MARGIN, this.footprint);
    else this.keepOut(point, DROP_MARGIN);
  }
}

function toWorld(x: number, y: number, r: CellRect): Rect {
  const c = CRYPT.cell;
  return {
    left: x + r.x * c,
    top: y + r.y * c,
    right: x + (r.x + r.w) * c,
    bottom: y + (r.y + r.h) * c,
  };
}

function cryptWalls(x: number, y: number): Rect[] {
  return [
    ...[...CRYPT.walls, ...CRYPT.towers].map((b) =>
      toWorld(x, y, { x: b.x, y: b.y, w: b.w, h: b.top + b.face }),
    ),
    // Statues : leur socle
    ...CRYPT.statues.map(([sx, sy]) => toWorld(x, y, { x: sx - 1, y: sy - 0.6, w: 2, h: 0.6 })),
  ];
}

/** Cercle contre rectangle : ressort par le côté le plus proche. */
function pushOut(body: { x: number; y: number }, radius: number, r: Rect): void {
  const nearX = Math.min(Math.max(body.x, r.left), r.right);
  const nearY = Math.min(Math.max(body.y, r.top), r.bottom);
  const dx = body.x - nearX;
  const dy = body.y - nearY;
  const dist = Math.hypot(dx, dy);
  if (dist >= radius) return;
  if (dist > 0) {
    body.x = nearX + (dx / dist) * radius;
    body.y = nearY + (dy / dist) * radius;
    return;
  }
  // Centre dans le mur (téléportation) : le bord le plus proche
  const left = body.x - r.left;
  const right = r.right - body.x;
  const top = body.y - r.top;
  const bottom = r.bottom - body.y;
  const min = Math.min(left, right, top, bottom);
  if (min === left) body.x = r.left - radius;
  else if (min === right) body.x = r.right + radius;
  else if (min === top) body.y = r.top - radius;
  else body.y = r.bottom + radius;
}
