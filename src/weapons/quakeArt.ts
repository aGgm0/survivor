// Cratère du Séisme et du Cataclysme, voir QUAKE_ART. Purement visuel : le sol casse en dalles
// jusqu'au bord exact du cercle qui touche. Le cratère est peint une seule fois par taille, pixel
// par pixel ; en jeu, on le dévoile au passage du front, puis il refroidit et s'efface.

import { QUAKE_ART as LOOK, type RiftPalette } from '../data/feel';
import { drawJet, hash, rgb } from './riftArt';

const TAU = Math.PI * 2;

interface Crater {
  readonly hot: HTMLCanvasElement;
  readonly cool: HTMLCanvasElement;
}

/**
 * Dalles = cellules de Voronoï : chaque pixel appartient au centre de dalle le plus proche, et la
 * fissure passe là où deux centres sont à la même distance. Calculées depuis le centre du cratère :
 * les 3 cercles du Cataclysme cassent le sol aux mêmes endroits.
 */
function paint(palette: RiftPalette, radius: number): Crater | null {
  const size = radius * 2 + 2;
  const images: ImageData[] = [];
  const canvases: HTMLCanvasElement[] = [];
  const contexts: CanvasRenderingContext2D[] = [];
  for (let i = 0; i < 2; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    canvases.push(canvas);
    contexts.push(ctx);
    images.push(ctx.createImageData(size, size));
  }
  const depth = palette.depth.map(rgb);
  const stone = palette.stone.map(rgb);
  const put = (i: number, o: number, color: readonly number[] | undefined, alpha: number): void => {
    const data = images[i]?.data;
    if (!data || !color) return;
    data[o] = color[0] ?? 0;
    data[o + 1] = color[1] ?? 0;
    data[o + 2] = color[2] ?? 0;
    data[o + 3] = Math.round(alpha * 255);
  };
  const cell = LOOK.slab;
  // Bord large d'environ une dalle, quelle que soit la taille du cercle
  const rim = 1 - (cell * 0.9) / radius;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = px - radius - 0.5;
      const y = py - radius - 0.5;
      const d = Math.sqrt(x * x + y * y);
      if (d > radius) continue;
      const u = d / radius;
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      let near = Infinity;
      let next = Infinity;
      let id = 0;
      let slabX = 0;
      let slabY = 0;
      for (let j = cy - 1; j <= cy + 1; j++) {
        for (let i = cx - 1; i <= cx + 1; i++) {
          const sx = (i + 0.15 + hash(i, j) * 0.7) * cell;
          const sy = (j + 0.15 + hash(j + 50, i) * 0.7) * cell;
          const dist = Math.hypot(x - sx, y - sy);
          if (dist < near) {
            next = near;
            near = dist;
            id = hash(i + 31, j + 17);
            slabX = sx;
            slabY = sy;
          } else if (dist < next) next = dist;
        }
      }
      const o = (py * size + px) * 4;
      const gap = next - near;
      // Fissure : large au centre, fine au bord
      const crack = 2.6 - u * 1.5;
      if (gap < crack) {
        const heat = 1 - u * 0.55 - (gap / crack) * 0.35;
        const level = (h: number) => Math.max(0, Math.min(4, Math.floor(h * 5)));
        put(0, o, depth[level(heat + 0.25)], 1);
        put(1, o, depth[level(heat * 0.62)], 0.9 - u * 0.45);
        continue;
      }
      // Dalle soulevée : au centre et sur le bord ; entre les deux, presque que du sol visible,
      // sinon le Cataclysme pave tout l'écran
      const raised = id < (u > rim ? 0.75 : Math.max(0.05, 0.42 - (u * radius) / 60));
      if (raised) {
        const lit = gap < crack + 1.4;
        const up = x - slabX + (y - slabY) < 0;
        const color = lit ? stone[up ? 0 : 2] : stone[1];
        put(0, o, color, 1);
        put(1, o, color, 0.9);
      } else if ((px + py) % 2 === 0) {
        const glow = rgb(palette.glow);
        put(0, o, glow, 0.35 * (1 - u * 0.7));
        put(1, o, glow, 0.1 * (1 - u));
      }
    }
  }
  contexts.forEach((ctx, i) => {
    const image = images[i];
    if (image) ctx.putImageData(image, 0, 0);
  });
  const [hot, cool] = canvases;
  return hot && cool ? { hot, cool } : null;
}

const cache = new Map<RiftPalette, Map<number, Crater | null>>();

/** Cratère d'un rayon en pixels d'art, peint à son premier cercle ; null hors du navigateur. */
function craterOf(palette: RiftPalette, radius: number): Crater | null {
  let sizes = cache.get(palette);
  if (!sizes) cache.set(palette, (sizes = new Map()));
  let crater = sizes.get(radius);
  if (crater === undefined) {
    crater = typeof document === 'undefined' ? null : paint(palette, radius);
    sizes.set(radius, crater);
  }
  return crater;
}

/** Un cercle à dessiner : `base` = rayon du 1er cercle de l'arme, qui donne la taille des pixels. */
export interface Quake {
  x: number;
  y: number;
  reach: number;
  base: number;
  travel: number;
  age: number;
  /** Il se referme : le front va du bord vers le centre */
  closing: boolean;
}

/** Avec le sol : le cratère, dévoilé par le front, puis refroidi et effacé. */
export function drawCrater(
  ctx: CanvasRenderingContext2D,
  quake: Quake,
  palette: RiftPalette,
): void {
  const { x, y, reach, base, travel, age, closing } = quake;
  const radius = Math.round((LOOK.artRadius * reach) / base);
  const crater = craterOf(palette, radius);
  if (!crater) return;
  const since = age - travel;
  if (since >= LOOK.linger) return;
  const done = Math.min(1, age / travel);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (done < 1) {
    ctx.beginPath();
    ctx.arc(x, y, reach * (closing ? 1 - done : done), 0, TAU);
    if (closing) ctx.rect(x + reach + 1, y - reach - 1, -2 * reach - 2, 2 * reach + 2);
    ctx.clip('evenodd');
  }
  // Effacement par paliers, comme des pixels, pas un fondu lisse
  const fade = Math.min(1, (LOOK.linger - since) / LOOK.fadeTime);
  ctx.globalAlpha = Math.ceil(fade * 5) / 5;
  const image = since < LOOK.hotTime ? crater.hot : crater.cool;
  const side = (image.width * reach) / radius;
  ctx.drawImage(image, x - side / 2, y - side / 2, side, side);
  ctx.restore();
}

/** Sous la horde : une vague de blocs de pierre qui se dressent au passage du front. */
export function drawBlocks(
  ctx: CanvasRenderingContext2D,
  quake: Quake,
  palette: RiftPalette,
): void {
  const { x, y, reach, base, travel, age, closing } = quake;
  const { ringEvery, every, width, height, time } = LOOK.blocks;
  const rings = Math.max(2, Math.round(reach / ringEvery));
  for (let ring = 1; ring <= rings; ring++) {
    const share = ring / rings;
    const t = (age - (closing ? 1 - share : share) * travel) / time;
    if (t <= 0 || t >= 1) continue;
    const r = reach * share - width / 2;
    // Plus espacés sur les grands cercles : la horde et l'XP restent visibles entre eux
    const count = Math.round((TAU * r * base) / (every * reach));
    const up = Math.sin(t * Math.PI);
    for (let k = 0; k < count; k++) {
      const luck = hash(k, ring);
      if (luck < 0.25) continue;
      const a = ((k + luck * 0.6) / count) * TAU;
      const w = Math.round(width * (0.6 + luck * 0.5));
      const h = Math.round(height * (0.35 + share * 0.65) * (0.5 + luck * 0.6) * up);
      const bx = Math.round(x + Math.cos(a) * r - w / 2);
      const by = Math.round(y + Math.sin(a) * r);
      ctx.fillStyle = palette.stone[2];
      ctx.fillRect(bx, by - h, w, h);
      ctx.fillStyle = palette.stone[1];
      ctx.fillRect(bx, by - h, Math.round(w * 0.6), h);
      ctx.fillStyle = palette.stone[0];
      ctx.fillRect(bx, by - h, w, Math.min(h, 4));
      // Lueur de la fissure au pied
      ctx.fillStyle = palette.jet[1];
      ctx.fillRect(bx, by, w, 3);
    }
  }
}

/** Par-dessus la horde : jets sur le bord, quand le front y arrive. */
export function drawRimJets(
  ctx: CanvasRenderingContext2D,
  quake: Quake,
  palette: RiftPalette,
): void {
  const { x, y, reach, travel, age, closing } = quake;
  if (closing) return;
  const { every, height, time } = LOOK.jets;
  const count = Math.round((TAU * reach) / every);
  for (let k = 0; k < count; k++) {
    const luck = hash(k, count);
    const t = (age - travel * (0.85 + luck * 0.3)) / time;
    if (t <= 0 || t >= 1) continue;
    const a = ((k + luck * 0.5) / count) * TAU;
    const h = height * (0.5 + luck * 0.7) * Math.sin(t * Math.PI);
    drawJet(ctx, x + Math.cos(a) * reach, y + Math.sin(a) * reach, h, 3, palette.jet);
  }
}
