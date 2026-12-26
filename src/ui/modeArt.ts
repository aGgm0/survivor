// Décor animé de « CHOISIS TA PARTIE » : une salle du donjon et ses 2 portes, « Normal » et
// « Malédiction ». La porte survolée s'ouvre et le perso marche vers elle.
import { frameAt, type SpriteAtlas } from '../core/SpriteAtlas';
import { MODE_ROOM } from '../data/sprites';
import type { GameMode } from './ModeOverlay';

/** Le perso montré : ses animations, la première trouvée dans l'atlas (secours ensuite) */
export interface ModeArt {
  readonly heroRun: readonly string[];
  readonly heroIdle: readonly string[];
}

/** Ce qui change dans la salle, tenu à jour par ModeOverlay.update */
export interface ModeRoom {
  /** Porte ouverte : celle qu'on survole */
  open: GameMode | null;
  /** Cran de la run : plus d'yeux derrière la porte à chaque cran */
  level: number;
  heroX: number;
  walking: boolean;
  /** Le perso regarde vers la gauche */
  left: boolean;
}

const { width: W, height: H, scale: SCALE, tile: T, wallTop, floorY } = MODE_ROOM;

/** Un sprite animé, pieds en (x, y) ; rien si l'atlas ne l'a pas */
function sprite(
  g: CanvasRenderingContext2D,
  sprites: SpriteAtlas,
  names: readonly string[],
  time: number,
  x: number,
  y: number,
  scale: number,
  mirrored = false,
): void {
  const name = names.find((n) => sprites.animation(n).length > 0);
  const frame = name && frameAt(sprites.animation(name), time, MODE_ROOM.frameTime);
  if (frame) sprites.draw(g, frame, x, y, scale, mirrored);
}

/** Tuile posée par son coin haut gauche, en dalles */
function tile(
  g: CanvasRenderingContext2D,
  sprites: SpriteAtlas,
  name: string,
  col: number,
  row: number,
): void {
  const frame = sprites.animation(name)[0];
  if (frame)
    sprites.draw(
      g,
      frame,
      col * T + (frame.w * SCALE) / 2,
      row * T + frame.h * SCALE,
      SCALE,
      false,
    );
}

export function drawModeRoom(
  g: CanvasRenderingContext2D,
  sprites: SpriteAtlas,
  floor: CanvasImageSource & { readonly width: number },
  art: ModeArt,
  room: Readonly<ModeRoom>,
  time: number,
): void {
  const { doors, props, hero, shade, redden, floorScale } = MODE_ROOM;
  g.imageSmoothingEnabled = false;
  g.fillStyle = MODE_ROOM.background;
  g.fillRect(0, 0, W, H);
  const size = floor.width * floorScale;
  for (let x = 0; x < W; x += size) g.drawImage(floor, x, floorY, size, size);
  for (let col = 0; col < W / T; col++) {
    tile(g, sprites, 'wall_top_mid', col, 1);
    tile(g, sprites, 'wall_mid', col, 2);
    tile(g, sprites, 'wall_mid', col, 3);
  }
  for (const w of MODE_ROOM.wall) tile(g, sprites, w.name, w.col, w.row);
  // Côté maudit : murs et sol rougis, de plus en plus vers la droite
  for (let i = 0; W / 2 + i * T < W; i++) {
    g.fillStyle = `rgba(${redden.color}, ${redden.step * (i + 1)})`;
    g.fillRect(W / 2 + i * T, wallTop, T, H);
  }
  drawDoor(g, sprites, 'normal', room, time);
  drawDoor(g, sprites, 'curse', room, time);
  for (const mode of ['normal', 'curse'] as const) {
    // Lumière au sol, en bandes de plus en plus larges et faibles
    const { x, light } = doors[mode];
    const strength = room.open === mode ? 1 : MODE_ROOM.glow.closed;
    MODE_ROOM.glow.alphas.forEach((alpha, i) => {
      g.fillStyle = `rgba(${light}, ${alpha * strength})`;
      const half = T + i * MODE_ROOM.glow.spread;
      g.fillRect(x - half, floorY + i * MODE_ROOM.glow.band, half * 2, MODE_ROOM.glow.band);
    });
  }
  for (const p of props) sprite(g, sprites, [p.name], time, p.x, p.y, p.scale);
  const x = Math.round(room.heroX);
  g.fillStyle = 'rgba(0, 0, 0, 0.4)';
  g.fillRect(x - 30, hero.y - 8, 60, 10);
  const anims = room.walking ? art.heroRun : art.heroIdle;
  sprite(g, sprites, anims, time, x, hero.y, SCALE, room.left);
  // Bas de l'écran assombri par bandes nettes : les textes se lisent dessus
  shade.alphas.forEach((alpha, i) => {
    g.fillStyle = `rgba(${shade.color}, ${alpha})`;
    const last = i === shade.alphas.length - 1;
    g.fillRect(0, shade.y + i * shade.band, W, last ? H : shade.band);
  });
}

function drawDoor(
  g: CanvasRenderingContext2D,
  sprites: SpriteAtlas,
  mode: GameMode,
  room: Readonly<ModeRoom>,
  time: number,
): void {
  const { x, inside } = MODE_ROOM.doors[mode];
  const col = x / T - 1;
  tile(g, sprites, 'doors_frame_left', col - 1, 2);
  tile(g, sprites, 'doors_frame_right', col + 2, 2);
  tile(g, sprites, 'doors_frame_top', col, 1);
  if (room.open !== mode) {
    tile(g, sprites, 'doors_leaf_closed', col, 2);
    return;
  }
  // Le vide de la porte ouverte, du bord vers le centre
  inside.forEach((color, i) => {
    g.fillStyle = color;
    g.fillRect(x - 70 + i * 20, 180 + i * 10, 140 - i * 40, 140 - i * 10);
  });
  if (mode === 'curse') drawEyes(g, x, room.level, time);
  tile(g, sprites, 'doors_leaf_open', col, 2);
}

/** La horde attend derrière la porte maudite : on ne voit que ses yeux, qui clignent. */
function drawEyes(g: CanvasRenderingContext2D, x: number, level: number, time: number): void {
  const { base, perLevel, colors, perRow } = MODE_ROOM.eyes;
  for (let i = 0; i < base + level * perLevel; i++) {
    if (Math.sin(time * 1.7 + i * 2.3) > 0.93) continue;
    const row = Math.floor(i / perRow);
    // Rangées décalées, chaque paire à une hauteur un peu différente
    const ex = x - 60 + (i % perRow) * 32 + (row % 2) * SCALE;
    const ey = 290 - row * 25 - ((i * 7) % 3) * SCALE;
    g.fillStyle = i % 3 ? colors[0] : colors[1];
    g.fillRect(ex, ey, SCALE, SCALE);
    g.fillRect(ex + 3 * SCALE, ey, SCALE, SCALE);
  }
}
