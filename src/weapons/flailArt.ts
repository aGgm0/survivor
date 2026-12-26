// Dessin du Fléau, une direction artistique par forme de l'arme (FLAIL_SKINS) : boule à piques ;
// Boule de démolition : grosse boule de fonte rivetée ; Comète : roche en fusion ; Fléau à trois
// têtes : Cerbère ; Hydre : têtes de serpent au bout de longs cous. Purement visuel.
// Chaque boule est peinte une seule fois dans une grille de pixels, puis copiée à la taille de sa
// hitbox. Toujours la même face, sauf les têtes vivantes, qui regardent là où elles frappent.

import { FLAIL_ART as ART, FLAIL_HEADS, type FlailSkin } from '../data/feel';
import { noise } from './orbArt';
import { hash } from './riftArt';

const TAU = Math.PI * 2;

/** Grille carrée de couleurs, centrée en 0 ('' : vide) */
class Grid {
  readonly side: number;
  private readonly cells: string[];

  constructor(readonly half: number) {
    this.side = half * 2 + 1;
    this.cells = Array.from({ length: this.side * this.side }, () => '');
  }

  get(x: number, y: number): string {
    if (Math.abs(x) > this.half || Math.abs(y) > this.half) return '';
    return this.cells[(y + this.half) * this.side + x + this.half] ?? '';
  }

  set(x: number, y: number, color: string): void {
    if (Math.abs(x) > this.half || Math.abs(y) > this.half) return;
    this.cells[(y + this.half) * this.side + x + this.half] = color;
  }

  each(paint: (x: number, y: number) => void): void {
    for (let y = -this.half; y <= this.half; y++)
      for (let x = -this.half; x <= this.half; x++) paint(x, y);
  }

  /** Trait sombre d'un pixel autour de tout ce qui est peint */
  outline(color: string): void {
    const edge: [number, number][] = [];
    this.each((x, y) => {
      if (this.get(x, y)) return;
      if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))
        edge.push([x, y]);
    });
    for (const [x, y] of edge) this.set(x, y, color);
  }

  /** Tournée de `angle` au plus proche pixel : le dessin reste sur sa grille, sans flou */
  toCanvas(angle: number): HTMLCanvasElement | null {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = this.side;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.each((x, y) => {
      const color = this.get(Math.round(x * cos + y * sin), Math.round(y * cos - x * sin));
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x + this.half, y + this.half, 1, 1);
    });
    return canvas;
  }
}

function spikes(grid: Grid, skin: FlailSkin, body: number): void {
  const { count, reach, width } = ART.spikes;
  const [dark = '', , , light = ''] = skin.steel;
  grid.each((x, y) => {
    const d = Math.hypot(x, y);
    const tip = body * reach;
    if (d < body * 0.7 || d > tip) return;
    const step = TAU / count;
    const a = Math.atan2(y, x);
    const off = a - Math.round(a / step) * step;
    const side = Math.sin(off) * d;
    if (Math.abs(side) <= (tip - d) * width + 0.4) grid.set(x, y, side < 0 ? light : dark);
  });
}

function sphere(grid: Grid, skin: FlailSkin, body: number): void {
  const { tones } = skin;
  grid.each((x, y) => {
    const nx = x / (body + 0.3);
    const ny = y / (body + 0.3);
    const turn = ((Math.atan2(ny, nx) / TAU) % 1) + 1;
    // Roche : bord irrégulier
    const bump = skin.head === 'molten' ? 0.8 + noise(turn % 1, 0, 9, 4) * 0.28 : 1;
    const flat = (nx * nx + ny * ny) / (bump * bump);
    if (flat > 1) return;
    const nz = Math.sqrt(1 - flat);
    const lit = Math.max(0, -nx * 0.5 - ny * 0.6 + nz * 0.62);
    const grain = noise((nx + 1) / 2, ny, 7, 9);
    const dither = (x + y) % 2 === 0 ? 0.07 : -0.07;
    const tone = Math.floor((lit * 0.85 + grain * 0.25 + dither) * tones.length);
    let color = tones[Math.max(0, Math.min(tones.length - 1, tone))] ?? '';
    if (skin.head === 'spikes') {
      // Une rainure de magie fait le tour de la boule
      if (Math.abs(ny * 0.92 + nx * 0.38 + nz * 0.1) < 0.09) color = skin.glow;
    } else if (skin.head === 'iron') {
      // Deux moitiés de fonte soudées par une bande rivetée
      const band = Math.abs(ny + 0.12 * nz);
      if (band < 0.2) color = skin.steel[band > 0.13 ? 0 : 1] ?? color;
      if (band < 0.07 && Math.abs(((x + 60) % 5) - 2) < 1) color = skin.steel[3] ?? color;
      else if (band >= 0.2 && grain > 0.68) color = skin.glow; // rouille
    } else if (skin.head === 'molten') {
      const crack = Math.abs(noise((nx + 1.2) / 2.4, ny * 0.9, 6, 21) - 0.5);
      if (crack < 0.03) color = skin.light;
      else if (crack < 0.075 || flat > 0.84) color = skin.glow;
    }
    grid.set(x, y, color);
  });
}

/** Agrandit ×2 en arrondissant les coins (Scale2x) : un petit dessin prend la finesse des autres. */
function smoothDouble(rows: readonly string[]): string[] {
  const at = (x: number, y: number) => rows[y]?.[x] ?? '.';
  const out: string[] = [];
  for (let y = 0; y < rows.length; y++) {
    let top = '';
    let low = '';
    for (let x = 0; x < (rows[y]?.length ?? 0); x++) {
      const p = at(x, y);
      const [u, r, l, d] = [at(x, y - 1), at(x + 1, y), at(x - 1, y), at(x, y + 1)];
      top += (l === u && l !== d && u !== r ? u : p) + (u === r && u !== l && r !== d ? r : p);
      low += (d === l && d !== r && l !== u ? l : p) + (r === d && r !== u && d !== l ? r : p);
    }
    out.push(top, low);
  }
  return out;
}

/** Pose un dessin en lettres (FLAIL_HEADS) au centre de la grille */
function stamp(grid: Grid, skin: FlailSkin, small: readonly string[]): void {
  const rows = smoothDouble(small);
  const width = rows[0]?.length ?? 0;
  rows.forEach((row, j) => {
    [...row].forEach((key, i) => {
      const color = skin.palette?.[key];
      if (color) grid.set(i - Math.floor(width / 2), j - Math.floor(rows.length / 2), color);
    });
  });
}

function paint(skin: FlailSkin, open: boolean): Grid {
  const { body } = ART;
  const grid = new Grid(Math.ceil(body * ART.margin));
  if (skin.beast) {
    const { open: jaws, closed } = FLAIL_HEADS[skin.beast];
    stamp(grid, skin, open ? jaws : closed);
    return grid;
  }
  if (skin.head === 'spikes') spikes(grid, skin, body);
  sphere(grid, skin, body);
  if (skin.head === 'spikes') {
    // Une pique pointée vers nous, au milieu
    const [dark = '', , mid = '', light = ''] = skin.steel;
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++) {
        const d = Math.abs(x) + Math.abs(y);
        if (d <= 3) grid.set(x, y, d === 3 ? skin.edge : d === 0 ? light : x + y < 0 ? mid : dark);
      }
  }
  grid.outline(skin.edge);
  return grid;
}

const grids = new Map<FlailSkin, [Grid, Grid]>();
const images = new Map<FlailSkin, Map<number, HTMLCanvasElement | null>>();

/** Dessine une boule de rayon `radius` px. `angle`, `open` : têtes vivantes (regard, gueule). */
export function drawHead(
  ctx: CanvasRenderingContext2D,
  skin: FlailSkin,
  x: number,
  y: number,
  radius: number,
  angle: number,
  open: boolean,
): void {
  if (typeof document === 'undefined') {
    ctx.fillStyle = skin.light;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
    return;
  }
  const turns = skin.beast ? ART.turns : 1;
  const turn = ((Math.round((angle / TAU) * turns) % turns) + turns) % turns;
  const isOpen = open && skin.beast !== undefined;
  let known = images.get(skin);
  if (!known) images.set(skin, (known = new Map()));
  const key = turn * 2 + (isOpen ? 1 : 0);
  let image = known.get(key);
  if (image === undefined) {
    let pair = grids.get(skin);
    if (!pair) grids.set(skin, (pair = [paint(skin, false), paint(skin, true)]));
    image = pair[isOpen ? 1 : 0].toCanvas((turn / turns) * TAU);
    known.set(key, image);
  }
  if (!image) return;
  const scale = skin.beast ? ART.beastScale : 1;
  const side = (image.width * radius * scale) / ART.body;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, Math.round(x - side / 2), Math.round(y - side / 2), side, side);
}

/** Traînée le long de l'arc parcouru, sous la horde : souffle, poussière, flammes ou venin. */
export function drawFlailTrail(
  ctx: CanvasRenderingContext2D,
  skin: FlailSkin,
  cx: number,
  cy: number,
  angle: number,
  back: number,
  length: number,
  radius: number,
  power: number,
  time: number,
): void {
  const { trail } = skin;
  const { trailPixel: p, trailStep } = ART;
  const steps = Math.floor((radius * trail.length * Math.min(1.5, power)) / trailStep);
  const tick = Math.floor(time * 15) % 997;
  for (let k = steps; k >= 1; k--) {
    const t = k / steps;
    const wobble = (hash(k + tick, 3) - 0.5) * radius * trail.jitter * t;
    const a = angle + (back * k * trailStep) / Math.max(length, 1);
    const r = length + wobble;
    const size = Math.max(p, Math.round((radius * 1.5 * (1 - t) * trail.width) / p) * p);
    ctx.globalAlpha = trail.alpha * (1 - t) + 0.06;
    ctx.fillStyle = trail.colors[Math.floor(t * trail.colors.length)] ?? '';
    ctx.fillRect(
      Math.round(cx + Math.cos(a) * r - size / 2),
      Math.round(cy + Math.sin(a) * r - size / 2),
      size,
      size,
    );
  }
  ctx.globalAlpha = 1;
}
