// Fond de l'écran d'accueil : les montagnes du monde du Prince des démons sous l'éclipse.
// Peint une seule fois, puis animé dans une petite image de 640 × 360 agrandie ×2 (dessiné
// directement à l'écran, un zoom non entier laissait des rayures).
import { clamp } from '../core/math';
import { fbm, hash, noise, paint, rgb, type Rgb } from '../core/pixelPaint';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/Renderer';
import { MENU_BACKDROP, type Mountain, type MountainKind, type Peak } from '../data/sprites';

const { px: PX, sun: SUN, ridges: RIDGES, mist: MIST, life: LIFE } = MENU_BACKDROP;
const { embers: EMBERS, emberColors: EMBER_COLORS } = MENU_BACKDROP;
const W = LOGICAL_WIDTH / PX;
const H = LOGICAL_HEIGHT / PX;

const SKY = MENU_BACKDROP.sky.map(rgb);

type Ridge = Omit<(typeof RIDGES)[number], 'peaks' | 'mountains'> & {
  readonly peaks: readonly Peak[];
  readonly mountains: readonly Mountain[];
};

const pick = (tints: readonly Rgb[], v: number): Rgb | undefined =>
  tints[clamp(Math.floor(v), 0, tints.length - 1)];

/** Le ciel : nuages en bandes, plus clairs autour de l'éclipse et vers le fond du vide */
function skyColor(x: number, y: number): Rgb | undefined {
  const d = Math.hypot(x - SUN.x, (y - SUN.y) * 1.15);
  const glow = Math.max(0, 1 - d / 250);
  const clouds = fbm(x / 95 + 4, y / 26);
  const depth = Math.max(0, (y - H * 0.55) / H);
  const v = clouds * 4.2 + glow * glow * 3.6 + depth * 4.4 - 1.5 + (hash(x, y) - 0.5) * 0.25;
  return SKY[clamp(Math.floor(v), 0, SKY.length - 1)];
}

/** Demi-largeur (part de `half`) d'une montagne à la part `t` de sa hauteur (0 : pied, 1 : sommet) */
const PROFILES: Readonly<Record<MountainKind, (t: number) => number>> = {
  peak: (t) => (1 - t) ** 1.2,
  // Un pied étalé, puis un fût presque droit
  needle: (t) => 0.62 * (1 - t) ** 3.5 + 0.38 * (1 - t) ** 0.6,
  // Éboulis, falaise droite, sommet plat
  mesa: (t) => (t < 0.45 ? 1 - t * 0.95 : 0.55 - (t - 0.45) * 0.12),
  horn: (t) => (1 - t) ** 0.85,
};

/** Une montagne au point (x, up) : `side` de -1 (bord gauche) à 1 (bord droit), ou null si dehors */
function sideOf(m: Mountain, x: number, up: number): number | null {
  const chips = noise(x / 4 + m.x, 7) * 4;
  const top = m.h - (m.kind === 'mesa' ? chips * 0.7 : 0);
  if (up > top) return null;
  const t = clamp(up / m.h, 0, 1);
  const half = m.half * PROFILES[m.kind](t);
  // Bords ébréchés, moins sur une montagne étroite : une aiguille resterait molle
  const rough = (noise(up / 5 + m.x, 4) - 0.5) * Math.min(7, half * 0.35);
  const side = (x - m.x - (m.lean ?? 0) * t * t + rough) / Math.max(half, 0.5);
  return Math.abs(side) <= 1 ? side : null;
}

/** Teinte de la roche (0 : ombre, 3 : crête éclairée) : chaque sorte de montagne a la sienne */
function rockShade(m: Mountain, x: number, up: number, side: number): number {
  const t = up / m.h;
  const toSun = m.x < SUN.x ? 1 : -1;
  // Une arête zigzague du sommet au pied : une face au soleil, l'autre à l'ombre
  const ridge = (noise(up / 9 + m.x, 11) - 0.5) * 0.9 * (1 - t);
  const face = (side - ridge) * toSun > 0 ? 1.9 : 0.8;
  const grain = noise(x / 5 + m.x, up / 5) - 0.5;
  switch (m.kind) {
    case 'mesa': {
      // Couches de roche à plat ; éboulis plus sombre dessous
      const layer = noise(up / 3.2 + noise(x / 30, m.x) * 2, m.x) - 0.5;
      return (t < 0.45 ? 0.7 : 1.5) + layer * 2.4 + side * toSun * 0.7 + (m.h - up < 5 ? 1.2 : 0);
    }
    case 'needle':
      // Cannelures verticales
      return 1.3 + side * toSun * 1.1 + (noise(x / 2.2 + m.x, up / 40) - 0.5) * 2;
    case 'horn': {
      // Anneaux de corne, courbés avec elle
      const ring = (up + side * side * 9) % 11 < 2 ? -0.9 : 0;
      return 1.5 + side * toSun * 1.3 + ring + grain * 0.8;
    }
    case 'peak': {
      // Grandes facettes, et de la cendre claire près du sommet
      const facet = noise((x + up * toSun * 0.7) / 13 + m.x, up / 19) - 0.5;
      const ash = t > 0.68 + (noise(x / 4, m.x) - 0.5) * 0.3 && face > 1 ? 1.1 : 0;
      return face + facet * 1.5 + ash;
    }
  }
}

/** Crête des pics du fond en x : une seule ligne ébréchée pour toute la chaîne */
function crestAt(ridge: Ridge, x: number): number {
  if (ridge.peaks.length === 0) return 0;
  let up = 0;
  for (const p of ridge.peaks) up = Math.max(up, p.h * (1 - Math.abs(x - p.x) / p.half));
  return up + noise(x / 11 + ridge.seed, 3) * 12 + noise(x / 3.5 + ridge.seed, 7) * 5;
}

/** Teinte des pics du fond : versant au soleil, arêtes en biais, liseré sur la crête */
function crestShade(ridge: Ridge, tops: readonly number[], x: number, up: number): number {
  const toSun = x < SUN.x ? 1 : -1;
  // `tops` a 4 px de marge de chaque côté
  const slope = ((tops[x + 4 - 4 * toSun] ?? 0) - (tops[x + 4 + 4 * toSun] ?? 0)) / 8;
  const spur = noise((x + up * 0.5) / 7 + ridge.seed, up / 34) - 0.5;
  const rim = (tops[x + 4] ?? 0) - up < 1.5 && slope > -0.2 ? 1.6 : 0;
  return 1.3 + clamp(slope, -1, 1) * 0.9 + spur * 2.4 + rim;
}

/** Une chaîne de montagnes, la dernière de la liste devant ; pied noyé dans la brume rouge */
function* paintRidge(ridge: Ridge): Generator<void, HTMLCanvasElement> {
  const tints = ridge.colors.map(rgb);
  const { mountains } = ridge;
  const tops = Array.from({ length: W + 8 }, (_, i) => crestAt(ridge, i - 4));
  return yield* paint(W, H, (x, y) => {
    const up = ridge.base - y;
    let color: Rgb | undefined;
    for (let i = mountains.length - 1; i >= 0 && !color; i--) {
      const m = mountains[i];
      const side = m && up >= 0 ? sideOf(m, x, up) : null;
      if (!m || side === null) continue;
      color = pick(tints, rockShade(m, x, up, side));
    }
    if (!color && up < (tops[x + 4] ?? 0)) color = pick(tints, crestShade(ridge, tops, x, up));
    // Collines basses entre les montagnes
    const hill = noise(x / 24 + ridge.seed, 3) * 22 + noise(x / 6 + ridge.seed, 5) * 6;
    if (!color && up < hill) color = pick(tints, 0.4 + noise(x / 5, y / 4) * 1.3);
    if (!color) return undefined;
    // Brume : par paliers tramés, de plus en plus épaisse vers le pied
    const clear = up / ridge.fog + (hash(x, y) - 0.5) * 0.3 + (fbm(x / 40 + ridge.seed, 1) - 0.5);
    return clear < 1 ? pick(SKY, ridge.fogTint + 1 - clear) : color;
  });
}

/** Ombres des nuages : la même image se répète en x, pour glisser sans raccord */
function* paintPatches(
  color: string,
  seed: number,
  from: number,
): Generator<void, HTMLCanvasElement> {
  const tint = rgb(color);
  const at = (x: number, y: number) => fbm((x + y * 0.6) / 70 + seed, y / 34 + seed);
  return yield* paint(W, H, (x, y) => {
    // Fondu entre le motif et lui-même décalé d'une largeur : les deux bords se rejoignent
    const u = x / W;
    const v = at(x, y) * (1 - u) + at(x - W, y) * u;
    // Bord tramé : pas de dégradé lisse
    return v + (hash(x, y) - 0.5) * 0.05 > from ? tint : undefined;
  });
}

/** Une image vide de la taille du paysage */
function layer(): CanvasRenderingContext2D | null {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  return canvas.getContext('2d');
}

export class MenuBackdrop {
  private sky: HTMLCanvasElement | null = null;
  /** Une image par chaîne, de la plus lointaine à la plus proche : la brume passe entre elles */
  private readonly ridges: HTMLCanvasElement[] = [];
  private frame: CanvasRenderingContext2D | null = null;
  /** Image de travail : une chaîne et l'ombre qui passe dessus */
  private lit: CanvasRenderingContext2D | null = null;
  private shade: HTMLCanvasElement | null = null;
  /** Crête de chaque chaîne du fond (y par colonne) */
  private readonly crests: number[][] = [];
  private readonly work = this.build();
  /** Temps du menu où le décor a fini d'être peint (il apparaît en fondu) */
  private readyAt: number | null = null;

  private *build(): Generator<void, void> {
    this.sky = yield* paint(W, H, skyColor);
    for (const ridge of RIDGES) this.ridges.push(yield* paintRidge(ridge));
    this.shade = yield* paintPatches(LIFE.shade.color, 5, LIFE.shade.from);
    for (const ridge of RIDGES)
      this.crests.push(
        Array.from({ length: W }, (_, x) => Math.ceil(ridge.base - crestAt(ridge, x))),
      );
    this.lit = layer();
    this.frame = layer();
  }

  /** Une chaîne du fond : ombre des nuages qui glisse sur ses pentes, cendre au vent */
  private drawLiving(
    ctx: CanvasRenderingContext2D,
    image: HTMLCanvasElement,
    n: number,
    time: number,
  ): void {
    const { lit, shade } = this;
    const ridge = RIDGES[n];
    const crest = this.crests[n];
    if (!lit || !shade || !ridge || !crest) return;
    lit.globalCompositeOperation = 'copy';
    lit.drawImage(image, 0, 0);
    // Seulement sur la roche déjà peinte
    lit.globalCompositeOperation = 'source-atop';
    const x = Math.floor((time * LIFE.shade.speed + n * 230) % W);
    lit.globalAlpha = LIFE.shade.alpha;
    lit.drawImage(shade, x, 0);
    lit.drawImage(shade, x - W, 0);
    lit.globalAlpha = 1;
    ctx.drawImage(lit.canvas, 0, 0);
    drawPlumes(ctx, ridge, crest, time);
  }

  /** Dessine le paysage au temps `time` (s) ; quelques ms de peinture par image au début. */
  render(ctx: CanvasRenderingContext2D, time: number): void {
    if (this.readyAt === null) {
      const end = performance.now() + MENU_BACKDROP.paintBudget;
      while (this.readyAt === null && performance.now() < end)
        if (this.work.next().done) this.readyAt = time;
      if (this.readyAt === null) return;
    }
    // Retour au menu : `time` repart de zéro, le décor est déjà prêt
    if (time < this.readyAt) this.readyAt = -Infinity;
    const { sky, frame } = this;
    if (!sky || !frame) return;
    frame.drawImage(sky, 0, 0);
    drawSun(frame, time);
    for (let i = 0; i < this.ridges.length; i++) {
      const image = this.ridges[i];
      const ridge = RIDGES[i];
      if (!image || !ridge) continue;
      if (ridge.peaks.length > 0) this.drawLiving(frame, image, i, time);
      else frame.drawImage(image, 0, 0);
      // Pas devant la plus proche : elle ferme l'image, bien sombre
      if (i < this.ridges.length - 1) drawMist(frame, ridge, i, time);
    }
    drawEmbers(frame, time);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = clamp((time - this.readyAt) / MENU_BACKDROP.fadeIn, 0, 1);
    ctx.drawImage(frame.canvas, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    ctx.restore();
  }
}

/** Cendre arrachée aux grands sommets par le vent : des traînées qui s'effilochent */
function drawPlumes(
  ctx: CanvasRenderingContext2D,
  ridge: (typeof RIDGES)[number],
  crest: readonly number[],
  time: number,
): void {
  const { grains, minHeight, length, pace, color } = LIFE.plume;
  ctx.fillStyle = color;
  for (const p of ridge.peaks) {
    if (p.h < minHeight || p.x < 0 || p.x >= W) continue;
    const top = crest[p.x] ?? 0;
    // Rafales : la traînée s'allonge puis retombe
    const gust = 0.45 + 0.55 * noise(time * 0.35 + p.x, 2);
    for (let i = 0; i < grains; i++) {
      const age = (time * pace * (0.7 + hash(i, p.x) * 0.6) + hash(p.x, i)) % 1;
      if (hash(i, 5) < age * 0.8) continue; // de moins en moins de grains
      const x = p.x + age * length * gust;
      const y = top - 1 - age * 9 + Math.sin(age * 7 + i) * 2.5 * age + hash(i, 9) * 4;
      ctx.globalAlpha = 0.75 * (1 - age);
      ctx.fillRect(Math.round(x), Math.round(y), i % 3 === 0 ? 3 : 2, 1);
    }
  }
  ctx.globalAlpha = 1;
}

/** L'éclipse : un disque noir et sa couronne de flammes, qui bouge lentement */
function drawSun(ctx: CanvasRenderingContext2D, time: number): void {
  const { x, y, radius, corona, step } = SUN;
  // Image par image, comme un sprite : la couronne ne glisse pas en continu
  const t = Math.floor(time * step) / step;
  for (let k = 0; k < corona.length; k++) {
    const ring = corona[k];
    if (!ring) continue;
    ctx.fillStyle = ring.color;
    const reach = radius + ring.size * 2;
    for (let dy = -reach; dy <= reach; dy++) {
      // Demi-largeur de la rangée, avec un bord de flammes
      const flameL = noise(dy / 5 + 40, t * 0.9 + k * 3);
      const flameR = noise(dy / 5 + 90, t * 0.9 + k * 3);
      const r = radius + ring.size;
      const inside = r * r - dy * dy;
      if (inside <= 0) continue;
      const base = Math.sqrt(inside);
      const l = Math.round(base + (flameL - 0.4) * ring.size);
      const w = Math.round(base + (flameR - 0.4) * ring.size);
      if (l + w > 0) ctx.fillRect(x - l, y + dy, l + w, 1);
    }
  }
  ctx.fillStyle = SUN.color;
  for (let dy = -radius; dy <= radius; dy++) {
    const half = Math.round(Math.sqrt(radius * radius - dy * dy));
    ctx.fillRect(x - half, y + dy, half * 2, 1);
  }
}

/** Nappes de brume qui glissent au pied d'une chaîne, une rangée sur deux dans l'autre sens */
function drawMist(ctx: CanvasRenderingContext2D, ridge: Ridge, n: number, time: number): void {
  ctx.fillStyle = MENU_BACKDROP.sky[ridge.fogTint + 1] ?? '';
  ctx.globalAlpha = MIST.alpha;
  const drift = time * MIST.speed * (n + 1) * (n % 2 ? -1 : 1);
  for (let y = ridge.base - ridge.fog - MIST.above; y < ridge.base; y += 2) {
    // Plus dense en bas : les nappes du haut sont de fines traînées
    const need = 0.72 - ((y - ridge.base + ridge.fog + MIST.above) / (ridge.fog + 20)) * 0.35;
    let from = -1;
    for (let x = 0; x <= W; x += 2) {
      const inside = x < W && noise((x + drift) / 46 + n * 20, y / 7) > need;
      if (inside && from < 0) from = x;
      if (inside || from < 0) continue;
      ctx.fillRect(from, y, x - from, 2);
      from = -1;
    }
  }
  ctx.globalAlpha = 1;
}

function drawEmbers(ctx: CanvasRenderingContext2D, time: number): void {
  for (let i = 0; i < EMBERS; i++) {
    const speed = 8 + hash(i, 7) * 20;
    const x = hash(i, 8) * W + Math.sin(time * 0.7 + i) * 9;
    const y = H + 8 - ((time * speed + hash(i, 9) * (H + 16)) % (H + 16));
    // Elles s'éteignent en montant
    if (y < H * hash(i, 10) * 0.7) continue;
    ctx.fillStyle = EMBER_COLORS[i % 3] ?? '';
    const size = i % 6 === 0 ? 2 : 1;
    ctx.fillRect(Math.round(x), Math.round(y), size, size);
  }
}
