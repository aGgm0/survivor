import type { Rng } from '../../core/math';
import { CRYPT, type CellRect } from '../../data/crypt';
import {
  CHALLENGES,
  CHEST_OFFSET_Y,
  KEY_CHESTS,
  QUEST,
  SHRINES,
  SLAB_OFFSET_Y,
  type ShrineId,
  type SiteId,
} from '../../data/quest';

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

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Ce qui vient de se passer dans un défi */
export type ChallengeEvent = 'started' | 'step' | 'spilled' | 'done' | 'failed';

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
  /** Défis réussis : autant de bougies allumées */
  readonly done = new Set<ShrineId>();
  /** Défi en cours (un seul à la fois) */
  active: ShrineId | null = null;
  /** s restantes (Dalles, Mimique) */
  timeLeft = 0;
  /** L'autre fontaine, à purifier */
  blood: Point = { x: 0, y: 0 };
  /** Doses d'eau portées */
  water = 0;
  private spillAfter = 0;
  private hitsSeen = 0;
  /** Les 6 dalles, dans l'ordre */
  slabs: readonly Point[] = [];
  /** Dalle à atteindre */
  nextSlab = 0;
  /** Où est la Mimique (son coffre tant qu'elle dort) */
  mimic: Point = { x: 0, y: 0 };
  private retryAt = 0;
  /** Dernier résultat, à afficher quelques secondes */
  message = '';
  messageAt = -Infinity;
  /** Coffres scellés, sortis après les 3 défis */
  chests: readonly (Point & { opened: boolean })[] = [];
  /** Celui de la clé */
  private keyChest = 0;
  /** Temps de partie où la clé a été trouvée (affichage) */
  keyAt = -Infinity;
  /** Clé trouvée : la porte de la crypte est ouverte */
  hasKey = false;
  /** Boss de fin tué (la partie continue, voir QUEST.endAt) : le rituel peut commencer */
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

  get candles(): number {
    return this.done.size;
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
    this.placeChallenges(x, y, rng);
    this.openedAt = stageTime;
    this.walls = cryptWalls(x, y);
    this.door = toWorld(x, y, CRYPT.door);
    this.footprint = toWorld(x, y, CRYPT.footprint);
    return true;
  }

  private placeChallenges(cryptX: number, cryptY: number, rng: Rng): void {
    const { fountains, slabs } = CHALLENGES;
    const spring = this.site('fountains');
    // De côté par rapport à la crypte : ni vers elle, ni droit vers un autre sanctuaire
    const side = Math.atan2(spring.y - cryptY, spring.x - cryptX) + (Math.PI / 2) * sign(rng);
    this.blood = {
      x: spring.x + Math.cos(side) * fountains.distance,
      y: spring.y + Math.sin(side) * fountains.distance,
    };
    const start = this.site('slabs');
    const away = Math.atan2(start.y - cryptY, start.x - cryptX);
    let turn = sign(rng);
    let at = { x: start.x, y: start.y + SLAB_OFFSET_Y };
    const path = [at];
    while (path.length < slabs.count) {
      const angle = away + turn * rng.range(slabs.turnMin, slabs.turnMax);
      const step = rng.range(slabs.stepMin, slabs.stepMax);
      at = { x: at.x + Math.cos(angle) * step, y: at.y + Math.sin(angle) * step };
      path.push(at);
      turn = -turn;
    }
    this.slabs = path;
    this.mimic = this.chest;
    const { count, distance: far } = KEY_CHESTS;
    const first = rng.range(0, Math.PI * 2);
    this.chests = Array.from({ length: count }, (_, i) => {
      const a = first + (i / count) * Math.PI * 2;
      return { x: cryptX + Math.cos(a) * far, y: cryptY + Math.sin(a) * far, opened: false };
    });
    this.keyChest = rng.int(0, count - 1);
  }

  /** Les coffres scellés sont là : 3 défis réussis, clé pas encore trouvée */
  get chestsOut(): boolean {
    return this.done.size >= SHRINES.length && !this.hasKey;
  }

  /** Coffre où était la clé, une fois trouvée */
  get keyHolder(): Point | null {
    return this.hasKey && this.chests[this.keyChest]?.opened
      ? (this.chests[this.keyChest] ?? null)
      : null;
  }

  /** Ouvre le coffre que le joueur touche : la clé, ou un piège (sa place, pour la Mimique). */
  openChest(player: Point, time: number): 'key' | Point | null {
    if (!this.chestsOut) return null;
    for (let i = 0; i < this.chests.length; i++) {
      const chest = this.chests[i];
      if (!chest || chest.opened || distance(player, chest) > KEY_CHESTS.reach) continue;
      chest.opened = true;
      this.messageAt = time;
      if (i !== this.keyChest) {
        this.message = 'C’était une Mimique !';
        return chest;
      }
      this.message = 'La clé ! La crypte est ouverte';
      this.hasKey = true;
      this.keyAt = time;
      return 'key';
    }
    return null;
  }

  /** Message affiché quelques secondes en bas de l'écran */
  announce(message: string, time: number): void {
    this.message = message;
    this.messageAt = time;
  }

  private site(id: SiteId): Point {
    return this.sites.find((s) => s.id === id) ?? { x: 0, y: 0 };
  }

  /** Coffre de la Tanière */
  get chest(): Point {
    const lair = this.site('lair');
    return { x: lair.x, y: lair.y + CHEST_OFFSET_Y };
  }

  /** Où l'on commence un défi */
  startOf(id: ShrineId): Point {
    if (id === 'slabs') return this.slabs[0] ?? this.site(id);
    return id === 'lair' ? this.chest : this.site(id);
  }

  /** Où aller maintenant pour ce sanctuaire ; null une fois réussi. */
  target(id: ShrineId): Point | null {
    if (this.done.has(id)) return null;
    if (this.active !== id) return this.site(id);
    if (id === 'fountains') return this.blood;
    return id === 'lair' ? this.mimic : (this.slabs[this.nextSlab] ?? null);
  }

  /**
   * Avance le défi en cours, ou en commence un si le joueur est au bon endroit. Rater ne coûte que
   * du temps. La Mimique est un vrai ennemi : la scène la fait apparaître et dit quand elle meurt.
   */
  updateChallenges(
    dt: number,
    player: { readonly x: number; readonly y: number; readonly hitsTaken: number },
    time: number,
  ): ChallengeEvent | null {
    if (!this.isOpen) return null;
    if (!this.active) return time < this.retryAt ? null : this.tryStart(player);
    if (this.active === 'fountains') return this.carryWater(player, time);
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) return this.fail('Trop tard', time);
    if (this.active === 'lair') return null;
    const next = this.slabs[this.nextSlab];
    if (!next || distance(player, next) > CHALLENGES.slabs.radius) return null;
    this.nextSlab++;
    return this.nextSlab >= this.slabs.length ? this.succeed(time) : 'step';
  }

  private tryStart(player: Point & { readonly hitsTaken: number }): ChallengeEvent | null {
    const { fountains, slabs, lair } = CHALLENGES;
    for (const id of SHRINES) {
      if (this.done.has(id)) continue;
      const reach =
        id === 'fountains' ? fountains.reach : id === 'slabs' ? slabs.radius : lair.wakeDistance;
      if (distance(player, this.startOf(id)) > reach) continue;
      this.active = id;
      this.timeLeft = id === 'slabs' ? slabs.time : lair.time;
      this.nextSlab = 1;
      this.water = fountains.doses;
      this.hitsSeen = player.hitsTaken;
      this.spillAfter = 0;
      this.message = '';
      return 'started';
    }
    return null;
  }

  private carryWater(
    player: Point & { readonly hitsTaken: number },
    time: number,
  ): ChallengeEvent | null {
    const { reach, doses, needed, spillDelay } = CHALLENGES.fountains;
    const hit = player.hitsTaken > this.hitsSeen;
    this.hitsSeen = player.hitsTaken;
    if (distance(player, this.site('fountains')) < reach) {
      this.water = doses; // encore à la source : on remplit
      return null;
    }
    if (distance(player, this.blood) < reach) return this.succeed(time);
    if (!hit || time < this.spillAfter) return null;
    this.spillAfter = time + spillDelay;
    this.water--;
    return this.water < needed ? this.fail('Trop d’eau renversée', time) : 'spilled';
  }

  /** La Mimique est morte. */
  mimicKilled(time: number): ChallengeEvent | null {
    return this.active === 'lair' ? this.succeed(time) : null;
  }

  private succeed(time: number): ChallengeEvent {
    if (this.active) this.done.add(this.active);
    this.active = null;
    this.message = `Défi réussi · ${this.done.size} / ${SHRINES.length}`;
    this.messageAt = time;
    return 'done';
  }

  private fail(why: string, time: number): ChallengeEvent {
    this.active = null;
    this.mimic = this.chest;
    this.retryAt = time + CHALLENGES.retryDelay;
    this.message = `${why} · recommence`;
    this.messageAt = time;
    return 'failed';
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

function sign(rng: Rng): number {
  return rng.next() < 0.5 ? -1 : 1;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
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
