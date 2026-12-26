// Boomerang (Hache de lancer) : lancée vers l'ennemi le plus proche, elle vole jusqu'à sa
// portée puis revient au joueur, en frappant chaque ennemi une fois à l'aller et une fois au
// retour. Les haches en vol vivent dans des tableaux fixes de l'arme : rien n'est créé en jeu.

import { lerp } from '../core/math';
import { THROWING_AXE_SPRITE } from '../data/sprites';
import type { BoomerangWeaponDef } from '../data/weapons';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { formatNumber } from '../ui/formatNumber';
import { cooldownStat, scaledCooldown, weaponTint } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

/** Haches en vol au plus pour une arme (au-delà, un lancer attend qu'une revienne) */
const MAX_FLIGHTS = 32; // Tempête de fer : 12 haches + Duplicateur, et celles encore en vol
/** Ennemis retenus par hache et par trajet (au-delà, ils peuvent être retouchés) */
const MAX_FLIGHT_HITS = 48;
/** px : la hache est rattrapée quand elle arrive à cette distance du joueur */
const CATCH_DISTANCE = 16;
/** Haches en vol au-delà desquelles plus rien n'est relancé : le lancer normal garde sa place */
const MAX_RETHROW_FLIGHTS = 24;
/** Exécutions retenues par hache et par update (Guillotine éveillée) */
const MAX_EXECUTED = 8;
const executedX = new Float64Array(MAX_EXECUTED);
const executedY = new Float64Array(MAX_EXECUTED);

// Rangement d'une hache dans `Weapon.flights` : un bloc de STRIDE valeurs.
const STATE = 0; // 0 : libre, 1 : aller, 2 : retour
const X = 1;
const Y = 2;
const PREV_X = 3;
const PREV_Y = 4;
const DIR_X = 5;
const DIR_Y = 6;
const TRAVELED = 7; // px parcourus pendant ce trajet (aller, ricochet ou retour)
const HIT_COUNT = 8;
const BOUNCES = 9; // Tempête de fer : ricochets déjà faits
const RETHROWN = 10; // Guillotine éveillée : combientième hache relancée à la suite (0 : lancée)
const STRIDE = 11;
/** Valeurs par hache dans `Weapon.flights` (lu par Weapon.syncPrevious) */
export const FLIGHT_STRIDE = STRIDE;

const FREE = 0;
const OUT = 1;
const BACK = 2;

/** Lance une hache depuis (x, y) dans la direction `angle` ; faux si toutes sont en vol. */
function launch(weapon: Weapon, x: number, y: number, angle: number, rethrown = 0): boolean {
  const f = weapon.flights;
  if (!f) return false;
  for (let i = 0; i < MAX_FLIGHTS; i++) {
    const o = i * STRIDE;
    if (f[o + STATE] !== FREE) continue;
    f[o + STATE] = OUT;
    f[o + X] = x;
    f[o + Y] = y;
    f[o + PREV_X] = x;
    f[o + PREV_Y] = y;
    f[o + DIR_X] = Math.cos(angle);
    f[o + DIR_Y] = Math.sin(angle);
    f[o + TRAVELED] = 0;
    f[o + HIT_COUNT] = 0;
    f[o + BOUNCES] = 0;
    f[o + RETHROWN] = rethrown;
    return true;
  }
  return false;
}

/** Vrai si l'ennemi `id` a déjà été touché par la hache `i` pendant ce trajet. */
function alreadyHit(weapon: Weapon, i: number, id: number): boolean {
  const hits = weapon.flightHits;
  const f = weapon.flights;
  if (!hits || !f) return false;
  const n = f[i * STRIDE + HIT_COUNT] ?? 0;
  const base = i * MAX_FLIGHT_HITS;
  for (let k = 0; k < n; k++) if (hits[base + k] === id) return true;
  return false;
}

/** Fait avancer la hache `i`, puis frappe les ennemis qu'elle touche. */
function fly(weapon: Weapon, def: BoomerangWeaponDef, i: number, ctx: WeaponUpdateContext): void {
  const f = weapon.flights;
  const hits = weapon.flightHits;
  if (!f || !hits) return;
  const o = i * STRIDE;
  const storm = weapon.superMutation?.ironStorm;
  const bounced = f[o + BOUNCES] ?? 0;
  // Tempête de fer : plus vite une fois qu'elle ricoche (et au retour qui suit)
  let step = weapon.projectileSpeed * ctx.dt * (storm && bounced > 0 ? storm.speedMult : 1);
  f[o + PREV_X] = f[o + X] ?? 0;
  f[o + PREV_Y] = f[o + Y] ?? 0;
  if (f[o + STATE] === OUT) {
    f[o + X] = (f[o + X] ?? 0) + (f[o + DIR_X] ?? 0) * step;
    f[o + Y] = (f[o + Y] ?? 0) + (f[o + DIR_Y] ?? 0) * step;
    f[o + TRAVELED] = (f[o + TRAVELED] ?? 0) + step;
    // Un ricochet va au plus à `storm.range` px ; sinon la portée de l'arme
    const reach = storm && bounced > 0 ? storm.range : weapon.range;
    if ((f[o + TRAVELED] ?? 0) >= reach) {
      // Demi-tour : les ennemis de l'aller pourront être retouchés au retour.
      f[o + STATE] = BACK;
      f[o + TRAVELED] = 0;
      f[o + HIT_COUNT] = 0;
    }
  } else {
    // Retour vers le joueur, qui a pu bouger entre-temps. Au-delà de sa portée, elle accélère sans
    // cesse : un joueur plus rapide qu'elle (Célérité au max) la traînait derrière lui sans fin.
    const late = Math.max(0, (f[o + TRAVELED] ?? 0) - weapon.range);
    step *= 1 + late / def.returnBoost;
    f[o + TRAVELED] = (f[o + TRAVELED] ?? 0) + step;
    const dx = ctx.x - (f[o + X] ?? 0);
    const dy = ctx.y - (f[o + Y] ?? 0);
    const d = Math.hypot(dx, dy);
    if (d <= step + CATCH_DISTANCE) {
      f[o + STATE] = FREE;
      return;
    }
    f[o + X] = (f[o + X] ?? 0) + (dx / d) * step;
    f[o + Y] = (f[o + Y] ?? 0) + (dy / d) * step;
  }
  const x = f[o + X] ?? 0;
  const y = f[o + Y] ?? 0;
  const radius = weapon.radius;
  const candidates = ctx.candidates;
  const outbound = f[o + STATE] === OUT;
  let struck = false;
  const rethrow = weapon.awakening?.rethrow;
  let executed = 0;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active) continue;
    const touch = radius + e.type.radius;
    if ((e.x - x) ** 2 + (e.y - y) ** 2 > touch * touch) continue;
    if (alreadyHit(weapon, i, e.id)) continue;
    const n = f[o + HIT_COUNT] ?? 0;
    if (n < MAX_FLIGHT_HITS) {
      hits[i * MAX_FLIGHT_HITS + n] = e.id;
      f[o + HIT_COUNT] = n + 1;
    }
    // Recul vers l'extérieur, depuis le joueur (au retour, la hache ne ramène pas la horde).
    const ex = e.x - ctx.x;
    const ey = e.y - ctx.y;
    const d = Math.hypot(ex, ey) || 1;
    const push = storm && bounced > 0 ? storm.knockbackMult : 1;
    const executions = weapon.executions;
    damageEnemy(weapon, e, weapon.damage, ctx.events, ex / d, ey / d, 'direct', push);
    struck = true;
    if (rethrow && weapon.executions > executions && executed < MAX_EXECUTED) {
      executedX[executed] = ctx.x + ex; // sa position d'avant : sa place peut déjà resservir
      executedY[executed++] = ctx.y + ey;
    }
  }
  // Guillotine éveillée : après la boucle, la recherche de cible réutilise la liste de candidats
  const chain = (f[o + RETHROWN] ?? 0) + 1;
  if (rethrow && chain <= rethrow.chain) {
    for (let k = 0; k < executed; k++) {
      rethrowFrom(weapon, executedX[k] ?? 0, executedY[k] ?? 0, chain, rethrow.range, ctx);
    }
  }
  // Tempête de fer : à l'aller, un coup la fait ricocher (après la boucle : la recherche du
  // prochain ennemi réutilise la même liste de candidats)
  if (storm && outbound && struck) ricochet(weapon, i, ctx, storm.bounces, storm.range);
}

/** Guillotine éveillée : une hache part du mort vers l'ennemi le plus proche de lui. */
function rethrowFrom(
  weapon: Weapon,
  x: number,
  y: number,
  chain: number,
  range: number,
  ctx: WeaponUpdateContext,
): void {
  const f = weapon.flights;
  if (!f) return;
  let flying = 0;
  for (let i = 0; i < MAX_FLIGHTS; i++) if (f[i * STRIDE + STATE] !== FREE) flying++;
  if (flying >= MAX_RETHROW_FLIGHTS) return;
  const target = ctx.findNearest(x, y, range);
  if (!target) return;
  if (!launch(weapon, x, y, Math.atan2(target.y - y, target.x - x), chain)) return;
  ctx.events.onEffect?.('clang', x, y, weapon.radius * 2);
  ctx.events.onRicochet?.();
}

/**
 * Tempête de fer : la hache `i` repart vers l'ennemi le plus proche qu'elle n'a pas encore
 * touché sur ce trajet ; plus de ricochet ou personne à portée : elle revient au joueur.
 */
function ricochet(
  weapon: Weapon,
  i: number,
  ctx: WeaponUpdateContext,
  bounces: number,
  range: number,
): void {
  const f = weapon.flights;
  if (!f) return;
  const o = i * STRIDE;
  const bounced = f[o + BOUNCES] ?? 0;
  const x = f[o + X] ?? 0;
  const y = f[o + Y] ?? 0;
  let best = -1;
  let bestX = 0;
  let bestY = 0;
  if (bounced < bounces) {
    const candidates = ctx.candidates;
    const count = ctx.collisions.queryNeighbors(x, y, range + MAX_ENEMY_RADIUS, candidates);
    let bestSq = (range + MAX_ENEMY_RADIUS) ** 2;
    for (let k = 0; k < count; k++) {
      const e = candidates[k];
      if (!e?.active || e.untouchable || alreadyHit(weapon, i, e.id)) continue;
      const dSq = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (dSq >= bestSq) continue;
      bestSq = dSq;
      best = k;
      bestX = e.x;
      bestY = e.y;
    }
  }
  if (best < 0) {
    // Retour : les ennemis de l'aller pourront être retouchés
    f[o + STATE] = BACK;
    f[o + TRAVELED] = 0;
    f[o + HIT_COUNT] = 0;
    return;
  }
  const d = Math.hypot(bestX - x, bestY - y) || 1;
  f[o + DIR_X] = (bestX - x) / d;
  f[o + DIR_Y] = (bestY - y) / d;
  f[o + TRAVELED] = 0;
  f[o + BOUNCES] = bounced + 1;
  ctx.events.onEffect?.('clang', x, y, weapon.radius * 3);
  ctx.events.onRicochet?.();
}

/** Tempête de fer éveillée : des haches tournent sans arrêt autour du joueur. */
function guardAxes(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const guard = weapon.awakening?.guardAxes;
  if (!guard) return;
  weapon.prevAngle = weapon.angle;
  weapon.angle += guard.spin * ctx.dt;
  const { candidates } = ctx;
  const reach = weapon.radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
  for (let i = 0; i < guard.count; i++) {
    const a = weapon.angle + (i / guard.count) * Math.PI * 2;
    const dirX = Math.cos(a);
    const dirY = Math.sin(a);
    const x = ctx.x + dirX * guard.distance;
    const y = ctx.y + dirY * guard.distance;
    const count = ctx.collisions.queryNeighbors(x, y, reach, candidates);
    for (let k = 0; k < count; k++) {
      const e = candidates[k];
      if (!e?.active || ctx.now < e.nextAxeHitAt) continue;
      const touch = weapon.radius + e.type.radius;
      if ((e.x - x) ** 2 + (e.y - y) ** 2 > touch * touch) continue;
      e.nextAxeHitAt = ctx.now + guard.rehit;
      const damage = weapon.damage * guard.damageMult;
      damageEnemy(weapon, e, damage, ctx.events, dirX, dirY, 'direct', guard.knockbackMult);
    }
  }
}

export const BOOMERANG_BEHAVIOR: WeaponBehavior<BoomerangWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.count = def.count;
    weapon.radius = def.radius;
    weapon.range = def.range;
    weapon.projectileSpeed = def.speed;
    weapon.flights = new Float64Array(MAX_FLIGHTS * STRIDE);
    weapon.flightHits = new Int32Array(MAX_FLIGHTS * MAX_FLIGHT_HITS);
  },

  levelBase(def, t) {
    t.count = def.count;
    t.radius = def.radius;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    // Une mutation peut imposer un nombre (Haches jumelles) ; le Duplicateur s'ajoute après.
    const storm = weapon.superMutation?.ironStorm;
    weapon.count =
      (storm?.count ?? m?.count ?? t.count) +
      Math.floor((mods.extraCount ?? 0) / (m?.extraCountEvery ?? 1));
    // Super mutation (Guillotine) : son rayon remplace celui de la mutation
    const radiusMult = weapon.superMutation?.radiusMult ?? m?.radiusMult ?? 1;
    weapon.radius = t.radius * radiusMult * (mods.sizeMult ?? 1);
    weapon.projectileSpeed = def.speed * (m?.speedMult ?? 1) * (mods.projectileSpeedMult ?? 1);
    weapon.range = def.range;
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  update(weapon, def, ctx) {
    const f = weapon.flights;
    if (!f) return;
    for (let i = 0; i < MAX_FLIGHTS; i++) {
      if (f[i * STRIDE + STATE] !== FREE) fly(weapon, def, i, ctx);
    }
    guardAxes(weapon, ctx);
    weapon.cooldownTimer -= ctx.dt;
    if (weapon.cooldownTimer > 0) return;
    const target = ctx.findNearest(ctx.x, ctx.y, weapon.range);
    if (!target) {
      weapon.cooldownTimer = 0; // personne à portée : l'arme reste prête
      return;
    }
    // La 1re hache part droit sur la cible, les suivantes de part et d'autre, en alternant
    // (0°, +25°, −25°, +50°...). Un éventail centré ratait la cible avec un nombre pair de
    // haches : elles passaient des deux côtés (retour de jeu).
    // Haches jumelles : tout autour, régulièrement espacées (la 1re reste sur la cible).
    const base = Math.atan2(target.y - ctx.y, target.x - ctx.x);
    const around = weapon.mutation?.around === true;
    const spread = around ? (Math.PI * 2) / weapon.count : (def.spreadDeg * Math.PI) / 180;
    let thrown = 0;
    for (let k = 0; k < weapon.count; k++) {
      const side = k % 2 === 1 ? 1 : -1;
      const offset = around ? k * spread : side * Math.ceil(k / 2) * spread;
      if (launch(weapon, ctx.x, ctx.y, base + offset)) thrown++;
    }
    if (thrown === 0) return; // toutes en vol : on retente à l'update suivante
    weapon.cooldownTimer = weapon.cooldown;
    ctx.events.onFire?.(weapon);
  },

  /** Haches qui tournent sur elles-mêmes, à leur position interpolée. */
  renderAbove(ctx, weapon, _def, rc) {
    const f = weapon.flights;
    if (!f) return;
    // Une mutation peut avoir son propre sprite (Hache du bourreau), dessiné à ses couleurs ;
    // sinon la hache de lancer, teinte à la couleur de la mutation s'il y en a une.
    // Super mutation dessinée avec son icône (Guillotine) : la même hache que sur sa carte
    const icon = weapon.superMutation?.iconSprite ? rc.weaponIcons?.get(weapon.iconId) : undefined;
    if (icon) {
      renderIconFlights(ctx, weapon, icon, rc);
      return;
    }
    const own = weapon.superMutation?.sprite ?? weapon.mutation?.sprite;
    const frame = rc.sprites?.animation(own ?? THROWING_AXE_SPRITE.frame)[0];
    // La hauteur du sprite couvre le diamètre de la zone qui frappe.
    const scale = frame ? (weapon.radius * 2) / frame.h : 1;
    // Super mutation : sa teinte légère d'abord (Tempête de fer : acier bleuté)
    const superTint = weapon.superMutation?.spriteTint;
    const tint = superTint
      ? weaponTint(superTint)
      : weapon.mutation && !own
        ? weaponTint(weapon.color)
        : undefined;
    const guard = weapon.awakening?.guardAxes;
    for (let i = 0; guard && frame && rc.sprites && i < guard.count; i++) {
      const a = lerp(weapon.prevAngle, weapon.angle, rc.alpha) + (i / guard.count) * Math.PI * 2;
      const x = rc.playerX + Math.cos(a) * guard.distance;
      const y = rc.playerY + Math.sin(a) * guard.distance;
      const spin = rc.time * THROWING_AXE_SPRITE.spin + i;
      rc.sprites.drawRotated(ctx, frame, x, y, scale, spin, frame.w / 2, tint);
    }
    for (let i = 0; i < MAX_FLIGHTS; i++) {
      const o = i * STRIDE;
      if (f[o + STATE] === FREE) continue;
      const x = lerp(f[o + PREV_X] ?? 0, f[o + X] ?? 0, rc.alpha);
      const y = lerp(f[o + PREV_Y] ?? 0, f[o + Y] ?? 0, rc.alpha);
      if (!rc.isOnScreen(x, y, weapon.radius * 2)) continue;
      if (frame && rc.sprites) {
        const angle = rc.time * THROWING_AXE_SPRITE.spin + i;
        rc.sprites.drawRotated(ctx, frame, x, y, scale, angle, frame.w / 2, tint);
        continue;
      }
      ctx.beginPath();
      ctx.arc(x, y, weapon.radius, 0, Math.PI * 2);
      ctx.fillStyle = weapon.color;
      ctx.fill();
    }
  },

  cardStats(weapon) {
    const storm = weapon.superMutation?.ironStorm;
    if (storm) {
      return [
        ['haches', formatNumber(weapon.count)],
        ['ricochets', formatNumber(storm.bounces)],
        cooldownStat(weapon.cooldown),
      ];
    }
    return [
      ['haches', formatNumber(weapon.count)],
      ['taille', `${formatNumber(weapon.radius * 2)} px`],
      cooldownStat(weapon.cooldown),
    ];
  },
};

/**
 * Haches dessinées avec une icône 16 × 16 (Guillotine) : elle tourne comme le sprite du pack, et
 * sa diagonale (la hache y est en biais) couvre le diamètre de la zone qui frappe.
 */
function renderIconFlights(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  icon: CanvasImageSource,
  rc: WeaponRenderContext,
): void {
  const f = weapon.flights;
  if (!f) return;
  const size = (weapon.radius * 2) / Math.SQRT2;
  for (let i = 0; i < MAX_FLIGHTS; i++) {
    const o = i * STRIDE;
    if (f[o + STATE] === FREE) continue;
    const x = lerp(f[o + PREV_X] ?? 0, f[o + X] ?? 0, rc.alpha);
    const y = lerp(f[o + PREV_Y] ?? 0, f[o + Y] ?? 0, rc.alpha);
    if (!rc.isOnScreen(x, y, weapon.radius * 2)) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rc.time * THROWING_AXE_SPRITE.spin + i);
    ctx.drawImage(icon, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
}
