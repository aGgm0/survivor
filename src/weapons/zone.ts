// Zone au sol (Chausse-trapes) : des pointes posées sous le joueur, qui blessent ce qui marche
// dessus. Mutations : Mines (explosent au premier contact) et Champ de ronces (plus grandes,
// plus longues, ralentissent). Les zones vivent dans un tableau fixe de l'arme.

import { clipFrameIndex, type EffectSheet } from '../core/EffectSheet';
import type { SpriteTint } from '../core/SpriteAtlas';
import { BRAMBLE_FX, CALTROPS_SPRITE, MINE_FIRE_FX, ZONE_FX } from '../data/sprites';
import { IMPLODE_LOOK, OGIVE_LOOK, THORN_LOOK } from '../data/feel';
import type { AwakeningDef, ZoneWeaponDef } from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { applySlow } from '../systems/status';
import { formatNumber } from '../ui/formatNumber';
import { cooldownStat, scaledCooldown, weaponTint } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

/** px : largeur des étincelles d'acier sur un ennemi touché */
const CLANG_SIZE = 26;
/** Zones posées au plus pour une arme (au-delà, la plus ancienne est remplacée) */
// 24 → 48 (2026-11-27) : avec le Duplicateur, 5 mines toutes les 2 s qui durent 12 s, plus leurs
// flammes, ne tenaient pas dans 24 places : les nouvelles mines effaçaient les flammes.
const MAX_ZONES = 48;
/** px : distance au joueur des zones en plus d'une même pose (× leur rayon) */
const EXTRA_ZONE_DISTANCE = 1.6;
/** Écart entre deux tuiles de pointes (× leur taille) : un peu serrées, elles se chevauchent */
const TILE_SPACING = 0.8;
/** Les tuiles dont le centre est à moins de (rayon − ce facteur × taille) sont dessinées */
const TILE_INSET = 0.3;

// Rangement d'une zone dans `Weapon.zones`.
const ACTIVE = 0; // 0 : libre, POSED : posée, BURNING : flammes laissées par une mine
const X = 1;
const Y = 2;
const BORN = 3;
const EXPIRES = 4;
const SPIKED = 5; // 1 : grand pic final déjà frappé ; Ogive éveillée : début de l'aspiration (0 : non)
const KIND = 6; // 0 : zone ou mine normale, OGIVE : l'Ogive (et ses flammes)
const STRIDE = 7;
const OGIVE = 1;
const GROWN = 2; // Forêt vivante : ronce qui a repoussé sur un ennemi tué
/** s : un ennemi reste « dans une ronce » ce temps après l'avoir touchée (mort comprise) */
const FOREST_MARK = 0.1;
const POSED = 1;
const BURNING = 2;
const THORNS = 3; // Forêt vivante éveillée : épines en vol (dessin seulement)

/**
 * Pose une zone en (x, y). Si tout est pris, remplace la zone posée qui finit le plus tôt, et
 * seulement s'il n'y en a aucune, des flammes : sinon une nouvelle mine effaçait des flammes
 * encore en train de brûler (bug « les flammes disparaissent d'un coup »).
 */
function place(weapon: Weapon, x: number, y: number, now: number): number {
  const z = weapon.zones;
  if (!z) return -1;
  let slot = -1;
  let soonest = Infinity;
  let soonestFire = -1;
  let soonestFireEnd = Infinity;
  for (let i = 0; i < MAX_ZONES; i++) {
    const o = i * STRIDE;
    const state = z[o + ACTIVE];
    if (state === 0) {
      slot = i;
      break;
    }
    const end = z[o + EXPIRES] ?? 0;
    if (state === BURNING) {
      if (end < soonestFireEnd) {
        soonestFireEnd = end;
        soonestFire = i;
      }
    } else if (end < soonest) {
      soonest = end;
      slot = i;
    }
  }
  if (slot < 0) slot = Math.max(0, soonestFire);
  const o = slot * STRIDE;
  z[o + ACTIVE] = POSED;
  z[o + X] = x;
  z[o + Y] = y;
  z[o + BORN] = now;
  z[o + EXPIRES] = now + weapon.duration;
  z[o + SPIKED] = 0;
  z[o + KIND] = 0;
  return slot;
}

/**
 * Forêt vivante : un ennemi tué dans une ronce posée fait repousser une ronce à sa place. Faux
 * si elle ne pousse pas : déjà `maxGrown` ronces repoussées, ou une ronce trop près.
 */
export function growBramble(weapon: Weapon, x: number, y: number, now: number): boolean {
  const forest = weapon.superMutation?.forest;
  const z = weapon.zones;
  if (!forest || !z) return false;
  let grown = 0;
  const gapSq = forest.minGap * forest.minGap;
  for (let i = 0; i < MAX_ZONES; i++) {
    const o = i * STRIDE;
    if (z[o + ACTIVE] !== POSED || now >= (z[o + EXPIRES] ?? 0)) continue;
    if (z[o + KIND] === GROWN) grown++;
    if (((z[o + X] ?? 0) - x) ** 2 + ((z[o + Y] ?? 0) - y) ** 2 < gapSq) return false;
  }
  if (grown >= forest.maxGrown) return false;
  const slot = place(weapon, x, y, now);
  if (slot < 0) return false;
  z[slot * STRIDE + KIND] = GROWN;
  z[slot * STRIDE + EXPIRES] = now + forest.growDuration;
  return true;
}

/** Forêt vivante : enracine (× résistance au ralentissement : ni élites ni boss), puis répit. */
function root(
  e: Enemy,
  forest: NonNullable<NonNullable<Weapon['superMutation']>['forest']>,
  now: number,
): void {
  if (now < e.nextRootAt || e.type.prop) return;
  const duration = forest.rootDuration * (1 - (e.type.slowResist ?? 0)) * (1 - e.slowResist);
  if (duration <= 0) return;
  e.rootUntil = now + duration;
  e.nextRootAt = now + duration + forest.rootCooldown;
}

/** Une Ogive est-elle déjà posée (pas encore explosée) ? */
function hasOgive(z: Float64Array): boolean {
  for (let i = 0; i < MAX_ZONES; i++) {
    const o = i * STRIDE;
    if (z[o + ACTIVE] === POSED && z[o + KIND] === OGIVE) return true;
  }
  return false;
}

/** Grand pic final (sans mutation) : un coup fort, une fois, à chaque ennemi dans la zone. */
function finalSpike(
  weapon: Weapon,
  spike: NonNullable<ZoneWeaponDef['finalSpike']>,
  o: number,
  ctx: WeaponUpdateContext,
): void {
  const z = weapon.zones;
  if (!z) return;
  z[o + SPIKED] = 1;
  const x = z[o + X] ?? 0;
  const y = z[o + Y] ?? 0;
  const radius = weapon.radius;
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const touch = radius + e.type.radius;
    if (dx * dx + dy * dy > touch * touch) continue;
    const d = Math.hypot(dx, dy) || 1;
    damageEnemy(weapon, e, weapon.damage * spike.damageMult, ctx.events, dx / d, dy / d);
  }
}

/**
 * Mine : explose sur place (tous les ennemis à portée), puis laisse des flammes au sol : la même
 * place du tableau devient une zone qui brûle (`BURNING`) jusqu'à la fin de `fire.duration`.
 */
function explode(weapon: Weapon, o: number, ctx: WeaponUpdateContext): void {
  const z = weapon.zones;
  const mine = weapon.mutation?.mine;
  if (!z || !mine) return;
  const x = z[o + X] ?? 0;
  const y = z[o + Y] ?? 0;
  const ogive = z[o + KIND] === OGIVE ? weapon.superMutation?.ogive : undefined;
  // explosionRadius = Taille du joueur
  const radius = (ogive?.radius ?? mine.radius) * weapon.explosionRadius;
  const damage = weapon.damage * (ogive?.damageMult ?? mine.damageMult);
  const knockback = ogive?.knockbackMult ?? 1;
  z[o + ACTIVE] = BURNING;
  z[o + BORN] = ctx.now;
  z[o + EXPIRES] = ctx.now + (ogive?.fire.duration ?? mine.fire.duration);
  // Boule de feu du pack Inferno, large comme la zone qui frappe (Ogive : en plus grand, avec
  // son anneau de choc, son tremblement et sa détonation).
  if (ogive) ctx.events.onOgive?.(x, y, radius);
  else ctx.events.onEffect?.('blast', x, y, radius * 2);
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(x, y, radius + MAX_ENEMY_RADIUS, candidates);
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const touch = radius + e.type.radius;
    if (dx * dx + dy * dy > touch * touch) continue;
    const d = Math.hypot(dx, dy) || 1;
    damageEnemy(weapon, e, damage, ctx.events, dx / d, dy / d, 'direct', knockback);
  }
}

/** Rayon des flammes d'une zone qui brûle : tapis de l'Ogive, ou flammes d'une mine (× Taille). */
function fireRadius(weapon: Weapon, o: number, mineFireRadius: number): number {
  const ogive = weapon.zones?.[o + KIND] === OGIVE ? weapon.superMutation?.ogive : undefined;
  return (ogive?.fire.radius ?? mineFireRadius) * weapon.explosionRadius;
}

/**
 * Flammes d'une mine : brûlent ce qui est dedans toutes les `fire.tick` s. Même horloge par
 * ennemi que les pointes : des flammes posées l'une sur l'autre ne brûlent pas plus vite.
 */
function updateFire(weapon: Weapon, o: number, ctx: WeaponUpdateContext): void {
  const z = weapon.zones;
  const fire = weapon.mutation?.mine?.fire;
  if (!z || !fire) return;
  if (ctx.now >= (z[o + EXPIRES] ?? 0)) {
    z[o + ACTIVE] = 0;
    return;
  }
  const x = z[o + X] ?? 0;
  const y = z[o + Y] ?? 0;
  const radius = fireRadius(weapon, o, fire.radius);
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active || ctx.now < e.nextZoneHitAt) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const touch = radius + e.type.radius;
    if (dx * dx + dy * dy > touch * touch) continue;
    e.nextZoneHitAt = ctx.now + fire.tick;
    const d = Math.hypot(dx, dy) || 1;
    damageEnemy(weapon, e, weapon.damage * fire.damageMult, ctx.events, dx / d, dy / d);
  }
}

/** Ogive éveillée : elle aspire, et explosera au bout de `duration` s. */
function startImplode(z: Float64Array, o: number, duration: number, ctx: WeaponUpdateContext) {
  z[o + SPIKED] = ctx.now;
  z[o + EXPIRES] = ctx.now + duration;
  ctx.events.onOgivePull?.();
}

/** Ogive éveillée : entraîne vers le centre tout ce que l'explosion touchera (les boss résistent). */
function pullIn(
  weapon: Weapon,
  o: number,
  radius: number,
  implode: NonNullable<AwakeningDef['implode']>,
  ctx: WeaponUpdateContext,
): void {
  const x = weapon.zones?.[o + X] ?? 0;
  const y = weapon.zones?.[o + Y] ?? 0;
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(x, y, radius + MAX_ENEMY_RADIUS, candidates);
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active || e.untouchable || e.type.prop || e.type.knockbackImmune) continue;
    const dx = x - e.x;
    const dy = y - e.y;
    const d = Math.hypot(dx, dy);
    if (d > radius + e.type.radius || d < e.type.radius) continue;
    // Vitesse imposée plutôt qu'un recul : sinon la horde, qui freine, n'arriverait pas au centre
    const speed = implode.speed * (e.type.elite ? implode.eliteMult : 1);
    e.vx = (dx / d) * speed;
    e.vy = (dy / d) * speed;
  }
}

/** Rayon d'une ronce : plus petite si elle a repoussé sur un mort. */
function brambleRadius(weapon: Weapon, o: number): number {
  const forest = weapon.superMutation?.forest;
  const grown = weapon.zones?.[o + KIND] === GROWN;
  return weapon.radius * (grown && forest ? forest.growScale : 1);
}

/** Forêt vivante éveillée : la ronce éclate, chaque ennemi à portée des épines est touché une fois. */
function burstThorns(
  weapon: Weapon,
  o: number,
  thorns: NonNullable<AwakeningDef['thorns']>,
  ctx: WeaponUpdateContext,
): void {
  const z = weapon.zones;
  if (!z) return;
  z[o + ACTIVE] = THORNS;
  z[o + BORN] = ctx.now;
  z[o + EXPIRES] = ctx.now + thorns.flight;
  const x = z[o + X] ?? 0;
  const y = z[o + Y] ?? 0;
  ctx.events.onThorns?.(x, y);
  const radius = brambleRadius(weapon, o) + thorns.reach * weapon.explosionRadius;
  const { candidates } = ctx;
  const count = ctx.collisions.queryNeighbors(x, y, radius + MAX_ENEMY_RADIUS, candidates);
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active || e.untouchable) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius + e.type.radius) continue;
    const nx = d > 0 ? dx / d : 1;
    const ny = d > 0 ? dy / d : 0;
    const damage = weapon.damage * thorns.damageMult;
    damageEnemy(weapon, e, damage, ctx.events, nx, ny, 'direct', thorns.knockbackMult);
  }
}

/** Une zone : blesse (ou fait exploser la mine sur) les ennemis qui la touchent. */
function updateZone(weapon: Weapon, def: ZoneWeaponDef, i: number, ctx: WeaponUpdateContext) {
  const z = weapon.zones;
  if (!z) return;
  const o = i * STRIDE;
  const expires = z[o + EXPIRES] ?? 0;
  const ogive = z[o + KIND] === OGIVE ? weapon.superMutation?.ogive : undefined;
  const implode = ogive ? weapon.awakening?.implode : undefined;
  if (implode && (z[o + SPIKED] ?? 0) > 0) {
    if (ctx.now >= expires) explode(weapon, o, ctx);
    else pullIn(weapon, o, (ogive?.radius ?? 0) * weapon.explosionRadius, implode, ctx);
    return;
  }
  if (ctx.now >= expires) {
    // L'Ogive n'est jamais perdue : personne ne l'a touchée, elle saute toute seule.
    if (implode) startImplode(z, o, implode.duration, ctx);
    else if (ogive) explode(weapon, o, ctx);
    else if (weapon.awakening?.thorns) burstThorns(weapon, o, weapon.awakening.thorns, ctx);
    else z[o + ACTIVE] = 0;
    return;
  }
  const spike = weapon.mutation ? undefined : def.finalSpike;
  if (spike && z[o + SPIKED] === 0 && ctx.now >= expires - spike.before) {
    finalSpike(weapon, spike, o, ctx);
  }
  const x = z[o + X] ?? 0;
  const y = z[o + Y] ?? 0;
  // L'Ogive, dessinée plus grosse, se déclenche aussi sur une zone plus grande ; une ronce qui
  // a repoussé est plus petite.
  const forest = weapon.superMutation?.forest;
  const grown = z[o + KIND] === GROWN;
  const radius = weapon.radius * (ogive?.scale ?? 1) * (grown && forest ? forest.growScale : 1);
  const mine = weapon.mutation?.mine;
  // Pas encore armée : aucun ennemi ne peut la déclencher.
  if (mine && ctx.now < (z[o + BORN] ?? 0) + (ogive?.armTime ?? mine.armTime)) return;
  const slow = weapon.mutation?.slow;
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let k = 0; k < count; k++) {
    const e = candidates[k];
    if (!e?.active) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const touch = radius + e.type.radius;
    if (dx * dx + dy * dy > touch * touch) continue;
    if (mine) {
      // Le mobilier ne déclenche pas une mine (l'explosion le casse quand même).
      if (e.type.prop || e.untouchable) continue;
      if (implode) startImplode(z, o, implode.duration, ctx);
      else explode(weapon, o, ctx);
      return;
    }
    if (forest) {
      // Dans une ronce posée : s'il meurt d'ici un instant, une ronce repousse (GameScene).
      if (!grown) {
        e.forestBy = weapon;
        e.forestUntil = ctx.now + FOREST_MARK;
      }
      root(e, forest, ctx.now);
    }
    // Horloge par ennemi, propre aux zones : plusieurs zones posées l'une sur l'autre ne
    // blessent pas plus vite qu'une seule.
    if (ctx.now < e.nextZoneHitAt) continue;
    e.nextZoneHitAt = ctx.now + def.tick;
    const d = Math.hypot(dx, dy) || 1;
    damageEnemy(weapon, e, weapon.damage, ctx.events, dx / d, dy / d);
    if (slow) {
      if (e.active) applySlow(e, slow.amount, slow.duration, ctx.now);
    } else {
      // Pointes de fer : étincelles d'acier aux pieds de l'ennemi.
      ctx.events.onEffect?.('clang', e.x, e.y + e.type.radius / 2, CLANG_SIZE);
    }
  }
}

/** px de pointillé de l'anneau qui montre le bord d'une zone (défini une fois : rien d'alloué) */
const DASH: number[] = [4, 4];
const RING_COLOR = '#1a1a1a';
const RING_ALPHA = 0.45;
/** Mine : lumière rouge (clignote), mèche (étincelles), anneau de danger qui pulse */
const MINE_LOOK = {
  light: '#ff3b30',
  lightSize: 4,
  blinkHz: 3,
  sparks: ['#ffd36b', '#ff9f43'],
  ringColor: '#ff9f43',
  ringAlpha: [0.25, 0.6],
  ringPulseHz: 1.5,
  /** Hz du clignotement pendant l'armement (bien plus vite qu'une fois armée) */
  armingBlinkHz: 10,
} as const;

/** Anneau en pointillés (le bord d'une zone ou le rayon d'une explosion). */
function dashedRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
): void {
  ctx.save();
  ctx.setLineDash(DASH);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/**
 * Champ de ronces (voir BRAMBLE_FX) : rangées de buissons tous de la même taille, assez nombreux
 * pour couvrir le cercle à la hauteur de chaque rangée. Faux si l'effet n'est pas chargé.
 */
function renderBrambles(
  ctx: CanvasRenderingContext2D,
  rc: WeaponRenderContext,
  x: number,
  y: number,
  r: number,
  age: number,
  left: number,
  zoneIndex: number,
): boolean {
  const fx = BRAMBLE_FX;
  const sheet = rc.effects?.[fx.effect];
  if (!sheet) return false;
  const bush = r * fx.bushWidth;
  const sx = bush / boundsWidth(sheet);
  const step = bush * fx.spacing;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * fx.alpha;
  for (let k = 0; k < fx.rows.length; k++) {
    const rowY = fx.rows[k] ?? 0;
    const delay = k * fx.stagger;
    if (age < delay) continue;
    const index = zoneFrame(sheet, fx.hold, age - delay, left);
    // Largeur du cercle à cette hauteur, moins un demi-buisson de chaque côté : centres des
    // buissons répartis dessus, au pas `step` au plus.
    const half = Math.sqrt(Math.max(0, 1 - rowY * rowY)) * r - bush / 2;
    const count = half <= 0 ? 1 : Math.ceil((half * 2) / step) + 1;
    const gap = count > 1 ? (half * 2) / (count - 1) : 0;
    for (let c = 0; c < count; c++) {
      const bx = count > 1 ? -half + c * gap : 0;
      const flip = (k + c + zoneIndex) % 2 === 1 ? -1 : 1;
      sheet.drawAtPivot(ctx, index, x + bx, y + rowY * r, sx * flip, sx * fx.squash);
    }
  }
  ctx.globalAlpha = alpha;
  return true;
}

/**
 * Flammes laissées par une mine (et par le Kamikaze élite, GroundFireSystem) : rangées de
 * `ground-flames` (en boucle, décalées d'une flamme à l'autre) qui remplissent le disque, puis
 * s'éteignent en fondu. Secours sans l'effet : disque
 * orangé transparent.
 */
export function renderFire(
  ctx: CanvasRenderingContext2D,
  rc: Pick<WeaponRenderContext, 'effects'>,
  x: number,
  y: number,
  r: number,
  age: number,
  left: number,
  zoneIndex: number,
): void {
  const fx = MINE_FIRE_FX;
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * fx.alpha * Math.min(1, Math.max(0, left / fx.fadeOut));
  const sheet = rc.effects?.[fx.effect];
  if (!sheet) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 120, 40, 0.3)';
    ctx.fill();
    ctx.globalAlpha = alpha;
    return;
  }
  const flame = r * fx.width;
  const sx = flame / boundsWidth(sheet);
  const step = flame * fx.spacing;
  for (let k = 0; k < fx.rows.length; k++) {
    const rowY = fx.rows[k] ?? 0;
    const half = Math.sqrt(Math.max(0, 1 - rowY * rowY)) * r - flame / 2;
    const count = half <= 0 ? 1 : Math.ceil((half * 2) / step) + 1;
    const gap = count > 1 ? (half * 2) / (count - 1) : 0;
    for (let c = 0; c < count; c++) {
      const bx = count > 1 ? -half + c * gap : 0;
      // Chaque flamme part d'une image différente, sinon elles dansent toutes ensemble.
      const index = clipFrameIndex(sheet.clip, age * 1000 + (k * 5 + c * 3 + zoneIndex) * 97);
      const flip = (k + c) % 2 === 1 ? -1 : 1;
      sheet.drawAtPivot(ctx, index, x + bx, y + rowY * r, sx * flip, sx * fx.squash);
    }
  }
  ctx.globalAlpha = alpha;
}

/** Largeur visible (px d'art) d'un effet, toutes images confondues. */
function boundsWidth(sheet: EffectSheet): number {
  const [x0, , x1] = sheet.clip.bounds;
  return x1 - x0 || 1;
}

/** Dessine l'image `index` d'un effet avec le centre de sa zone visible posé en (x, y). */
function drawCentered(
  ctx: CanvasRenderingContext2D,
  sheet: EffectSheet,
  index: number,
  x: number,
  y: number,
  scale: number,
): void {
  const { pivotX, pivotY, bounds } = sheet.clip;
  const cx = (bounds[0] + bounds[2]) / 2;
  const cy = (bounds[1] + bounds[3]) / 2;
  sheet.draw(ctx, index, x + (pivotX - cx) * scale, y + (pivotY - cy) * scale, scale);
}

/**
 * Image d'un effet qui vit avec sa zone : son début à la pose, puis l'image `hold` tant que la
 * zone dure, puis sa fin pendant les derniers instants (`left` s avant la disparition).
 */
function zoneFrame(sheet: EffectSheet, hold: number, age: number, left: number): number {
  const frames = sheet.clip.frames;
  let introMs = 0;
  for (let k = 0; k < hold; k++) introMs += frames[k]?.durationMs ?? 0;
  const ageMs = age * 1000;
  if (ageMs < introMs) return clipFrameIndex(sheet.clip, ageMs);
  let outroMs = 0;
  for (let k = hold + 1; k < frames.length; k++) outroMs += frames[k]?.durationMs ?? 0;
  const leftMs = left * 1000;
  if (leftMs >= outroMs) return hold;
  // Fin : on avance dans les images après `hold`, au rythme de leur durée.
  let t = outroMs - leftMs;
  for (let k = hold + 1; k < frames.length; k++) {
    t -= frames[k]?.durationMs ?? 0;
    if (t < 0) return k;
  }
  return frames.length - 1;
}

/**
 * Mine : anneau de danger qui pulse, bombe du pack, lumière rouge qui clignote, mèche.
 * `armed` : 0 à la pose → 1 une fois armée ; l'anneau grandit pendant l'armement et la lumière
 * clignote vite, pour qu'on voie qu'elle n'est pas encore dangereuse.
 */
function renderMine(
  ctx: CanvasRenderingContext2D,
  rc: WeaponRenderContext,
  x: number,
  y: number,
  dangerRadius: number,
  i: number,
  color: string,
  armed: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(rc.time * Math.PI * 2 * MINE_LOOK.ringPulseHz);
  const [low, high] = MINE_LOOK.ringAlpha;
  const ringAlpha = armed < 1 ? low : low + (high - low) * pulse;
  dashedRing(ctx, x, y, dangerRadius * armed, MINE_LOOK.ringColor, ringAlpha);
  const bomb = rc.sprites?.animation(CALTROPS_SPRITE.bomb)[0];
  const scale = CALTROPS_SPRITE.scale;
  if (bomb && rc.sprites) {
    rc.sprites.draw(ctx, bomb, x, y + (bomb.h * scale) / 2, scale, false);
  } else {
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const top = y - ((bomb?.h ?? 10) * scale) / 2;
  // Lumière rouge : allumée la moitié du temps, décalée d'une mine à l'autre.
  const blinkHz = armed < 1 ? MINE_LOOK.armingBlinkHz : MINE_LOOK.blinkHz;
  if (Math.sin((rc.time + i * 0.37) * Math.PI * 2 * blinkHz) > 0) {
    const s = MINE_LOOK.lightSize;
    ctx.fillStyle = MINE_LOOK.light;
    ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
  }
  // Mèche : 3 étincelles de 2 px qui sautent au-dessus de la bombe (formule fixe, pas d'aléa).
  for (let k = 0; k < 3; k++) {
    const phase = rc.time * 9 + k * 2.1 + i;
    const sx = x + 6 + Math.sin(phase * 1.7) * 3;
    const sy = top - 2 - Math.abs(Math.sin(phase)) * 5;
    ctx.fillStyle = MINE_LOOK.sparks[k % 2] ?? MINE_LOOK.light;
    ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
  }
}

/**
 * Tapis de flammes de l'Ogive : des patchs de flammes de mine (un au centre, puis des couronnes),
 * plutôt qu'un seul grand dessin : les flammes gardent la taille de celles des Mines.
 */
export function renderCarpet(
  ctx: CanvasRenderingContext2D,
  rc: WeaponRenderContext,
  x: number,
  y: number,
  r: number,
  age: number,
  left: number,
  zoneIndex: number,
): void {
  const look = OGIVE_LOOK;
  renderFire(ctx, rc, x, y, r * look.centerPatch, age, left, zoneIndex);
  let n = 1;
  for (const ring of look.rings) {
    for (let k = 0; k < ring.count; k++) {
      // Décalé d'une couronne à l'autre : les patchs ne s'alignent pas en rayons.
      const a = ((k + (n % 2) * 0.5) / ring.count) * Math.PI * 2;
      const px = x + Math.cos(a) * r * ring.distance;
      const py = y + Math.sin(a) * r * ring.distance;
      renderFire(ctx, rc, px, py, r * ring.patch, age, left, zoneIndex + n * 7 + k);
    }
    n++;
  }
}

/**
 * Ogive : anneau de danger rouge à sa vraie portée (il grandit pendant l'armement), bombe du
 * pack en grand, lumière qui clignote de plus en plus vite jusqu'à l'explosion automatique.
 */
function renderOgive(
  ctx: CanvasRenderingContext2D,
  rc: WeaponRenderContext,
  x: number,
  y: number,
  ogive: NonNullable<NonNullable<Weapon['superMutation']>['ogive']>,
  size: number,
  age: number,
  left: number,
  color: string,
): void {
  const look = OGIVE_LOOK;
  const armed = Math.min(1, age / ogive.armTime);
  dashedRing(ctx, x, y, ogive.radius * size * armed, look.ringColor, look.ringAlpha);
  const bomb = rc.sprites?.animation(CALTROPS_SPRITE.bomb)[0];
  const scale = CALTROPS_SPRITE.scale * ogive.scale;
  if (bomb && rc.sprites) {
    rc.sprites.draw(ctx, bomb, x, y + (bomb.h * scale) / 2, scale, false);
  } else {
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  // Clignote de plus en plus vite à mesure que l'explosion automatique approche.
  const progress = 1 - Math.max(0, left) / ogive.autoDetonate;
  const [slow, fast] = look.blinkHz;
  const hz = slow + (fast - slow) * progress * progress;
  if (Math.sin(age * Math.PI * 2 * hz) > 0) {
    const s = MINE_LOOK.lightSize * ogive.scale;
    ctx.fillStyle = MINE_LOOK.light;
    ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
  }
}

/** Épines d'une ronce qui vient d'éclater : elles filent de son bord jusqu'à leur portée. */
function renderThorns(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  from: number,
  reach: number,
  t: number,
): void {
  const { count, length, width, dark, light } = THORN_LOOK;
  const eased = 1 - (1 - t) ** 2;
  ctx.globalAlpha = Math.min(1, (1 - t) * 3);
  for (let k = 0; k < count; k++) {
    // Une épine sur deux part de plus près : la couronne est moins régulière
    const r = from * (k % 2 ? 0.6 : 0.9) + (reach + from * 0.1) * eased;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((k / count) * Math.PI * 2 + from);
    ctx.fillStyle = dark;
    ctx.fillRect(r - length, -width / 2, length, width);
    ctx.fillStyle = light;
    ctx.fillRect(r - length + 3, -width / 4, length + 3, width / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** Ogive éveillée : des carrés filent en spirale du bord de l'explosion vers la bombe. */
function renderImplode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
): void {
  const { arms, dots, size, twist, colors } = IMPLODE_LOOK;
  for (let a = 0; a < arms; a++) {
    for (let k = 0; k < dots; k++) {
      // Chaque carré refait le trajet : il part du bord, accélère et disparaît au centre
      const t = (progress * 2 + k / dots) % 1;
      const r = radius * (1 - t * t);
      const angle = (a / arms) * Math.PI * 2 + t * twist;
      const s = Math.max(4, Math.round(size * (1 - t * 0.6)));
      ctx.fillStyle = colors[(a + k) % colors.length] ?? '';
      ctx.fillRect(
        Math.round(x + Math.cos(angle) * r - s / 2),
        Math.round(y + Math.sin(angle) * r - s / 2),
        s,
        s,
      );
    }
  }
}

/** Secours sans les effets du pack : tuiles de pointes de l'atlas en grille dans la zone. */
function renderTiles(
  ctx: CanvasRenderingContext2D,
  rc: WeaponRenderContext,
  x: number,
  y: number,
  r: number,
  age: number,
  left: number,
  tint: SpriteTint | undefined,
): void {
  const sprites = rc.sprites;
  const spikes = sprites?.animation(CALTROPS_SPRITE.spikes);
  if (!sprites || !spikes || spikes.length === 0) return;
  // Les pointes sortent à la pose, restent sorties, rentrent à la fin.
  const t = Math.min(age, left) / CALTROPS_SPRITE.riseTime;
  const frame = spikes[Math.min(spikes.length - 1, Math.max(0, Math.floor(t * spikes.length)))];
  if (!frame) return;
  const scale = CALTROPS_SPRITE.scale;
  const tile = frame.w * scale;
  const step = tile * TILE_SPACING;
  const limit = r - tile * TILE_INSET;
  const n = Math.floor(limit / step);
  for (let gx = -n; gx <= n; gx++) {
    for (let gy = -n; gy <= n; gy++) {
      if ((gx * step) ** 2 + (gy * step) ** 2 > limit * limit) continue;
      sprites.draw(ctx, frame, x + gx * step, y + gy * step + tile / 2, scale, false, tint);
    }
  }
}

/** Toutes les zones de l'arme, sauf les épines (par-dessus la horde, voir renderAbove). */
function renderZones(ctx: CanvasRenderingContext2D, weapon: Weapon, rc: WeaponRenderContext): void {
  const z = weapon.zones;
  if (!z) return;
  const mutation = weapon.mutation;
  const look = ZONE_FX.spikes;
  const sheet = mutation?.mine || mutation?.slow ? undefined : rc.effects?.[look.effect];
  for (let i = 0; i < MAX_ZONES; i++) {
    const o = i * STRIDE;
    const state = z[o + ACTIVE];
    if (state === 0 || state === THORNS) continue; // épines : par-dessus la horde (renderAbove)
    const x = z[o + X] ?? 0;
    const y = z[o + Y] ?? 0;
    if (state === BURNING) {
      const fire = mutation?.mine?.fire;
      const r = fireRadius(weapon, o, fire?.radius ?? 0);
      if (!fire || !rc.isOnScreen(x, y, r)) continue;
      const age = rc.time - (z[o + BORN] ?? 0);
      const left = (z[o + EXPIRES] ?? 0) - rc.time;
      if (z[o + KIND] === OGIVE) renderCarpet(ctx, rc, x, y, r, age, left, i);
      else renderFire(ctx, rc, x, y, r, age, left, i);
      continue;
    }
    const r = brambleRadius(weapon, o);
    const mineRadius = mutation?.mine ? mutation.mine.radius * weapon.explosionRadius : 0;
    if (!rc.isOnScreen(x, y, Math.max(r, mineRadius))) continue;
    const age = rc.time - (z[o + BORN] ?? 0);
    const left = (z[o + EXPIRES] ?? 0) - rc.time;
    const ogive = z[o + KIND] === OGIVE ? weapon.superMutation?.ogive : undefined;
    if (ogive) {
      renderOgive(ctx, rc, x, y, ogive, weapon.explosionRadius, age, left, weapon.color);
      const implode = weapon.awakening?.implode;
      if (implode && (z[o + SPIKED] ?? 0) > 0) {
        renderImplode(
          ctx,
          x,
          y,
          ogive.radius * weapon.explosionRadius,
          1 - left / implode.duration,
        );
      }
      continue;
    }
    if (mutation?.mine) {
      const armed = Math.min(1, age / mutation.mine.armTime);
      renderMine(ctx, rc, x, y, mineRadius, i, weapon.color, armed);
      continue;
    }
    if (mutation?.slow) {
      if (renderBrambles(ctx, rc, x, y, r, age, left, i)) continue;
    } else dashedRing(ctx, x, y, r, RING_COLOR, RING_ALPHA);
    if (sheet) {
      const index = zoneFrame(sheet, look.holdFrame, age, left);
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha = alpha * look.alpha;
      drawCentered(ctx, sheet, index, x, y, (r * 2 * look.cover) / boundsWidth(sheet));
      ctx.globalAlpha = alpha;
      continue;
    }
    renderTiles(ctx, rc, x, y, r, age, left, mutation ? weaponTint(weapon.color) : undefined);
  }
}

export const ZONE_BEHAVIOR: WeaponBehavior<ZoneWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.count = def.count;
    weapon.radius = def.radius;
    weapon.duration = def.duration;
    weapon.explosionRadius = 1;
    weapon.zones = new Float64Array(MAX_ZONES * STRIDE);
  },

  levelBase(def, t) {
    t.count = def.count;
    t.radius = def.radius;
    t.duration = def.duration;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    const size = mods.sizeMult ?? 1;
    // Duplicateur : une zone de plus par pose, mutations comprises (Mines, ronces : la moitié).
    const extra = mods.extraCount ?? 0;
    weapon.count =
      (m?.count ?? t.count) + (m?.extraCountMult ? Math.ceil(extra * m.extraCountMult) : extra);
    weapon.radius = t.radius * (m?.radiusMult ?? 1) * size;
    weapon.duration = t.duration * (m?.durationMult ?? 1);
    // Taille du joueur, gardée pour le rayon des Mines.
    weapon.explosionRadius = size;
    // La Hâte fait poser plus souvent.
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  update(weapon, def, ctx) {
    const z = weapon.zones;
    if (!z) return;
    // Pose d'abord : une nouvelle zone blesse dès sa première update.
    weapon.cooldownTimer -= ctx.dt;
    if (weapon.cooldownTimer <= 0) {
      weapon.cooldownTimer = weapon.cooldown;
      // Cercle (Champ de mines) : toutes autour du joueur, à intervalles égaux.
      const ring = weapon.mutation?.ring;
      if (ring !== undefined) {
        for (let k = 0; k < weapon.count; k++) {
          const a = (k / weapon.count) * Math.PI * 2;
          place(weapon, ctx.x + Math.cos(a) * ring, ctx.y + Math.sin(a) * ring, ctx.now);
        }
        ctx.events.onFire?.(weapon);
      }
      // La 1re zone sous le joueur, les autres autour de lui (angle tiré au hasard).
      const first = ring !== undefined ? -1 : place(weapon, ctx.x, ctx.y, ctx.now);
      // Ogive : une pose sur `every`, la 1re mine de la pose (une seule Ogive à la fois).
      const ogive = weapon.superMutation?.ogive;
      if (ogive && first >= 0) {
        weapon.ogivePoses++;
        if (weapon.ogivePoses % ogive.every === 0 && !hasOgive(z)) {
          z[first * STRIDE + KIND] = OGIVE;
          z[first * STRIDE + EXPIRES] = ctx.now + ogive.autoDetonate;
        }
      }
      for (let k = 1; ring === undefined && k < weapon.count; k++) {
        const a = ctx.rng.range(0, Math.PI * 2);
        const d = weapon.radius * EXTRA_ZONE_DISTANCE;
        place(weapon, ctx.x + Math.cos(a) * d, ctx.y + Math.sin(a) * d, ctx.now);
      }
      if (ring === undefined) ctx.events.onFire?.(weapon);
    }
    for (let i = 0; i < MAX_ZONES; i++) {
      const state = z[i * STRIDE + ACTIVE];
      if (state === POSED) updateZone(weapon, def, i, ctx);
      else if (state === BURNING) updateFire(weapon, i * STRIDE, ctx);
      else if (state === THORNS && ctx.now >= (z[i * STRIDE + EXPIRES] ?? 0)) z[i * STRIDE] = 0;
    }
  },

  /**
   * Au sol, sous les ennemis. Chausse-trapes : pointes d'os du pack qui jaillissent, restent
   * dressées, puis le grand pic final (qui frappe, voir `finalSpike`) ; Champ de ronces :
   * rangées de buissons qui remplissent la zone ; Mines : la bombe, sa lumière rouge, sa mèche et l'anneau de danger.
   * Rien n'est modifié ici.
   */
  /** Les ronces font partie du décor : sinon elles cachent les gemmes et les autres zones. */
  renderFloor(ctx, weapon, _def, rc) {
    if (weapon.mutation?.slow) renderZones(ctx, weapon, rc);
  },

  renderGround(ctx, weapon, _def, rc) {
    if (!weapon.mutation?.slow) renderZones(ctx, weapon, rc);
  },

  /** Épines de la Forêt vivante éveillée : par-dessus la horde, sinon elle les cache. */
  renderAbove(ctx, weapon, _def, rc) {
    const z = weapon.zones;
    const thorns = weapon.awakening?.thorns;
    if (!z || !thorns) return;
    const reach = thorns.reach * weapon.explosionRadius;
    for (let i = 0; i < MAX_ZONES; i++) {
      const o = i * STRIDE;
      const age = rc.time - (z[o + BORN] ?? 0);
      if (z[o + ACTIVE] !== THORNS || age >= thorns.flight) continue;
      const x = z[o + X] ?? 0;
      const y = z[o + Y] ?? 0;
      const r = brambleRadius(weapon, o);
      if (rc.isOnScreen(x, y, r + reach)) renderThorns(ctx, x, y, r, reach, age / thorns.flight);
    }
  },

  cardStats(weapon) {
    return [
      ['rayon', `${formatNumber(weapon.radius)} px`],
      ['durée', `${formatNumber(weapon.duration, 1)} s`],
      ['zones', formatNumber(weapon.count)],
      cooldownStat(weapon.cooldown),
    ];
  },
};
