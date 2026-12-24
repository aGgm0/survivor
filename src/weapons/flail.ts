// Fléau : des boules au bout d'une chaîne, qui suivent le joueur avec du retard. En marche, la
// boule traîne derrière ; un virage ou un demi-tour la fait fouetter (ressort en angle). À l'arrêt,
// elle tourne toute seule. Plus elle va vite, plus elle frappe fort. Super mutations : Comète (la
// boule se détache et s'écrase sur une cible) et Hydre (des têtes en plus au fil des kills).

import { lerp } from '../core/math';
import { FLAIL_LOOK } from '../data/feel';
import { FLAIL_BALL, METEOR_FX } from '../data/sprites';
import { SIZE_ORBIT_SHARE } from '../data/upgrades';
import {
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
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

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

/** Écart d'angle ramené entre -π et π */
function wrap(a: number): number {
  return a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
}

/** Nombre de boules en ce moment (Hydre : têtes en plus encore en vie) */
export function flailHeads(weapon: Weapon, now: number): number {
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
  if (!hydra) {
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

/** Fait tourner chaque boule vers sa place (derrière le joueur en marche, en ronde à l'arrêt). */
function swing(weapon: Weapon, def: FlailWeaponDef, ctx: WeaponUpdateContext, heads: number): void {
  const f = weapon.flails;
  if (!f) return;
  const { dt } = ctx;
  let stepX = ctx.x - weapon.flailX;
  let stepY = ctx.y - weapon.flailY;
  weapon.flailX = ctx.x;
  weapon.flailY = ctx.y;
  const step = Math.hypot(stepX, stepY);
  if (step > TELEPORT_STEP) stepX = stepY = 0;
  const moving = step > STILL_STEP && step <= TELEPORT_STEP;
  // Vélocité et mutations accélèrent tout le mouvement, pas seulement la ronde
  const pace = weapon.angularSpeed / def.angularSpeed;
  const idle = weapon.angularSpeed;
  if (moving) weapon.flailResting = false;
  else if (!weapon.flailResting) {
    // Il s'arrête : la ronde part d'où est la première boule, dans le sens où elle allait
    weapon.flailResting = true;
    weapon.angle = f[ANGLE] ?? 0;
    weapon.flailSpin = (f[OMEGA] ?? 0) < 0 ? -1 : 1;
  }
  const spin = idle * weapon.flailSpin;
  weapon.angle += spin * dt;
  const behind = Math.atan2(-stepY, -stepX);
  const swingDef = moving ? def.drag : def.rest;
  // Vitesse à laquelle un coup vaut ×1 : celle de la ronde, sans Vélocité
  const idleOmega = def.angularSpeed * (weapon.mutation?.angularSpeedMult ?? 1);
  for (let i = 0; i < heads; i++) {
    const o = i * FLAIL_STRIDE;
    const chain = chainOf(weapon, i);
    let angle = f[ANGLE + o] ?? 0;
    let omega = f[OMEGA + o] ?? 0;
    let length = f[LENGTH + o] ?? 0;
    if (length === 0) {
      // Nouvelle boule : elle sort du joueur, à sa place dans la ronde
      angle = weapon.angle + (i / heads) * Math.PI * 2;
      omega = spin;
    }
    f[PREV_ANGLE + o] = angle;
    f[PREV_LENGTH + o] = length;
    const target = moving
      ? behind + (i - (heads - 1) / 2) * def.fan
      : weapon.angle + (i / heads) * Math.PI * 2;
    // Une boule un peu plus molle que la précédente : elles ne fouettent pas toutes ensemble
    const stiffness = swingDef.stiffness * (1 - (i % 3) * def.softer);
    const pull = stiffness * pace * pace * wrap(target - angle);
    omega += (pull + swingDef.damping * pace * ((moving ? 0 : spin) - omega)) * dt;
    const maxOmega = def.maxSpeed / Math.max(chain, 1);
    omega = Math.max(-maxOmega, Math.min(maxOmega, omega));
    angle += omega * dt;
    // Chaîne détendue quand la boule traîne : elle reste près des poursuivants ; tendue en tournant
    const taut = def.slack + (1 - def.slack) * Math.min(1, Math.abs(omega) / idle);
    length += (chain * taut - length) * Math.min(1, def.tighten * dt);
    f[ANGLE + o] = angle;
    f[OMEGA + o] = omega;
    f[LENGTH + o] = length;
    // Vitesse dans le monde : celle du joueur plus celle de la boule autour de lui
    const vx = stepX / dt - Math.sin(angle) * omega * length;
    const vy = stepY / dt + Math.cos(angle) * omega * length;
    const ratio = Math.hypot(vx, vy) / (idleOmega * chain || 1);
    const before = f[POWER + o] ?? 1;
    const power = Math.max(def.minPower, Math.min(def.maxPower, ratio));
    f[POWER + o] = power;
    if (i === 0 && before < def.strongPower && power >= def.strongPower)
      ctx.events.onFire?.(weapon);
  }
  // Têtes de l'Hydre disparues : leur place repart du joueur la prochaine fois
  for (let i = heads; i < MAX_FLAIL_HEADS; i++) f[LENGTH + i * FLAIL_STRIDE] = 0;
}

/** Chaque boule frappe ce qu'elle touche, avec son propre délai de re-touche par ennemi. */
function hit(weapon: Weapon, def: FlailWeaponDef, ctx: WeaponUpdateContext, heads: number): void {
  const f = weapon.flails;
  if (!f) return;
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
    // Recul : dans le sens de la boule quand elle tourne, vers l'extérieur quand elle traîne
    // (elle avance alors vers le joueur : elle lui renverrait la horde)
    const side = Math.max(-1, Math.min(1, (f[OMEGA + o] ?? 0) / (weapon.angularSpeed || 1)));
    let dirX = cos - sin * side;
    let dirY = sin + cos * side;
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

/** Comète : cible une élite ou un boss, sinon l'ennemi le plus proche. */
function cometTarget(ctx: WeaponUpdateContext, range: number): Enemy | null {
  const { candidates, x, y } = ctx;
  const count = ctx.collisions.queryNeighbors(x, y, range, candidates);
  let best: Enemy | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active || e.untouchable || e.type.prop) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d > range) continue;
    // Une élite ou un boss passe avant tout ennemi ordinaire
    const rank = e.type.elite || e.type.boss ? d : d + range;
    if (rank < bestDist) {
      bestDist = rank;
      best = e;
    }
  }
  return best;
}

function updateComet(weapon: Weapon, ctx: WeaponUpdateContext): void {
  const comet = weapon.superMutation?.comet;
  if (!comet) return;
  const { now } = ctx;
  weapon.cometTimer -= ctx.dt;
  if (weapon.cometTimer <= 0 && !cometBusy(weapon, now)) {
    const target = cometTarget(ctx, comet.range);
    if (!target) return; // personne : elle reste prête
    weapon.cometTimer = comet.period;
    weapon.cometAt = now;
    weapon.cometLanded = false;
    weapon.cometX = target.x;
    weapon.cometY = target.y;
    const size = weapon.cometRadius * 2 * METEOR_FX.cover;
    ctx.events.onEffect?.(METEOR_FX.effect, target.x, target.y, size);
  }
  if (weapon.cometLanded || now - weapon.cometAt < comet.fall) return;
  weapon.cometLanded = true;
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
  },

  renderAbove(ctx, weapon, def, rc) {
    const f = weapon.flails;
    if (!f) return;
    const heads = flailHeads(weapon, rc.time);
    for (let i = 0; i < heads; i++) {
      const o = i * FLAIL_STRIDE;
      const length = lerp(f[PREV_LENGTH + o] ?? 0, f[LENGTH + o] ?? 0, rc.alpha);
      if (length <= 0) continue;
      const angle = lerp(f[PREV_ANGLE + o] ?? 0, f[ANGLE + o] ?? 0, rc.alpha);
      let x = rc.playerX + Math.cos(angle) * length;
      let y = rc.playerY + Math.sin(angle) * length;
      const comet = i === 0 ? weapon.superMutation?.comet : undefined;
      if (comet && cometBusy(weapon, rc.time)) {
        const age = rc.time - weapon.cometAt;
        if (age < comet.fall) continue; // elle retombe du ciel : c'est l'effet qui la montre
        const back = (age - comet.fall) / comet.back;
        x = lerp(weapon.cometX, x, back);
        y = lerp(weapon.cometY, y, back);
      } else {
        renderTrail(ctx, weapon, f, o, angle, length, def, rc);
      }
      renderChain(ctx, rc.playerX, rc.playerY, x, y);
      renderBall(ctx, weapon, x, y, weapon.orbRadius);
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

/** Traînée d'une boule rapide : des carrés le long de l'arc qu'elle vient de parcourir. */
function renderTrail(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  f: Float64Array,
  o: number,
  angle: number,
  length: number,
  def: FlailWeaponDef,
  rc: WeaponRenderContext,
): void {
  const power = f[POWER + o] ?? 1;
  if (power < def.strongPower) return;
  const { trailSteps, trailTime, trailAlpha } = FLAIL_LOOK;
  const omega = f[OMEGA + o] ?? 0;
  ctx.fillStyle = weapon.color;
  for (let k = trailSteps; k >= 1; k--) {
    const t = k / trailSteps;
    const a = angle - omega * trailTime * t;
    const size = Math.max(4, Math.round(weapon.orbRadius * 1.5 * (1 - t * 0.7)));
    ctx.globalAlpha = trailAlpha * (1 - t);
    ctx.fillRect(
      Math.round(rc.playerX + Math.cos(a) * length - size / 2),
      Math.round(rc.playerY + Math.sin(a) * length - size / 2),
      size,
      size,
    );
  }
  ctx.globalAlpha = 1;
}

/** Maillons carrés, un clair sur deux, du joueur à la boule. */
function renderChain(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  const { link, linkGap, linkColors, chainStart } = FLAIL_LOOK;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.floor(length / linkGap);
  for (let i = 0; i < n; i++) {
    const at = i * linkGap;
    if (at < chainStart) continue; // pas de maillons sur le perso
    ctx.fillStyle = linkColors[i % 2] ?? '';
    ctx.fillRect(
      Math.round(x1 + ((x2 - x1) * at) / length - link / 2),
      Math.round(y1 + ((y2 - y1) * at) / length - link / 2),
      link,
      link,
    );
  }
}

/** Boules dessinées une fois par couleur d'arme, puis réutilisées */
const BALLS = new Map<string, HTMLCanvasElement>();

function ballImage(color: string): HTMLCanvasElement | null {
  const known = BALLS.get(color);
  if (known) return known;
  if (typeof document === 'undefined') return null; // tests, simulation
  const { rows, palette } = FLAIL_BALL;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = rows.length;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  rows.forEach((row, y) => {
    [...row].forEach((key, x) => {
      const fill = key === 'c' ? color : palette[key];
      if (!fill) return;
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, 1, 1);
    });
  });
  BALLS.set(color, canvas);
  return canvas;
}

function renderBall(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  x: number,
  y: number,
  radius: number,
): void {
  const image = ballImage(weapon.color);
  // Les piques dépassent un peu de la zone qui frappe (le corps rond)
  const size = Math.round(radius * 2 * FLAIL_BALL.overhang);
  if (image) {
    ctx.drawImage(image, Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    return;
  }
  ctx.fillStyle = weapon.color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}
