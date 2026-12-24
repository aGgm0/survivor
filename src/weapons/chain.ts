// Chaîne (Éclair en chaîne) : frappe l'ennemi le plus proche, puis saute de proche en proche.
// Mutations : Orage (la foudre tombe aussi au hasard et laisse des zones électriques) et Arc
// continu (plus de sauts, très longs, la perte de dégâts dépend de la longueur du saut).

import { clipFrameIndex } from '../core/EffectSheet';
import { CHAIN_LOOK, JUDGEMENT_LOOK } from '../data/feel';
import { CHAIN_FX, STORM_FIELD_FX } from '../data/sprites';
import type { AwakeningDef, ChainWeaponDef } from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { formatNumber } from '../ui/formatNumber';
import { cooldownStat, scaledCooldown } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

/** px : largeur de la foudre de l'Orage */
const STRIKE_SIZE = 70;
/**
 * Segments d'éclair gardés pour le dessin (les plus vieux sont remplacés). 256 : la Surcharge
 * (5 chaînes de 41 coups avec le Duplicateur) ; 64 suffisaient avant.
 */
const MAX_BOLTS = 256;
/** Valeurs par segment dans `Weapon.bolts` : x1, y1, x2, y2, temps, sorte (0 : 1er coup, 1 : saut) */
const BOLT_STRIDE = 6;
const FIRST = 0;
const JUMP = 1;
/**
 * Zones électriques de l'Orage en même temps (au-delà, celle qui finit le plus tôt est remplacée).
 * 32 : le Jugement en pose ≈ 4,5 de plus en 1,5 s ; 24 avant.
 */
const MAX_FIELDS = 32;
/** px : hauteur du nuage du Jugement au-dessus du joueur */
const CLOUD_HEIGHT = 95;
/** Valeurs par zone dans `Weapon.fields` : x, y, début, fin (0 : place libre) */
const FIELD_STRIDE = 4;

/**
 * Ennemis déjà touchés par la décharge en cours (toutes ses chaînes) : une chaîne ne revient
 * jamais sur un ennemi, et deux chaînes de la même décharge ne frappent pas le même. Tableau
 * fixe partagé : une seule décharge est calculée à la fois.
 */
const MAX_HITS = 256;
const hit: (Enemy | null)[] = new Array<Enemy | null>(MAX_HITS).fill(null);
let hitCount = 0;

function alreadyHit(e: Enemy): boolean {
  for (let i = 0; i < hitCount; i++) if (hit[i] === e) return true;
  return false;
}

/** Ennemi actif (coffres compris), pas intouchable (Kamikaze mèche allumée), pas encore touché par cette décharge. */
function eligible(e: Enemy | undefined): e is Enemy {
  return e !== undefined && e.active && !e.untouchable && !alreadyHit(e);
}

/** Le plus proche de (x, y) à moins de `range`, parmi ceux pas encore touchés ; null sinon. */
function nearestFree(ctx: WeaponUpdateContext, x: number, y: number, range: number): Enemy | null {
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(x, y, range, candidates);
  let best: Enemy | null = null;
  let bestDistSq = range * range;
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!eligible(e)) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      best = e;
    }
  }
  return best;
}

/** Un ennemi au hasard à moins de `range` de (x, y), pas encore touché ; null s'il n'y en a pas. */
function randomFree(ctx: WeaponUpdateContext, x: number, y: number, range: number): Enemy | null {
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(x, y, range, candidates);
  const rangeSq = range * range;
  const inRange = (e: Enemy) => (e.x - x) ** 2 + (e.y - y) ** 2 <= rangeSq;
  let n = 0;
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (eligible(e) && inRange(e)) n++;
  }
  if (n === 0) return null;
  let pick = ctx.rng.int(0, n - 1);
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!eligible(e) || !inRange(e)) continue;
    if (pick === 0) return e;
    pick--;
  }
  return null;
}

/** Garde un segment pour le dessin (tableau en boucle, aucun objet créé). */
function recordBolt(
  weapon: Weapon,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  now: number,
  kind: number,
) {
  const bolts = weapon.bolts;
  if (!bolts) return;
  const o = weapon.boltNext * BOLT_STRIDE;
  bolts[o] = x1;
  bolts[o + 1] = y1;
  bolts[o + 2] = x2;
  bolts[o + 3] = y2;
  bolts[o + 4] = now;
  bolts[o + 5] = kind;
  weapon.boltNext = (weapon.boltNext + 1) % MAX_BOLTS;
}

/**
 * Une chaîne : depuis (fromX, fromY) sur `start`, puis `weapon.jumps` sauts au plus. Surcharge
 * (super mutation) : jusqu'à `overload.maxJumps` sauts, et des dégâts qui montent au lieu de baisser.
 */
function runChain(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  start: Enemy,
  fromX: number,
  fromY: number,
): void {
  let target: Enemy | null = start;
  let px = fromX;
  let py = fromY;
  let damage = weapon.damage;
  const overload = weapon.superMutation?.overload;
  const maxJumps = overload ? overload.maxJumps : weapon.jumps;
  let struck = 0;
  for (let j = 0; j <= maxJumps && target && hitCount < MAX_HITS; j++) {
    hit[hitCount++] = target;
    struck++;
    if (overload) {
      damage = weapon.damage * (1 + overload.gainPerJump * j);
      if (j >= overload.sparksFrom) {
        if (j === overload.sparksFrom) ctx.events.onOverload?.();
        ctx.events.onOverloadSpark?.(target.x, target.y);
      }
    }
    const tx = target.x;
    const ty = target.y;
    // Pas de segment de longueur nulle (départ de l'Orage : la foudre du pack le remplace).
    if (tx !== px || ty !== py) recordBolt(weapon, px, py, tx, ty, ctx.now, j === 0 ? FIRST : JUMP);
    // Recul dans le sens du saut.
    const d = Math.hypot(tx - px, ty - py) || 1;
    damageEnemy(weapon, target, damage, ctx.events, (tx - px) / d, (ty - py) / d);
    px = tx;
    py = ty;
    target = nearestFree(ctx, px, py, weapon.jumpRange);
    // Perte de dégâts du saut : fixe, plus une part qui grandit avec sa longueur (Arc continu).
    if (target && !overload) {
      const jump = Math.hypot(target.x - px, target.y - py);
      damage *= Math.max(0, 1 - weapon.falloff - weapon.falloffPerPx * jump);
    }
  }
  // Surcharge éveillée : arrivée au dernier saut, la chaîne explose sur place
  const blast = weapon.awakening?.overloadBlast;
  if (blast && struck > maxJumps) overloadBlast(weapon, ctx, px, py, blast);
}

function overloadBlast(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  x: number,
  y: number,
  blast: NonNullable<AwakeningDef['overloadBlast']>,
): void {
  const radius = blast.radius * weapon.explosionRadius; // explosionRadius = Taille du joueur
  ctx.events.onOverloadBlast?.(x, y, radius);
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active || e.untouchable) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius + e.type.radius) continue;
    const nx = d > 0 ? dx / d : 1;
    const ny = d > 0 ? dy / d : 0;
    damageEnemy(weapon, e, weapon.damage * blast.damageMult, ctx.events, nx, ny);
  }
}

/** Pose une zone électrique en (x, y) ; si tout est pris, remplace celle qui finit le plus tôt. */
function placeField(weapon: Weapon, x: number, y: number, now: number, duration: number): void {
  const f = weapon.fields;
  if (!f) return;
  let slot = 0;
  let soonest = Infinity;
  for (let i = 0; i < MAX_FIELDS; i++) {
    const end = f[i * FIELD_STRIDE + 3] ?? 0;
    if (end <= now) {
      slot = i;
      break;
    }
    if (end < soonest) {
      soonest = end;
      slot = i;
    }
  }
  const o = slot * FIELD_STRIDE;
  f[o] = x;
  f[o + 1] = y;
  f[o + 2] = now;
  f[o + 3] = now + duration;
}

/**
 * Zones électriques de l'Orage : frappent ce qui est dedans toutes les `field.tick` s. Horloge
 * par ennemi à part (`nextFieldHitAt`) : des zones l'une sur l'autre ne frappent pas plus vite.
 */
function updateFields(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const f = weapon.fields;
  const field = weapon.mutation?.randomStrikes?.field;
  if (!f || !field) return;
  const radius = field.radius * weapon.explosionRadius; // explosionRadius = Taille du joueur
  const candidates = ctx.candidates;
  for (let i = 0; i < MAX_FIELDS; i++) {
    const o = i * FIELD_STRIDE;
    if (ctx.now >= (f[o + 3] ?? 0)) continue;
    const x = f[o] ?? 0;
    const y = f[o + 1] ?? 0;
    const count = ctx.collisions.queryNeighbors(
      x,
      y,
      radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
      candidates,
    );
    for (let k = 0; k < count; k++) {
      const e = candidates[k];
      if (!e?.active || ctx.now < e.nextFieldHitAt) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const touch = radius + e.type.radius;
      if (dx * dx + dy * dy > touch * touch) continue;
      e.nextFieldHitAt = ctx.now + field.tick;
      const d = Math.hypot(dx, dy) || 1;
      damageEnemy(weapon, e, weapon.damage * field.damageMult, ctx.events, dx / d, dy / d);
    }
  }
  const judgement = weapon.superMutation?.judgement;
  if (!judgement) return;
  // Jugement : les arcs entre zones frappent comme une zone (même horloge par ennemi).
  for (let i = 0; i < MAX_FIELDS; i++) {
    for (let n = 0; n < judgement.links; n++) {
      const j = linkOf(f, i, n, judgement.linkRange, ctx.now);
      if (j < 0) break;
      hitArc(weapon, ctx, f, i, j, judgement.arcWidth, field);
    }
  }
}

/**
 * Index de la `rank`-ième zone active la plus proche de la zone `i` (0 : la plus proche), à moins
 * de `linkRange` px ; -1 s'il n'y en a pas. Aucune liste créée : on recompte à chaque rang.
 */
function linkOf(f: Float64Array, i: number, rank: number, linkRange: number, now: number): number {
  const oi = i * FIELD_STRIDE;
  if (now >= (f[oi + 3] ?? 0)) return -1;
  const x = f[oi] ?? 0;
  const y = f[oi + 1] ?? 0;
  let prevDist = -1;
  let prevIndex = -1;
  let found = -1;
  for (let r = 0; r <= rank; r++) {
    let best = -1;
    let bestDist = linkRange * linkRange;
    for (let j = 0; j < MAX_FIELDS; j++) {
      if (j === i) continue;
      const o = j * FIELD_STRIDE;
      if (now >= (f[o + 3] ?? 0)) continue;
      const d = ((f[o] ?? 0) - x) ** 2 + ((f[o + 1] ?? 0) - y) ** 2;
      // Plus loin que la précédente (à égalité : index plus grand), pour passer au rang suivant.
      if (d < prevDist || (d === prevDist && j <= prevIndex)) continue;
      if (d < bestDist) {
        best = j;
        bestDist = d;
      }
    }
    if (best < 0) return -1;
    prevDist = bestDist;
    prevIndex = best;
    found = best;
  }
  return found;
}

/** La zone `from` relie-t-elle la zone `to` (parmi ses `links` plus proches) ? */
function isLinked(
  f: Float64Array,
  from: number,
  to: number,
  linkRange: number,
  links: number,
  now: number,
): boolean {
  for (let n = 0; n < links; n++) {
    const j = linkOf(f, from, n, linkRange, now);
    if (j < 0) return false;
    if (j === to) return true;
  }
  return false;
}

/** Un arc du Jugement entre les zones `i` et `j` : frappe chaque ennemi qui le touche. */
function hitArc(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  f: Float64Array,
  i: number,
  j: number,
  width: number,
  field: { readonly damageMult: number; readonly tick: number },
): void {
  const x1 = f[i * FIELD_STRIDE] ?? 0;
  const y1 = f[i * FIELD_STRIDE + 1] ?? 0;
  const x2 = f[j * FIELD_STRIDE] ?? 0;
  const y2 = f[j * FIELD_STRIDE + 1] ?? 0;
  const sx = x2 - x1;
  const sy = y2 - y1;
  const lenSq = sx * sx + sy * sy || 1;
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(
    (x1 + x2) / 2,
    (y1 + y2) / 2,
    Math.sqrt(lenSq) / 2 + width + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active || ctx.now < e.nextFieldHitAt) continue;
    // Distance du centre de l'ennemi au segment.
    const t = Math.max(0, Math.min(1, ((e.x - x1) * sx + (e.y - y1) * sy) / lenSq));
    const dx = e.x - (x1 + sx * t);
    const dy = e.y - (y1 + sy * t);
    const touch = width + e.type.radius;
    if (dx * dx + dy * dy > touch * touch) continue;
    e.nextFieldHitAt = ctx.now + field.tick;
    damageEnemy(weapon, e, weapon.damage * field.damageMult, ctx.events, 0, 0);
  }
}

/**
 * Jugement : le nuage lâche ses foudres au rythme fixé (sans attendre le délai de l'arme), sur des
 * ennemis au hasard autour du joueur ; sans cible, il reste prêt.
 */
function updateCloud(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const judgement = weapon.superMutation?.judgement;
  const storm = weapon.mutation?.randomStrikes;
  if (!judgement || !storm) return;
  if (!weapon.cloudShown) {
    weapon.cloudShown = true;
    ctx.events.onStormCloud?.();
  }
  weapon.cloudTimer -= ctx.dt;
  hitCount = 0;
  while (weapon.cloudTimer <= 0) {
    const target = randomFree(ctx, ctx.x, ctx.y, judgement.range);
    if (!target) {
      weapon.cloudTimer = 0;
      return;
    }
    if (hitCount < MAX_HITS) hit[hitCount++] = target;
    ctx.events.onEffect?.('strike', target.x, target.y, STRIKE_SIZE);
    placeField(weapon, target.x, target.y, ctx.now, storm.field.duration);
    damageEnemy(weapon, target, weapon.damage, ctx.events, 0, 0);
    weapon.cloudFlashAt = ctx.now;
    weapon.cloudTimer += 1 / judgement.strikesPerSecond;
    weapon.cloudStrikes++;
  }
  const burst = weapon.awakening?.stormBurst;
  if (burst && weapon.cloudStrikes >= burst.every) {
    weapon.cloudStrikes = 0;
    stormBurst(weapon, ctx, storm.field.radius * weapon.explosionRadius, burst.damageMult);
  }
}

/** Jugement éveillé : la foudre tombe sur toutes les zones électriques en même temps. */
function stormBurst(
  weapon: Weapon,
  ctx: WeaponUpdateContext,
  radius: number,
  damageMult: number,
): void {
  const f = weapon.fields;
  if (!f) return;
  ctx.events.onStormBurst?.();
  const { candidates } = ctx;
  for (let i = 0; i < MAX_FIELDS; i++) {
    const o = i * FIELD_STRIDE;
    if (ctx.now >= (f[o + 3] ?? 0)) continue;
    const x = f[o] ?? 0;
    const y = f[o + 1] ?? 0;
    ctx.events.onEffect?.('strike', x, y, STRIKE_SIZE);
    const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const count = ctx.collisions.queryNeighbors(x, y, reach, candidates);
    for (let k = 0; k < count; k++) {
      const e = candidates[k];
      if (!e?.active || e.untouchable) continue;
      const touch = radius + e.type.radius;
      if ((e.x - x) ** 2 + (e.y - y) ** 2 > touch * touch) continue;
      damageEnemy(weapon, e, weapon.damage * damageMult, ctx.events, 0, 0);
    }
  }
}

/** Une zone électrique : `storm-field` du pack en boucle ; secours : disque à la couleur de l'arme. */
function renderField(
  ctx: CanvasRenderingContext2D,
  rc: WeaponRenderContext,
  x: number,
  y: number,
  radius: number,
  age: number,
  left: number,
  color: string,
): void {
  const fx = STORM_FIELD_FX;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * fx.alpha * Math.min(1, left / fx.fadeOut);
  const sheet = rc.effects?.[fx.effect];
  if (sheet) {
    const [x0, , x1] = sheet.clip.bounds;
    const scale = (radius * 2 * fx.cover) / (x1 - x0 || 1);
    sheet.drawAroundCenter(ctx, clipFrameIndex(sheet.clip, age * 1000), x, y, scale, scale);
  } else {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha *= 0.25;
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
}

/**
 * Arcs du Jugement entre zones reliées : l'éclair des ricochets du pack étiré d'une zone à
 * l'autre, en boucle ; secours : trait brisé. Fondu sur la zone qui s'éteint la première.
 */
function renderArcs(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
  f: Float64Array,
  linkRange: number,
  links: number,
): void {
  const sheet = rc.effects?.[CHAIN_FX.jump];
  const look = JUDGEMENT_LOOK;
  const alpha = ctx.globalAlpha;
  for (let i = 0; i < MAX_FIELDS; i++) {
    for (let n = 0; n < links; n++) {
      const j = linkOf(f, i, n, linkRange, rc.time);
      if (j < 0) break;
      // Un seul dessin par paire : la zone d'index le plus petit dessine (si l'autre la relie aussi).
      if (j < i && isLinked(f, j, i, linkRange, links, rc.time)) continue;
      const x1 = f[i * FIELD_STRIDE] ?? 0;
      const y1 = f[i * FIELD_STRIDE + 1] ?? 0;
      const x2 = f[j * FIELD_STRIDE] ?? 0;
      const y2 = f[j * FIELD_STRIDE + 1] ?? 0;
      if (!rc.isOnScreen((x1 + x2) / 2, (y1 + y2) / 2, linkRange)) continue;
      const left = Math.min(
        (f[i * FIELD_STRIDE + 3] ?? 0) - rc.time,
        (f[j * FIELD_STRIDE + 3] ?? 0) - rc.time,
      );
      ctx.globalAlpha = alpha * look.alpha * Math.min(1, left / STORM_FIELD_FX.fadeOut);
      if (sheet) {
        // Décalé par paire : les arcs ne crépitent pas tous ensemble.
        const ms = (rc.time * 1000 * look.speed + (i * 7 + j) * 113) % sheet.clip.totalMs;
        sheet.drawStretched(ctx, clipFrameIndex(sheet.clip, ms), x1, y1, x2, y2, look.thickness);
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      const seed = Math.floor(rc.time * 12) + i * 31 + j * 17;
      for (let k = 1; k < 5; k++) {
        const noise = Math.sin(seed + k * 12.9898) * 43758.5453;
        const off = (noise - Math.floor(noise) - 0.5) * 16;
        ctx.lineTo(x1 + ((x2 - x1) * k) / 5 + nx * off, y1 + ((y2 - y1) * k) / 5 + ny * off);
      }
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = weapon.color;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = alpha;
}

/** Le point (x, y), relatif au centre du nuage, est-il dans une de ses bosses ? */
function inCloud(x: number, y: number, time: number): boolean {
  const puffs = JUDGEMENT_LOOK.cloud.puffs;
  for (let k = 0; k < puffs.length; k++) {
    const puff = puffs[k];
    if (!puff) continue;
    // Chaque bosse gonfle et dégonfle doucement, décalée des autres.
    const r = puff[2] + Math.sin(time * 1.8 + k * 1.7) * 1.5;
    const dx = x - puff[0];
    const dy = y - puff[1];
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

/**
 * Nuage du Jugement au-dessus du joueur : bosses rondes en carrés pixel (contour sombre, dessous
 * sombre, dessus clair), ombre au sol ; à chaque foudre, il s'éclaire en entier un instant.
 */
function renderCloud(ctx: CanvasRenderingContext2D, weapon: Weapon, rc: WeaponRenderContext): void {
  const look = JUDGEMENT_LOOK.cloud;
  const px = rc.playerX;
  const py = rc.playerY;
  const alpha = ctx.globalAlpha;
  // Ombre au sol, sous le joueur.
  ctx.globalAlpha = alpha * look.shadowAlpha;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(px, py + 6, look.halfWidth * 0.8, look.halfWidth * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha;
  const lit = rc.time - weapon.cloudFlashAt < look.flash;
  // Carrés calés sur la grille du monde autour du centre : le nuage ne scintille pas en bougeant.
  const p = look.pixel;
  const cx = Math.round(px / p) * p;
  const cy = Math.round((py - CLOUD_HEIGHT + Math.sin(rc.time * 1.6) * 3) / p) * p;
  const t = rc.time;
  for (let gx = -look.halfWidth; gx <= look.halfWidth; gx += p) {
    for (let gy = -look.halfHeight; gy <= look.halfHeight; gy += p) {
      const mx = gx + p / 2;
      const my = gy + p / 2;
      const inside = inCloud(mx, my, t);
      let color: string;
      if (inside) {
        // Éclair : tout le nuage passe d'un coup à ses couleurs éclairées (pas de fondu ni de
        // tache blanche : un nuage d'orage s'éclaire de l'intérieur, en entier).
        const c = lit ? look.lit : look;
        if (!inCloud(mx, my + p, t)) color = c.under;
        else if (!inCloud(mx, my - p, t)) color = c.top;
        else color = c.body;
      } else if (
        inCloud(mx + p, my, t) ||
        inCloud(mx - p, my, t) ||
        inCloud(mx, my + p, t) ||
        inCloud(mx, my - p, t)
      ) {
        color = look.outline;
      } else continue;
      ctx.fillStyle = color;
      ctx.fillRect(cx + gx, cy + gy, p, p);
    }
  }
}

export const CHAIN_BEHAVIOR: WeaponBehavior<ChainWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.count = def.count;
    weapon.range = def.range;
    weapon.jumps = def.jumps;
    weapon.jumpRange = def.jumpRange;
    weapon.falloff = def.falloff;
    weapon.falloffPerPx = 0;
    weapon.explosionRadius = 1;
    weapon.bolts = new Float64Array(MAX_BOLTS * BOLT_STRIDE).fill(-Infinity);
    weapon.fields = new Float64Array(MAX_FIELDS * FIELD_STRIDE);
  },

  levelBase(def, t) {
    t.count = def.count;
    t.jumps = def.jumps;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    // Duplicateur : une chaîne de plus par niveau, qui part d'une autre cible.
    weapon.count = (m?.count ?? t.count) + (mods.extraCount ?? 0);
    weapon.range = def.range;
    weapon.jumps = t.jumps + (m?.jumpsAdd ?? 0);
    // La Taille allonge les sauts (et agrandit les zones de l'Orage).
    weapon.jumpRange = (m?.jumpRange ?? def.jumpRange) * (mods.sizeMult ?? 1);
    weapon.falloff = m?.falloff ?? def.falloff;
    weapon.falloffPerPx = m?.falloffPerPx ?? 0;
    weapon.explosionRadius = mods.sizeMult ?? 1;
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  update(weapon, _def, ctx) {
    updateFields(weapon, ctx);
    updateCloud(weapon, ctx);
    weapon.cooldownTimer -= ctx.dt;
    if (weapon.cooldownTimer > 0) return;
    const { x, y } = ctx;
    const first = ctx.findNearest(x, y, weapon.range);
    if (!first) {
      // Personne à portée : l'arme reste prête (sans accumuler de décharges en retard).
      weapon.cooldownTimer = 0;
      return;
    }
    hitCount = 0;
    runChain(weapon, ctx, first, x, y);
    // Les autres chaînes partent chacune de l'ennemi le plus proche pas encore touché.
    for (let c = 1; c < weapon.count; c++) {
      const start = nearestFree(ctx, x, y, weapon.range);
      if (!start) break;
      runChain(weapon, ctx, start, x, y);
    }
    // Orage : la foudre tombe aussi sur des ennemis tirés au hasard autour du joueur (pleins
    // dégâts, sans chaîne), et laisse une zone électrique là où elle frappe.
    const storm = weapon.mutation?.randomStrikes;
    for (let s = 0; storm && s < storm.count; s++) {
      const target = randomFree(ctx, x, y, storm.range);
      if (!target) break;
      if (hitCount < MAX_HITS) hit[hitCount++] = target;
      ctx.events.onEffect?.('strike', target.x, target.y, STRIKE_SIZE);
      placeField(weapon, target.x, target.y, ctx.now, storm.field.duration);
      damageEnemy(weapon, target, weapon.damage, ctx.events, 0, 0);
    }
    weapon.cooldownTimer = weapon.cooldown;
    ctx.events.onFire?.(weapon);
  },

  /** Orage : zones électriques au sol (sous les ennemis), qui s'éteignent en fondu. */
  renderGround(ctx, weapon, _def, rc) {
    const f = weapon.fields;
    const field = weapon.mutation?.randomStrikes?.field;
    if (!f || !field) return;
    const radius = field.radius * weapon.explosionRadius;
    for (let i = 0; i < MAX_FIELDS; i++) {
      const o = i * FIELD_STRIDE;
      const left = (f[o + 3] ?? 0) - rc.time;
      if (left <= 0) continue;
      const x = f[o] ?? 0;
      const y = f[o + 1] ?? 0;
      if (!rc.isOnScreen(x, y, radius)) continue;
      renderField(ctx, rc, x, y, radius, rc.time - (f[o + 2] ?? 0), left, weapon.color);
    }
    const judgement = weapon.superMutation?.judgement;
    if (judgement) renderArcs(ctx, weapon, rc, f, judgement.linkRange, judgement.links);
  },

  /**
   * Chaque segment récent : un trait brisé à la couleur de l'arme, cœur blanc, qui s'efface.
   * Les coudes sont tirés d'une formule fixe (pas d'aléatoire au rendu) : le trait ne tremble pas.
   */
  renderAbove(ctx, weapon, _def, rc) {
    if (weapon.superMutation?.judgement) renderCloud(ctx, weapon, rc);
    const bolts = weapon.bolts;
    if (!bolts) return;
    const look = CHAIN_LOOK;
    // Effets du pack : fouet électrique au 1er coup (du joueur à la cible), éclair en chaîne à
    // chaque ricochet, étirés entre les deux bouts. Sans le pack : trait brisé dessiné ici.
    const first = rc.effects?.[CHAIN_FX.first];
    const jump = rc.effects?.[CHAIN_FX.jump];
    for (let i = 0; i < MAX_BOLTS; i++) {
      const o = i * BOLT_STRIDE;
      const age = rc.time - (bolts[o + 4] ?? -Infinity);
      const x1 = bolts[o] ?? 0;
      const y1 = bolts[o + 1] ?? 0;
      const x2 = bolts[o + 2] ?? 0;
      const y2 = bolts[o + 3] ?? 0;
      const sheet = bolts[o + 5] === FIRST ? first : jump;
      if (sheet) {
        if (!(age >= 0 && age < CHAIN_FX.life)) continue;
        const index = clipFrameIndex(sheet.clip, (age / CHAIN_FX.life) * sheet.clip.totalMs);
        sheet.drawStretched(ctx, index, x1, y1, x2, y2, CHAIN_FX.thickness);
        continue;
      }
      if (!(age >= 0 && age < look.life)) continue;
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      // Perpendiculaire à la ligne, pour décaler les coudes.
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      const seed = (bolts[o + 4] ?? 0) * 97 + i * 13;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      for (let k = 1; k < look.segments; k++) {
        const f = k / look.segments;
        const noise = Math.sin(seed + k * 12.9898) * 43758.5453;
        const off = (noise - Math.floor(noise) - 0.5) * 2 * look.jag;
        ctx.lineTo(x1 + (x2 - x1) * f + nx * off, y1 + (y2 - y1) * f + ny * off);
      }
      ctx.lineTo(x2, y2);
      ctx.globalAlpha = 1 - age / look.life;
      ctx.strokeStyle = weapon.color;
      ctx.lineWidth = look.outerWidth;
      ctx.stroke();
      ctx.strokeStyle = look.innerColor;
      ctx.lineWidth = look.innerWidth;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },

  cardStats(weapon) {
    return [
      ['sauts', formatNumber(weapon.superMutation?.overload?.maxJumps ?? weapon.jumps)],
      ['chaînes', formatNumber(weapon.count)],
      cooldownStat(weapon.cooldown),
    ];
  },
};
