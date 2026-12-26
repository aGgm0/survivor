// Faux (Faux des âmes) : un large coup vers l'ennemi le plus proche ; chaque ennemi qu'elle tue
// libère une âme qui en poursuit un autre, et parfois aussi ceux que tuent les autres armes près du
// joueur. Récolte : les âmes renforcent la faux jusqu'à la fin de la partie. Mutations : Légion (plus d'âmes, Armée des morts :
// elles gardent le joueur) et Moissonneuse (âmes qui explosent, La Faucheuse : une faux géante).
// Une âme qui tue en libère une autre, `chain` fois de suite au plus : la réaction s'arrête seule.

import { lerp } from '../core/math';
import { SCYTHE_LOOK, SOUL_LOOK } from '../data/feel';
import { MAX_SOULS, type ScytheWeaponDef } from '../data/weapons';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { formatNumber } from '../ui/formatNumber';
import { cooldownStat, FLOAT_EPSILON, scaledCooldown } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

/** Rangement d'une âme dans `Weapon.souls` : un bloc de SOUL_STRIDE valeurs. */
export const SOUL_STRIDE = 10;
const X = 0;
const Y = 1;
/** Position à l'update d'avant (interpolation ; recopiée par `Weapon.syncPrevious`) */
const PREV_X = 2;
const PREV_Y = 3;
const VX = 4;
const VY = 5;
/** Temps de partie de sa libération ; -Infinity : place libre */
const BORN = 6;
/** Coups qu'il lui reste, et quand elle peut porter le prochain */
const STRIKES = 7;
const NEXT_HIT = 8;
/** Rang dans la chaîne : 0, libérée par un mort ; n, par une âme de rang n - 1 */
const CHAIN = 9;

/** Coup de faux pour le dessin : rangé dans l'arme (`scytheSwing`) */
const SWING_X = 0;
const SWING_Y = 1;
const SWING_ANGLE = 2;
const SWING_AT = 3;
export const SWING_STRIDE = 4;

/** Âmes en vol (ou qui gardent le joueur) */
export function soulCount(weapon: Weapon): number {
  const s = weapon.souls;
  let n = 0;
  if (s) for (let o = BORN; o < s.length; o += SOUL_STRIDE) if (s[o] !== -Infinity) n++;
  return n;
}

/**
 * Armée des morts éveillée : l'âme la plus proche de (x, y) se sacrifie. Renvoie sa case dans
 * `weapon.souls` (sa position y reste lisible), -1 s'il n'y en a pas.
 */
export function sacrificeSoul(weapon: Weapon, x: number, y: number): number {
  const s = weapon.souls;
  let best = -1;
  if (!s) return best;
  let bestDist = Infinity;
  for (let o = 0; o < s.length; o += SOUL_STRIDE) {
    if (s[o + BORN] === -Infinity) continue;
    const d = ((s[o + X] ?? 0) - x) ** 2 + ((s[o + Y] ?? 0) - y) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = o;
    }
  }
  if (best >= 0) s[best + BORN] = -Infinity;
  return best;
}

/** Part des dégâts gagnée par la Récolte (0 à `harvest.max`). */
export function harvestBonus(weapon: Weapon, def: ScytheWeaponDef): number {
  const { every, gain, max } = def.soul.harvest;
  return Math.min(max, Math.floor(weapon.soulsHarvested / every) * gain);
}

/**
 * Libère `count` âmes d'un ennemi mort en (x, y) : elles jaillissent en s'éloignant du joueur
 * (`px`, `py`). `counted` : elles font avancer La Faucheuse ; `chain` : leur rang.
 */
function freeSouls(
  weapon: Weapon,
  def: ScytheWeaponDef,
  x: number,
  y: number,
  px: number,
  py: number,
  now: number,
  count: number,
  counted: boolean,
  chain: number,
): void {
  const s = weapon.souls;
  if (!s) return;
  const army = weapon.superMutation?.army;
  const max = Math.min(MAX_SOULS, army?.max ?? def.soul.max);
  const away = Math.atan2(y - py, x - px);
  weapon.soulsHarvested += count;
  if (counted) weapon.soulsFreed += count;
  for (let n = 0; n < count; n++) {
    let slot = -1;
    for (let i = 0; i < max && slot < 0; i++) if (s[i * SOUL_STRIDE + BORN] === -Infinity) slot = i;
    if (slot < 0) return; // toutes prises : comptées, mais elles ne partent pas
    const o = slot * SOUL_STRIDE;
    const angle = away + (n - (count - 1) / 2) * def.soul.spread;
    s[o + X] = s[o + PREV_X] = x;
    s[o + Y] = s[o + PREV_Y] = y;
    s[o + VX] = Math.cos(angle) * weapon.projectileSpeed * def.soul.burst;
    s[o + VY] = Math.sin(angle) * weapon.projectileSpeed * def.soul.burst;
    s[o + BORN] = now;
    s[o + STRIKES] = army?.strikes ?? 1;
    s[o + NEXT_HIT] = now + def.soul.wake;
    s[o + CHAIN] = chain;
  }
}

/**
 * Un ennemi vient de mourir en (x, y), tué par `killer` : si ce n'est pas la faux et qu'il est
 * près du joueur (`px`, `py`), il libère parfois une âme. Renvoie vrai s'il l'a fait.
 */
export function soulFromDeath(
  weapon: Weapon,
  killer: Weapon | null,
  x: number,
  y: number,
  px: number,
  py: number,
  now: number,
): boolean {
  const { def } = weapon;
  if (def.kind !== 'scythe' || killer === weapon) return false;
  const { range, chance } = def.soul.any;
  if (Math.hypot(x - px, y - py) > range || weapon.procRng.next() >= chance) return false;
  freeSouls(weapon, def, x, y, px, py, now, 1, true, 0);
  return true;
}

/** Un coup de faux ; `giant` : La Faucheuse (tout autour, ne libère pas d'âme). */
function reap(
  weapon: Weapon,
  def: ScytheWeaponDef,
  ctx: WeaponUpdateContext,
  angle: number,
  giant: boolean,
): void {
  const reaper = weapon.superMutation?.reaper;
  const range = giant ? weapon.reaperRadius : weapon.range;
  const damage =
    weapon.damage * (1 + harvestBonus(weapon, def)) * (giant ? (reaper?.damageMult ?? 1) : 1);
  const minCos = giant ? -2 : Math.cos(weapon.arc / 2);
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const swing = weapon.scytheSwing;
  if (swing) {
    const o = giant ? SWING_STRIDE : 0;
    swing[o + SWING_X] = ctx.x;
    swing[o + SWING_Y] = ctx.y;
    swing[o + SWING_ANGLE] = angle;
    swing[o + SWING_AT] = ctx.now;
  }
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(
    ctx.x,
    ctx.y,
    range + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active || e.untouchable) continue;
    const dx = e.x - ctx.x;
    const dy = e.y - ctx.y;
    const d = Math.hypot(dx, dy);
    if (d > range + e.type.radius) continue;
    // Collé au joueur (d < son rayon) : toujours touché
    if (d > e.type.radius && (dx * dirX + dy * dirY) / d < minCos - FLOAT_EPSILON) continue;
    const { x, y } = e;
    const big = e.type.elite === true || e.type.boss === true;
    const prop = e.type.prop === true;
    // Compté par les kills, pas par `e.active` : la place d'un mort peut déjà resservir (Diviseur)
    const kills = weapon.kills;
    damageEnemy(weapon, e, damage, ctx.events, d > 0 ? dx / d : dirX, d > 0 ? dy / d : dirY);
    // Une âme par ennemi tué, et par coup sur une élite ou un boss (sinon rien contre eux)
    const killed = weapon.kills > kills;
    if (prop) continue;
    // La Faucheuse éveillée : la faux géante en libère aussi, sans avancer la suivante
    if (giant ? killed && weapon.awakening?.reaperSouls : big || killed) {
      freeSouls(weapon, def, x, y, ctx.x, ctx.y, ctx.now, weapon.count, !giant, 0);
      ctx.events.onSoul?.(weapon);
    }
  }
}

/** La Faucheuse : toutes les `every` âmes libérées, un coup géant tout autour du joueur. */
function updateReaper(weapon: Weapon, def: ScytheWeaponDef, ctx: WeaponUpdateContext): void {
  const reaper = weapon.superMutation?.reaper;
  if (!reaper) {
    weapon.soulsFreed = 0;
    return;
  }
  if (weapon.soulsFreed < reaper.every || ctx.now < weapon.reaperReadyAt) return;
  // Les âmes en trop ne s'empilent pas : une grosse vague ne donne pas dix coups d'affilée
  weapon.soulsFreed = 0;
  weapon.reaperReadyAt = ctx.now + reaper.minGap;
  ctx.events.onReaper?.();
  reap(weapon, def, ctx, Math.atan2(ctx.facingY, ctx.facingX), true);
}

/** Une âme touche : un coup, ou une explosion (Moissonneuse). */
function soulStrike(
  weapon: Weapon,
  def: ScytheWeaponDef,
  ctx: WeaponUpdateContext,
  x: number,
  y: number,
): boolean {
  const blast = weapon.explosionRadius;
  const reach = blast > 0 ? blast : weapon.projectileRadius;
  const damage = weapon.damage * (1 + harvestBonus(weapon, def)) * def.soul.damageRatio;
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    reach + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  // L'âme doit d'abord toucher quelqu'un ; ensuite seulement son explosion prend les voisins
  let touched = false;
  for (let i = 0; i < count && !touched; i++) {
    const e = candidates[i];
    if (!e?.active || e.untouchable) continue;
    touched = Math.hypot(e.x - x, e.y - y) <= weapon.projectileRadius + e.type.radius;
    if (touched && blast === 0) {
      const dx = e.x - ctx.x;
      const dy = e.y - ctx.y;
      const d = Math.hypot(dx, dy) || 1;
      damageEnemy(weapon, e, damage, ctx.events, dx / d, dy / d, 'direct', def.soul.knockbackMult);
      return true;
    }
  }
  if (!touched) return false;
  ctx.events.onSoulBurst?.(x, y, blast);
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d = Math.hypot(dx, dy);
    if (d > blast + e.type.radius) continue;
    damageEnemy(
      weapon,
      e,
      damage,
      ctx.events,
      d > 0 ? dx / d : 1,
      d > 0 ? dy / d : 0,
      'direct',
      def.soul.knockbackMult,
    );
  }
  return true;
}

/** Les âmes volent vers l'ennemi le plus proche d'elles ; Armée des morts : elles gardent le joueur. */
function updateSouls(weapon: Weapon, def: ScytheWeaponDef, ctx: WeaponUpdateContext): void {
  const s = weapon.souls;
  if (!s) return;
  const { soul } = def;
  const army = weapon.superMutation?.army;
  const speed = weapon.projectileSpeed;
  if (army) weapon.angle += army.spin * ctx.dt;
  for (let i = 0; i < MAX_SOULS; i++) {
    const o = i * SOUL_STRIDE;
    const born = s[o + BORN] ?? -Infinity;
    if (born === -Infinity) continue;
    if (!army && ctx.now - born >= soul.life) {
      s[o + BORN] = -Infinity;
      continue;
    }
    const x = s[o + X] ?? 0;
    const y = s[o + Y] ?? 0;
    const awake = ctx.now >= (s[o + NEXT_HIT] ?? 0);
    let toX = 0;
    let toY = 0;
    let target = awake ? ctx.findNearest(x, y, army ? army.leapRange : soul.range) : null;
    // Armée des morts : elle ne s'éloigne pas du joueur
    if (army && target && Math.hypot(target.x - ctx.x, target.y - ctx.y) > army.leash)
      target = null;
    if (target) {
      toX = target.x - x;
      toY = target.y - y;
    } else if (army) {
      // Sa place dans la ronde
      const a = weapon.angle + (i / army.max) * Math.PI * 2;
      toX = ctx.x + Math.cos(a) * army.orbit - x;
      toY = ctx.y + Math.sin(a) * army.orbit - y;
    }
    const d = Math.hypot(toX, toY);
    // Près de sa place, elle ralentit au lieu de tourner autour
    const pace = target ? speed : Math.min(speed, d * soul.settle);
    const steer = Math.min(1, soul.turn * ctx.dt);
    let vx = s[o + VX] ?? 0;
    let vy = s[o + VY] ?? 0;
    if (d > 0) {
      vx += ((toX / d) * pace - vx) * steer;
      vy += ((toY / d) * pace - vy) * steer;
    }
    const nx = x + vx * ctx.dt;
    const ny = y + vy * ctx.dt;
    s[o + PREV_X] = x;
    s[o + PREV_Y] = y;
    s[o + X] = nx;
    s[o + Y] = ny;
    s[o + VX] = vx;
    s[o + VY] = vy;
    const kills = weapon.kills;
    if (!target || !soulStrike(weapon, def, ctx, nx, ny)) continue;
    // Une âme qui tue en libère une autre (une seule, même si son explosion en tue dix)
    const chain = (s[o + CHAIN] ?? 0) + 1;
    if (weapon.kills > kills && chain <= soul.chain)
      freeSouls(weapon, def, nx, ny, ctx.x, ctx.y, ctx.now, 1, true, chain);
    const left = (s[o + STRIKES] ?? 1) - 1;
    s[o + STRIKES] = left;
    s[o + NEXT_HIT] = ctx.now + soul.rest;
    if (left <= 0) s[o + BORN] = -Infinity;
  }
}

export const SCYTHE_BEHAVIOR: WeaponBehavior<ScytheWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.count = def.count;
    weapon.range = def.range;
    weapon.arc = (def.arcDeg * Math.PI) / 180;
    weapon.projectileSpeed = def.soul.speed;
    weapon.projectileRadius = def.soul.radius;
    weapon.souls = new Float64Array(MAX_SOULS * SOUL_STRIDE);
    clearSouls(weapon);
    weapon.scytheSwing = new Float64Array(SWING_STRIDE * 2).fill(-Infinity);
  },

  levelBase(def, t) {
    t.count = def.count;
    t.arcDeg = def.arcDeg;
    t.range = def.range;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    const size = mods.sizeMult ?? 1;
    // Duplicateur : une âme de plus tous les 2 niveaux (arrondi au-dessus)
    weapon.count =
      (m?.count ?? t.count) + Math.ceil((mods.extraCount ?? 0) * def.soul.extraCountMult);
    weapon.range = t.range * (m?.rangeMult ?? 1) * size;
    weapon.arc = (t.arcDeg * Math.PI) / 180;
    weapon.projectileSpeed = def.soul.speed * (mods.projectileSpeedMult ?? 1);
    weapon.projectileRadius = def.soul.radius * size;
    weapon.explosionRadius = (m?.soulBlast ?? 0) * size;
    weapon.reaperRadius = (weapon.superMutation?.reaper?.radius ?? 0) * size;
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  update(weapon, def, ctx) {
    updateSouls(weapon, def, ctx);
    updateReaper(weapon, def, ctx);
    weapon.cooldownTimer -= ctx.dt;
    if (weapon.cooldownTimer > 0) return;
    const target = ctx.findNearest(ctx.x, ctx.y, weapon.range + def.soul.radius);
    if (!target) return; // personne à portée : elle attend, prête
    weapon.cooldownTimer = weapon.cooldown;
    ctx.events.onFire?.(weapon);
    reap(weapon, def, ctx, Math.atan2(target.y - ctx.y, target.x - ctx.x), false);
  },

  /** Faux géante : sous la horde, elle couvre une grande partie de l'écran */
  renderGround(ctx, weapon, _def, rc) {
    if (weapon.reaperRadius > 0)
      renderSwing(ctx, weapon, SWING_STRIDE, weapon.reaperRadius, Math.PI * 2, rc);
  },

  renderAbove(ctx, weapon, def, rc) {
    renderSwing(ctx, weapon, 0, weapon.range, weapon.arc, rc);
    const s = weapon.souls;
    if (!s) return;
    const army = weapon.superMutation?.army !== undefined;
    for (let o = 0; o < s.length; o += SOUL_STRIDE) {
      const born = s[o + BORN] ?? -Infinity;
      if (born === -Infinity) continue;
      const x = lerp(s[o + PREV_X] ?? 0, s[o + X] ?? 0, rc.alpha);
      const y = lerp(s[o + PREV_Y] ?? 0, s[o + Y] ?? 0, rc.alpha);
      if (!rc.isOnScreen(x, y, SOUL_LOOK.margin)) continue;
      const left = army ? Infinity : def.soul.life - (rc.time - born);
      ctx.globalAlpha = Math.max(0, Math.min(1, left / SOUL_LOOK.fadeOut));
      renderSoul(ctx, x, y, s[o + VX] ?? 0, s[o + VY] ?? 0, weapon.color);
    }
    ctx.globalAlpha = 1;
  },

  cardStats(weapon) {
    const stats: [string, string][] = [
      ['âmes par mort', formatNumber(weapon.count)],
      ['portée', `${formatNumber(weapon.range)} px`],
    ];
    const bonus = weapon.def.kind === 'scythe' ? harvestBonus(weapon, weapon.def) : 0;
    if (bonus > 0) stats.push(['récolte', `+${formatNumber(bonus * 100)} %`]);
    if (weapon.explosionRadius > 0)
      stats.push(['explosion', `${formatNumber(weapon.explosionRadius)} px`]);
    if (weapon.reaperRadius > 0)
      stats.push(['faux géante', `${formatNumber(weapon.reaperRadius)} px`]);
    stats.push(cooldownStat(weapon.cooldown));
    return stats;
  },
};

/** Libère toutes les places (création, téléportation du duel). */
export function clearSouls(weapon: Weapon): void {
  const s = weapon.souls;
  if (s) for (let o = BORN; o < s.length; o += SOUL_STRIDE) s[o] = -Infinity;
}

/**
 * Croissant de la lame, en pixels : il balaie l'arc qui frappe, épais au milieu, puis s'efface en
 * commençant par la queue. Bord extérieur = la portée exacte.
 */
function renderSwing(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  o: number,
  range: number,
  arc: number,
  rc: WeaponRenderContext,
): void {
  const swing = weapon.scytheSwing;
  if (!swing) return;
  const age = rc.time - (swing[o + SWING_AT] ?? -Infinity);
  const { sweep, fade, thickness, colors } = SCYTHE_LOOK;
  if (!(age >= 0) || age >= sweep + fade) return;
  const px = range > SCYTHE_LOOK.bigFrom ? SCYTHE_LOOK.bigPixel : SCYTHE_LOOK.pixel;
  const x = swing[o + SWING_X] ?? 0;
  const y = swing[o + SWING_Y] ?? 0;
  const from = (swing[o + SWING_ANGLE] ?? 0) - arc / 2;
  const head = Math.min(1, age / sweep);
  const tail = Math.max(0, (age - sweep) / fade);
  // Pas plus serrés que les pixels : sinon la grille laisse des trous
  const steps = Math.ceil((arc * range) / (px * 0.7));
  for (let k = Math.floor(tail * steps); k < head * steps; k++) {
    const u = k / steps;
    const angle = from + u * arc;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // Épais au milieu du coup, pointu aux deux bouts ; s'amincit en s'effaçant
    const depth = Math.sin(Math.PI * u) * thickness * range * (1 - tail * 0.6);
    const cells = Math.max(1, Math.round(depth / px));
    for (let c = 0; c < cells; c++) {
      const r = range - (c + 0.5) * px;
      ctx.fillStyle =
        colors[Math.min(colors.length - 1, Math.floor((c / cells) * colors.length))] ?? '';
      ctx.fillRect(
        Math.round((x + cos * r) / px) * px - px / 2,
        Math.round((y + sin * r) / px) * px - px / 2,
        px + 1,
        px + 1,
      );
    }
  }
}

/** Petit fantôme en pixels, avec une traînée derrière lui. */
function renderSoul(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
): void {
  const { art, pixel, trail, trailTime, outline, body, trailSize } = SOUL_LOOK;
  ctx.fillStyle = color;
  for (let i = trail; i >= 1; i--) {
    const t = (i / trail) * trailTime;
    const size = Math.round(trailSize * (1 - i / (trail + 1)));
    ctx.fillRect(Math.round(x - vx * t - size / 2), Math.round(y - vy * t - size / 2), size, size);
  }
  const rows = art.length;
  const cols = art[0]?.length ?? 0;
  const left = Math.round(x - (cols * pixel) / 2);
  const top = Math.round(y - (rows * pixel) / 2);
  for (let r = 0; r < rows; r++) {
    const row = art[r] ?? '';
    for (let c = 0; c < cols; c++) {
      const cell = row[c];
      if (cell === '.' || cell === undefined) continue;
      ctx.fillStyle = cell === '#' ? outline : cell === 'o' ? color : body;
      ctx.fillRect(left + c * pixel, top + r * pixel, pixel, pixel);
    }
  }
}
