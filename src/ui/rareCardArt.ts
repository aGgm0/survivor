// Fond animé de la carte d'une arme rare (variante A de tools/ui/rare-card-preview.html), en
// pixels : rayons de soleil et poussière d'or (Lumière), fumée et âmes qui montent (Ténèbres).
import { SOUL_LOOK } from '../data/feel';

export type RareCardType = 'light' | 'dark';

const WIDTH = 252;
const HEIGHT = 352;
/** px d'un pixel du dessin */
const PX = 3;
const LIGHT = {
  base: '#2a2010',
  rays: ['#6e5420', '#55401a', '#403014', '#33260f'],
  dust: '#ffe27a',
};
const DARK = { base: '#0c0510', smoke: '#22081f', core: '#3f0e38', soul: '#e0409c' };
const RAYS = 14;
const DUST = 26;
const SOULS = 7;

/** Nombre fixe entre 0 et 1 : les places ne changent pas d'une image à l'autre */
function scatter(n: number): number {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
}

function paintLight(g: CanvasRenderingContext2D, t: number): void {
  g.fillStyle = LIGHT.base;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  const cx = WIDTH / 2;
  const cy = -10;
  const reach = Math.hypot(WIDTH, HEIGHT) * 0.75;
  for (let y = 0; y < HEIGHT; y += PX) {
    for (let x = 0; x < WIDTH; x += PX) {
      const d = Math.hypot(x - cx, y - cy) / reach;
      const turn = (Math.atan2(y - cy, x - cx) / (Math.PI * 2)) * RAYS + t * 0.35;
      if (d >= 1 || turn - Math.floor(turn) > 0.5) continue;
      g.fillStyle = LIGHT.rays[Math.floor(d * LIGHT.rays.length)] ?? LIGHT.base;
      g.fillRect(x, y, PX, PX);
    }
  }
  g.fillStyle = LIGHT.dust;
  for (let i = 0; i < DUST; i++) {
    if (Math.sin(t * 3 + i * 2) < -0.4) continue;
    const y = ((t * (8 + scatter(i) * 14) + scatter(i + 5) * HEIGHT) % (HEIGHT + 8)) - 4;
    g.fillRect(Math.round(scatter(i + 40) * WIDTH), Math.round(y), PX, PX);
  }
}

function paintDark(g: CanvasRenderingContext2D, t: number): void {
  g.fillStyle = DARK.base;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  for (let x = 0; x < WIDTH; x += PX) {
    const top = 40 + 14 * Math.sin(x * 0.05 + t) + 9 * Math.sin(x * 0.11 - t * 1.4);
    const outer = Math.round(top / PX) * PX;
    const inner = Math.round((top * 0.45) / PX) * PX;
    g.fillStyle = DARK.smoke;
    g.fillRect(x, HEIGHT - outer, PX, outer);
    g.fillStyle = DARK.core;
    g.fillRect(x, HEIGHT - inner, PX, inner);
  }
  const { art, pixel, outline, body } = SOUL_LOOK;
  for (let i = 0; i < SOULS; i++) {
    const phase = (t * (0.12 + scatter(i) * 0.1) + scatter(i + 9)) % 1;
    const left = Math.round(scatter(i + 20) * (WIDTH - 30) + Math.sin(t * 1.5 + i) * 6);
    const top = Math.round(HEIGHT - phase * (HEIGHT + 40));
    g.globalAlpha = 0.45 * Math.sin(phase * Math.PI); // discrètes : elles passent derrière le texte
    art.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] === '.') continue;
        g.fillStyle = row[c] === '#' ? outline : row[c] === 'o' ? DARK.soul : body;
        g.fillRect(left + c * pixel, top + r * pixel, pixel, pixel);
      }
    });
  }
  g.globalAlpha = 1;
}

/** Le fond, à poser derrière la carte. Il s'anime seul et s'arrête quand la carte disparaît. */
export function rareCardBackground(type: RareCardType): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'choice-rare-bg';
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const paint = type === 'light' ? paintLight : paintDark;
  paint(g, 0);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return canvas;
  const draw = (ms: number): void => {
    // Écran fermé : la carte reste dans la page, mais cachée
    if (canvas.offsetParent === null) return;
    paint(g, ms / 1000);
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  return canvas;
}
