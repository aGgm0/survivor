// Dessin de la crypte : tout ce qui ne bouge pas est peint une fois sur des images, copiées à
// chaque frame. Deux calques : l'intérieur au sol, puis le toit PAR-DESSUS la horde (elle entre et
// sort de dessous) ; il s'efface quand le joueur passe la porte.
import { frameAt, type SpriteAtlas } from '../../core/SpriteAtlas';
import { clamp } from '../../core/math';
import { CRYPT, type WallBlock } from '../../data/crypt';
import { CRYPT_LOOK, DUEL_LOOK } from '../../data/feel';
import { drawEmberRing } from './embers';
import type { Quest } from './Quest';

type Ctx = CanvasRenderingContext2D;

/** Cases couvertes par les images, depuis le centre du bâtiment (toit et tombes compris) */
const BOUNDS = { x: -12, y: -13, w: 24, h: 28 } as const;
const C = CRYPT.cell;
/** Pixels du pack → px en jeu */
const SCALE = C / 16;
const L = CRYPT_LOOK;

export class CryptRenderer {
  private readonly inside: HTMLCanvasElement;
  private readonly roofClosed: HTMLCanvasElement;
  private readonly roofOpen: HTMLCanvasElement;
  private readonly towers: HTMLCanvasElement;

  constructor(private readonly sprites: SpriteAtlas) {
    this.inside = layer((ctx) => this.paintInside(ctx));
    this.roofClosed = layer((ctx) => this.paintRoof(ctx, false));
    this.roofOpen = layer((ctx) => this.paintRoof(ctx, true));
    this.towers = layer((ctx) => this.paintTowers(ctx));
  }

  /** Sol, murs, statues, cercle du rituel : sous les gemmes et les ennemis. */
  renderInside(ctx: Ctx, x: number, y: number, quest: Quest, time: number): void {
    const left = Math.round(x);
    const top = Math.round(y);
    ctx.drawImage(this.inside, left + BOUNDS.x * C, top + BOUNDS.y * C);
    ctx.save();
    ctx.translate(left, top);
    for (const [name, px, py] of CRYPT.props) {
      if (name.endsWith('_anim')) this.tile(ctx, name, px, py, time);
    }
    this.renderRitual(ctx, quest, time);
    ctx.restore();
  }

  /** Toit et tours : par-dessus les ennemis, sous le joueur. */
  renderRoof(
    ctx: Ctx,
    x: number,
    y: number,
    player: { readonly x: number; readonly y: number },
    open: boolean,
    time: number,
  ): void {
    const left = Math.round(x);
    const top = Math.round(y);
    ctx.save();
    ctx.globalAlpha = roofOpacity(player.x - x, player.y - y);
    if (ctx.globalAlpha > 0) {
      const image = open ? this.roofOpen : this.roofClosed;
      ctx.drawImage(image, left + BOUNDS.x * C, top + BOUNDS.y * C);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(this.towers, left + BOUNDS.x * C, top + BOUNDS.y * C);
    ctx.translate(left, top);
    CRYPT.torches.forEach(([tx, ty], i) => drawFlame(ctx, tx * C, ty * C, 4, time + i * 0.37));
    ctx.restore();
  }

  /** Cercle, runes qui s'allument pendant le rituel, une bougie par défi réussi. */
  private renderRitual(ctx: Ctx, quest: Quest, time: number): void {
    const { radius, y } = CRYPT.ritual;
    const cy = y * C;
    const p = quest.ritualProgress;
    // Prêt : le cercle brille ; pendant le rituel, il tourne de plus en plus vite
    const glow = quest.ritualReady ? 1 : 0.45;
    const spin = time * (1 + p * 4);
    drawEmberRing(ctx, 0, cy, radius, DUEL_LOOK.ritualLook, spin, glow);
    drawEmberRing(ctx, 0, cy, radius * 0.5, DUEL_LOOK.ritualLook, -spin, glow * 0.8);
    const lit = Math.floor(p * L.runes.length);
    L.runes.forEach((rune, i) => {
      const a = (i / L.runes.length) * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = i < lit ? L.runeLit : L.runeOff;
      drawBits(ctx, rune, Math.cos(a) * radius * 0.76, cy + Math.sin(a) * radius * 0.76, 2);
    });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      const bx = Math.round(Math.cos(a) * (radius + 16));
      const by = Math.round(cy + Math.sin(a) * (radius + 16));
      ctx.fillStyle = '#1a1018';
      ctx.fillRect(bx - 6, by + 2, 12, 4);
      ctx.fillStyle = '#d8cbb0';
      ctx.fillRect(bx - 4, by - 10, 8, 12);
      ctx.fillStyle = '#9a8a70';
      ctx.fillRect(bx + 2, by - 10, 2, 12);
      if (i < quest.candles) drawFlame(ctx, bx, by - 10, 2, time + i * 0.4);
    }
  }

  private paintInside(ctx: Ctx): void {
    // Tombes d'abord : le bâtiment passe devant celles des côtés
    for (const [x, y] of CRYPT.tombs) drawTomb(ctx, x * C, y * C, Math.round(x * 7 + y * 3));
    const { room, door } = CRYPT;
    for (let i = 0; i < room.w; i++) {
      for (let j = 0; j < room.h + door.h; j++) {
        const cracked = (i * 7 + j * 13) % 11 === 0;
        this.tile(ctx, cracked ? `floor_${2 + ((i + j) % 7)}` : 'floor_1', room.x + i, room.y + j);
      }
    }
    ctx.fillStyle = L.floorTint;
    ctx.fillRect(room.x * C, room.y * C, room.w * C, (room.h + door.h) * C);
    // Tapis : du cercle au seuil, et un peu dehors
    const from = CRYPT.ritual.y * C;
    const w = 56;
    ctx.fillStyle = L.carpetEdge;
    ctx.fillRect(-w / 2, from, w, 8.5 * C - from);
    ctx.fillStyle = L.carpet;
    ctx.fillRect(-w / 2 + 4, from, w - 8, 8.5 * C - from - 4);
    ctx.fillStyle = L.carpetDark;
    for (let y = from; y < 8 * C; y += 24) ctx.fillRect(-4, y, 8, 8);
    // Rond de pierre sombre sous le cercle
    fillDisc(ctx, 0, from, CRYPT.ritual.radius + 28, L.ritualFloor);
    for (const [x, y, r] of L.blood) drawBlood(ctx, x * C, y * C, r);
    for (const block of CRYPT.walls) this.paintWall(ctx, block);
    for (const [name, x, y] of CRYPT.props) {
      if (name === 'wall_banner_red') this.banner(ctx, x, y);
      else this.tile(ctx, name, x, y);
    }
    for (const [x, y] of CRYPT.statues) this.paintStatue(ctx, x * C, y * C);
    this.paintBanners(ctx, false);
  }

  /**
   * Toit à deux pans, faîte dans l'axe de la porte. Vu en 3/4, le faîte est plus haut donc décalé
   * vers le haut de l'écran : chaque pan est un parallélogramme et le pignon forme un fronton.
   */
  private paintRoof(ctx: Ctx, open: boolean): void {
    const u = 2; // côté d'un « pixel »
    const half = 236; // un peu plus large que les murs, multiple de `u` : sinon des fentes
    const rise = 3 * C;
    const back = -9 * C;
    const front = 4 * C;
    for (let x = -half; x < half; x += u) {
      const d = Math.abs(x + u / 2);
      const lift = Math.round((rise * (1 - d / half)) / u) * u;
      // Fronton : briques entre le bas du toit et la façade
      if (d < 5 * C) {
        ctx.fillStyle = L.gable;
        ctx.fillRect(x, front - lift, u, lift + 2);
      }
      const course = Math.floor(d / 16);
      const edge = d % 16 < u;
      for (let v = back; v < front; v += u) {
        const slate = Math.floor((v + course * 14) / 28);
        const joint = (((v + course * 14) % 28) + 28) % 28 < u;
        const shades = x < 0 ? L.slateLight : L.slateDark;
        const h = Math.abs(Math.sin(course * 12.9 + slate * 78.2 + (x < 0 ? 1 : 5)) * 437) % 1;
        ctx.fillStyle =
          edge || joint ? L.slateJoint : (shades[h < 0.6 ? 0 : h < 0.9 ? 1 : 2] ?? '');
        ctx.fillRect(x, v - lift, u, u);
      }
      // Rive claire tout le long du bord de devant, puis son ombre
      ctx.fillStyle = L.rim;
      ctx.fillRect(x, front - lift - 6, u, 6);
      ctx.fillStyle = L.slateJoint;
      ctx.fillRect(x, front - lift, u, 4);
    }
    // Faîte et ses pointes
    ctx.fillStyle = L.rim;
    ctx.fillRect(-4, back - rise, 8, front - back);
    ctx.fillStyle = L.spike;
    for (let y = back - rise + 8; y < front - rise; y += 32) {
      ctx.fillRect(-4, y, 8, 8);
      ctx.fillRect(-2, y - 6, 4, 6);
    }
    // Rosace rouge du fronton
    const ry = front - 1.15 * C;
    fillDisc(ctx, 0, ry, 26, L.rim);
    fillDisc(ctx, 0, ry, 20, '#5a0e18');
    fillDisc(ctx, 0, ry, 12, '#e0402e');
    ctx.fillStyle = '#1a0c14';
    ctx.fillRect(-20, ry - 2, 40, 4);
    ctx.fillRect(-2, ry - 20, 4, 40);
    // Linteau et porte
    for (const x of [-1, 0]) this.tile(ctx, 'wall_mid', x, 4);
    ctx.fillStyle = L.wash;
    ctx.fillRect(-C, 4 * C, 2 * C, C);
    this.tile(ctx, 'doors_frame_top', -1, 4);
    this.tile(ctx, 'doors_frame_left', -2, 5);
    this.tile(ctx, 'doors_frame_right', 1, 5);
    if (open) {
      ctx.fillStyle = '#08060c';
      ctx.fillRect(-C + 4, 5 * C, 2 * C - 8, 2 * C);
    }
    this.tile(ctx, open ? 'doors_leaf_open' : 'doors_leaf_closed', -1, 5);
  }

  private paintTowers(ctx: Ctx): void {
    for (const t of CRYPT.towers) {
      this.paintWall(ctx, t);
      // Flèche : pyramide pointue, un pan clair, un pan sombre
      const cx = (t.x + t.w / 2) * C;
      const base = (t.y + t.top) * C + 6;
      const half = (t.w * C) / 2 + 8;
      const height = 5.2 * C;
      for (let y = 0; y < height; y += 2) {
        const w = Math.ceil((half * y) / height / 2) * 2;
        const band = y % 16 < 2;
        ctx.fillStyle = band ? L.slateJoint : (L.slateLight[1] ?? '');
        ctx.fillRect(cx - w, base - height + y, w, 2);
        ctx.fillStyle = band ? L.slateJoint : (L.slateDark[0] ?? '');
        ctx.fillRect(cx, base - height + y, w, 2);
      }
      ctx.fillStyle = L.rim;
      ctx.fillRect(cx - half, base - 4, half * 2, 4);
      ctx.fillStyle = L.spike;
      ctx.fillRect(cx - 2, base - height - 14, 4, 18);
      ctx.fillRect(cx - 6, base - height - 8, 12, 4);
    }
    this.paintBanners(ctx, true);
  }

  private paintBanners(ctx: Ctx, onTowers: boolean): void {
    for (const [x, y] of CRYPT.banners) {
      if (Math.abs(x + 0.5) > 5 !== onTowers) continue;
      this.banner(ctx, x, y);
    }
  }

  /** La tuile du pack contient son bout de mur : même voile que les briques autour. */
  private banner(ctx: Ctx, x: number, y: number): void {
    this.tile(ctx, 'wall_banner_red', x, y);
    ctx.fillStyle = L.wash;
    ctx.fillRect(x * C, y * C, C, C);
  }

  /** Statue : le grand démon du pack en pierre grise, sur un socle. */
  private paintStatue(ctx: Ctx, x: number, y: number): void {
    const frame = this.sprites.animation('big_demon_idle_anim')[0];
    ctx.fillStyle = L.shadow;
    ctx.fillRect(x - 34, y - 2, 68, 8);
    ctx.fillStyle = L.rim;
    ctx.fillRect(x - 32, y - 18, 64, 18);
    ctx.fillStyle = L.top;
    ctx.fillRect(x - 32, y - 12, 64, 12);
    if (!frame) return;
    const stone = document.createElement('canvas');
    stone.width = frame.w * SCALE;
    stone.height = frame.h * SCALE;
    const s = stone.getContext('2d');
    if (!s) return;
    s.imageSmoothingEnabled = false;
    const draw = () => this.sprites.draw(s, frame, stone.width / 2, stone.height, SCALE, x > 0);
    draw();
    s.globalCompositeOperation = 'color'; // garde les ombres du dessin, remplace la couleur
    s.fillStyle = L.statue;
    s.fillRect(0, 0, stone.width, stone.height);
    s.globalCompositeOperation = 'destination-in';
    draw();
    ctx.drawImage(stone, x - stone.width / 2, y - 14 - stone.height);
  }

  /** Dessus sombre bordé de clair, façade de briques assombrie, ombre au sol. */
  private paintWall(ctx: Ctx, b: WallBlock): void {
    const x = b.x * C;
    const y = b.y * C;
    const w = b.w * C;
    const topH = b.top * C;
    if (b.face > 0) {
      ctx.fillStyle = L.shadow;
      ctx.fillRect(x, y + (b.top + b.face) * C, w, L.shadowHeight);
    }
    ctx.fillStyle = L.rim;
    ctx.fillRect(x, y, w, topH);
    ctx.fillStyle = L.top;
    const e = L.rimWidth;
    ctx.fillRect(x + e, y + e, w - 2 * e, topH - 2 * e);
    if (b.face === 0) return;
    for (let i = 0; i < b.w; i++) {
      const name = i === 0 ? 'wall_left' : i === b.w - 1 ? 'wall_right' : 'wall_mid';
      for (let j = 0; j < b.face; j++) this.tile(ctx, name, b.x + i, b.y + b.top + j);
    }
    ctx.fillStyle = L.wash;
    ctx.fillRect(x, y + topH, w, b.face * C);
    // Couronnement du pack, à cheval sur le dessus et la façade
    for (let i = 0; i < b.w; i++) this.tile(ctx, 'wall_top_mid', b.x + i, b.y + b.top - 1);
  }

  private tile(ctx: Ctx, name: string, x: number, y: number, time = 0): void {
    const frame = frameAt(this.sprites.animation(name), time, L.frameTime);
    if (!frame) return;
    const cx = x * C + (frame.w * SCALE) / 2;
    this.sprites.draw(ctx, frame, cx, y * C + frame.h * SCALE, SCALE, false);
  }
}

/** Opacité du toit pour un joueur à (dx, dy) du centre : 0 dans la salle, 1 dès le seuil passé. */
export function roofOpacity(dx: number, dy: number): number {
  const { room } = CRYPT;
  const outX = Math.max(room.x * C - dx, dx - (room.x + room.w) * C, 0);
  const outY = Math.max(room.y * C - dy, dy - (room.y + room.h) * C, 0);
  return clamp(Math.hypot(outX, outY) / L.roofFade, 0, 1);
}

/** Image de la taille du bâtiment, peinte une fois (origine au centre du bâtiment). */
function layer(paint: (ctx: Ctx) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = BOUNDS.w * C;
  canvas.height = BOUNDS.h * C;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D non supporté');
  ctx.imageSmoothingEnabled = false;
  ctx.translate(-BOUNDS.x * C, -BOUNDS.y * C);
  paint(ctx);
  return canvas;
}

/** Disque en pixels de 2 px (un `arc` aurait un bord lissé). */
function fillDisc(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let dy = -r; dy < r; dy += 2) {
    const w = Math.round(Math.sqrt(r * r - (dy + 1) ** 2) / 2) * 2;
    ctx.fillRect(x - w, y + dy, w * 2, 2);
  }
}

/** Petit dessin : une chaîne par ligne, `#` = pixel ; centré sur (x, y). */
export function drawBits(
  ctx: Ctx,
  rows: readonly string[],
  x: number,
  y: number,
  size: number,
): void {
  const left = Math.round(x - ((rows[0]?.length ?? 0) * size) / 2);
  const top = Math.round(y - (rows.length * size) / 2);
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j] ?? '';
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') ctx.fillRect(left + i * size, top + j * size, size, size);
    }
  }
}

/** Flamme en carrés, posée sur (x, y) : 3 couleurs, 3 poses. */
function drawFlame(ctx: Ctx, x: number, y: number, size: number, time: number): void {
  const sway = [0, 1, -1][Math.floor(time * 7) % 3] ?? 0;
  const s = size;
  ctx.fillStyle = '#d8421e';
  ctx.fillRect(x - 2 * s, y - 3 * s, 4 * s, 3 * s);
  ctx.fillRect(x - s + (sway * s) / 2, y - 5 * s, 2 * s, 2 * s);
  ctx.fillRect(x - s / 2 + sway * s, y - 6 * s, s, s);
  ctx.fillStyle = '#ffa03c';
  ctx.fillRect(x - s, y - 3 * s, 2 * s, 3 * s);
  ctx.fillStyle = '#ffe9a0';
  ctx.fillRect(x - s / 2, y - 2 * s, s, 2 * s);
}

function drawTomb(ctx: Ctx, x: number, y: number, seed: number): void {
  const h = seed % 2 === 0 ? 40 : 32;
  ctx.fillStyle = L.shadow;
  ctx.fillRect(x - 18, y - 2, 40, 8);
  ctx.fillStyle = '#1a141c';
  ctx.fillRect(x - 16, y - h + 4, 32, h - 4);
  ctx.fillRect(x - 12, y - h, 24, 4);
  ctx.fillStyle = L.tomb;
  ctx.fillRect(x - 14, y - h + 6, 28, h - 8);
  ctx.fillRect(x - 10, y - h + 2, 20, 4);
  ctx.fillStyle = L.tombLight;
  ctx.fillRect(x - 14, y - h + 6, 4, h - 8);
  // Croix gravée
  ctx.fillStyle = '#1a141c';
  ctx.fillRect(x - 2, y - h + 10, 4, 16);
  ctx.fillRect(x - 6, y - h + 14, 12, 4);
}

/** Tache : un gros disque et ses éclaboussures. */
function drawBlood(ctx: Ctx, x: number, y: number, r: number): void {
  fillDisc(ctx, x, y, r, L.bloodDark);
  fillDisc(ctx, x - 2, y - 2, r - 6, L.bloodColor);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + r;
    ctx.fillStyle = L.bloodDark;
    const s = 4 + (i % 2) * 2;
    ctx.fillRect(
      Math.round(x + Math.cos(a) * (r + 8)),
      Math.round(y + Math.sin(a) * (r + 6)),
      s,
      s,
    );
  }
}
