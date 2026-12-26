// Rayon (Rayon prismatique) : un rayon continu vers l'ennemi le plus proche, qui traverse tout sur
// sa ligne, illumine ce qu'il touche et se divise vers les voisins de sa cible. Sa charge monte tant
// qu'il brûle quelqu'un, même s'il change de cible. Mutations : Prisme (3 rayons sur 3 cibles,
// Aurore : les divisions se divisent encore) et Focalisé (un seul rayon géant qui vise les gros,
// Zénith : une colonne de lumière à pleine charge).

import { BEAM_LOOK } from '../data/feel';
import { ZENITH_COLUMN_FX, ZENITH_FX } from '../data/sprites';
import { MAX_BEAM_TARGETS, MAX_BEAMS, type BeamWeaponDef } from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { formatNumber } from '../ui/formatNumber';
import { cooldownStat, FLOAT_EPSILON, nearestBigFirst, scaledCooldown } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

/** État d'un rayon, créé une fois par l'arme : ennemis touchés, dans l'ordre des divisions. */
export interface BeamState {
  /** Les `mains` premiers : cibles des rayons principaux (null : pas de cible) ; puis les divisions */
  readonly targets: (Enemy | null)[];
  /** D'où part le rayon de chaque ennemi : index dans `targets` (-1 : le joueur) */
  readonly parents: Int8Array;
  /** Où est chaque cible au moment de la brûlure (elle peut en mourir avant de diviser le rayon) */
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  /** Rayons principaux, et cases remplies (rayons et divisions) */
  mains: number;
  size: number;
  /** Aurore éveillée : morts de cette brûlure, qui éclatent à la fin (x, y) */
  readonly bursts: Float64Array;
  /** s de charge : monte tant qu'il brûle quelqu'un, redescend sans cible */
  heldFor: number;
  /** Zénith : s avant la prochaine colonne, son départ, son point d'impact, déjà tombée */
  zenithTimer: number;
  zenithAt: number;
  zenithX: number;
  zenithY: number;
  zenithLanded: boolean;
  /** Zénith éveillé : prochaine frappe de la colonne qui reste */
  zenithTickAt: number;
  /** Cible de chaque rayon principal quand ses divisions ont été choisies */
  readonly splitFrom: (Enemy | null)[];
  /** Cibles tuées par la brûlure en cours (même case que `targets`) */
  readonly dead: Uint8Array;
  /** Traces des rayons qui ont tué (`TRACE_STRIDE` valeurs chacune), et prochaine à remplacer */
  readonly traces: Float64Array;
  nextTrace: number;
  /** Rayon qui pivote (Focalisé) : sa direction (rad), et celle de l'update d'avant (dessin) */
  angle: number;
  prevAngle: number;
  /** Temps de partie où il avait encore une cible */
  targetAt: number;
}

/** Trace : départ (x, y), arrivée (x, y), largeur, couleur (n° du rayon, -1 : l'arme), date, 1 = rayon principal */
const TRACE_STRIDE = 8;
/** Deux brûlures complètes : avec la Hâte, la suivante tombe avant que les traces s'effacent */
const MAX_TRACES = MAX_BEAM_TARGETS * 2;

/** Éclats de l'Aurore éveillée par brûlure, au plus (place réservée) */
const MAX_BURSTS = 8;
/** rad : écart entre deux rayons du Prisme, pour qu'ils ne se superposent pas (si possible) */
const MAIN_GAP = 0.45;
/** s sans personne à portée avant que le rayon qui pivote s'éteigne : il ne clignote pas entre deux cibles */
const SWEEP_OFF = 0.3;

export function createBeam(): BeamState {
  return {
    targets: new Array<Enemy | null>(MAX_BEAM_TARGETS).fill(null),
    parents: new Int8Array(MAX_BEAM_TARGETS),
    xs: new Float64Array(MAX_BEAM_TARGETS),
    ys: new Float64Array(MAX_BEAM_TARGETS),
    mains: 1,
    size: 0,
    bursts: new Float64Array(MAX_BURSTS * 2),
    heldFor: 0,
    zenithTimer: 0,
    zenithAt: -Infinity,
    zenithX: 0,
    zenithY: 0,
    zenithLanded: true,
    zenithTickAt: 0,
    splitFrom: new Array<Enemy | null>(MAX_BEAMS).fill(null),
    dead: new Uint8Array(MAX_BEAM_TARGETS),
    traces: new Float64Array(MAX_TRACES * TRACE_STRIDE).fill(-Infinity),
    nextTrace: 0,
    angle: 0,
    prevAngle: 0,
    targetAt: -Infinity,
  };
}

/** Le rayon lâche tout (téléportation, plus de cible) : la charge repart de zéro. */
export function releaseBeam(beam: BeamState): void {
  beam.targets.fill(null);
  beam.size = 0;
  beam.heldFor = 0;
}

/** Part de la charge, de 0 à 1 */
function chargeOf(weapon: Weapon, beam: BeamState): number {
  return weapon.beamRampTime > 0 ? Math.min(1, beam.heldFor / weapon.beamRampTime) : 1;
}

const isBig = (e: Enemy) => e.type.elite === true || e.type.boss === true;

/** Garde la cible du rayon n° `i` tant qu'elle est vivante et à portée (un peu plus loin). */
function keepsTarget(
  weapon: Weapon,
  def: BeamWeaponDef,
  ctx: WeaponUpdateContext,
  i: number,
): boolean {
  const e = weapon.beam?.targets[i];
  if (!e?.active || e.untouchable) return false;
  if (Math.hypot(e.x - ctx.x, e.y - ctx.y) > weapon.range * def.keepRange + e.type.radius)
    return false;
  // Focalisé : lâche un petit dès qu'une élite ou un boss arrive à portée
  if (!weapon.mutation?.bigFirst || isBig(e)) return true;
  const better = nearestBigFirst(ctx, weapon.range);
  return !better || !isBig(better);
}

/**
 * Cible d'un rayon de plus (Prisme) : l'ennemi le plus proche que les autres rayons ne visent pas,
 * de préférence dans une autre direction (sinon les 3 rayons se superposent).
 */
function anotherTarget(weapon: Weapon, ctx: WeaponUpdateContext, i: number): Enemy | null {
  const beam = weapon.beam;
  if (!beam) return null;
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(ctx.x, ctx.y, weapon.range, candidates);
  let best: Enemy | null = null;
  let bestRank = Infinity;
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active || e.untouchable || e.type.prop) continue;
    const d = Math.hypot(e.x - ctx.x, e.y - ctx.y);
    if (d > weapon.range) continue;
    let rank = d;
    const angle = Math.atan2(e.y - ctx.y, e.x - ctx.x);
    for (let m = 0; m < beam.mains && rank < Infinity; m++) {
      const other = beam.targets[m];
      if (m === i || !other?.active) continue;
      if (other === e) rank = Infinity;
      else {
        const turn = angle - Math.atan2(other.y - ctx.y, other.x - ctx.x);
        if (Math.cos(turn) > Math.cos(MAIN_GAP)) rank += weapon.range;
      }
    }
    if (rank < bestRank) {
      bestRank = rank;
      best = e;
    }
  }
  return best;
}

/** Cible d'un rayon qui pivote : élites et boss d'abord, puis la plus proche qui le fait peu tourner. */
function targetAhead(weapon: Weapon, ctx: WeaponUpdateContext, angle: number): Enemy | null {
  const { candidates } = ctx;
  const { range } = weapon;
  const count = ctx.collisions.queryNeighbors(ctx.x, ctx.y, range, candidates);
  let best: Enemy | null = null;
  let bestRank = Infinity;
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active || e.untouchable || e.type.prop) continue;
    const d = Math.hypot(e.x - ctx.x, e.y - ctx.y);
    if (d > range) continue;
    const turn = Math.abs(turnTo(angle, Math.atan2(e.y - ctx.y, e.x - ctx.x)));
    const rank = d + (turn / Math.PI) * range + (isBig(e) ? 0 : range * 2);
    if (rank < bestRank) {
      bestRank = rank;
      best = e;
    }
  }
  return best;
}

/** Plus court chemin de l'angle `from` à l'angle `to`, entre -π et π */
function turnTo(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Rayon qui pivote (Focalisé) : allumé tant qu'il y a quelqu'un à portée, il tourne vers sa cible à
 * `rate` rad/s au plus et brûle ce qu'il balaie. Plus personne : il s'éteint.
 */
function sweep(
  weapon: Weapon,
  def: BeamWeaponDef,
  ctx: WeaponUpdateContext,
  rate: number,
): Enemy | null {
  const beam = weapon.beam;
  if (!beam) return null;
  const lit = beam.size === 1 && beam.mains === 1;
  if (!keepsTarget(weapon, def, ctx, 0)) beam.targets[0] = targetAhead(weapon, ctx, beam.angle);
  const target = beam.targets[0] ?? null;
  if (target) beam.targetAt = ctx.now;
  const change = target ? ctx.dt : -ctx.dt * def.decay;
  beam.heldFor = Math.max(0, Math.min(weapon.beamRampTime, beam.heldFor + change));
  if (!target && (!lit || ctx.now - beam.targetAt >= SWEEP_OFF)) {
    beam.size = 0;
    return null;
  }
  const wanted = target ? Math.atan2(target.y - ctx.y, target.x - ctx.x) : beam.angle;
  if (!lit) {
    beam.angle = wanted; // il s'allume droit sur sa cible
    beam.targets.fill(null, 1);
    beam.mains = 1;
    beam.size = 1;
    beam.parents[0] = -1;
    ctx.events.onFire?.(weapon);
  }
  beam.prevAngle = beam.angle;
  const turn = turnTo(beam.angle, wanted);
  beam.angle += Math.max(-rate * ctx.dt, Math.min(rate * ctx.dt, turn));
  return target;
}

/** Cible de chaque rayon principal ; la charge monte s'il y en a une, redescend sinon. */
function aim(weapon: Weapon, def: BeamWeaponDef, ctx: WeaponUpdateContext): Enemy | null {
  const beam = weapon.beam;
  if (!beam) return null;
  const wasIdle = beam.size === 0;
  if (beam.mains !== weapon.beamCount) {
    // Vient de muter : les anciennes divisions prendraient la place des nouveaux rayons
    beam.targets.fill(null);
    beam.mains = weapon.beamCount;
    beam.size = 0;
  }
  let first: Enemy | null = null;
  for (let i = 0; i < beam.mains; i++) {
    if (!keepsTarget(weapon, def, ctx, i)) {
      if (i > 0) beam.targets[i] = first ? anotherTarget(weapon, ctx, i) : null;
      else if (weapon.mutation?.bigFirst) beam.targets[i] = nearestBigFirst(ctx, weapon.range);
      else beam.targets[i] = ctx.findNearest(ctx.x, ctx.y, weapon.range);
      beam.parents[i] = -1;
    }
    if (i === 0) first = beam.targets[0] ?? null;
  }
  if (!first) {
    beam.size = 0;
    beam.heldFor = Math.max(0, beam.heldFor - ctx.dt * def.decay);
    return null;
  }
  beam.size = Math.max(beam.size, beam.mains);
  beam.heldFor = Math.min(weapon.beamRampTime, beam.heldFor + ctx.dt);
  if (wasIdle) ctx.events.onFire?.(weapon);
  return first;
}

/** Ajoute les `wanted` voisins les plus proches de la cible n° `from`, pas encore brûlés. */
function split(weapon: Weapon, ctx: WeaponUpdateContext, from: number, wanted: number): void {
  const beam = weapon.beam;
  if (!beam || wanted <= 0) return;
  const range = weapon.beamSplitRange;
  const x = beam.xs[from] ?? 0;
  const y = beam.ys[from] ?? 0;
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    range + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let n = 0; n < wanted && beam.size < MAX_BEAM_TARGETS; n++) {
    let best: Enemy | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < count; i++) {
      const e = candidates[i];
      if (!e?.active || e.untouchable || e.beamHitAt === ctx.now) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d >= bestDist || d > range + e.type.radius) continue;
      best = e;
      bestDist = d;
    }
    if (!best) return;
    // Réservé tout de suite : une autre division ne le prendra pas
    best.beamHitAt = ctx.now;
    beam.targets[beam.size] = best;
    beam.parents[beam.size] = from;
    beam.xs[beam.size] = best.x;
    beam.ys[beam.size] = best.y;
    beam.size++;
  }
}

/** Divisions de tous les rayons principaux, puis celles des divisions (Aurore). */
function splitAll(weapon: Weapon, ctx: WeaponUpdateContext, beam: BeamState): void {
  beam.size = beam.mains;
  for (let m = 0; m < beam.mains; m++) if (beam.targets[m]) split(weapon, ctx, m, weapon.count);
  const aurora = weapon.superMutation?.aurora;
  const firstRing = beam.size;
  if (aurora) for (let i = beam.mains; i < firstRing; i++) split(weapon, ctx, i, aurora.splits);
}

/**
 * Range au début de `ctx.candidates` les ennemis sur la ligne du rayon, et renvoie leur nombre.
 * `target` null : le rayon suit sa propre direction (celui qui pivote), pas sa cible.
 */
function collectLine(weapon: Weapon, ctx: WeaponUpdateContext, target: Enemy | null): number {
  const { candidates } = ctx;
  const { range } = weapon;
  const half = weapon.beamWidth / 2;
  const d = target ? Math.hypot(target.x - ctx.x, target.y - ctx.y) : 0;
  const angle = weapon.beam?.angle ?? 0;
  const dirX = target ? (d > 0 ? (target.x - ctx.x) / d : 1) : Math.cos(angle);
  const dirY = target ? (d > 0 ? (target.y - ctx.y) / d : 0) : Math.sin(angle);
  const count = ctx.collisions.queryNeighbors(
    ctx.x + (dirX * range) / 2,
    ctx.y + (dirY * range) / 2,
    range / 2 + half + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  let kept = 0;
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active) continue;
    const dx = e.x - ctx.x;
    const dy = e.y - ctx.y;
    const along = dx * dirX + dy * dirY;
    const r = e.type.radius;
    // La cible est toujours touchée, même gardée un peu au-delà de la portée
    const onLine = along > -r && along < range + r && Math.abs(dy * dirX - dx * dirY) <= half + r;
    if (e === target || onLine) candidates[kept++] = e;
  }
  return kept;
}

/**
 * Entre deux brûlures : un rayon qui change de cible, ou dont une division vient de tuer, montre
 * tout de suite ses prochaines divisions. Sans dégâts : la brûlure suivante les choisit à nouveau.
 */
function previewSplits(weapon: Weapon, ctx: WeaponUpdateContext, beam: BeamState): void {
  let stale = false;
  for (let m = 0; m < beam.mains; m++) if (beam.targets[m] !== beam.splitFrom[m]) stale = true;
  for (let i = beam.mains; i < beam.size; i++) if (!beam.targets[i]?.active) stale = true;
  if (!stale) return;
  for (let m = 0; m < beam.mains; m++) {
    const target = beam.targets[m] ?? null;
    beam.splitFrom[m] = target;
    if (!target) continue;
    beam.xs[m] = target.x;
    beam.ys[m] = target.y;
    // Ceux de sa ligne seront brûlés par le rayon lui-même : pas de division vers eux
    const count = collectLine(weapon, ctx, target);
    for (let i = 0; i < count; i++) {
      const e = ctx.candidates[i];
      if (e) e.beamHitAt = ctx.now;
    }
  }
  splitAll(weapon, ctx, beam);
}

/** Brûle un ennemi et l'illumine. Renvoie le nombre d'éclats de l'Aurore éveillée en attente. */
function burnOne(
  weapon: Weapon,
  def: BeamWeaponDef,
  ctx: WeaponUpdateContext,
  e: Enemy,
  damage: number,
  bursts: number,
): number {
  const beam = weapon.beam;
  const { x, y } = e;
  const dx = x - ctx.x;
  const dy = y - ctx.y;
  const d = Math.hypot(dx, dy) || 1;
  const kills = weapon.kills;
  e.beamHitAt = ctx.now;
  damageEnemy(weapon, e, damage, ctx.events, dx / d, dy / d);
  if (weapon.kills > kills) {
    const max = Math.min(MAX_BURSTS, weapon.awakening?.lightBurst?.max ?? 0);
    if (!beam || bursts >= max) return bursts;
    beam.bursts[bursts * 2] = x;
    beam.bursts[bursts * 2 + 1] = y;
    return bursts + 1;
  }
  if (e.active && !e.type.prop) {
    e.litBonus = def.light.amount;
    e.litUntil = ctx.now + def.light.duration;
  }
  return bursts;
}

/** Un rayon peut tuer la cible d'un autre (Prisme) : toutes les cases qui la visent sont marquées. */
function markDead(beam: BeamState, e: Enemy): void {
  for (let m = 0; m < beam.mains; m++) if (beam.targets[m] === e) beam.dead[m] = 1;
}

/**
 * Garde la trace des rayons dont un bout vient de mourir : le dessin suit des ennemis vivants, sans
 * elle un ennemi tué du premier coup mourrait sans qu'on ait vu le rayon.
 */
function leaveTraces(weapon: Weapon, ctx: WeaponUpdateContext, beam: BeamState): void {
  const { traces } = beam;
  for (let i = 0; i < beam.size; i++) {
    const main = i < beam.mains;
    const parent = main ? -1 : (beam.parents[i] ?? 0);
    if (!beam.dead[i] && (main || !beam.dead[parent])) continue;
    let x1 = beam.xs[i] ?? 0;
    let y1 = beam.ys[i] ?? 0;
    if (main) {
      // Comme le rayon vivant : jusqu'au bout de sa portée
      const d = Math.hypot(x1 - ctx.x, y1 - ctx.y) || 1;
      const reach = Math.max(weapon.range, d) / d;
      x1 = ctx.x + (x1 - ctx.x) * reach;
      y1 = ctx.y + (y1 - ctx.y) * reach;
    }
    const o = beam.nextTrace * TRACE_STRIDE;
    beam.nextTrace = (beam.nextTrace + 1) % MAX_TRACES;
    traces[o] = main ? ctx.x : (beam.xs[parent] ?? 0);
    traces[o + 1] = main ? ctx.y : (beam.ys[parent] ?? 0);
    traces[o + 2] = x1;
    traces[o + 3] = y1;
    traces[o + 4] = main ? weapon.beamWidth : BEAM_LOOK.splitWidth;
    traces[o + 5] = main && beam.mains === 1 ? -1 : i;
    traces[o + 7] = main ? 1 : 0;
    traces[o + 6] = ctx.now;
    // Sa place dans la réserve peut resservir ailleurs : plus de rayon vers elle
    if (!main && beam.dead[i]) beam.targets[i] = null;
  }
}

/** Une brûlure : chaque rayon traverse sa ligne, puis se divise vers les voisins de sa cible. */
function burn(weapon: Weapon, def: BeamWeaponDef, ctx: WeaponUpdateContext): void {
  const beam = weapon.beam;
  if (!beam) return;
  const damage = weapon.damage * (1 + (weapon.beamRampMax - 1) * chargeOf(weapon, beam));
  const { candidates } = ctx;
  const turning = weapon.mutation?.turnRate !== undefined;
  let bursts = 0;
  beam.dead.fill(0);
  // Avant de brûler : un rayon peut tuer la cible d'un autre, qui part quand même en trace
  for (let m = 0; m < beam.mains; m++) {
    beam.xs[m] = beam.targets[m]?.x ?? ctx.x;
    beam.ys[m] = beam.targets[m]?.y ?? ctx.y;
  }
  for (let m = 0; m < beam.mains; m++) {
    const target = beam.targets[m];
    if (!turning && !target?.active) continue;
    const count = collectLine(weapon, ctx, turning ? null : (target ?? null));
    for (let i = 0; i < count; i++) {
      const e = candidates[i];
      if (!e?.active || e.beamHitAt === ctx.now) continue;
      const kills = weapon.kills;
      bursts = burnOne(weapon, def, ctx, e, damage, bursts);
      if (weapon.kills > kills || !e.active) markDead(beam, e);
    }
  }
  // Les divisions prennent ceux que les rayons n'ont pas touchés
  splitAll(weapon, ctx, beam);
  const aurora = weapon.superMutation?.aurora;
  const splitDamage = damage * (aurora?.splitRatio ?? def.splitRatio);
  for (let i = beam.mains; i < beam.size; i++) {
    const e = beam.targets[i];
    if (!e?.active) continue;
    const kills = weapon.kills;
    bursts = burnOne(weapon, def, ctx, e, splitDamage, bursts);
    if (weapon.kills > kills || !e.active) beam.dead[i] = 1;
  }
  // Celui qui pivote reste allumé : pas de trace à la place
  if (!turning) leaveTraces(weapon, ctx, beam);
  // Aurore éveillée : les tués par un éclat n'éclatent pas, sinon toute la horde y passerait
  const light = weapon.awakening?.lightBurst;
  for (let i = 0; light && i < bursts; i++) {
    const x = beam.bursts[i * 2] ?? 0;
    const y = beam.bursts[i * 2 + 1] ?? 0;
    ctx.events.onLightBurst?.(x, y, light.radius);
    strikeArea(weapon, ctx, x, y, light.radius, damage * light.damageMult, 0);
  }
  // Cible morte : lâchée tout de suite, sa place dans la réserve peut resservir
  for (let m = 0; m < beam.mains; m++) if (!beam.targets[m]?.active) beam.targets[m] = null;
}

/** Touche chaque ennemi du disque, poussé vers l'extérieur. */
function strikeArea(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  x: number,
  y: number,
  radius: number,
  damage: number,
  knockbackMult: number,
): void {
  const { candidates } = ctx;
  const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
  const count = ctx.collisions.queryNeighbors(x, y, reach, candidates);
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius + e.type.radius) continue;
    const nx = d > 0 ? dx / d : 1;
    const ny = d > 0 ? dy / d : 0;
    damageEnemy(weapon, e, damage, ctx.events, nx, ny, 'direct', knockbackMult);
  }
}

/** Zénith éveillé : la colonne glisse vers l'ennemi le plus proche d'elle et frappe à chaque tick. */
function updateColumn(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  beam: BeamState,
  fall: number,
): void {
  const column = weapon.awakening?.column;
  const age = ctx.now - beam.zenithAt - fall;
  if (!column || !beam.zenithLanded || age >= column.stay) return;
  // La cible du rayon d'abord (le gros qu'il vise), sinon le plus proche de la colonne
  const held = beam.targets[0];
  const target = held?.active ? held : ctx.findNearest(beam.zenithX, beam.zenithY, column.range);
  if (target) {
    const dx = target.x - beam.zenithX;
    const dy = target.y - beam.zenithY;
    const d = Math.hypot(dx, dy);
    const step = d > 0 ? Math.min(1, (column.speed * ctx.dt) / d) : 0;
    beam.zenithX += dx * step;
    beam.zenithY += dy * step;
  }
  if (ctx.now < beam.zenithTickAt - FLOAT_EPSILON) return;
  beam.zenithTickAt = ctx.now + column.tick;
  const damage = weapon.damage * weapon.beamRampMax * column.damageMult;
  // Sans recul : elle les pousserait hors d'elle-même
  strikeArea(weapon, ctx, beam.zenithX, beam.zenithY, weapon.radius, damage, 0);
}

/** Zénith : à pleine charge, une colonne de lumière tombe sur la cible, puis frappe la zone. */
function updateZenith(weapon: Weapon, ctx: WeaponUpdateContext, target: Enemy | null): void {
  const zenith = weapon.superMutation?.zenith;
  const beam = weapon.beam;
  if (!zenith || !beam) return;
  beam.zenithTimer -= ctx.dt;
  const radius = weapon.radius;
  if (target && beam.zenithTimer <= 0 && chargeOf(weapon, beam) >= 1) {
    beam.zenithTimer = zenith.period;
    beam.zenithAt = ctx.now;
    beam.zenithX = target.x;
    beam.zenithY = target.y;
    beam.zenithLanded = false;
    // Éveillé : la colonne bouge, c'est le rayon qui la dessine (`renderColumn`)
    if (!weapon.awakening?.column)
      ctx.events.onEffect?.(ZENITH_FX.effect, target.x, target.y, radius * 2 * ZENITH_FX.cover);
  }
  updateColumn(weapon, ctx, beam, zenith.fall);
  if (beam.zenithLanded || ctx.now - beam.zenithAt < zenith.fall - FLOAT_EPSILON) return;
  beam.zenithLanded = true;
  beam.zenithTickAt = ctx.now + (weapon.awakening?.column?.tick ?? 0);
  const { zenithX: x, zenithY: y } = beam;
  ctx.events.onZenith?.(x, y, radius);
  strikeArea(weapon, ctx, x, y, radius, weapon.damage * weapon.beamRampMax * zenith.damageMult, 1);
}

export const BEAM_BEHAVIOR: WeaponBehavior<BeamWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.count = def.count;
    weapon.range = def.range;
    weapon.beamSplitRange = def.splitRange;
    weapon.beamWidth = def.width;
    weapon.beamRampMax = def.ramp.max;
    weapon.beamRampTime = def.ramp.time;
    weapon.beam = createBeam();
  },

  levelBase(def, t) {
    t.count = def.count;
    t.range = def.range;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    const size = mods.sizeMult ?? 1;
    const ramp = m?.ramp ?? def.ramp;
    // `jumps` : bonus de la Tempêtiste (« +1 saut » de la famille Chaînes) = une division de plus.
    // Focalisé : un seul rayon, rien ne le divise.
    const extra = (mods.extraCount ?? 0) + t.jumps;
    weapon.count = (m?.count ?? t.count) + Math.ceil(extra * (m?.extraCountMult ?? 1));
    weapon.range = t.range * (m?.rangeMult ?? 1);
    weapon.beamSplitRange = def.splitRange * size;
    weapon.beamCount = Math.min(MAX_BEAMS, m?.beams ?? 1);
    weapon.beamWidth = (m?.beamWidth ?? def.width) * size;
    weapon.beamRampMax = ramp.max;
    // Vélocité : la charge monte plus vite
    weapon.beamRampTime = ramp.time / (mods.projectileSpeedMult ?? 1);
    weapon.radius = (weapon.superMutation?.zenith?.radius ?? 0) * size;
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  update(weapon, def, ctx) {
    const beam = weapon.beam;
    if (!beam) return;
    const rate = weapon.mutation?.turnRate;
    const target = rate ? sweep(weapon, def, ctx, rate) : aim(weapon, def, ctx);
    updateZenith(weapon, ctx, target);
    weapon.cooldownTimer -= ctx.dt;
    if (rate) {
      if (beam.size === 0) weapon.cooldownTimer = Math.max(0, weapon.cooldownTimer);
      if (beam.size === 0 || weapon.cooldownTimer > FLOAT_EPSILON) return;
      weapon.cooldownTimer += weapon.cooldown;
      burn(weapon, def, ctx);
      return;
    }
    if (!target) {
      weapon.cooldownTimer = Math.max(0, weapon.cooldownTimer);
      return;
    }
    if (weapon.cooldownTimer > FLOAT_EPSILON || !target.active) {
      previewSplits(weapon, ctx, beam);
      return;
    }
    weapon.cooldownTimer += weapon.cooldown;
    burn(weapon, def, ctx);
  },

  renderAbove(ctx, weapon, _def, rc) {
    const beam = weapon.beam;
    if (!beam) return;
    renderColumn(ctx, weapon, beam, rc);
    const charge = chargeOf(weapon, beam);
    const maxLink = weapon.beamSplitRange + MAX_ENEMY_RADIUS * 2;
    const { start, prism, splitWidth, rest } = BEAM_LOOK;
    renderTraces(ctx, weapon, beam, rc);
    if (weapon.mutation?.turnRate) {
      if (beam.size > 0) renderSweep(ctx, weapon, beam, rc, rest + (1 - rest) * charge);
      return;
    }
    // Les divisions d'abord : les rayons principaux restent par-dessus
    for (let i = beam.size - 1; i >= 0; i--) {
      const e = beam.targets[i];
      if (!e?.active) continue;
      const main = i < beam.mains;
      const parent = main ? null : beam.targets[beam.parents[i] ?? 0];
      if (!main && !parent?.active) continue;
      const x0 = parent ? parent.renderX(rc.alpha) : rc.playerX;
      const y0 = parent ? parent.renderY(rc.alpha) : rc.playerY;
      const x1 = e.renderX(rc.alpha);
      const y1 = e.renderY(rc.alpha);
      const d = Math.hypot(x1 - x0, y1 - y0) || 1;
      if (!main) {
        // Ennemi replacé ailleurs entre deux brûlures : pas de trait à travers l'écran
        if (d > maxLink) continue;
        const color = prism[i % prism.length] ?? weapon.color;
        drawSplit(ctx, x0, y0, x1, y1, splitWidth, color);
        drawSpark(ctx, x1, y1, splitWidth, color, rc.time);
        continue;
      }
      // Il traverse : dessiné jusqu'au bout de sa portée, à la largeur qui brûle ; la charge le
      // rend plus blanc et plus vif, jamais plus large que ce qu'il touche.
      const color = beam.mains > 1 ? mainColor(i) : weapon.color;
      const reach = Math.max(weapon.range, d);
      const ex = x0 + ((x1 - x0) / d) * reach;
      const ey = y0 + ((y1 - y0) / d) * reach;
      const strength = rest + (1 - rest) * charge;
      drawBeam(ctx, x0, y0, ex, ey, start, weapon.beamWidth, color, rc, strength);
      drawSpark(ctx, x1, y1, weapon.beamWidth * strength, color, rc.time);
    }
  },

  cardStats(weapon) {
    const stats: [string, string][] = [];
    if (weapon.beamCount > 1) stats.push(['rayons', formatNumber(weapon.beamCount)]);
    if (weapon.count > 0) stats.push(['divisions', formatNumber(weapon.count)]);
    stats.push(
      ['largeur', `${formatNumber(weapon.beamWidth)} px`],
      ['charge', `×${formatNumber(weapon.beamRampMax, 1)}`],
      ['portée', `${formatNumber(weapon.range)} px`],
    );
    if (weapon.radius > 0) stats.push(['colonne', `${formatNumber(weapon.radius * 2)} px`]);
    stats.push(cooldownStat(weapon.cooldown));
    return stats;
  },
};

/** Rayon qui pivote : dessiné dans sa direction, avec l'éclat sur sa cible seulement s'il la touche. */
function renderSweep(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  beam: BeamState,
  rc: WeaponRenderContext,
  strength: number,
): void {
  const angle = beam.prevAngle + turnTo(beam.prevAngle, beam.angle) * rc.alpha;
  const { playerX: x, playerY: y } = rc;
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const { range, beamWidth, color } = weapon;
  drawBeam(
    ctx,
    x,
    y,
    x + dirX * range,
    y + dirY * range,
    BEAM_LOOK.start,
    beamWidth,
    color,
    rc,
    strength,
  );
  const e = beam.targets[0];
  if (!e?.active) return;
  const dx = e.renderX(rc.alpha) - x;
  const dy = e.renderY(rc.alpha) - y;
  const off = Math.abs(dy * dirX - dx * dirY);
  if (dx * dirX + dy * dirY < 0 || off > beamWidth / 2 + e.type.radius) return;
  drawSpark(ctx, x + dx, y + dy, beamWidth * strength, color, rc.time);
}

/**
 * Zénith éveillé : la colonne du pack s'allume, tourne sur ses images pleines tant qu'elle reste,
 * puis s'éteint. Sans le pack : une bande de lumière.
 */
function renderColumn(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  beam: BeamState,
  rc: WeaponRenderContext,
): void {
  const zenith = weapon.superMutation?.zenith;
  const column = weapon.awakening?.column;
  const age = rc.time - beam.zenithAt;
  if (!zenith || !column || !(age >= 0)) return;
  const { lit, loop, fps, height } = ZENITH_COLUMN_FX;
  const end = zenith.fall + column.stay;
  const sheet = rc.effects?.[ZENITH_FX.effect];
  const { zenithX: x, zenithY: y } = beam;
  if (!sheet) {
    if (age >= end) return;
    ctx.globalAlpha = age < zenith.fall ? 0.25 : 0.6;
    ctx.fillStyle = weapon.color;
    ctx.fillRect(x - weapon.radius / 2, y - height, weapon.radius, height);
    ctx.globalAlpha = 1;
    return;
  }
  let index: number;
  if (age < zenith.fall) index = Math.floor((age / zenith.fall) * lit);
  else if (age < end) index = lit + (Math.floor((age - zenith.fall) * fps) % loop);
  else index = lit + loop + Math.floor((age - end) * fps);
  if (index >= sheet.clip.frames.length) return;
  const [x0, , x1] = sheet.clip.bounds;
  const scale = (weapon.radius * 2 * ZENITH_FX.cover) / (x1 - x0 || 1);
  sheet.drawAtPivot(ctx, index, x, y, scale, scale);
}

/** Rayons des ennemis qui viennent de mourir : pleine largeur, puis de plus en plus fins. */
function renderTraces(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  beam: BeamState,
  rc: WeaponRenderContext,
): void {
  const { traces } = beam;
  const { traceTime, prism } = BEAM_LOOK;
  for (let o = 0; o < traces.length; o += TRACE_STRIDE) {
    const age = rc.time - (traces[o + 6] ?? -Infinity);
    if (age >= traceTime) continue;
    const width = (traces[o + 4] ?? 0) * (1 - Math.max(0, age) / traceTime);
    const index = traces[o + 5] ?? -1;
    const x0 = traces[o] ?? 0;
    const y0 = traces[o + 1] ?? 0;
    const x1 = traces[o + 2] ?? 0;
    const y1 = traces[o + 3] ?? 0;
    if (traces[o + 7] === 1) {
      const color = index < 0 ? weapon.color : mainColor(index);
      drawBeam(ctx, x0, y0, x1, y1, 0, width, color, rc);
    } else {
      const color = prism[index % prism.length] ?? weapon.color;
      drawSplit(ctx, x0, y0, x1, y1, width, color);
      drawSpark(ctx, x1, y1, width, color, rc.time);
    }
  }
}

/** Couleur d'un des 3 rayons du Prisme : espacées dans l'arc-en-ciel, pour les distinguer */
function mainColor(i: number): string {
  const { prism } = BEAM_LOOK;
  return prism[(i * 3) % prism.length] ?? BEAM_LOOK.core;
}

/** Une division : sa propre couleur dans l'arc-en-ciel, un halo léger et un cœur blanc. */
function drawSplit(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  color: string,
): void {
  const { core, glowAlpha } = BEAM_LOOK;
  const length = Math.hypot(x1 - x0, y1 - y0);
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  ctx.fillStyle = color;
  ctx.globalAlpha = glowAlpha;
  ctx.fillRect(0, -width, length, width * 2);
  ctx.globalAlpha = 1;
  ctx.fillRect(0, -width / 2, length, width);
  ctx.fillStyle = core;
  ctx.fillRect(0, -width / 8, length, width / 4);
  ctx.restore();
}

/** Demi-largeur d'un rayon à `d` px de son départ, en part de sa largeur : évasé, ondulé, pointu. */
function beamShape(d: number, length: number, side: number, time: number): number {
  const { flare, tip, wave, waveSpeed } = BEAM_LOOK;
  const open = 0.3 + 0.7 * Math.sqrt(Math.min(1, d / flare));
  const close = Math.sqrt(Math.min(1, Math.max(0, (length - d) / tip)));
  // Deux ondes de longueurs différentes, décalées d'un bord à l'autre : jamais deux fois la même
  const phase = time * waveSpeed;
  const ripple =
    Math.sin(d * 0.06 - phase + side * 1.3) * 0.6 + Math.sin(d * 0.15 - phase * 1.7 - side) * 0.4;
  return 0.5 * open * close * (1 + wave * ripple);
}

/**
 * Un rayon principal : halo, corps, cœur blanc et grains de lumière, dessinés par tranches pour que
 * ses bords ondulent. `width` : largeur qui brûle (halo compris) ; `strength` (0 à 1) : part du halo
 * prise par le corps et le cœur.
 */
function drawBeam(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  start: number,
  width: number,
  color: string,
  rc: WeaponRenderContext,
  strength = 1,
): void {
  const { glowAlpha, core, body, grain, grainGap, grainSpeed, slice, tip, ribbons, prism } =
    BEAM_LOOK;
  const length = Math.hypot(x1 - x0, y1 - y0) - start + tip;
  if (length <= tip) return;
  const { time } = rc;
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  // Une seule forme par couche : des tranches transparentes côte à côte laisseraient des raies
  layer(ctx, start, length, width, color, glowAlpha, time);
  layer(ctx, start, length, width * body * strength, color, 1, time);
  layer(ctx, start, length, (width * body * strength) / 2, core, 1, time);
  if (width >= ribbons.from) {
    // Deux rubans arc-en-ciel qui s'enroulent autour du rayon
    for (let d = 0; d < length; d += slice) {
      const turn = d * ribbons.turn - time * ribbons.speed;
      const amp = width * beamShape(d, length, 0, time) * 0.92;
      const hue = Math.floor(d / (slice * 5) - time * 8);
      for (let side = -1; side <= 1; side += 2) {
        const y = Math.sin(turn) * amp * side;
        // Derrière le rayon la moitié du tour : c'est ce qui donne la torsade
        if (Math.cos(turn) * side < 0) continue;
        const n = hue + (side > 0 ? 4 : 0);
        ctx.fillStyle = prism[((n % prism.length) + prism.length) % prism.length] ?? color;
        // Jusqu'à la hauteur de la tranche suivante : un ruban continu, pas des pointillés
        const next = Math.sin(turn + slice * ribbons.turn) * amp * side;
        const top = Math.round(Math.min(y, next) - ribbons.size / 2);
        const height = Math.ceil(Math.abs(next - y)) + ribbons.size;
        ctx.fillRect(start + d, top, slice, height);
      }
    }
  }
  ctx.fillStyle = core;
  for (let d = (time * grainSpeed) % grainGap; d < length - tip; d += grainGap) {
    const side = Math.floor(d / grainGap) % 2 === 0 ? -1 : 1;
    const y = side * width * beamShape(d, length, side, time);
    ctx.fillRect(start + d, y - grain / 2, grain, grain);
  }
  ctx.restore();
}

/** Une couche du rayon, en marches d'escalier de `slice` px (pixel art, pas une courbe lisse). */
function layer(
  ctx: CanvasRenderingContext2D,
  start: number,
  length: number,
  width: number,
  color: string,
  alpha: number,
  time: number,
): void {
  const { slice } = BEAM_LOOK;
  const steps = Math.ceil(length / slice);
  ctx.beginPath();
  ctx.moveTo(start, 0);
  for (let i = 0; i < steps; i++) {
    const y = -Math.round(width * beamShape(i * slice, length, -1, time));
    ctx.lineTo(start + i * slice, y);
    ctx.lineTo(start + (i + 1) * slice, y);
  }
  for (let i = steps - 1; i >= 0; i--) {
    const y = Math.round(width * beamShape(i * slice, length, 1, time));
    ctx.lineTo(start + (i + 1) * slice, y);
    ctx.lineTo(start + i * slice, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Éclat en croix sur la cible, qui clignote. */
function drawSpark(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  width: number,
  color: string,
  time: number,
): void {
  const { core } = BEAM_LOOK;
  const s = Math.round(width * (Math.floor(time * 20) % 2 === 0 ? 1 : 0.7)) + 6;
  const x = Math.round(x1);
  const y = Math.round(y1);
  ctx.fillStyle = color;
  ctx.fillRect(x - s, y - 2, s * 2, 4);
  ctx.fillRect(x - 2, y - s, 4, s * 2);
  ctx.fillStyle = core;
  // Losange en marches de 2 px : un carré blanc jurait sur le gros rayon
  const half = Math.round(s / 3);
  for (let dy = -half; dy < half; dy += 2) {
    const w = half - Math.abs(dy + 1);
    if (w > 0) ctx.fillRect(x - w, y + dy, w * 2, 2);
  }
}
