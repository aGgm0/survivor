// Dessin de l'autre monde (cran IV) : le vide, l'île, et les annonces du Prince des démons.
import type { Camera } from '../../core/Camera';
import { clamp, lerp } from '../../core/math';
import { ABYSS, PRINCE } from '../../data/abyss';
import { ABYSS_LOOK, PRINCE_LOOK } from '../../data/feel';
import type { PrinceAbilitySystem } from '../../systems/PrinceAbilitySystem';
import type { WeaponRenderContext } from '../../weapons/WeaponBehavior';
import { renderFire } from '../../weapons/zone';
import type { Abyss } from './Abyss';
import { drawEmberRing } from './embers';

/** px en jeu d'un pixel dessiné */
const PX = 2;
/** px de falaise sous l'île */
const CLIFF = 130;
/** Taille du ciel en pixels dessinés : l'écran, plus de quoi glisser un peu */
const SKY = { w: 800, h: 520 };

type Rgb = readonly [number, number, number];

function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Bruit lisse : 4 coins au hasard, mélangés */
function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u;
  const low = hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u;
  return top * (1 - v) + low * v;
}

function fbm(x: number, y: number): number {
  return noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;
}

function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

const STONE = ['#33262f', '#3b2c36', '#2c2029', '#46323c'].map(rgb);
const JOINT = rgb('#1a1118');
const RIM = rgb('#8a5a5c');
const CRACK_HOT = rgb('#c8461e');
const CRACK_WARM = rgb('#8a2418');
const CRACK_DARK = rgb('#4e1a1c');
const ROCK = ['#4a2c34', '#38202a', '#2a1620', '#1c0e16'].map(rgb);
const VOID = ['#0b0308', '#1a060e', '#2e0a14', '#48101a', '#641820'].map(rgb);

/** Peint une image pixel par pixel, en rendant la main à chaque rangée (voir `prepare`). */
function* paint(
  w: number,
  h: number,
  color: (x: number, y: number) => Rgb | undefined,
): Generator<void, HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = color(x, y);
      if (!c) continue;
      const i = (y * w + x) * 4;
      image.data[i] = c[0];
      image.data[i + 1] = c[1];
      image.data[i + 2] = c[2];
      image.data[i + 3] = 255;
    }
    yield;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

interface Island {
  readonly canvas: HTMLCanvasElement;
  /** Son centre dans l'image */
  readonly center: number;
}

/** Île ronde de `radius` px, sa falaise dessous. */
function* paintIsland(radius: number, seed: number): Generator<void, Island> {
  const r = radius / PX;
  const size = Math.ceil((r + 14) * 2);
  const center = size / 2;
  const cliff = Math.min(CLIFF, radius * 0.7) / PX;
  const canvas = yield* paint(size, size + Math.ceil(cliff) + 10, (x, y) => {
    const dx = x - center + 0.5;
    const dy = y - center + 0.5;
    const d = Math.hypot(dx, dy);
    // Le bord dentelé dépasse toujours du cercle : le sol jouable est entier
    const a = Math.atan2(dy, dx);
    const edge = r + 2 + fbm(Math.cos(a) * 5 + seed, Math.sin(a) * 5 + seed) * 11;
    if (d < edge) {
      const crack = Math.abs(fbm(x / 46 + seed, y / 46) - 0.5);
      const near = (d / r) ** 2; // les fissures s'ouvrent vers le bord
      if (crack < near * 0.006) return CRACK_HOT;
      if (crack < 0.001 + near * 0.01) return CRACK_WARM;
      if (crack < 0.004 + near * 0.014) return CRACK_DARK;
      if (edge - d < 2.5) return RIM;
      const row = Math.floor(y / 16);
      const shift = (row % 2) * 8;
      const col = Math.floor((x + shift) / 16);
      if (y % 16 === 0 || (x + shift) % 16 < 1) return JOINT;
      if (hash(x * 0.7, y * 1.3) > 0.985) return JOINT;
      return STONE[Math.floor(hash(col + seed, row) * 3.3)];
    }
    // Falaise : sous le bord d'en bas, de plus en plus courte vers les côtés
    if (dy < 0 || Math.abs(dx) > r) return undefined;
    const under = dy - Math.sqrt(Math.max(0, (r + 6) ** 2 - dx * dx));
    const depth = cliff * (1 - (dx / r) ** 2) * (0.45 + 0.75 * fbm(x / 9 + seed, 3));
    if (under > depth) return undefined;
    const shade = under / cliff + (fbm(x / 6, y / 22 + seed) - 0.5) * 0.7;
    if (Math.abs(fbm(x / 14 + seed, y / 30) - 0.5) < 0.012 && under < depth * 0.6)
      return CRACK_WARM;
    return ROCK[clamp(Math.floor(shade * 4), 0, 3)];
  });
  return { canvas, center };
}

interface Rock extends Island {
  readonly x: number;
  readonly y: number;
  readonly bob: number;
}

/**
 * Les images de l'autre monde, peintes une seule fois. Le tout prend une demi-seconde environ :
 * `prepare` étale ce travail pendant le rituel, quelques ms par image affichée.
 */
export class AbyssRenderer {
  private sky: HTMLCanvasElement | null = null;
  private readonly islands: Island[] = [];
  private readonly rocks: Rock[] = [];
  private ready = false;
  private readonly work = this.build();

  prepare(budgetMs: number): void {
    const end = performance.now() + budgetMs;
    while (!this.ready && performance.now() < end) this.ready = this.work.next().done === true;
  }

  private *build(): Generator<void, void> {
    for (const r of ABYSS.radii) this.islands.push(yield* paintIsland(r, 2));
    this.sky = yield* paint(SKY.w, SKY.h, (x, y) => {
      const n = fbm(x / 110, y / 60) * 0.75 + (y / SKY.h) * 0.5 + (hash(x, y) - 0.5) * 0.03;
      return VOID[clamp(Math.floor(n * 5.2 - 0.9), 0, 4)];
    });
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      this.rocks.push({
        ...(yield* paintIsland(26 + hash(i, 4) * 70, i * 3.7 + 9)),
        x: Math.cos(a) * (800 + hash(i, 1) * 420),
        y: Math.sin(a) * (760 + hash(i, 2) * 300),
        bob: hash(i, 3) * 6,
      });
    }
  }

  /** Le vide, les rochers, l'île (et celle d'avant qui tombe). Remplace le sol du donjon. */
  render(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    abyss: Pick<Abyss, 'phase' | 'collapse' | 'radius' | 'collapseAt' | 'time'>,
    time: number,
  ): void {
    this.prepare(Infinity);
    ctx.imageSmoothingEnabled = false;
    const cx = (camera.left + camera.right) / 2;
    const cy = (camera.top + camera.bottom) / 2;
    // Le ciel bouge peu : il est loin
    const sx = clamp((cx - ABYSS.x) * 0.15, -160, 160);
    const sy = clamp((cy - ABYSS.y) * 0.15, -150, 150);
    if (this.sky) ctx.drawImage(this.sky, cx - SKY.w - sx, cy - SKY.h - sy, SKY.w * PX, SKY.h * PX);
    for (const r of this.rocks)
      put(ctx, r, r.x, r.y + Math.round(Math.sin(time * 0.8 + r.bob) * 5));
    const { phase, collapse } = abyss;
    const old = this.islands[phase - 1];
    const island = this.islands[phase];
    const falling = (abyss.time - abyss.collapseAt - ABYSS.collapse) / ABYSS_LOOK.fall;
    if (old && collapse < 1) {
      // Le bord tremble encore : l'île entière est là, l'anneau perdu vire au rouge
      put(ctx, old, Math.sin(time * 60) * 3, 0);
      this.renderClosing(ctx, abyss.radius, ABYSS.radii[phase - 1] ?? 0, time);
    } else {
      if (old && falling < 1) {
        ctx.globalAlpha = 1 - falling;
        put(ctx, old, 0, falling * falling * 420);
        ctx.globalAlpha = 1;
      }
      if (island) put(ctx, island, 0, 0);
    }
    renderEmbers(ctx, camera, time);
  }

  private renderClosing(
    ctx: CanvasRenderingContext2D,
    inner: number,
    outer: number,
    time: number,
  ): void {
    ctx.beginPath();
    ctx.arc(ABYSS.x, ABYSS.y, outer + 12, 0, Math.PI * 2);
    ctx.arc(ABYSS.x, ABYSS.y, inner, 0, Math.PI * 2, true);
    ctx.fillStyle = ABYSS_LOOK.lostColor;
    ctx.globalAlpha = ABYSS_LOOK.lostAlpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    drawEmberRing(ctx, ABYSS.x, ABYSS.y, inner, ABYSS_LOOK.edge, time);
  }
}

function put(ctx: CanvasRenderingContext2D, o: Island, x: number, y: number): void {
  ctx.drawImage(
    o.canvas,
    Math.round(ABYSS.x + x - o.center * PX),
    Math.round(ABYSS.y + y - o.center * PX),
    o.canvas.width * PX,
    o.canvas.height * PX,
  );
}

/** Braises qui montent du vide */
function renderEmbers(ctx: CanvasRenderingContext2D, camera: Camera, time: number): void {
  const w = camera.right - camera.left;
  const h = camera.bottom - camera.top;
  for (let i = 0; i < ABYSS_LOOK.embers; i++) {
    const speed = 30 + hash(i, 7) * 60;
    const x = hash(i, 8) * w + Math.sin(time + i) * 14;
    const y = h + 20 - ((time * speed + hash(i, 9) * (h + 40)) % (h + 40));
    ctx.fillStyle = i % 3 === 0 ? '#ffb060' : '#e8482a';
    const s = i % 4 === 0 ? 4 : 2;
    ctx.fillRect(Math.round((camera.left + x) / 2) * 2, Math.round((camera.top + y) / 2) * 2, s, s);
  }
}

/** Au sol, sous le boss : demi-cercle des Griffes, Failles, cercle de l'Éclipse, départ des Orbes. */
export function renderPrinceGround(
  ctx: CanvasRenderingContext2D,
  prince: PrinceAbilitySystem,
  rc: Pick<WeaponRenderContext, 'effects'>,
  boss: { readonly x: number; readonly y: number },
  time: number,
): void {
  const t = PRINCE_LOOK;
  const { clock, attack, startedAt, strikeAt } = prince;
  const progress = clamp((clock - startedAt) / (strikeAt - startedAt || 1), 0, 1);
  if (attack === 'rifts' || clock < prince.burnUntil) {
    const burning = attack !== 'rifts';
    prince.rifts.forEach((r, i) => {
      // L'annonce court de lui vers le bord ; tout le trait est là bien avant le coup
      const length = burning ? r.length : r.length * Math.min(1, progress * 2.5);
      crack(ctx, prince.riftX, prince.riftY, r.dirX, r.dirY, length, burning ? 1 : progress, i);
      if (!burning) return;
      const age = PRINCE.rifts.burn - (prince.burnUntil - clock);
      for (let d = t.flameStep / 2; d < r.length; d += t.flameStep)
        renderFire(
          ctx,
          rc,
          prince.riftX + r.dirX * d,
          prince.riftY + r.dirY * d,
          PRINCE.rifts.width / 2,
          age,
          prince.burnUntil - clock,
          i + Math.round(d),
        );
    });
  }
  if (attack === 'claws') {
    const a = Math.atan2(prince.clawDirY, prince.clawDirX);
    ctx.fillStyle = t.danger;
    for (const [radius, alpha] of [
      [PRINCE.claws.range, 0.22],
      [PRINCE.claws.range * progress, 0.3],
    ] as const) {
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, radius, a - Math.PI / 2, a + Math.PI / 2);
      ctx.fill();
    }
    ctx.globalAlpha = lerp(0.6, 1, progress);
    ctx.strokeStyle = t.danger;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, PRINCE.claws.range, a - Math.PI / 2, a + Math.PI / 2);
    ctx.closePath();
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
  }
  if (attack === 'orbs') drawEmberRing(ctx, boss.x, boss.y, lerp(130, 60, progress), t.look, time);
  if (attack === 'eclipse') {
    const r = t.eclipseRadius;
    ctx.globalAlpha = lerp(0.3, 0.75, progress);
    ctx.fillStyle = '#0b0308';
    ctx.beginPath();
    ctx.arc(prince.backX, prince.backY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    drawEmberRing(ctx, prince.backX, prince.backY, r, t.look, time);
    drawEmberRing(ctx, prince.backX, prince.backY, Math.max(8, r * progress), t.look, time);
  }
}

/** Par-dessus le boss : 3 entailles après les Griffes, bouclier quand il est intouchable. */
export function renderPrinceAbove(
  ctx: CanvasRenderingContext2D,
  prince: PrinceAbilitySystem,
  boss: { readonly x: number; readonly y: number; readonly shielded: boolean },
  time: number,
): void {
  const t = PRINCE_LOOK;
  if (boss.shielded) drawEmberRing(ctx, boss.x, boss.y - 56, 124, t.look, time);
  const age = (prince.clock - prince.slashedAt) / t.slashFor;
  if (age >= 1) return;
  const a = Math.atan2(prince.clawDirY, prince.clawDirX);
  const sweep = Math.min(1, age * 2.5) * Math.PI;
  for (let k = 0; k < 3; k++) {
    const r = PRINCE.claws.range * (0.55 + k * 0.2);
    const steps = Math.round((r * sweep) / 5);
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = k === 1 ? '#ffffff' : t.slash;
    for (let i = 0; i < steps; i++) {
      const b = a - Math.PI / 2 + (i / Math.max(1, steps)) * sweep;
      const s = 4 + Math.round(Math.sin((i / steps) * Math.PI) * 4);
      ctx.fillRect(
        Math.round((boss.x + Math.cos(b) * r) / 2) * 2,
        Math.round((boss.y + Math.sin(b) * r) / 2) * 2,
        s,
        s,
      );
    }
  }
  ctx.globalAlpha = 1;
}

/** Fissure en gros pixels : la largeur qui frappe, teintée, et un cœur qui zigzague. */
function crack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  length: number,
  heat: number,
  seed: number,
): void {
  const half = PRINCE.rifts.width / 2;
  ctx.globalAlpha = 0.16 + heat * 0.16;
  ctx.fillStyle = PRINCE_LOOK.danger;
  ctx.beginPath();
  ctx.moveTo(x - dirY * half, y + dirX * half);
  ctx.lineTo(x + dirX * length - dirY * half, y + dirY * length + dirX * half);
  ctx.lineTo(x + dirX * length + dirY * half, y + dirY * length - dirX * half);
  ctx.lineTo(x + dirY * half, y - dirX * half);
  ctx.fill();
  ctx.globalAlpha = 1;
  for (const [size, color] of [
    [10, '#1a0508'],
    [4, heat > 0.7 ? '#ffc060' : '#e8482a'],
  ] as const) {
    ctx.fillStyle = color;
    for (let d = 0; d < length; d += 6) {
      const off = (noise(d / 26, seed * 9) - 0.5) * half * 1.3;
      ctx.fillRect(
        Math.round((x + dirX * d - dirY * off - size / 2) / 2) * 2,
        Math.round((y + dirY * d + dirX * off - size / 2) / 2) * 2,
        size,
        size,
      );
    }
  }
}
