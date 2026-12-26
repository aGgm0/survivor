// Dessin des Orbes runiques, une direction artistique par forme de l'arme (ORB_LOOKS) : pierre
// gravée d'une rune ; Orbes géants : sphères à sceau ; Système solaire : planètes et lunes ;
// Tempête d'orbes : boules de foudre ; Ceinture runique : grand cercle magique. Purement visuel.
// Chaque boule est peinte une seule fois, pixel par pixel, puis copiée à la taille de sa hitbox.

import { ORB_ART as ART, ORB_RUNES, ORB_SIGIL, type OrbSkin } from '../data/feel';
import { hash, rgb } from './riftArt';

const TAU = Math.PI * 2;

/** Bruit lissé (0 à 1) sur une sphère : longitude en tours (se referme), latitude de -1 à 1 */
export function noise(turn: number, lat: number, cells: number, seed: number): number {
  const u = turn * cells;
  const v = (lat + 1) * cells * 0.4;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = u - i;
  const fv = v - j;
  const at = (a: number, b: number) => hash((((a % cells) + cells) % cells) + seed, b + seed * 3);
  const su = fu * fu * (3 - 2 * fu);
  const sv = fv * fv * (3 - 2 * fv);
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * su;
  const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * su;
  return top + (low - top) * sv;
}

/** Teinte (0 : sombre, 1 : claire) d'un point de la surface, selon la matière */
function surface(skin: OrbSkin, turn: number, lat: number): number {
  switch (skin.matter) {
    case 'bands':
      return 0.5 + 0.35 * Math.sin(lat * 9 + noise(turn, lat, 6, 3) * 3);
    case 'land': {
      const n = noise(turn, lat, 6, 11);
      return n > 0.55 ? 0.95 : 0.35;
    }
    case 'craters': {
      const n = noise(turn, lat, 8, 5);
      return n < 0.32 ? 0.25 : 0.65;
    }
    default:
      return 0.55;
  }
}

function runeOf(variant: number): readonly string[] {
  return ORB_RUNES[variant % ORB_RUNES.length] ?? [];
}

/** Peint une boule de `r` pixels de rayon ; `turn` (0 à 1) la fait tourner sur elle-même. */
function paint(skin: OrbSkin, r: number, turn: number, variant: number): HTMLCanvasElement | null {
  const mid = Math.ceil(r * ART.margin);
  const size = mid * 2 + 1;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(size, size);
  const put = (x: number, y: number, hex: string, alpha = 1): void => {
    const px = x + mid;
    const py = y + mid;
    if (px < 0 || py < 0 || px >= size || py >= size) return;
    const o = (py * size + px) * 4;
    const [red, green, blue] = rgb(hex);
    image.data[o] = red;
    image.data[o + 1] = green;
    image.data[o + 2] = blue;
    image.data[o + 3] = Math.round(alpha * 255);
  };
  const { tones } = skin;
  const ring = (front: boolean): void => {
    if (!skin.ring) return;
    for (let k = 0; k < r * 26; k++) {
      const a = (k / (r * 26)) * TAU;
      if (Math.sin(a) > 0 !== front) continue;
      for (const [i, share] of [1.45, 1.6, 1.78].entries()) {
        const x = Math.cos(a) * r * share;
        const y = Math.sin(a) * r * share * 0.28 + x * 0.22;
        put(Math.round(x), Math.round(y), i === 1 ? skin.ring[1] : skin.ring[0]);
      }
    }
  };
  if (skin.matter === 'spark') {
    // Foudre : cœur blanc, bord hérissé qui change à chaque image
    for (let y = -mid; y <= mid; y++) {
      for (let x = -mid; x <= mid; x++) {
        const d = Math.hypot(x, y);
        const a = Math.floor((Math.atan2(y, x) / TAU + 1) * 14);
        const edge = r * (0.78 + hash(a, Math.round(turn * 100)) * 0.5);
        if (d > edge) continue;
        const k = 1 - d / edge;
        put(x, y, tones[Math.min(tones.length - 1, Math.floor(k * 1.5 * tones.length))] ?? '');
      }
    }
  } else {
    ring(false);
    for (let y = -mid; y <= mid; y++) {
      for (let x = -mid; x <= mid; x++) {
        const nx = x / (r + 0.3);
        const ny = y / (r + 0.3);
        const flat = nx * nx + ny * ny;
        if (flat > 1) continue;
        const nz = Math.sqrt(1 - flat);
        const point = surface(skin, (((Math.atan2(nx, nz) / TAU + turn) % 1) + 1) % 1, ny);
        // Sceau : un anneau gravé qui luit, ouvert aux 4 coins
        const rim = Math.sqrt(flat);
        if (skin.matter === 'sigil' && rim > 0.68 && rim < 0.8 && Math.abs(nx * ny) < 0.21) {
          put(x, y, skin.edgeGlow);
          continue;
        }
        // Lumière d'en haut à gauche ; un damier entre deux teintes adoucit sans flou
        const lit = Math.max(0, -nx * 0.5 - ny * 0.6 + nz * 0.62);
        const dither = (x + y) % 2 === 0 ? 0.08 : -0.08;
        const k = point * 0.55 + lit * 0.6 - 0.12 + dither;
        const tone = Math.max(0, Math.min(tones.length - 1, Math.floor(k * tones.length)));
        put(x, y, flat > 0.86 ? skin.edge : (tones[tone] ?? ''));
      }
    }
    ring(true);
  }
  const mark = skin.matter === 'sigil' ? ORB_SIGIL : skin.matter === 'rune' ? runeOf(variant) : [];
  const scale = Math.max(1, Math.round(r / 7));
  const half = Math.floor((mark.length * scale) / 2);
  for (let j = 0; j < mark.length * scale; j++)
    for (let i = 0; i < mark.length * scale; i++)
      if (mark[Math.floor(j / scale)]?.[Math.floor(i / scale)] === '#')
        put(i - half, j - half, skin.light);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const cache = new Map<OrbSkin, Map<number, HTMLCanvasElement | null>>();

/** Dessine une boule de rayon `radius` px ; `variant` : sa rune. Hors du navigateur : un disque. */
export function drawOrb(
  ctx: CanvasRenderingContext2D,
  skin: OrbSkin,
  x: number,
  y: number,
  radius: number,
  time: number,
  variant = 0,
): void {
  if (typeof document === 'undefined') {
    ctx.fillStyle = skin.light;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
    return;
  }
  const r = Math.max(4, Math.min(ART.maxRadius, Math.round(radius / ART.pixel)));
  // Pierres gravées : une image par rune, la même pour tous les géants ; les autres tournent
  let frame = Math.floor(time * skin.fps + variant) % ART.frames;
  if (skin.matter === 'rune') frame = variant % ORB_RUNES.length;
  else if (skin.matter === 'sigil') frame = 0;
  let images = cache.get(skin);
  if (!images) cache.set(skin, (images = new Map()));
  const key = r * 100 + frame;
  let image = images.get(key);
  if (image === undefined) {
    image = paint(skin, r, frame / ART.frames, variant);
    images.set(key, image);
  }
  if (!image) return;
  const side = (image.width * radius) / (r + 0.5);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, x - side / 2, y - side / 2, side, side);
}

/** Traînée d'une boule sur son orbite (ovale rx × ry), en carrés qui rapetissent vers l'arrière. */
export function drawTrail(
  ctx: CanvasRenderingContext2D,
  skin: OrbSkin,
  cx: number,
  cy: number,
  angle: number,
  rx: number,
  ry: number,
  radius: number,
): void {
  const { trailStep, trailPixel: p } = ART;
  const length = radius * skin.trail;
  const steps = Math.floor(length / trailStep);
  for (let k = steps; k >= 1; k--) {
    const t = k / steps;
    const a = angle - (k * trailStep) / Math.max(rx, 1);
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    const size = Math.max(p, Math.round((radius * 1.5 * (1 - t)) / p) * p);
    ctx.globalAlpha = 0.55 * (1 - t) + 0.08;
    ctx.fillStyle = t < 0.35 ? skin.light : skin.edgeGlow;
    ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  }
  ctx.globalAlpha = 1;
}

/** Tempête : éclairs qui sautent d'une boule à la suivante, tirés de nouveau `arcFps` fois par s. */
export function drawArcs(
  ctx: CanvasRenderingContext2D,
  skin: OrbSkin,
  cx: number,
  cy: number,
  angle: number,
  count: number,
  distance: number,
  time: number,
): void {
  const { arcFps, arcChance, arcJitter, trailPixel: p } = ART;
  const tick = Math.floor(time * arcFps) % 997;
  for (let o = 0; o < count; o++) {
    if (hash(tick, o) > arcChance) continue;
    const from = angle + (o / count) * TAU;
    const span = TAU / count;
    const steps = Math.max(4, Math.round((span * distance) / p));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      // Coudes tous les 4 carrés, nuls aux deux bouts
      const kink = Math.floor(k / 4);
      const bend = (hash(tick + kink, o + 9) - 0.5) * arcJitter * Math.sin(t * Math.PI);
      const next = (hash(tick + kink + 1, o + 9) - 0.5) * arcJitter * Math.sin(t * Math.PI);
      const r = distance + bend + ((next - bend) * (k % 4)) / 4;
      const a = from + span * t;
      ctx.fillStyle = k % 3 === 0 ? skin.light : skin.edgeGlow;
      ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), p, p);
    }
  }
}

/** Orbite en pointillés, qui défile doucement. */
export function drawOrbitLine(
  ctx: CanvasRenderingContext2D,
  color: string,
  alpha: number,
  x: number,
  y: number,
  rx: number,
  ry: number,
  gap: number,
  shift: number,
): void {
  const count = Math.max(8, Math.round((Math.PI * (rx + ry)) / gap));
  const p = ART.trailPixel;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + shift;
    ctx.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), p, p);
  }
  ctx.globalAlpha = 1;
}

/** Système solaire : le joueur est le soleil, couronne de rayons au sol sous ses pieds. */
export function drawSun(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  const { rays, inner, outer, colors, pixel: p } = ART.sun;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * TAU + time * 0.35;
    const beat = 0.6 + 0.4 * Math.sin(time * 5 + i * 2.4);
    const reach = inner + (outer - inner) * (i % 2 === 0 ? 1 : 0.55) * beat;
    for (let d = inner; d < reach; d += p) {
      const t = (d - inner) / (outer - inner);
      ctx.globalAlpha = 0.75 * (1 - t * 0.7);
      ctx.fillStyle = colors[Math.min(colors.length - 1, Math.floor(t * colors.length))] ?? '';
      const size = t < 0.3 ? p * 2 : p;
      ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), size, size);
    }
  }
  ctx.globalAlpha = 1;
}

/** Ceinture : runes gravées au sol le long de l'ovale, elles tournent avec les orbes. */
export function drawRuneBand(
  ctx: CanvasRenderingContext2D,
  skin: OrbSkin,
  x: number,
  y: number,
  rx: number,
  ry: number,
  angle: number,
  out: number,
): void {
  const { gap, pixel: p } = ART.band;
  const count = Math.max(6, Math.round((Math.PI * (rx + ry)) / gap));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + angle * 0.4;
    const rune = runeOf(i);
    const gx = Math.round(x + Math.cos(a) * rx - 2.5 * p);
    const gy = Math.round(y + Math.sin(a) * ry - 2.5 * p);
    ctx.globalAlpha = out * (i % 3 === 0 ? 1 : 0.85);
    ctx.fillStyle = i % 3 === 0 ? skin.light : skin.edgeGlow;
    for (let j = 0; j < 5; j++) {
      const row = rune[j] ?? '';
      for (let k = 0; k < 5; k++) if (row[k] === '#') ctx.fillRect(gx + k * p, gy + j * p, p, p);
    }
  }
  ctx.globalAlpha = 1;
}
