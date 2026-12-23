// Visuel de la Nova solaire (ulti du Pyromancien) : la nuit s'étend avec l'onde, bordée de langues
// de feu, autour d'un soleil noir ; elle se referme avec le retour, puis une couronne de flammes
// brûle au bout de la course. Dessin seul : dégâts et zones restent dans aura.ts.
//
// L'effet est peint case par case dans une petite image (1 case = `pixel` px), agrandie sans
// lissage : tous ses pixels ont la même taille et les bords sont nets, quelle que soit la portée.
// La grille est calée sur le monde, pour que rien ne grouille quand la caméra avance.

import { clamp, Rng } from '../core/math';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/Renderer';
import { SOLAR_NOVA_LOOK as LOOK } from '../data/feel';

const TAU = Math.PI * 2;
const PX = LOOK.pixel;
/** px peints autour de l'écran : le tremblement de la caméra ne découvre jamais un bord vide */
const MARGIN = 16;
const COLS = Math.ceil((LOGICAL_WIDTH + MARGIN * 2) / PX) + 1;
const ROWS = Math.ceil((LOGICAL_HEIGHT + MARGIN * 2) / PX) + 1;
/** Pas d'angle dans un tour (puissance de 2 : le tour se boucle avec un masque) */
const ANGLES = 2048;
const QUARTER = ANGLES / 4;
/** Côté des tables d'un quart de cercle, en cases : 1 200 px, plus que la plus grande portée */
const TABLE = Math.ceil(1200 / PX);
/** Côté du bruit de surface (se répète), en cases */
const NOISE_SIZE = 128;
const NOISE_MASK = NOISE_SIZE - 1;
const LATTICE_MASK = 4095;

/** Couleur « #rrggbb » en entier pour un Uint32Array d'ImageData (octets R, V, B, A) */
function pack(hex: string, alpha = 1): number {
  const v = parseInt(hex.slice(1), 16);
  const a = Math.round(alpha * 255);
  return ((a << 24) | ((v & 0xff) << 16) | (v & 0xff00) | (v >> 16)) >>> 0;
}

const FLAME = LOOK.flameColors.map((c) => pack(c));
const [WHITE = 0, YELLOW = 0, ORANGE = 0, RED = 0, DARK = 0] = FLAME;
const NIGHT = pack(LOOK.nightColor, LOOK.nightAlpha);
const DISC = pack(LOOK.nightColor);

/** Couleur d'une flamme selon sa chaleur (1 au pied, 0 à la pointe) ; 0 : rien */
function flameColor(heat: number): number {
  if (heat > 0.84) return WHITE;
  if (heat > 0.64) return YELLOW;
  if (heat > 0.4) return ORANGE;
  if (heat > 0.17) return RED;
  return heat > 0 ? DARK : 0;
}

/** État de l'onde à dessiner ; un seul objet réutilisé (pas d'allocation par image) */
export interface SolarNovaFrame {
  /** Joueur (centre de l'écran) */
  playerX: number;
  playerY: number;
  /** s depuis le départ de l'onde */
  age: number;
  /** px : portée de l'onde */
  reach: number;
  /** s de l'aller et du retour */
  travel: number;
  back: number;
}

/** Rayon du front (px) : là où l'onde touche ; -1 quand l'onde est finie. */
export function solarFront(f: Readonly<SolarNovaFrame>): number {
  if (f.age < 0 || f.age > f.travel + f.back) return -1;
  if (f.age <= f.travel) return (f.reach * f.age) / f.travel;
  return f.reach * (1 - (f.age - f.travel) / f.back);
}

class SolarNovaPainter {
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  /** Distance (px) et angle d'une case au centre, pour un quart de cercle */
  private readonly dist = new Float32Array(TABLE * TABLE);
  private readonly angle = new Uint16Array(TABLE * TABLE);
  private readonly lattice = new Float32Array(LATTICE_MASK + 1);
  private readonly noise = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  /** Longueur des flammes par angle : front (ou anneau), et couronne du soleil noir */
  private readonly tongues = new Float32Array(ANGLES);
  private readonly corona = new Float32Array(ANGLES);
  /** Case du monde en haut à gauche de l'image */
  private left = 0;
  private top = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
  ) {
    canvas.width = COLS;
    canvas.height = ROWS;
    this.image = ctx.createImageData(COLS, ROWS);
    this.pixels = new Uint32Array(this.image.data.buffer);
    for (let y = 0; y < TABLE; y++) {
      for (let x = 0; x < TABLE; x++) {
        this.dist[y * TABLE + x] = Math.hypot(x, y) * PX;
        this.angle[y * TABLE + x] = Math.floor((Math.atan2(y, x) / TAU) * ANGLES);
      }
    }
    const rng = new Rng(99); // toujours le même feu : rien à voir avec l'aléatoire du jeu
    for (let i = 0; i < this.lattice.length; i++) this.lattice[i] = rng.next();
    this.addNoise(16, 0.5, 0);
    this.addNoise(8, 0.3, 1000);
    this.addNoise(4, 0.2, 2000);
  }

  /** Ajoute au bruit de surface une couche de bosses de `step` cases, de poids `weight`. */
  private addNoise(step: number, weight: number, salt: number): void {
    const g = NOISE_SIZE / step;
    const at = (x: number, y: number): number =>
      this.lattice[((y % g) * g + (x % g) + salt) & LATTICE_MASK] ?? 0;
    for (let y = 0; y < NOISE_SIZE; y++) {
      for (let x = 0; x < NOISE_SIZE; x++) {
        const gx = Math.floor(x / step);
        const gy = Math.floor(y / step);
        const u = (x % step) / step;
        const v = (y % step) / step;
        const top = at(gx, gy) * (1 - u) + at(gx + 1, gy) * u;
        const bottom = at(gx, gy + 1) * (1 - u) + at(gx + 1, gy + 1) * u;
        const i = y * NOISE_SIZE + x;
        this.noise[i] = (this.noise[i] ?? 0) + (top * (1 - v) + bottom * v) * weight;
      }
    }
  }

  /** Bruit (0 à 1) à `k` bosses qui fait le tour du cercle sans raccord et change avec `time`. */
  private around(a: number, k: number, time: number, salt: number): number {
    // Décalage propre à chaque bruit : sinon leurs bosses s'alignent et font une pointe à 3 h
    const p = (((a + salt * 397) & (ANGLES - 1)) / ANGLES) * k;
    const i = Math.floor(p);
    const u = p - i;
    const s = u * u * (3 - 2 * u);
    const t = Math.floor(time);
    const tu = time - t;
    const i0 = (i % k) * 37 + salt * 613;
    const i1 = ((i + 1) % k) * 37 + salt * 613;
    const z0 = t * 101;
    const z1 = z0 + 101;
    const l = this.lattice;
    const now = (l[(i0 + z0) & 4095] ?? 0) * (1 - s) + (l[(i1 + z0) & 4095] ?? 0) * s;
    const next = (l[(i0 + z1) & 4095] ?? 0) * (1 - s) + (l[(i1 + z1) & 4095] ?? 0) * s;
    return now * (1 - tu) + next * tu;
  }

  /** Efface l'image et la cale sur l'écran (la caméra est toujours centrée sur le joueur). */
  begin(playerX: number, playerY: number): void {
    this.left = Math.floor((playerX - LOGICAL_WIDTH / 2 - MARGIN) / PX);
    this.top = Math.floor((playerY - LOGICAL_HEIGHT / 2 - MARGIN) / PX);
    this.pixels.fill(0);
  }

  /** Pose l'image dans le monde. */
  end(ctx: CanvasRenderingContext2D): void {
    this.ctx.putImageData(this.image, 0, 0);
    ctx.drawImage(this.canvas, this.left * PX, this.top * PX, COLS * PX, ROWS * PX);
  }

  /** La nuit, les langues de feu du front, et le soleil noir sous le joueur. */
  wave(f: Readonly<SolarNovaFrame>, front: number): void {
    const { age } = f;
    const going = age <= f.travel;
    const { burst, out, back, core } = LOOK;
    // Départ violent : flammes bien plus longues pendant les premiers instants
    const surge = going ? 1 - clamp((age - burst.start) / burst.time, 0, 1) : 0;
    const base = going ? out.base + surge * burst.base : back.base;
    const amp = going ? out.amp + surge * burst.amp : back.amp;
    // Plus le cercle est grand, plus les flammes sont nombreuses (elles gardent leur largeur)
    const big = clamp(front / 400, 0, 1);
    let longest = 0;
    for (let a = 0; a < ANGLES; a++) {
      const n =
        this.around(a, 22, age * 9, 1) * (0.55 - big * 0.2) +
        this.around(a, 61, age * 13, 2) * 0.35 +
        this.around(a, 149, age * 16, 3) * (0.1 + big * 0.2);
      const m = clamp((n - 0.32) / 0.42, 0, 1); // contraste : de vraies langues, avec des creux
      const length = base + amp * m * m;
      this.tongues[a] = length;
      if (length > longest) longest = length;
      const spike = this.around(a, 18, age * 14, 5);
      this.corona[a] = core.corona + (core.spike + surge * burst.spike) * spike ** 3;
    }
    // Le soleil noir : la charge le contracte d'un coup, il rebondit, puis se ferme avec l'onde
    const charge = clamp(age / core.chargeTime, 0, 1);
    const bounce = 1 - clamp((age - core.chargeTime) / core.bounceTime, 0, 1);
    const closing = clamp((age - f.travel - f.back + core.closeTime) / core.closeTime, 0, 1);
    const open =
      charge < 1
        ? core.chargeRadius + (core.radius - core.chargeRadius) * charge
        : core.radius + core.bounce * bounce;
    const sun = open * (1 - closing * 0.6);
    const sunLimit = sun + core.corona + core.spike + surge * burst.spike;

    const cx = Math.floor(f.playerX / PX) - this.left;
    const cy = Math.floor(f.playerY / PX) - this.top;
    const { pixels, dist, angle, tongues, corona, noise } = this;
    const rim = LOOK.frontWidth;
    const limit = Math.max(sun, going ? front : Math.min(f.reach, front + longest));
    const span = Math.min(TABLE - 1, Math.ceil(Math.max(limit, going ? 0 : sunLimit) / PX) + 1);
    const y1 = Math.min(ROWS - 1, cy + span);
    const x1 = Math.min(COLS - 1, cx + span);
    for (let y = Math.max(0, cy - span); y <= y1; y++) {
      const dy = y - cy;
      const row = (dy < 0 ? -dy : dy) * TABLE;
      const noiseRow = ((y + this.top) & NOISE_MASK) * NOISE_SIZE;
      for (let x = Math.max(0, cx - span); x <= x1; x++) {
        const dx = x - cx;
        const q = row + (dx < 0 ? -dx : dx);
        const r = dist[q] ?? 0;
        if (r < sun) {
          pixels[y * COLS + x] = r < sun - core.rim ? DISC : WHITE;
          continue;
        }
        if (r > limit && (going || r > sunLimit)) continue;
        const a = fullTurn(angle[q] ?? 0, dx, dy);
        const grain = noise[noiseRow + ((x + this.left + 40) & NOISE_MASK)] ?? 0;
        let color = r <= front ? NIGHT : 0;
        const d = going ? front - r : r - front;
        if (d >= 0 && r <= f.reach) {
          if (d < rim) color = WHITE;
          else {
            const h = 1 - d / (tongues[a] ?? 1);
            if (h > 0) color = flameColor(h - grain * 0.35 * (1 - h)) || color;
          }
        }
        if (r < sunLimit && !(d >= 0 && d < rim)) {
          const h = 1 - (r - sun) / (corona[a] ?? 1);
          if (h > 0) color = flameColor(h - grain * 0.3 * (1 - h)) || color;
        }
        if (color) pixels[y * COLS + x] = color;
      }
    }
  }

  /**
   * Couronne de flammes posée au sol : pied au bord intérieur de la bande qui brûle, seules les
   * pointes en sortent un peu. `left` : s avant sa fin ; `age` : s depuis sa pose.
   */
  ring(x: number, y: number, radius: number, width: number, age: number, left: number): void {
    const look = LOOK.ring;
    const inner = radius - width / 2;
    const fading = 1 - clamp(left / look.fade, 0, 1);
    const life = clamp(0.3 + age / look.rise, 0, 1) * (1 - fading);
    for (let a = 0; a < ANGLES; a++) {
      const n = this.around(a, 83, age * 6, 11) * 0.6 + this.around(a, 211, age * 9, 12) * 0.4;
      const m = clamp((n - 0.3) / 0.45, 0, 1);
      // Elle s'éteint par morceaux, pas partout en même temps
      const hole = fading * width * 0.6 * this.around(a, 40, 0, 13);
      this.tongues[a] = width * (look.base + look.amp * m) * life - hole;
    }
    const outer = inner + width * (look.base + look.amp);
    const cx = Math.floor(x / PX) - this.left;
    const cy = Math.floor(y / PX) - this.top;
    const drift = Math.floor(age * 12);
    const { pixels, dist, angle, tongues, noise } = this;
    for (let j = 0; j < ROWS; j++) {
      const dy = j - cy;
      const ay = dy < 0 ? -dy : dy;
      if (ay >= TABLE) continue;
      const noiseRow = ((j + this.top - drift) & NOISE_MASK) * NOISE_SIZE;
      for (let i = 0; i < COLS; i++) {
        const dx = i - cx;
        const ax = dx < 0 ? -dx : dx;
        if (ax >= TABLE) continue;
        const r = dist[ay * TABLE + ax] ?? 0;
        if (r < inner || r > outer) continue;
        const length = tongues[fullTurn(angle[ay * TABLE + ax] ?? 0, dx, dy)] ?? 0;
        const h = 1 - (r - inner) / length;
        if (length < PX || h <= 0) continue;
        const grain = noise[noiseRow + ((i + this.left + 40) & NOISE_MASK)] ?? 0;
        const color = flameColor(h * 0.92 - grain * 0.3 * (1 - h));
        if (color) pixels[j * COLS + i] = color;
      }
    }
  }

  /** Braises arrachées au front : en l'air à l'aller, elles filent vers le joueur au retour. */
  embers(ctx: CanvasRenderingContext2D, f: Readonly<SolarNovaFrame>, front: number): void {
    const look = LOOK.embers;
    const going = f.age <= f.travel;
    for (let k = 0; k < look.count; k++) {
      const a = (this.lattice[k * 3] ?? 0) * TAU;
      const lag = this.lattice[k * 3 + 1] ?? 0;
      const r = going ? front - lag * look.trailOut : front + lag * look.trailBack;
      if (r < LOOK.core.radius || r > f.reach) continue;
      const x = f.playerX + Math.cos(a) * r;
      const y = f.playerY + Math.sin(a) * r - (going ? lag * look.lift : 0);
      const size = lag < 0.5 ? 4 : 2;
      ctx.fillStyle = lag < 0.4 ? LOOK.flameColors[0] : LOOK.flameColors[1];
      ctx.fillRect(
        Math.round((x - size / 2) / 2) * 2,
        Math.round((y - size / 2) / 2) * 2,
        size,
        size,
      );
    }
  }
}

/** Angle sur le tour complet à partir de celui du premier quart (tables 4 fois plus petites) */
function fullTurn(quarter: number, dx: number, dy: number): number {
  if (dy >= 0) return dx >= 0 ? quarter : 2 * QUARTER - quarter;
  return dx < 0 ? 2 * QUARTER + quarter : (4 * QUARTER - quarter) & (ANGLES - 1);
}

/** undefined : pas encore préparé ; null : pas de canvas (tests, bot) */
let painter: SolarNovaPainter | null | undefined;

/**
 * Prépare l'image et les tables, une seule fois (quelques ms). Appelée au début de la partie pour
 * ne pas ralentir la première Nova. null sans navigateur : l'arme garde alors l'ancien dessin.
 */
export function prepareSolarNova(): SolarNovaPainter | null {
  if (painter !== undefined) return painter;
  painter = null;
  if (typeof document === 'undefined') return painter;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (ctx) painter = new SolarNovaPainter(canvas, ctx);
  return painter;
}
