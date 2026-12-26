// Fléau : des boules au bout d'une chaîne, qui tournent autour du joueur, moins vite en marche qu'à
// l'arrêt ; un virage ou un demi-tour les fait fouetter. Plus elles vont vite, plus elles frappent
// fort. Super mutations : Comète (la
// boule se détache et s'écrase sur une cible) et Hydre (des têtes en plus au fil des kills).

import { lerp } from '../core/math';
import { FLAIL_ART, FLAIL_LOOK, FLAIL_SKINS, type FlailSkin } from '../data/feel';
import { METEOR_FX } from '../data/sprites';
import { SIZE_ORBIT_SHARE } from '../data/upgrades';
import {
  FLAIL_ROPE_NODES,
  FLAIL_ROPE_STRIDE,
  FLAIL_STRIDE,
  MAX_FLAIL_HEADS,
  MAX_MOONS,
  MAX_ORBS,
  type FlailWeaponDef,
} from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { formatNumber } from '../ui/formatNumber';
import { drawFlailTrail, drawHead } from './flailArt';
import { landRush, RUSH_ANGLES, rushProgress, startRush, wrapAngle } from './rush';
import { nearestBigFirst } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';
import { renderCarpet } from './zone';

// Rangement d'une boule dans `Weapon.flails` : un bloc de FLAIL_STRIDE valeurs. Les positions
// « précédentes » (index 1 et 3) sont recopiées par `Weapon.syncPrevious` quand le jeu est figé.
const ANGLE = 0;
const PREV_ANGLE = 1;
/** px : distance actuelle au joueur (chaîne plus ou moins tendue) */
const LENGTH = 2;
const PREV_LENGTH = 3;
/** rad/s */
const OMEGA = 4;
/** Multiplicateur de dégâts de cette update (vitesse de la boule) */
const POWER = 5;
/** Temps de partie du prochain effet d'impact (un par boule de temps en temps) */
const NEXT_FX = 6;

/** Déplacement par update (px) au-delà duquel c'est une téléportation, pas une marche */
const TELEPORT_STEP = 60;
/** px par update : en dessous, le joueur est à l'arrêt */
const STILL_STEP = 0.05;
/** rad : un changement de direction plus petit ne compte pas (erreurs d'arrondi) */
const MIN_TURN = 0.05;

/** Nombre de boules en ce moment (Hydre : têtes en plus encore en vie) */
export function flailHeads(weapon: Weapon, now: number): number {
  if (rushProgress(weapon, now) >= 0) return weapon.rushHeads;
  let n = weapon.count;
  const hydra = weapon.superMutation?.hydra;
  if (hydra) for (const until of weapon.hydraUntil) if (until > now) n++;
  return Math.min(n, hydra?.maxHeads ?? MAX_FLAIL_HEADS, MAX_FLAIL_HEADS);
}

/** Longueur de chaîne de la boule n° `i` (Fléau à trois têtes : chaînes différentes) */
function chainOf(weapon: Weapon, i: number): number {
  const lengths = weapon.mutation?.chainLengths;
  return weapon.orbitDistance * (lengths?.[i % lengths.length] ?? 1);
}

/** Hydre : une tête de plus tous les `kills` kills (toutes prises : la plus vieille est prolongée). */
function growHeads(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const hydra = weapon.superMutation?.hydra;
  if (!hydra || rushProgress(weapon, ctx.now) >= 0) {
    weapon.hydraKills = weapon.kills;
    return;
  }
  while (weapon.kills - weapon.hydraKills >= hydra.kills) {
    weapon.hydraKills += hydra.kills;
    const slots = Math.min(weapon.hydraUntil.length, Math.max(0, hydra.maxHeads - weapon.count));
    let slot = 0;
    for (let i = 1; i < slots; i++)
      if ((weapon.hydraUntil[i] ?? 0) < (weapon.hydraUntil[slot] ?? 0)) slot = i;
    if (slots === 0) return;
    const grown = (weapon.hydraUntil[slot] ?? 0) <= ctx.now;
    weapon.hydraUntil[slot] = ctx.now + hydra.duration;
    if (grown) ctx.events.onHydraHead?.(ctx.x, ctx.y);
  }
}

/**
 * Fait tourner les boules autour du joueur, toujours dans le même sens : moins vite en marche qu'à
 * l'arrêt. Un changement de direction les relance (le coup de fouet), d'autant plus qu'il est franc.
 */
function swing(weapon: Weapon, def: FlailWeaponDef, ctx: WeaponUpdateContext, heads: number): void {
  const f = weapon.flails;
  if (!f) return;
  const { dt } = ctx;
  const stepX = ctx.x - weapon.flailX;
  const stepY = ctx.y - weapon.flailY;
  weapon.flailX = ctx.x;
  weapon.flailY = ctx.y;
  const step = Math.hypot(stepX, stepY);
  const teleported = step > TELEPORT_STEP;
  const moving = step > STILL_STEP && !teleported;
  // Vélocité, niveaux et mutations accélèrent tout le mouvement
  const idle = weapon.angularSpeed;
  weapon.flailWhip *= Math.exp(-def.whipFade * dt);
  if (moving) {
    const heading = Math.atan2(stepY, stepX);
    const turn = weapon.flailMoved ? Math.abs(wrapAngle(heading - weapon.flailHeading)) : 0;
    weapon.flailHeading = heading;
    weapon.flailMoved = true;
    if (turn > MIN_TURN)
      weapon.flailWhip = Math.min(def.whip, weapon.flailWhip + (def.whip * turn) / Math.PI);
  }
  const spin = idle * ((moving ? def.movingPace : 1) + weapon.flailWhip);
  weapon.angle += spin * dt;
  // Vitesse à laquelle un coup vaut ×1 : celle de l'arrêt, sans Vélocité
  const idleOmega = def.angularSpeed * (weapon.mutation?.angularSpeedMult ?? 1);
  for (let i = 0; i < heads; i++) {
    const o = i * FLAIL_STRIDE;
    const chain = chainOf(weapon, i);
    let angle = f[ANGLE + o] ?? 0;
    let omega = f[OMEGA + o] ?? 0;
    let length = f[LENGTH + o] ?? 0;
    const target = weapon.angle + (i / heads) * Math.PI * 2;
    if (length === 0) {
      // Nouvelle boule : elle sort du joueur, à sa place dans la ronde
      angle = target;
      omega = spin;
    }
    f[PREV_ANGLE + o] = angle;
    f[PREV_LENGTH + o] = length;
    // Une boule un peu plus molle que la précédente : elles ne fouettent pas toutes ensemble
    const stiffness = def.swing.stiffness * (1 - (i % 3) * def.softer);
    omega += (stiffness * wrapAngle(target - angle) + def.swing.damping * (spin - omega)) * dt;
    const maxOmega = def.maxSpeed / Math.max(chain, 1);
    omega = Math.max(-maxOmega, Math.min(maxOmega, omega));
    angle += omega * dt;
    // Chaîne un peu détendue quand elle tourne doucement, tendue à pleine vitesse
    const taut = def.slack + (1 - def.slack) * Math.min(1, Math.abs(omega) / idle);
    length += (chain * taut - length) * Math.min(1, def.tighten * dt);
    f[ANGLE + o] = angle;
    f[OMEGA + o] = omega;
    f[LENGTH + o] = length;
    const before = f[POWER + o] ?? 1;
    const power = Math.max(def.minPower, Math.min(def.maxPower, Math.abs(omega) / idleOmega));
    f[POWER + o] = power;
    if (i === 0 && before < def.strongPower && power >= def.strongPower)
      ctx.events.onFire?.(weapon);
  }
  bendChains(weapon, ctx, heads, teleported);
  // Têtes de l'Hydre disparues : leur place repart du joueur la prochaine fois
  for (let i = heads; i < MAX_FLAIL_HEADS; i++) f[LENGTH + i * FLAIL_STRIDE] = 0;
}

/** Case du point n° `k` de la chaîne de la boule n° `head` */
function ropeAt(head: number, k: number): number {
  return (head * FLAIL_ROPE_NODES + k) * FLAIL_ROPE_STRIDE;
}

/**
 * Chaîne souple (Verlet) : chaque point garde un peu de sa vitesse, puis quelques passes le
 * ramènent à la bonne distance de ses voisins. Les deux bouts sont tenus par le joueur et la boule :
 * la chaîne se courbe et suit avec du retard. Elle ne change pas les coups, seule la boule frappe.
 */
function bendChains(weapon: Weapon, ctx: WeaponUpdateContext, heads: number, reset: boolean): void {
  const f = weapon.flails;
  const rope = weapon.flailRope;
  if (!f || !rope) return;
  const { ropeKeep, ropePasses, ropeSlack } = FLAIL_LOOK;
  const comet = cometBusy(weapon, ctx.now) ? weapon.superMutation?.comet : undefined;
  const rush = rushProgress(weapon, ctx.now);
  for (let i = 0; i < heads; i++) {
    const o = i * FLAIL_STRIDE;
    const length = f[LENGTH + o] ?? 0;
    const angle = f[ANGLE + o] ?? 0;
    let endX = ctx.x + Math.cos(angle) * length;
    let endY = ctx.y + Math.sin(angle) * length;
    const flying = comet !== undefined && i === 0;
    if (flying) {
      // La Comète revient : chaîne tendue jusqu'à elle
      const back = Math.max(0, ctx.now - weapon.cometAt - comet.fall) / comet.back;
      endX = lerp(weapon.cometX, endX, Math.min(1, back));
      endY = lerp(weapon.cometY, endY, Math.min(1, back));
    }
    if (rush >= 0) {
      endX = lerp(endX, weapon.rushTargets[i * 2] ?? 0, rush);
      endY = lerp(endY, weapon.rushTargets[i * 2 + 1] ?? 0, rush);
    }
    if (reset || flying || rush >= 0 || (f[PREV_LENGTH + o] ?? 0) === 0) {
      for (let k = 0; k < FLAIL_ROPE_NODES; k++) {
        const n = ropeAt(i, k);
        const t = (k + 1) / (FLAIL_ROPE_NODES + 1);
        rope[n] = rope[n + 2] = lerp(ctx.x, endX, t);
        rope[n + 1] = rope[n + 3] = lerp(ctx.y, endY, t);
      }
      continue;
    }
    for (let k = 0; k < FLAIL_ROPE_NODES; k++) {
      const n = ropeAt(i, k);
      const x = rope[n] ?? 0;
      const y = rope[n + 1] ?? 0;
      rope[n] = x + (x - (rope[n + 2] ?? 0)) * ropeKeep;
      rope[n + 1] = y + (y - (rope[n + 3] ?? 0)) * ropeKeep;
      rope[n + 2] = x;
      rope[n + 3] = y;
    }
    // Du mou quand la boule traîne, presque droite quand elle tourne à bout de chaîne
    const total = Math.max(length * 1.01, Math.min(chainOf(weapon, i) * 1.02, length * ropeSlack));
    const segment = total / (FLAIL_ROPE_NODES + 1);
    for (let pass = 0; pass < ropePasses; pass++) {
      for (let k = 0; k <= FLAIL_ROPE_NODES; k++) {
        const a = ropeAt(i, k - 1);
        const b = ropeAt(i, k);
        const first = k === 0;
        const last = k === FLAIL_ROPE_NODES;
        const ax = first ? ctx.x : (rope[a] ?? 0);
        const ay = first ? ctx.y : (rope[a + 1] ?? 0);
        const bx = last ? endX : (rope[b] ?? 0);
        const by = last ? endY : (rope[b + 1] ?? 0);
        const dx = bx - ax;
        const dy = by - ay;
        const dist = Math.hypot(dx, dy) || 1;
        const fix = (dist - segment) / dist / (first || last ? 1 : 2);
        if (!first) {
          rope[a] = ax + dx * fix;
          rope[a + 1] = ay + dy * fix;
        }
        if (!last) {
          rope[b] = bx - dx * fix;
          rope[b + 1] = by - dy * fix;
        }
      }
    }
  }
}

/** Chaque boule frappe ce qu'elle touche, avec son propre délai de re-touche par ennemi. */
function hit(weapon: Weapon, def: FlailWeaponDef, ctx: WeaponUpdateContext, heads: number): void {
  const f = weapon.flails;
  if (!f || rushProgress(weapon, ctx.now) >= 0) return; // en pleine ruée : elles frappent à l'arrivée
  const { candidates, now } = ctx;
  const radius = weapon.orbRadius;
  const first = cometBusy(weapon, now) ? 1 : 0; // la boule de la Comète est en l'air
  for (let i = first; i < heads; i++) {
    const o = i * FLAIL_STRIDE;
    const angle = f[ANGLE + o] ?? 0;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const bx = ctx.x + cos * (f[LENGTH + o] ?? 0);
    const by = ctx.y + sin * (f[LENGTH + o] ?? 0);
    const power = f[POWER + o] ?? 1;
    // Recul : dans le sens de la boule et vers l'extérieur
    let dirX = cos - sin;
    let dirY = sin + cos;
    const norm = Math.hypot(dirX, dirY) || 1;
    dirX /= norm;
    dirY /= norm;
    const slot = MAX_ORBS + MAX_MOONS + i;
    const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const count = ctx.collisions.queryNeighbors(bx, by, reach, candidates);
    for (let k = 0; k < count; k++) {
      const e: Enemy | undefined = candidates[k];
      if (!e?.active || now < (e.orbitHitAt[slot] ?? 0)) continue;
      const touch = radius + e.type.radius;
      const dx = e.x - bx;
      const dy = e.y - by;
      if (dx * dx + dy * dy > touch * touch) continue;
      e.orbitHitAt[slot] = now + weapon.rehitDelay;
      if (power >= def.strongPower && now >= (f[NEXT_FX + o] ?? 0)) {
        f[NEXT_FX + o] = now + FLAIL_LOOK.fxGap;
        const fx = weapon.mutation?.hitFx ?? 'magicHit';
        ctx.events.onEffect?.(
          fx,
          bx,
          by,
          radius * FLAIL_LOOK.fxSize,
          fx === 'shadowClaw' ? angle : 0,
        );
      }
      damageEnemy(weapon, e, weapon.damage * power, ctx.events, dirX, dirY);
    }
  }
}

/** Vrai tant que la boule de la Comète n'est pas revenue au bout de sa chaîne */
function cometBusy(weapon: Weapon, now: number): boolean {
  const comet = weapon.superMutation?.comet;
  return comet !== undefined && now - weapon.cometAt < comet.fall + comet.back;
}

/** Comète éveillée : le cratère brûle tout ce qui se tient dedans, sans recul. */
function updateCrater(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const crater = weapon.awakening?.crater;
  if (!crater || ctx.now >= weapon.craterUntil || ctx.now < weapon.craterTickAt) return;
  weapon.craterTickAt = ctx.now + crater.tick;
  const { craterX: x, craterY: y } = weapon;
  const radius = weapon.cometRadius * crater.radiusMult;
  const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
  const count = ctx.collisions.queryNeighbors(x, y, reach, ctx.candidates);
  for (let i = 0; i < count; i++) {
    const e = ctx.candidates[i];
    if (!e?.active || e.untouchable) continue;
    if (Math.hypot(e.x - x, e.y - y) > radius + e.type.radius) continue;
    damageEnemy(weapon, e, weapon.damage * crater.damageMult, ctx.events, 0, 0, 'direct', 0);
  }
}

function updateComet(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const comet = weapon.superMutation?.comet;
  if (!comet) return;
  const { now } = ctx;
  weapon.cometTimer -= ctx.dt;
  if (weapon.cometTimer <= 0 && !cometBusy(weapon, now)) {
    const target = nearestBigFirst(ctx, comet.range);
    if (!target) {
      updateCrater(weapon, ctx);
      return; // personne : elle reste prête
    }
    weapon.cometTimer = comet.period;
    weapon.cometAt = now;
    weapon.cometLanded = false;
    weapon.cometX = target.x;
    weapon.cometY = target.y;
    const size = weapon.cometRadius * 2 * METEOR_FX.cover;
    ctx.events.onEffect?.(METEOR_FX.effect, target.x, target.y, size);
  }
  updateCrater(weapon, ctx);
  if (weapon.cometLanded || now - weapon.cometAt < comet.fall) return;
  weapon.cometLanded = true;
  const crater = weapon.awakening?.crater;
  if (crater) {
    weapon.craterX = weapon.cometX;
    weapon.craterY = weapon.cometY;
    weapon.craterUntil = now + crater.duration;
    weapon.craterTickAt = now + crater.tick;
  }
  const { cometX: x, cometY: y, cometRadius: radius } = weapon;
  ctx.events.onComet?.(x, y, radius);
  const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
  const count = ctx.collisions.queryNeighbors(x, y, reach, ctx.candidates);
  const damage = weapon.damage * comet.damageMult;
  for (let i = 0; i < count; i++) {
    const e = ctx.candidates[i];
    if (!e?.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + e.type.radius) continue;
    const nx = dist > 0 ? dx / dist : 1;
    const ny = dist > 0 ? dy / dist : 0;
    damageEnemy(weapon, e, damage, ctx.events, nx, ny, 'direct', comet.knockbackMult);
  }
}

/** Hydre éveillée : toutes les têtes poussées, chaque boule se jette sur un ennemi différent. */
function updateRush(weapon: Weapon, ctx: WeaponUpdateContext, heads: number): void {
  const f = weapon.flails;
  const maxHeads = weapon.superMutation?.hydra?.maxHeads;
  if (!f || !weapon.awakening?.rush || maxHeads === undefined) return;
  // Les têtes en plus ont servi : elles repoussent à partir de zéro
  if (landRush(weapon, ctx)) weapon.hydraUntil.fill(0);
  else if (heads >= maxHeads) {
    for (let h = 0; h < heads; h++) RUSH_ANGLES[h] = f[ANGLE + h * FLAIL_STRIDE] ?? 0;
    startRush(weapon, ctx, heads);
  }
}

export const FLAIL_BEHAVIOR: WeaponBehavior<FlailWeaponDef> = {
  init(weapon, def) {
    // Pas de délai, comme les Orbes : seulement celui de re-touche, par boule et par ennemi
    weapon.cooldown = 0;
    weapon.count = def.count;
    weapon.orbRadius = def.ballRadius;
    weapon.angularSpeed = def.angularSpeed;
    weapon.orbitDistance = def.chain;
    weapon.rehitDelay = def.rehitCooldown;
    weapon.flails = new Float64Array(MAX_FLAIL_HEADS * FLAIL_STRIDE);
    weapon.flailRope = new Float64Array(MAX_FLAIL_HEADS * FLAIL_ROPE_NODES * FLAIL_ROPE_STRIDE);
  },

  levelBase(def, t) {
    t.count = def.count;
    t.orbitDistance = def.chain;
    t.radius = def.ballRadius;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    const size = mods.sizeMult ?? 1;
    weapon.count = Math.min(MAX_FLAIL_HEADS, (m?.count ?? t.count) + (mods.extraCount ?? 0));
    weapon.orbRadius = t.radius * (m?.orbRadiusMult ?? 1) * size;
    weapon.angularSpeed =
      def.angularSpeed *
      (m?.angularSpeedMult ?? 1) *
      (1 + t.speedPct) *
      (mods.projectileSpeedMult ?? 1);
    // Comme les Orbes : la chaîne ne s'allonge qu'avec une petite part de la Taille
    weapon.orbitDistance = t.orbitDistance * (1 + (size - 1) * SIZE_ORBIT_SHARE);
    weapon.cooldown = 0;
    const effect = weapon.enchantment?.effect;
    weapon.rehitDelay = def.rehitCooldown * (effect?.kind === 'frenzy' ? effect.cooldownMult : 1);
    weapon.cometRadius = (weapon.superMutation?.comet?.radius ?? 0) * size;
  },

  update(weapon, def, ctx) {
    growHeads(weapon, ctx);
    const heads = flailHeads(weapon, ctx.now);
    swing(weapon, def, ctx, heads);
    hit(weapon, def, ctx, heads);
    updateComet(weapon, ctx);
    updateRush(weapon, ctx, heads);
  },

  /** Sous la horde : cratère en feu de la Comète éveillée, et traînées des boules */
  renderGround(ctx, weapon, def, rc) {
    const crater = weapon.awakening?.crater;
    const left = weapon.craterUntil - rc.time;
    if (crater && left > 0) {
      const radius = weapon.cometRadius * crater.radiusMult;
      const { craterX: x, craterY: y } = weapon;
      if (rc.isOnScreen(x, y, radius))
        renderCarpet(ctx, rc, x, y, radius, crater.duration - left, left, 0);
    }
    const f = weapon.flails;
    if (!f) return;
    const skin = skinOf(weapon);
    const heads = flailHeads(weapon, rc.time);
    for (let i = 0; i < heads; i++) {
      if (!placeHead(weapon, f, i, rc) || !HEAD.orbiting) continue;
      const o = i * FLAIL_STRIDE;
      const power = f[POWER + o] ?? 1;
      if (!skin.trail.always && power < def.strongPower) continue;
      const back = (f[OMEGA + o] ?? 0) > 0 ? -1 : 1;
      const { playerX: x, playerY: y, time } = rc;
      const { angle, length } = HEAD;
      drawFlailTrail(ctx, skin, x, y, angle, back, length, weapon.orbRadius, power, time);
    }
  },

  renderAbove(ctx, weapon, def, rc) {
    const f = weapon.flails;
    const rope = weapon.flailRope;
    if (!f || !rope) return;
    const skin = skinOf(weapon);
    const heads = flailHeads(weapon, rc.time);
    const rushing = rushProgress(weapon, rc.time) >= 0;
    for (let i = 0; i < heads; i++) {
      if (!placeHead(weapon, f, i, rc)) continue;
      const { x, y, length } = HEAD;
      if (skin.chain.neck) renderChain(ctx, skin, rope, i, rc, x, y, length, true);
      renderChain(ctx, skin, rope, i, rc, x, y, length, false);
      // La tête prolonge le bout de son cou
      const last = ropeAt(i, FLAIL_ROPE_NODES - 1);
      const look = Math.atan2(y - (rope[last + 1] ?? 0), x - (rope[last] ?? 0));
      const snap = (rc.time * FLAIL_ART.snapRate + i * 0.37) % 1 < FLAIL_ART.snapOpen;
      const fast = (f[POWER + i * FLAIL_STRIDE] ?? 1) >= def.strongPower;
      drawHead(ctx, skin, x, y, weapon.orbRadius, look, rushing || fast || snap);
    }
  },

  cardStats(weapon) {
    const hydra = weapon.superMutation?.hydra;
    const heads = hydra
      ? `${formatNumber(weapon.count)} à ${formatNumber(Math.max(weapon.count, hydra.maxHeads))}`
      : formatNumber(weapon.count);
    const stats: [string, string][] = [
      ['boules', heads],
      ['chaîne', `${formatNumber(weapon.orbitDistance)} px`],
      ['taille', `${formatNumber(weapon.orbRadius)} px`],
    ];
    if (weapon.cometRadius > 0) stats.push(['explosion', `${formatNumber(weapon.cometRadius)} px`]);
    return stats;
  },
};

/** L'arme prend l'apparence de sa mutation, puis de sa super mutation */
function skinOf(weapon: Weapon): FlailSkin {
  if (weapon.superMutation?.comet) return FLAIL_SKINS.comet;
  if (weapon.superMutation?.hydra) return FLAIL_SKINS.hydra;
  if (weapon.mutation?.id === 'wreckingBall') return FLAIL_SKINS.wreckingBall;
  if (weapon.mutation?.id === 'threeHeads') return FLAIL_SKINS.threeHeads;
  return FLAIL_SKINS.base;
}

/** Place d'une boule à dessiner, écrite par `placeHead` (réutilisée : rien de créé par image) */
const HEAD = { x: 0, y: 0, angle: 0, length: 0, orbiting: true };

/** Où dessiner la boule n° `i` ; faux si elle ne se voit pas (pas encore sortie, ou dans le ciel). */
function placeHead(weapon: Weapon, f: Float64Array, i: number, rc: WeaponRenderContext): boolean {
  const o = i * FLAIL_STRIDE;
  const length = lerp(f[PREV_LENGTH + o] ?? 0, f[LENGTH + o] ?? 0, rc.alpha);
  if (length <= 0) return false;
  const angle = lerp(f[PREV_ANGLE + o] ?? 0, f[ANGLE + o] ?? 0, rc.alpha);
  HEAD.angle = angle;
  HEAD.length = length;
  HEAD.orbiting = true;
  HEAD.x = rc.playerX + Math.cos(angle) * length;
  HEAD.y = rc.playerY + Math.sin(angle) * length;
  const comet = i === 0 ? weapon.superMutation?.comet : undefined;
  const rush = rushProgress(weapon, rc.time);
  if (comet && cometBusy(weapon, rc.time)) {
    const age = rc.time - weapon.cometAt;
    if (age < comet.fall) return false; // elle retombe du ciel : c'est l'effet qui la montre
    const back = (age - comet.fall) / comet.back;
    HEAD.x = lerp(weapon.cometX, HEAD.x, back);
    HEAD.y = lerp(weapon.cometY, HEAD.y, back);
    HEAD.orbiting = false;
  } else if (rush >= 0) {
    HEAD.x = lerp(HEAD.x, weapon.rushTargets[i * 2] ?? HEAD.x, rush);
    HEAD.y = lerp(HEAD.y, weapon.rushTargets[i * 2 + 1] ?? HEAD.y, rush);
    HEAD.orbiting = false;
  }
  return true;
}

/**
 * Maillons le long de la chaîne (du joueur à la boule, par ses points), un clair sur deux. Hydre :
 * serrés et de plus en plus fins, ils font un cou ; `edge` : son contour, à dessiner d'abord.
 */
function renderChain(
  ctx: CanvasRenderingContext2D,
  skin: FlailSkin,
  rope: Float64Array,
  head: number,
  rc: WeaponRenderContext,
  x2: number,
  y2: number,
  total: number,
  edge: boolean,
): void {
  const { size, gap, colors, hot, neck } = skin.chain;
  let ax = rc.playerX;
  let ay = rc.playerY;
  let walked = 0; // px parcourus depuis le joueur, au début du segment
  let next = 0; // position du prochain maillon
  let n = 0;
  for (let k = 0; k <= FLAIL_ROPE_NODES; k++) {
    const o = ropeAt(head, k);
    const last = k === FLAIL_ROPE_NODES;
    const bx = last ? x2 : lerp(rope[o + 2] ?? 0, rope[o] ?? 0, rc.alpha);
    const by = last ? y2 : lerp(rope[o + 3] ?? 0, rope[o + 1] ?? 0, rc.alpha);
    const length = Math.hypot(bx - ax, by - ay);
    for (; next < walked + length; next += gap, n++) {
      if (next < (neck?.start ?? FLAIL_LOOK.chainStart)) continue; // pas de maillons sur le perso
      const t = (next - walked) / length;
      const along = Math.min(1, next / Math.max(total, 1));
      let side = neck ? Math.round(size * lerp(neck.base, 1, along)) : size;
      let color = colors[n % 2] ?? '';
      if (hot && along > 0.55)
        color =
          hot[Math.min(hot.length - 1, Math.floor(((along - 0.55) / 0.45) * hot.length))] ?? color;
      if (neck && edge) {
        side += 4;
        color = neck.edge;
      }
      const x = Math.round(ax + (bx - ax) * t);
      const y = Math.round(ay + (by - ay) * t);
      ctx.fillStyle = color;
      ctx.fillRect(x - (side >> 1), y - (side >> 1), side, side);
      if (neck && !edge && n % 2 === 0) {
        ctx.fillStyle = skin.light; // écailles claires sur le dos
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
    }
    walked += length;
    ax = bx;
    ay = by;
  }
}
