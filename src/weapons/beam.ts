// Rayon (Rayon prismatique) : un rayon continu sur l'ennemi le plus proche, de plus en plus fort
// tant qu'il garde la même cible, qui se divise vers ses voisins. Mutations : Prisme (plus de
// divisions, Aurore : elles se divisent encore) et Focalisé (un seul rayon qui vise les gros,
// Zénith : une colonne de lumière à pleine charge).

import { BEAM_LOOK } from '../data/feel';
import { ZENITH_FX } from '../data/sprites';
import { MAX_BEAM_TARGETS, type BeamWeaponDef } from '../data/weapons';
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
  /** [0] : la cible principale ; les suivants : les divisions */
  readonly targets: (Enemy | null)[];
  /** D'où part le rayon de chaque ennemi : index dans `targets` (-1 : le joueur) */
  readonly parents: Int8Array;
  size: number;
  /** s passées sur la même cible */
  heldFor: number;
  /** Zénith : s avant la prochaine colonne, son départ, son point d'impact, déjà tombée */
  zenithTimer: number;
  zenithAt: number;
  zenithX: number;
  zenithY: number;
  zenithLanded: boolean;
}

export function createBeam(): BeamState {
  return {
    targets: new Array<Enemy | null>(MAX_BEAM_TARGETS).fill(null),
    parents: new Int8Array(MAX_BEAM_TARGETS),
    size: 0,
    heldFor: 0,
    zenithTimer: 0,
    zenithAt: -Infinity,
    zenithX: 0,
    zenithY: 0,
    zenithLanded: true,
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

/** Garde la cible tant qu'elle est vivante et à portée (un peu plus loin), sinon en prend une autre. */
function holdTarget(weapon: Weapon, def: BeamWeaponDef, ctx: WeaponUpdateContext): Enemy | null {
  const beam = weapon.beam;
  if (!beam) return null;
  const bigFirst = weapon.mutation?.bigFirst === true;
  const current = beam.targets[0] ?? null;
  if (current?.active && !current.untouchable) {
    const reach = weapon.range * def.keepRange + current.type.radius;
    const near = Math.hypot(current.x - ctx.x, current.y - ctx.y) <= reach;
    const isBig = current.type.elite === true || current.type.boss === true;
    // Focalisé : lâche un petit dès qu'une élite ou un boss arrive à portée
    const better = near && bigFirst && !isBig ? nearestBigFirst(ctx, weapon.range) : null;
    if (near && !(better?.type.elite || better?.type.boss)) {
      beam.heldFor += ctx.dt;
      return current;
    }
  }
  releaseBeam(beam);
  const next = bigFirst
    ? nearestBigFirst(ctx, weapon.range)
    : ctx.findNearest(ctx.x, ctx.y, weapon.range);
  beam.targets[0] = next;
  beam.parents[0] = -1;
  beam.size = next ? 1 : 0;
  if (next) {
    // La nouvelle cible est brûlée tout de suite
    weapon.cooldownTimer = 0;
    ctx.events.onFire?.(weapon);
  }
  return next;
}

/** Ajoute aux cibles les `wanted` voisins les plus proches de la cible n° `from`, pas encore touchés. */
function split(weapon: Weapon, ctx: WeaponUpdateContext, from: number, wanted: number): void {
  const beam = weapon.beam;
  const source = beam?.targets[from];
  if (!beam || !source) return;
  const range = weapon.beamSplitRange;
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(
    source.x,
    source.y,
    range + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let n = 0; n < wanted && beam.size < MAX_BEAM_TARGETS; n++) {
    let best: Enemy | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < count; i++) {
      const e = candidates[i];
      if (!e?.active || e.untouchable) continue;
      const d = Math.hypot(e.x - source.x, e.y - source.y);
      if (d >= bestDist || d > range + e.type.radius || isTarget(beam, e)) continue;
      best = e;
      bestDist = d;
    }
    if (!best) return;
    beam.targets[beam.size] = best;
    beam.parents[beam.size] = from;
    beam.size++;
  }
}

function isTarget(beam: BeamState, e: Enemy): boolean {
  for (let i = 0; i < beam.size; i++) if (beam.targets[i] === e) return true;
  return false;
}

/** Une brûlure : les divisions sont choisies à nouveau, puis tout le monde est touché. */
function burn(weapon: Weapon, def: BeamWeaponDef, ctx: WeaponUpdateContext): void {
  const beam = weapon.beam;
  if (!beam) return;
  beam.size = 1;
  split(weapon, ctx, 0, weapon.count);
  const aurora = weapon.superMutation?.aurora;
  const splitRatio = aurora?.splitRatio ?? def.splitRatio;
  const firstRing = beam.size;
  if (aurora) for (let i = 1; i < firstRing; i++) split(weapon, ctx, i, aurora.splits);
  const damage = weapon.damage * (1 + (weapon.beamRampMax - 1) * chargeOf(weapon, beam));
  for (let i = 0; i < beam.size; i++) {
    const e = beam.targets[i];
    if (!e?.active) continue; // tué entre-temps (écho, éclat d'un gelé...)
    const dx = e.x - ctx.x;
    const dy = e.y - ctx.y;
    const d = Math.hypot(dx, dy) || 1;
    damageEnemy(weapon, e, damage * (i === 0 ? 1 : splitRatio), ctx.events, dx / d, dy / d);
  }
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
    ctx.events.onEffect?.(ZENITH_FX.effect, target.x, target.y, radius * 2 * ZENITH_FX.cover);
  }
  if (beam.zenithLanded || ctx.now - beam.zenithAt < zenith.fall - FLOAT_EPSILON) return;
  beam.zenithLanded = true;
  const { zenithX: x, zenithY: y } = beam;
  ctx.events.onZenith?.(x, y, radius);
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  const damage = weapon.damage * weapon.beamRampMax * zenith.damageMult;
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius + e.type.radius) continue;
    damageEnemy(weapon, e, damage, ctx.events, d > 0 ? dx / d : 1, d > 0 ? dy / d : 0);
  }
}

export const BEAM_BEHAVIOR: WeaponBehavior<BeamWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.count = def.count;
    weapon.range = def.range;
    weapon.beamSplitRange = def.splitRange;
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
    weapon.beamRampMax = ramp.max;
    // Vélocité : la charge monte plus vite
    weapon.beamRampTime = ramp.time / (mods.projectileSpeedMult ?? 1);
    weapon.radius = (weapon.superMutation?.zenith?.radius ?? 0) * size;
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  update(weapon, def, ctx) {
    const beam = weapon.beam;
    if (!beam) return;
    const target = holdTarget(weapon, def, ctx);
    updateZenith(weapon, ctx, target);
    weapon.cooldownTimer -= ctx.dt;
    if (!target) {
      weapon.cooldownTimer = Math.max(0, weapon.cooldownTimer);
      return;
    }
    if (weapon.cooldownTimer > FLOAT_EPSILON || !target.active) return;
    weapon.cooldownTimer += weapon.cooldown;
    burn(weapon, def, ctx);
    // Cible morte : lâchée tout de suite, sa place dans la réserve peut resservir
    if (!target.active) releaseBeam(beam);
  },

  renderAbove(ctx, weapon, _def, rc) {
    const beam = weapon.beam;
    if (!beam) return;
    const charge = chargeOf(weapon, beam);
    const maxLink = weapon.beamSplitRange + MAX_ENEMY_RADIUS * 2;
    // Les divisions d'abord : le rayon principal reste par-dessus
    for (let i = beam.size - 1; i >= 0; i--) {
      const e = beam.targets[i];
      if (!e?.active) continue;
      const parent = i === 0 ? null : beam.targets[beam.parents[i] ?? 0];
      if (i > 0 && !parent?.active) continue;
      const x0 = parent ? parent.renderX(rc.alpha) : rc.playerX;
      const y0 = parent ? parent.renderY(rc.alpha) : rc.playerY;
      const x1 = e.renderX(rc.alpha);
      const y1 = e.renderY(rc.alpha);
      // Ennemi replacé ailleurs entre deux brûlures : pas de trait à travers l'écran
      if (i > 0 && Math.hypot(x1 - x0, y1 - y0) > maxLink) continue;
      const { widths, start, prism } = BEAM_LOOK;
      const width =
        i === 0
          ? widths.min + (widths.max - widths.min) * charge * (weapon.beamRampMax / 5)
          : widths.split;
      const color = i === 0 ? weapon.color : (prism[(i - 1) % prism.length] ?? weapon.color);
      drawBeam(ctx, x0, y0, x1, y1, i === 0 ? start : 0, width, color, rc);
    }
  },

  cardStats(weapon) {
    const stats: [string, string][] = [];
    if (weapon.count > 0) stats.push(['divisions', formatNumber(weapon.count)]);
    stats.push(
      ['charge', `×${formatNumber(weapon.beamRampMax, 1)}`],
      ['portée', `${formatNumber(weapon.range)} px`],
    );
    if (weapon.radius > 0) stats.push(['colonne', `${formatNumber(weapon.radius * 2)} px`]);
    stats.push(cooldownStat(weapon.cooldown));
    return stats;
  },
};

/** Un rayon : halo de couleur, corps, cœur blanc, grains de lumière qui filent, éclat à l'impact. */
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
): void {
  const { glowAlpha, glow, core, grain, grainGap, grainSpeed, pulse, pulseSpeed } = BEAM_LOOK;
  const length = Math.hypot(x1 - x0, y1 - y0) - start;
  if (length <= 0) return;
  const w = Math.max(2, Math.round(width + Math.sin(rc.time * pulseSpeed) * pulse));
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  ctx.fillStyle = color;
  ctx.globalAlpha = glowAlpha;
  ctx.fillRect(start, -w / 2 - glow, length, w + glow * 2);
  ctx.globalAlpha = 1;
  ctx.fillRect(start, -w / 2, length, w);
  ctx.fillStyle = core;
  ctx.fillRect(start, -w / 4, length, w / 2);
  for (let d = (rc.time * grainSpeed) % grainGap; d < length; d += grainGap) {
    const side = Math.floor(d / grainGap) % 2 === 0 ? -1 : 1;
    ctx.fillRect(start + d, side * (w / 2 + glow) - grain / 2, grain, grain);
  }
  ctx.restore();
  // Éclat en croix sur la cible, qui clignote
  const s = Math.round(w * (Math.floor(rc.time * 20) % 2 === 0 ? 1.6 : 1.1)) + 4;
  const x = Math.round(x1);
  const y = Math.round(y1);
  ctx.fillStyle = color;
  ctx.fillRect(x - s, y - 2, s * 2, 4);
  ctx.fillRect(x - 2, y - s, 4, s * 2);
  ctx.fillStyle = core;
  const half = Math.round(s / 4);
  ctx.fillRect(x - half, y - half, half * 2, half * 2);
}
