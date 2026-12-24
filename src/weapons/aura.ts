// Aura (Aura ardente) : brûle les ennemis qui touchent le cercle autour du joueur. Mutations :
// Aura de givre (ralentit) et Fournaise (onde de feu qui s'étend, voir `pulse`).

import { clipFrameIndex, type EffectSheet } from '../core/EffectSheet';
import { AURA_LOOKS, AURA_PULSE, AURA_PULSE_RING, SUN_RING_LOOK } from '../data/feel';
import { FROST_SNOW_FX, FURNACE_NOVA_FX, SUN_RING_FX } from '../data/sprites';
import {
  MAX_SUN_RINGS,
  type AuraWeaponDef,
  type MutationDef,
  type SuperMutationDef,
} from '../data/weapons';
import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import { drawEmberRing } from '../scenes/game/embers';
import { MAX_ENEMY_RADIUS } from '../systems/CollisionSystem';
import { canFreeze, damageEnemy } from '../systems/damage';
import { GRID_STALENESS_MARGIN } from '../systems/ProjectileSystem';
import { applyPoison, applySlow } from '../systems/status';
import { formatNumber } from '../ui/formatNumber';
import { drawEmberFloor, drawFireTrails } from './emberFloor';
import { prepareSolarNova, solarFront, type SolarNovaFrame } from './solarNova';
import { cooldownStat, FLOAT_EPSILON, scaledCooldown } from './shared';
import type { WeaponBehavior, WeaponRenderContext, WeaponUpdateContext } from './WeaponBehavior';

/** Opacité du disque de l'aura (le contour est plus marqué) */
const AURA_FILL_ALPHA = 0.12;

/**
 * Flame Nova (Fournaise) à `age` s du départ de l'onde : l'anneau grandit avec le front de
 * l'onde, atteint sa portée `reach` à `travel` s, puis s'éteint (voir FURNACE_NOVA_FX).
 */
function drawNova(
  ctx: CanvasRenderingContext2D,
  nova: EffectSheet,
  x: number,
  y: number,
  reach: number,
  age: number,
  travel: number,
): void {
  const fx = FURNACE_NOVA_FX;
  const last = nova.clip.frames.length - 1;
  let index: number;
  if (age < 0) return;
  if (age < travel) {
    index = fx.start + Math.floor((age / travel) * (fx.peak - fx.start + 1));
  } else {
    const after = (age - travel) / fx.fade;
    if (after >= 1) return;
    index = fx.peak + 1 + Math.floor(after * (last - fx.peak));
  }
  const peak = nova.clip.frames[fx.peak]?.bounds;
  if (!peak) return;
  // L'image la plus grande fait la largeur du cercle touché ; la hauteur se rapproche d'un cercle
  // selon `roundness` (le pack dessine une ellipse en perspective).
  const sx = (reach * 2) / (peak[2] - peak[0]);
  const circle = (reach * 2) / (peak[3] - peak[1]);
  const sy = sx + (circle - sx) * fx.roundness;
  nova.drawAroundCenter(ctx, Math.min(index, last), x, y, sx, sy);
}
/**
 * Cœur de soleil : la Flame Nova jouée à l'envers pendant le retour (de la plus grande image à
 * la première), à la taille du front qui revient vers le joueur. `t` : avancée du retour, 0 à 1.
 */
function drawNovaReturn(
  ctx: CanvasRenderingContext2D,
  nova: EffectSheet,
  x: number,
  y: number,
  reach: number,
  t: number,
): void {
  const fx = FURNACE_NOVA_FX;
  if (t < 0 || t >= 1) return;
  const index = fx.peak - Math.floor(t * (fx.peak - fx.start + 1));
  const peak = nova.clip.frames[fx.peak]?.bounds;
  if (!peak) return;
  const sx = (reach * 2) / (peak[2] - peak[0]);
  const circle = (reach * 2) / (peak[3] - peak[1]);
  const sy = sx + (circle - sx) * fx.roundness;
  nova.drawAroundCenter(ctx, Math.max(fx.start, index), x, y, sx, sy);
}

/**
 * Anneaux de flammes posés (positions dans le monde) : flammes `ground-flames` du pack tout le
 * long du cercle, qui sortent du sol à la pose et s'éteignent à la fin ; d'abord la moitié du
 * haut, puis celle du bas (celles de devant passent devant). Sans le pack : 2 rangs de braises.
 */
function drawSunRings(
  ctx: CanvasRenderingContext2D,
  w: Weapon,
  sun: NonNullable<SuperMutationDef['sunCore']>,
  time: number,
  flames: EffectSheet | undefined,
): void {
  const look = SUN_RING_LOOK;
  const fx = SUN_RING_FX;
  const half = sun.ringWidth / 2;
  for (let k = 0; k < MAX_SUN_RINGS; k++) {
    const until = w.sunRingUntil[k] ?? 0;
    const left = until - time;
    if (left <= 0) continue;
    const age = sun.ringDuration - left;
    const x = w.sunRingX[k] ?? 0;
    const y = w.sunRingY[k] ?? 0;
    const r = w.sunRingRadius[k] ?? 0;
    // Bande orangée très légère : on voit où ça brûle, même entre deux flammes
    const opacity = Math.min(1, left / look.fade);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = look.colors[1];
    ctx.lineWidth = sun.ringWidth;
    ctx.globalAlpha = look.bandAlpha * opacity;
    ctx.stroke();
    if (!flames) {
      drawEmberRing(ctx, x, y, r - half + look.emberSize, look, time, opacity);
      drawEmberRing(ctx, x, y, r + half, look, -time, opacity);
      continue;
    }
    const flame = sun.ringWidth * fx.width;
    const [x0, , x1] = flames.clip.bounds;
    const sx = flame / (x1 - x0 || 1);
    const grow = Math.min(1, Math.max(0, age / fx.rise));
    const sy = sx * fx.squash * grow;
    if (sy <= 0) continue;
    const count = Math.max(12, Math.round((Math.PI * 2 * r) / (flame * fx.spacing)));
    ctx.globalAlpha = fx.alpha * Math.min(1, left / fx.fadeOut);
    for (let pass = 0; pass < 2; pass++) {
      for (let c = 0; c < count; c++) {
        const a = (c / count) * Math.PI * 2;
        const sin = Math.sin(a);
        if ((pass === 0) !== sin < 0) continue;
        // Chaque flamme part d'une image différente, sinon elles dansent toutes ensemble
        const index = clipFrameIndex(flames.clip, age * 1000 + (c * 7 + k * 13) * 97);
        const flip = c % 2 === 1 ? -1 : 1;
        flames.drawAtPivot(ctx, index, x + Math.cos(a) * r, y + sin * r + fx.drop, sx * flip, sy);
      }
    }
  }
  ctx.globalAlpha = 1;
}

const AURA_STROKE_ALPHA = 0.5;

/** Neige qui tombe dans le cercle de l'aura : l'effet en boucle, étiré au diamètre, découpé. */
function drawSnow(
  ctx: CanvasRenderingContext2D,
  snow: EffectSheet,
  x: number,
  y: number,
  radius: number,
  time: number,
): void {
  const { width, height, pivotX, pivotY } = snow.clip;
  const scale = (radius * 2) / Math.min(width, height);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = FROST_SNOW_FX.alpha;
  const index = clipFrameIndex(snow.clip, time * 1000);
  // Pivot de l'effet = son centre : posé sur le joueur.
  snow.draw(ctx, index, x + (pivotX - width / 2) * scale, y + (pivotY - height / 2) * scale, scale);
  ctx.restore();
}

/** Effets d'état des auras mutées (Aura de givre : ralentit ; poison : pour plus tard). */
function applyAuraMutation(weapon: Weapon, e: Enemy, now: number): void {
  const m = weapon.mutation;
  if (!m) return;
  if (m.slow) applySlow(e, m.slow.amount, m.slow.duration, now);
  // Le poison suit les dégâts actuels de l'arme : niveaux, mutation et Puissance comptent.
  if (m.poison) {
    applyPoison(e, weapon.damage * m.poison.dpsRatio, m.poison.duration, weapon, now);
  }
}

/**
 * Zéro absolu : compte les coups d'affilée de l'aura ; au dernier, gèle l'ennemi (le gel du
 * Sablier : immobile, sans attaque) et note l'arme, pour qu'il éclate s'il meurt gelé.
 */
function chill(
  weapon: Weapon,
  e: Enemy,
  zero: NonNullable<SuperMutationDef['absoluteZero']>,
  now: number,
): void {
  if (!canFreeze(e) || e.isFrozen(now)) return;
  e.chillHits++;
  if (e.chillHits < zero.freezeHits) return;
  e.chillHits = 0;
  e.freeze(now, zero.freezeDuration);
  e.shatterBy = weapon;
}

/**
 * Fournaise : une onde part toutes les `cooldown` s et s'étend du joueur jusqu'à sa portée
 * en `travel` s. Chaque ennemi est touché une fois par onde, quand le front l'atteint (son
 * bord compte), plus fort s'il est gros.
 */
function updateFireWave(
  weapon: Weapon,
  pulse: NonNullable<MutationDef['pulse']>,
  ctx: WeaponUpdateContext,
): void {
  const { x, y, now } = ctx;
  const reach = weapon.radius * pulse.reachMult;
  if (now >= weapon.nextPulseAt) {
    weapon.nextPulseAt = now + weapon.cooldown;
    weapon.lastPulseAt = now;
    weapon.pulseIndex++;
    ctx.events.onAuraPulse?.(x, y, reach, weapon.color);
  }
  const age = now - weapon.lastPulseAt;
  if (age > pulse.travel + FLOAT_EPSILON) return;
  const front = reach * Math.min(1, age / pulse.travel);
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    front + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active || e.waveHit === weapon.pulseIndex) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist - e.type.radius > front) continue;
    e.waveHit = weapon.pulseIndex;
    const damage = weapon.damage * (e.type.big ? pulse.bigMult : pulse.smallMult);
    const d = dist || 1;
    damageEnemy(weapon, e, damage, ctx.events, dx / d, dy / d);
    if (e.active) applyAuraMutation(weapon, e, now);
  }
}

/**
 * Durée du retour du Cœur de soleil : celle des données, raccourcie si la Hâte rend le délai
 * plus court que l'aller-retour (le retour finit toujours avant l'onde suivante).
 */
export function sunReturnTravel(weapon: Weapon, travel: number, returnTravel: number): number {
  return Math.max(0.05, Math.min(returnTravel, weapon.cooldown - travel - RETURN_MARGIN));
}

/** s de battement entre la fin du retour et l'onde suivante */
const RETURN_MARGIN = 0.05;

/**
 * Cœur de soleil, après l'aller : pose l'anneau de flammes au bout de la course (une fois par
 * onde), puis le front revient de la portée au joueur et touche chaque ennemi une 2e fois,
 * avec un recul vers le joueur.
 */
function updateSunReturn(
  weapon: Weapon,
  pulse: NonNullable<MutationDef['pulse']>,
  sun: NonNullable<SuperMutationDef['sunCore']>,
  ctx: WeaponUpdateContext,
): void {
  const { x, y, now } = ctx;
  const reach = weapon.radius * pulse.reachMult;
  const age = now - weapon.lastPulseAt;
  if (age < pulse.travel) return;
  if (weapon.ringPulse !== weapon.pulseIndex) {
    weapon.ringPulse = weapon.pulseIndex;
    placeSunRing(weapon, x, y, reach, now + sun.ringDuration);
    ctx.events.onSunReturn?.();
  }
  const back = sunReturnTravel(weapon, pulse.travel, sun.returnTravel);
  const t = (age - pulse.travel) / back;
  if (t > 1 + FLOAT_EPSILON) return;
  const front = reach * Math.max(0, 1 - t);
  const candidates = ctx.candidates;
  const count = ctx.collisions.queryNeighbors(
    x,
    y,
    reach + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
    candidates,
  );
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active || e.waveReturnHit === weapon.pulseIndex) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    // Dans la zone, et le front qui se resserre est arrivé à son bord extérieur
    if (dist - e.type.radius > reach || dist + e.type.radius < front) continue;
    e.waveReturnHit = weapon.pulseIndex;
    const damage = weapon.damage * (e.type.big ? pulse.bigMult : pulse.smallMult);
    const d = dist || 1;
    damageEnemy(weapon, e, damage, ctx.events, -dx / d, -dy / d, 'direct', sun.returnKnockbackMult);
  }
}

/**
 * Cœur de soleil éveillé : dès que l'onde est revenue au joueur, une 2e repart, comme la 1re mais
 * plus faible et sans anneau. Elle a sa propre horloge : elle finit même si la suivante est partie.
 */
function updateEchoWave(
  weapon: Weapon,
  pulse: NonNullable<MutationDef['pulse']>,
  sun: NonNullable<SuperMutationDef['sunCore']>,
  damageMult: number,
  ctx: WeaponUpdateContext,
): void {
  const { x, y, now } = ctx;
  const back = sunReturnTravel(weapon, pulse.travel, sun.returnTravel);
  if (weapon.echoPulse !== weapon.pulseIndex && now >= weapon.lastPulseAt + pulse.travel + back) {
    weapon.echoPulse = weapon.pulseIndex;
    weapon.echoPulseAt = now;
    ctx.events.onSunReturn?.();
  }
  const age = now - weapon.echoPulseAt;
  if (age > pulse.travel + FLOAT_EPSILON) return;
  const front = weapon.radius * pulse.reachMult * Math.min(1, age / pulse.travel);
  const { candidates } = ctx;
  const reach = front + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
  const count = ctx.collisions.queryNeighbors(x, y, reach, candidates);
  for (let i = 0; i < count; i++) {
    const e = candidates[i];
    if (!e?.active || e.waveEchoHit === weapon.echoPulse) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist - e.type.radius > front) continue;
    e.waveEchoHit = weapon.echoPulse;
    const damage = weapon.damage * damageMult * (e.type.big ? pulse.bigMult : pulse.smallMult);
    const d = dist || 1;
    damageEnemy(weapon, e, damage, ctx.events, dx / d, dy / d);
  }
}

/** Pose un anneau de flammes ; tableau plein : remplace celui qui finit le plus tôt. */
function placeSunRing(weapon: Weapon, x: number, y: number, radius: number, until: number): void {
  let slot = 0;
  for (let k = 1; k < MAX_SUN_RINGS; k++) {
    if ((weapon.sunRingUntil[k] ?? 0) < (weapon.sunRingUntil[slot] ?? 0)) slot = k;
  }
  weapon.sunRingX[slot] = x;
  weapon.sunRingY[slot] = y;
  weapon.sunRingRadius[slot] = radius;
  weapon.sunRingUntil[slot] = until;
}

/**
 * Anneaux de flammes : brûlent tout ennemi dont le corps touche la bande de l'anneau, sans
 * recul. Une seule horloge par ennemi pour tous les anneaux : deux anneaux qui se croisent
 * ne brûlent pas deux fois.
 */
function updateSunRings(
  weapon: Weapon,
  sun: NonNullable<SuperMutationDef['sunCore']>,
  ctx: WeaponUpdateContext,
): void {
  const { now } = ctx;
  const half = sun.ringWidth / 2;
  const candidates = ctx.candidates;
  for (let k = 0; k < MAX_SUN_RINGS; k++) {
    if ((weapon.sunRingUntil[k] ?? 0) <= now) continue;
    const cx = weapon.sunRingX[k] ?? 0;
    const cy = weapon.sunRingY[k] ?? 0;
    const radius = weapon.sunRingRadius[k] ?? 0;
    const count = ctx.collisions.queryNeighbors(
      cx,
      cy,
      radius + half + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN,
      candidates,
    );
    for (let i = 0; i < count; i++) {
      const e = candidates[i];
      if (!e?.active || now < e.nextSunRingHitAt) continue;
      const dist = Math.hypot(e.x - cx, e.y - cy);
      if (Math.abs(dist - radius) > half + e.type.radius) continue;
      e.nextSunRingHitAt = now + sun.ringInterval;
      damageEnemy(weapon, e, weapon.damage * sun.ringDamageRatio, ctx.events, 0, 0, 'direct', 0);
    }
  }
}

/** Onde de la Nova solaire à dessiner : un seul objet, rempli à chaque rendu */
const novaFrame: SolarNovaFrame = { playerX: 0, playerY: 0, age: 0, reach: 0, travel: 1, back: 1 };

/** Remplit `novaFrame` ; null si l'arme n'a pas le visuel de la Nova solaire. */
function solarNovaFrame(w: Weapon, rc: WeaponRenderContext): SolarNovaFrame | null {
  const pulse = w.mutation?.pulse;
  const sun = w.superMutation?.sunCore;
  if (!pulse || sun?.look !== 'eclipse') return null;
  novaFrame.playerX = rc.playerX;
  novaFrame.playerY = rc.playerY;
  novaFrame.age = rc.time - w.lastPulseAt;
  novaFrame.reach = w.radius * pulse.reachMult;
  novaFrame.travel = pulse.travel;
  novaFrame.back = sunReturnTravel(w, pulse.travel, sun.returnTravel);
  return novaFrame;
}

/** Nova solaire au sol : l'onde, puis les couronnes posées. false : dessin de secours. */
function drawSolarNova(ctx: CanvasRenderingContext2D, w: Weapon, rc: WeaponRenderContext): boolean {
  const frame = solarNovaFrame(w, rc);
  const painter = frame && prepareSolarNova();
  const sun = w.superMutation?.sunCore;
  if (!painter || !sun) return false;
  painter.begin(rc.playerX, rc.playerY);
  const front = solarFront(frame);
  if (front >= 0) painter.wave(frame, front);
  for (let k = 0; k < MAX_SUN_RINGS; k++) {
    const left = (w.sunRingUntil[k] ?? 0) - rc.time;
    if (left <= 0) continue;
    const x = w.sunRingX[k] ?? 0;
    const y = w.sunRingY[k] ?? 0;
    painter.ring(x, y, w.sunRingRadius[k] ?? 0, sun.ringWidth, sun.ringDuration - left, left);
  }
  painter.end(ctx);
  return true;
}

export const AURA_BEHAVIOR: WeaponBehavior<AuraWeaponDef> = {
  init(weapon, def) {
    weapon.cooldown = def.cooldown;
    weapon.radius = def.radius;
  },

  levelBase(def, t) {
    t.radius = def.radius;
  },

  applyStats(weapon, def, t, mods) {
    const m = weapon.mutation;
    // L'aura n'a rien à dupliquer : pas de `count`.
    weapon.radius = t.radius * (m?.radiusMult ?? 1) * (mods.sizeMult ?? 1);
    // La Hâte accélère les brûlures.
    weapon.cooldown = scaledCooldown(def.cooldown, t.cooldownPct, m, mods);
  },

  /**
   * Chaque ennemi a sa propre horloge : il brûle dès qu'il touche le cercle, puis toutes les
   * `cooldown` secondes tant qu'il y reste. (Une horloge commune laissait un ennemi entré juste
   * après un tick traverser presque 0,5 s sans rien prendre.)
   */
  update(weapon, _def, ctx) {
    const pulse = weapon.mutation?.pulse;
    if (pulse) {
      updateFireWave(weapon, pulse, ctx);
      const sun = weapon.superMutation?.sunCore;
      if (sun) {
        updateSunReturn(weapon, pulse, sun, ctx);
        updateSunRings(weapon, sun, ctx);
        const echo = weapon.awakening?.echoWave;
        if (echo) updateEchoWave(weapon, pulse, sun, echo.damageMult, ctx);
      }
      return;
    }
    const { x, y, now } = ctx;
    const radius = weapon.radius;
    const reach = radius + MAX_ENEMY_RADIUS + GRID_STALENESS_MARGIN;
    const candidates = ctx.candidates;
    const count = ctx.collisions.queryNeighbors(x, y, reach, candidates);
    for (let i = 0; i < count; i++) {
      const e = candidates[i];
      if (!e?.active || now < e.nextAuraHitAt) continue;
      const touch = radius + e.type.radius; // le cercle de l'aura touche le bord de l'ennemi
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy > touch * touch) continue;
      e.nextAuraHitAt = now + weapon.cooldown;
      // Zéro absolu : sorti de l'aura (son ralentissement est retombé), il repart de zéro
      const zero = weapon.superMutation?.absoluteZero;
      if (zero && now >= e.slowUntil) e.chillHits = 0;
      // Recul vers l'extérieur, depuis le joueur.
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      damageEnemy(weapon, e, weapon.damage, ctx.events, dx / dist, dy / dist);
      if (e.active) applyAuraMutation(weapon, e, now);
      if (zero && e.active) chill(weapon, e, zero, now);
    }
  },

  /**
   * Disque très léger (pour voir la zone) et anneau de braises carrées posé sur le bord,
   * qui tourne et scintille (voir AURA_LOOKS). Rien n'est modifié ici : tout dépend du temps.
   */
  renderGround(ctx, w, _def, rc) {
    if (drawSolarNova(ctx, w, rc)) return;
    const px = rc.playerX;
    const py = rc.playerY;
    const look = AURA_LOOKS[w.mutation?.id ?? w.def.id];
    if (look?.emberFloor) {
      drawEmberFloor(ctx, px, py, w.radius, rc.time);
      return;
    }
    // Onde de feu (Fournaise) : rien de permanent autour du joueur, seulement l'onde
    // (retour de jeu : l'anneau constant ne servait à rien, c'est l'onde qui touche).
    const pulse = w.mutation?.pulse;
    const sincePulse = rc.time - w.lastPulseAt;
    if (!pulse) {
      ctx.beginPath();
      ctx.arc(px, py, w.radius, 0, Math.PI * 2);
      ctx.fillStyle = w.color; // couleur de la mutation si l'aura a muté
      ctx.globalAlpha = look ? look.fillAlpha : AURA_FILL_ALPHA;
      ctx.fill();
      ctx.globalAlpha = 1;
      // Aura de givre : la neige du pack tombe dans le cercle (boucle, découpée au rayon).
      const snow = w.mutation?.slow ? rc.effects?.[FROST_SNOW_FX.effect] : undefined;
      if (snow) drawSnow(ctx, snow, px, py, w.radius, rc.time);
      if (look) drawEmberRing(ctx, px, py, w.radius, look, rc.time);
      else {
        ctx.globalAlpha = AURA_STROKE_ALPHA;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    // Le front de l'onde : la Flame Nova du pack si elle est chargée, sinon un anneau de
    // braises vives ; dans les deux cas il part du joueur jusqu'à la portée de l'onde (là où
    // elle touche vraiment), puis s'éteint.
    const nova = pulse ? rc.effects?.[FURNACE_NOVA_FX.effect] : undefined;
    // Cœur de soleil : les anneaux posés, puis l'onde qui revient (au lieu de s'éteindre)
    const sun = w.superMutation?.sunCore;
    if (pulse && sun) {
      drawSunRings(ctx, w, sun, rc.time, rc.effects?.[SUN_RING_FX.effect]);
      const reach = w.radius * pulse.reachMult;
      if (w.awakening?.echoWave && nova)
        drawNova(ctx, nova, px, py, reach, rc.time - w.echoPulseAt, pulse.travel);
      if (sincePulse >= pulse.travel) {
        const t = (sincePulse - pulse.travel) / sunReturnTravel(w, pulse.travel, sun.returnTravel);
        if (nova) drawNovaReturn(ctx, nova, px, py, reach, t);
        else if (t < 1) {
          const r = Math.max(8, reach * (1 - t));
          drawEmberRing(ctx, px, py, r, AURA_PULSE_RING, rc.time);
        }
        return;
      }
    }
    if (pulse && nova) {
      drawNova(ctx, nova, px, py, w.radius * pulse.reachMult, sincePulse, pulse.travel);
      return;
    }
    if (pulse && sincePulse >= 0 && sincePulse < pulse.travel + AURA_PULSE.fade) {
      const reach = w.radius * pulse.reachMult;
      const r = Math.max(8, reach * Math.min(1, sincePulse / pulse.travel));
      const opacity =
        sincePulse <= pulse.travel ? 1 : 1 - (sincePulse - pulse.travel) / AURA_PULSE.fade;
      drawEmberRing(ctx, px, py, r, AURA_PULSE_RING, rc.time, opacity);
    }
  },

  /** Par-dessus la horde : avant des traînées de l'Aura ardente, braises de la Nova solaire. */
  renderAbove(ctx, w, _def, rc) {
    if (AURA_LOOKS[w.mutation?.id ?? w.def.id]?.emberFloor) {
      drawFireTrails(ctx, rc.playerX, rc.playerY, w.radius, rc.time, true);
      return;
    }
    const frame = solarNovaFrame(w, rc);
    if (!frame) return;
    const front = solarFront(frame);
    if (front >= 0) prepareSolarNova()?.embers(ctx, frame, front);
  },

  cardStats(weapon) {
    return [['rayon', `${formatNumber(weapon.radius)} px`], cooldownStat(weapon.cooldown)];
  },
};
