// Dessin du Trait arcanique et de ses mutations, voir BOLT_LOOKS (le Trait perçant et la Lance du
// néant sont à part, dans projectile.ts). Purement visuel. Chaque projectile est peint une seule fois par direction,
// pixel par pixel, puis copié à la taille de sa hitbox ; les traînées se calculent depuis la
// distance parcourue, rien n'est gardé d'une image à l'autre.

import { BOLT_ART as ART, BOLT_LOOKS, ORB_RUNES, type BoltLookName } from '../data/feel';
import type { Projectile } from '../entities/Projectile';
import type { Weapon } from '../entities/Weapon';
import { hash } from './riftArt';
import type { WeaponRenderContext } from './WeaponBehavior';

const TAU = Math.PI * 2;
/** Images du cristal fêlé, dans l'ordre : il palpite */
const PULSE = [0, 0, 1, 2, 1] as const;

/** Couleur du point (u : vers l'avant, v : sur le côté), en pixels d'art ; '' : vide */
function shade(name: BoltLookName, frame: number, u: number, v: number): string {
  const [dark, mid, light, core] = BOLT_LOOKS[name].colors;
  const side = Math.abs(v);
  switch (name) {
    // Éclat taillé : deux faces et une arête vive
    case 'arcane': {
      const w = u > 1 ? (3.6 * (8 - u)) / 7 : (3.6 * (u + 6)) / 7;
      if (side > w) return '';
      if (side < w * 0.34) return core;
      return v < 0 ? light : mid;
    }
    // Cristal fêlé : 5 plaques qui s'écartent sur un cœur brûlant
    case 'burst': {
      const push = frame * 0.45;
      const d = Math.hypot(u, v);
      if (d > 4.2 + push) return '';
      const turn = ((Math.atan2(v, u) / TAU + 1.07) % 1) * 5;
      const edge = Math.abs(turn - Math.round(turn)) * (TAU / 5) * d;
      if (d < 1.2 + push || edge < 0.5 + push * 0.5) return core;
      return u + v < -1.2 ? light : u + v > 3 ? dark : mid;
    }
    // Fusée : ogive dorée, corps rayé, ailerons, baguette
    case 'rocket': {
      if (u > 4) return side <= (3 * (10 - u)) / 6 ? core : '';
      if (u > -5 && side <= 2.4) return Math.floor((u + v + 20) / 2.4) % 2 === 0 ? mid : light;
      if (u > -7 && u < -2 && side <= 2.4 + (-2 - u) * 0.6) return mid;
      return u <= -5 && u > -13 && side < 0.6 ? '#9a6b3c' : '';
    }
  }
}

const cache = new Map<BoltLookName, Map<number, HTMLCanvasElement | null>>();

function imageOf(name: BoltLookName, frame: number, turn: number): HTMLCanvasElement | null {
  let known = cache.get(name);
  if (!known) cache.set(name, (known = new Map()));
  const { turns, colors } = BOLT_LOOKS[name];
  const key = frame * turns + turn;
  let image = known.get(key);
  if (image !== undefined) return image;
  const { half } = ART;
  const side = half * 2 + 1;
  image = document.createElement('canvas');
  image.width = image.height = side;
  const ctx = image.getContext('2d');
  if (ctx) {
    const cos = Math.cos((turn / turns) * TAU);
    const sin = Math.sin((turn / turns) * TAU);
    const at = (x: number, y: number) => shade(name, frame, x * cos + y * sin, y * cos - x * sin);
    for (let y = -half; y <= half; y++) {
      for (let x = -half; x <= half; x++) {
        const color =
          at(x, y) ||
          (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? colors[0] : '');
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x + half, y + half, 1, 1);
      }
    }
  } else image = null;
  known.set(key, image);
  return image;
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const p = ART.pixel;
  ctx.fillRect(Math.round(x / p) * p, Math.round(y / p) * p, size * p, size * p);
}

/** Traînée du projectile, sans dépasser le chemin déjà parcouru */
function drawTrail(
  ctx: CanvasRenderingContext2D,
  name: BoltLookName,
  p: Projectile,
  x: number,
  y: number,
  time: number,
  seed: number,
): void {
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const dirX = p.vx / speed;
  const dirY = p.vy / speed;
  const flown = speed * (p.lifetime - p.life);
  const [, mid, light, core] = BOLT_LOOKS[name].colors;
  switch (name) {
    case 'arcane': {
      for (let d = 10; d < Math.min(ART.trail, flown); d += 4) {
        const left = 1 - d / ART.trail;
        const wave = Math.sin(d * 0.22 - time * 16) * 5 * left;
        ctx.globalAlpha = left;
        ctx.fillStyle = light;
        dot(ctx, x - dirX * d - dirY * wave, y - dirY * d + dirX * wave, 1);
        ctx.fillStyle = mid;
        dot(ctx, x - dirX * d + dirY * wave, y - dirY * d - dirX * wave, 1);
      }
      // Runes : posées en chemin, elles restent sur place et s'effacent
      const every = ART.runeEvery;
      const last = Math.floor(flown / every);
      ctx.fillStyle = light;
      for (let k = last; k > 0; k--) {
        const d = flown - k * every;
        if (d > ART.runeTrail) break;
        if (d < 16) continue;
        ctx.globalAlpha = Math.ceil((1 - d / ART.runeTrail) * 4) / 5;
        const rune = ORB_RUNES[(k + seed) % ORB_RUNES.length] ?? [];
        const left = Math.round(x - dirX * d) - 5;
        const top = Math.round(y - dirY * d) - 5;
        for (let row = 0; row < rune.length; row++) {
          const line = rune[row] ?? '';
          for (let col = 0; col < line.length; col++)
            if (line[col] === '#') ctx.fillRect(left + col * 2, top + row * 2, 2, 2);
        }
      }
      return;
    }
    case 'burst': {
      // Petits éclats qui se détachent
      const gap = 9;
      for (let k = Math.floor(flown / gap); k > 0; k--) {
        const d = flown - k * gap;
        if (d > ART.trail) break;
        if (d < 8) continue;
        const left = 1 - d / ART.trail;
        const off = (hash(k, seed) - 0.5) * (6 + d * 0.4);
        ctx.globalAlpha = left;
        ctx.fillStyle = k % 3 === 0 ? core : light;
        dot(ctx, x - dirX * d - dirY * off, y - dirY * d + dirX * off, left > 0.6 ? 2 : 1);
      }
      return;
    }
    case 'rocket': {
      // Gerbe d'étincelles dorées, qui crépite
      const beat = Math.floor(time * 20);
      for (let k = 0; k < 14; k++) {
        const d = 14 + hash(k, beat + seed) * (ART.rocketTrail - 14);
        if (d > flown) continue;
        const left = 1 - d / ART.rocketTrail;
        const off = (hash(k + 50, beat + seed) - 0.5) * d * 0.45;
        ctx.globalAlpha = 0.35 + left * 0.65;
        ctx.fillStyle = left > 0.65 ? '#fff6d8' : left > 0.3 ? core : '#e0662a';
        dot(ctx, x - dirX * d - dirY * off, y - dirY * d + dirX * off, left > 0.5 ? 2 : 1);
      }
    }
  }
}

/** Étincelle du Feu d'artifice : étoile à 4 branches qui scintille, queue de poussière */
function drawSpark(
  ctx: CanvasRenderingContext2D,
  p: Projectile,
  x: number,
  y: number,
  time: number,
  seed: number,
): void {
  const speed = Math.hypot(p.vx, p.vy) || 1;
  ctx.fillStyle = p.color;
  const length = Math.min(ART.sparkTrail, speed * (p.lifetime - p.life));
  for (let d = 6; d < length; d += 4) {
    ctx.globalAlpha = 1 - d / (ART.sparkTrail + 4);
    dot(ctx, x - (p.vx / speed) * d, y - (p.vy / speed) * d, 1);
  }
  ctx.globalAlpha = 1;
  const arm = Math.floor(time * 18 + seed) % 2 === 0 ? 3 : 2;
  for (let k = -arm; k <= arm; k++) {
    dot(ctx, x + k * 2, y, 1);
    dot(ctx, x, y + k * 2, 1);
  }
  ctx.fillStyle = '#ffffff';
  dot(ctx, x, y, 1);
}

/** Tous les projectiles de l'arme : traînées d'abord, puis les corps par-dessus. */
export function drawBolts(
  ctx: CanvasRenderingContext2D,
  weapon: Weapon,
  rc: WeaponRenderContext,
  name: BoltLookName,
): void {
  const items = rc.projectiles.items;
  const { turns, frames } = BOLT_LOOKS[name];
  const margin = ART.runeTrail;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p?.active || p.source !== weapon) continue;
      const x = p.renderX(rc.alpha);
      const y = p.renderY(rc.alpha);
      if (!rc.isOnScreen(x, y, margin)) continue;
      if (p.generation > 0) {
        if (pass === 1) drawSpark(ctx, p, x, y, rc.time, i);
        continue;
      }
      if (pass === 0) {
        drawTrail(ctx, name, p, x, y, rc.time, i);
        continue;
      }
      ctx.globalAlpha = 1;
      // Sans page (tests) : un disque à la place de l'image peinte
      if (typeof document === 'undefined') {
        ctx.fillStyle = weapon.color;
        ctx.beginPath();
        ctx.arc(x, y, p.radius, 0, TAU);
        ctx.fill();
        continue;
      }
      const angle = Math.atan2(p.vy, p.vx);
      const turn = ((Math.round((angle / TAU) * turns) % turns) + turns) % turns;
      const beat = Math.floor(rc.time * ART.fps + i);
      // Le cristal palpite (0 1 2 1)
      const frame = name === 'burst' ? (PULSE[Math.floor(beat / 2) % 5] ?? 0) : beat % frames;
      const image = imageOf(name, frame, turn);
      if (!image) continue;
      const side = (image.width * p.radius) / ART.radius;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, Math.round(x - side / 2), Math.round(y - side / 2), side, side);
    }
  }
  ctx.globalAlpha = 1;
}
