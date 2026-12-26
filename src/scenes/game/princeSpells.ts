// Dessin des 6 sorts du Prince ajoutés en 0.6.3 : Harpon, Mur de l'abîme, Faux du vide, Reflets,
// Trou noir, Jugement. Tout en gros pixels ; chaque zone peinte est exactement celle qui frappe.
import { clamp, lerp } from '../../core/math';
import { ABYSS, PRINCE } from '../../data/abyss';
import { PRINCE_LOOK, SPELL_LOOK } from '../../data/feel';
import type { PrinceAbilitySystem } from '../../systems/PrinceAbilitySystem';
import { drawEmberRing, strokeOutline } from './embers';

type Ctx = CanvasRenderingContext2D;
interface Point {
  readonly x: number;
  readonly y: number;
}
/** Côté d'un pixel dessiné, en px de jeu */
const PX = 4;

/** Hasard fixe : le même pour le même numéro, d'une image à l'autre */
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
}

function dot(ctx: Ctx, x: number, y: number, w: number, h = w): void {
  ctx.fillRect(Math.round((x - w / 2) / PX) * PX, Math.round((y - h / 2) / PX) * PX, w, h);
}

/** Bande droite de `from` à `to` px dans la direction (dx, dy), large de `width` */
function band(
  ctx: Ctx,
  at: Point,
  dx: number,
  dy: number,
  from: number,
  to: number,
  width: number,
): void {
  const h = width / 2;
  ctx.beginPath();
  ctx.moveTo(at.x + dx * from - dy * h, at.y + dy * from + dx * h);
  ctx.lineTo(at.x + dx * to - dy * h, at.y + dy * to + dx * h);
  ctx.lineTo(at.x + dx * to + dy * h, at.y + dy * to - dx * h);
  ctx.lineTo(at.x + dx * from + dy * h, at.y + dy * from - dx * h);
  ctx.fill();
}

/** Chevron en pixels, pointe vers (dx, dy) */
function chevron(ctx: Ctx, x: number, y: number, dx: number, dy: number, size: number): void {
  for (let i = -size; i <= size; i++) {
    const back = Math.abs(i) * PX;
    dot(ctx, x - dx * back - dy * i * PX, y - dy * back + dx * i * PX, PX * 1.5);
  }
}

/** px du boss jusqu'au bord de l'île */
function toEdge(at: Point, dx: number, dy: number, radius: number): number {
  const x = at.x - ABYSS.x;
  const y = at.y - ABYSS.y;
  const along = x * dx + y * dy;
  return -along + Math.sqrt(Math.max(0, along * along - x * x - y * y + radius * radius));
}

/** Au sol, sous le Prince */
export function renderSpellsGround(
  ctx: Ctx,
  prince: PrinceAbilitySystem,
  boss: Point,
  radius: number,
  time: number,
): void {
  const { clock, attack, startedAt, strikeAt } = prince;
  const progress = clamp((clock - startedAt) / (strikeAt - startedAt || 1), 0, 1);
  if (attack === 'harpoon' && clock < strikeAt) aimHarpoon(ctx, prince, boss, radius, progress);
  if (attack === 'wall' || prince.wallActive) wallLane(ctx, prince, radius, time);
  if (attack === 'scythes' && !prince.spinning) aimScythes(ctx, prince, boss, radius, progress);
  if (attack === 'mirrors') mirrorZones(ctx, prince, boss, progress, time);
  if (attack === 'blackHole') blackHole(ctx, prince, progress, time);
  judgment(ctx, prince, radius, progress);
  ctx.globalAlpha = 1;
}

/** Par-dessus le Prince et le joueur */
export function renderSpellsAbove(
  ctx: Ctx,
  prince: PrinceAbilitySystem,
  boss: Point,
  radius: number,
  time: number,
): void {
  if (prince.spinning) scythes(ctx, prince, boss, radius, time);
  if (prince.hooked || prince.clock < prince.hookUntil) chain(ctx, prince, boss);
  if (prince.wallActive) wall(ctx, prince, radius, time);
  const shards = (prince.clock - prince.shatteredAt) / SPELL_LOOK.shatterFor;
  if (shards < 1) for (const m of prince.mirrors) shatter(ctx, m, shards);
  const blast = (prince.clock - prince.implodedAt) / SPELL_LOOK.implodeFor;
  if (blast < 1) implosion(ctx, blast);
  smite(ctx, prince, radius);
  ctx.globalAlpha = 1;
}

/**
 * Résurrection : des colonnes de feu montent de lui pendant qu'il se relève ; ensuite il reste en
 * flammes, on voit que ce n'est plus le même.
 */
export function renderRebirth(ctx: Ctx, p: PrinceAbilitySystem, boss: Point, time: number): void {
  if (p.rebirthAt === -Infinity) return;
  const rise = clamp((p.clock - p.rebirthAt) / PRINCE.rebirth.duration, 0, 1);
  const flicker = Math.floor(time * 12);
  const wide = p.reborn ? 150 : 90 + rise * 110;
  for (const [color, tall, w] of SPELL_LOOK.wallFlames) {
    ctx.fillStyle = color;
    ctx.globalAlpha = p.reborn ? 0.75 : 0.9;
    for (let i = 0; i < 16; i++) {
      const side = (i + 0.5) / 8 - 1;
      const grow = p.reborn ? 1.5 : 0.6 + rise * 3.4;
      const h =
        Math.round(
          (tall * grow * (1 - side * side * 0.6) * (0.6 + hash(i * 5 + flicker) * 0.4)) / PX,
        ) * PX;
      const x = boss.x + (side * wide) / 2;
      const y = boss.y + 48 - side * side * 10;
      ctx.fillRect(Math.round((x - w / 2) / PX) * PX, Math.round((y - h) / PX) * PX, w, h);
    }
  }
  ctx.globalAlpha = 1;
  if (!p.reborn)
    drawEmberRing(ctx, boss.x, boss.y, lerp(260, 60, rise), PRINCE_LOOK.look, time * 2);
}

function aimHarpoon(
  ctx: Ctx,
  p: PrinceAbilitySystem,
  boss: Point,
  radius: number,
  progress: number,
): void {
  const h = PRINCE.harpoon;
  const length = Math.min(h.range, toEdge(boss, p.hookDirX, p.hookDirY, radius));
  ctx.fillStyle = PRINCE_LOOK.danger;
  ctx.globalAlpha = lerp(0.26, 0.46, progress);
  band(ctx, boss, p.hookDirX, p.hookDirY, 0, length, h.width);
  strokeOutline(ctx);
  ctx.globalAlpha = 1;
  ctx.fillStyle = progress > 0.75 ? '#ffffff' : SPELL_LOOK.hot;
  for (let d = 70; d < length * Math.min(1, progress * 1.6); d += 44)
    chevron(ctx, boss.x + p.hookDirX * d, boss.y + p.hookDirY * d, p.hookDirX, p.hookDirY, 2);
}

/** Chaîne : maillons vus de face puis de profil, et une pointe à deux crocs au bout */
function chain(ctx: Ctx, p: PrinceAbilitySystem, boss: Point): void {
  // Raté : elle se rembobine
  const back = p.hooked ? 1 : clamp(((p.hookUntil - p.clock) / PRINCE.harpoon.linger) * 1.5, 0, 1);
  const x = lerp(boss.x, p.hookX, back);
  const y = lerp(boss.y, p.hookY, back);
  const length = Math.hypot(x - boss.x, y - boss.y) || 1;
  const dx = (x - boss.x) / length;
  const dy = (y - boss.y) / length;
  let k = 0;
  for (let d = 20; d < length - 12; d += 13, k++) {
    const lx = boss.x + dx * d;
    const ly = boss.y + dy * d;
    ctx.fillStyle = SPELL_LOOK.edge;
    dot(ctx, lx, ly, 16);
    ctx.fillStyle = k % 2 === 0 ? SPELL_LOOK.steel : SPELL_LOOK.steelDark;
    dot(ctx, lx, ly, k % 2 === 0 ? 12 : 8);
    if (k % 2 !== 0) continue;
    ctx.fillStyle = SPELL_LOOK.edge;
    dot(ctx, lx, ly, 4);
  }
  for (const [color, grow] of [
    [SPELL_LOOK.edge, 8],
    [SPELL_LOOK.hot, 0],
  ] as const) {
    ctx.fillStyle = color;
    for (let i = -3; i <= 3; i++) {
      const behind = Math.abs(i) * 7;
      dot(ctx, x - dx * behind - dy * i * 6, y - dy * behind + dx * i * 6, 8 + grow);
    }
  }
}

/** Trou du mur : le passage à prendre, en clair, sur toute l'île ; le reste avance en rouge */
function wallLane(ctx: Ctx, p: PrinceAbilitySystem, radius: number, time: number): void {
  const { wallDirX: dx, wallDirY: dy } = p;
  const half = PRINCE.wall.gap / 2;
  const ahead = Math.max(-radius, p.wallAt);
  for (const side of [-half, half]) {
    const s = p.wallGap + side;
    const reach = Math.sqrt(Math.max(0, radius * radius - s * s));
    ctx.fillStyle = SPELL_LOOK.safe;
    ctx.globalAlpha = 0.8;
    for (let d = Math.max(-reach, ahead); d < reach; d += 20)
      dot(ctx, ABYSS.x + dx * d - dy * s, ABYSS.y + dy * d + dx * s, 6);
  }
  ctx.fillStyle = PRINCE_LOOK.danger;
  const slide = (time * 90) % 90;
  for (let s = -radius + 45; s < radius; s += 90) {
    if (Math.abs(s - p.wallGap) < half + 20) continue;
    const reach = Math.sqrt(radius * radius - s * s);
    for (let d = -reach + slide; d < reach; d += 90) {
      if (d < ahead + 30 || d > ahead + 330) continue; // seulement devant lui
      ctx.globalAlpha = 0.7 * (1 - (d - ahead) / 330);
      chevron(ctx, ABYSS.x + dx * d - dy * s, ABYSS.y + dy * d + dx * s, dx, dy, 3);
    }
  }
}

function wall(ctx: Ctx, p: PrinceAbilitySystem, radius: number, time: number): void {
  const { wallDirX: dx, wallDirY: dy, wallAt: at, wallGap } = p;
  const reach = Math.sqrt(Math.max(0, radius * radius - at * at));
  const half = PRINCE.wall.gap / 2;
  const base = { x: ABYSS.x + dx * at, y: ABYSS.y + dy * at };
  // La bande qui frappe, au sol
  ctx.fillStyle = '#5a0e12';
  ctx.globalAlpha = 0.85;
  const a = Math.min(reach, wallGap - half);
  const b = Math.max(-reach, wallGap + half);
  if (a > -reach) band(ctx, base, -dy, dx, -reach, a, PRINCE.wall.thickness);
  if (b < reach) band(ctx, base, -dy, dx, b, reach, PRINCE.wall.thickness);
  ctx.globalAlpha = 1;
  const flicker = Math.floor(time * 12);
  // Un passage par couleur : 3 changements de fillStyle, pas un par flamme
  for (const [color, tall, wide] of SPELL_LOOK.wallFlames) {
    ctx.fillStyle = color;
    for (let s = -reach; s < reach; s += 12) {
      if (Math.abs(s - wallGap) < half) continue;
      const i = Math.round(s / 12);
      const h = Math.round(((0.55 + hash(i * 7 + flicker) * 0.45) * tall) / PX) * PX;
      const lean = (hash(i * 3) - 0.5) * PRINCE.wall.thickness * 0.7;
      const x = base.x - dy * s + dx * lean;
      const y = base.y + dx * s + dy * lean;
      ctx.fillRect(Math.round((x - wide / 2) / PX) * PX, Math.round((y - h) / PX) * PX, wide, h);
    }
  }
}

function aimScythes(
  ctx: Ctx,
  p: PrinceAbilitySystem,
  boss: Point,
  radius: number,
  progress: number,
): void {
  const { arms, width } = PRINCE.scythes;
  for (let i = 0; i < arms; i++) {
    const a = p.scytheAngle + (i / arms) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const length = toEdge(boss, dx, dy, radius);
    ctx.fillStyle = SPELL_LOOK.void;
    ctx.globalAlpha = lerp(0.32, 0.6, progress);
    band(ctx, boss, dx, dy, 0, length * Math.min(1, progress * 2), width);
    strokeOutline(ctx);
    // Dans quel sens elles vont tourner
    ctx.fillStyle = SPELL_LOOK.voidLight;
    ctx.globalAlpha = 1;
    for (const r of [110, 200, 290]) {
      if (r > length) continue;
      const b = a + p.scytheSpin * (0.2 + progress * 0.35);
      const t = b + (p.scytheSpin * Math.PI) / 2;
      chevron(ctx, boss.x + Math.cos(b) * r, boss.y + Math.sin(b) * r, Math.cos(t), Math.sin(t), 3);
    }
  }
}

function scythes(
  ctx: Ctx,
  p: PrinceAbilitySystem,
  boss: Point,
  radius: number,
  time: number,
): void {
  const { arms, width } = PRINCE.scythes;
  for (let i = 0; i < arms; i++) {
    const a = p.scytheAngle + (i / arms) * Math.PI * 2;
    // Traînée : la lame là où elle vient de passer
    ctx.fillStyle = SPELL_LOOK.void;
    for (let k = 3; k > 0; k--) {
      const b = a - p.scytheSpin * k * 0.05;
      ctx.globalAlpha = 0.28 - k * 0.06;
      band(
        ctx,
        boss,
        Math.cos(b),
        Math.sin(b),
        40,
        toEdge(boss, Math.cos(b), Math.sin(b), radius),
        width,
      );
    }
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const length = toEdge(boss, dx, dy, radius);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = SPELL_LOOK.voidDark;
    band(ctx, boss, dx, dy, 40, length, width);
    ctx.globalAlpha = 1;
    // Fil de la lame, du côté où elle avance
    const lead = (width / 2 - 3) * p.scytheSpin;
    for (let d = 40; d < length; d += 6) {
      const wave = Math.sin(d / 22 - time * 14);
      ctx.fillStyle = wave > 0.6 ? '#ffffff' : SPELL_LOOK.voidLight;
      dot(ctx, boss.x + dx * d - dy * lead, boss.y + dy * d + dx * lead, 8);
      if (hash(Math.round(d) + Math.floor(time * 14) * 31) < 0.82) continue;
      ctx.fillStyle = SPELL_LOOK.void;
      dot(ctx, boss.x + dx * d + dy * lead, boss.y + dy * d - dx * lead, 8);
    }
  }
}

function mirrorZones(
  ctx: Ctx,
  p: PrinceAbilitySystem,
  boss: Point,
  progress: number,
  time: number,
): void {
  const r = PRINCE.mirrors.radius;
  const zone = (at: Point) => {
    ctx.fillStyle = SPELL_LOOK.void;
    ctx.globalAlpha = lerp(0.22, 0.42, progress);
    ctx.beginPath();
    ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
    ctx.fill();
    strokeOutline(ctx);
    ctx.globalAlpha = 1;
    drawEmberRing(ctx, at.x, at.y, r, SPELL_LOOK.ring, time);
  };
  for (const m of p.mirrors) zone(m);
  zone(boss); // le même sous le vrai : seuls ses yeux le trahissent d'abord
  if (progress < SPELL_LOOK.revealAt) return;
  // Puis la portée de ses griffes, plus longue : on a le temps d'en sortir
  const a = Math.atan2(p.clawDirY, p.clawDirX);
  ctx.fillStyle = PRINCE_LOOK.danger;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.arc(boss.x, boss.y, PRINCE.claws.range, a - Math.PI / 2, a + Math.PI / 2);
  ctx.fill();
}

/** Un faux Prince vole en éclats de miroir */
function shatter(ctx: Ctx, at: Point, age: number): void {
  const r = PRINCE.mirrors.radius;
  ctx.globalAlpha = 1 - age;
  for (let i = 0; i < 46; i++) {
    const a = hash(i) * Math.PI * 2;
    const d = r * (0.25 + 0.75 * hash(i + 50)) * Math.min(1, age * 2.2);
    ctx.fillStyle = i % 4 === 0 ? '#ffffff' : i % 2 ? SPELL_LOOK.voidLight : SPELL_LOOK.void;
    dot(ctx, at.x + Math.cos(a) * d, at.y - 50 * (1 - age) + Math.sin(a) * d, i % 3 === 0 ? 16 : 8);
  }
  drawEmberRing(ctx, at.x, at.y, r * Math.min(1, 0.4 + age * 2), SPELL_LOOK.ring, 0, 1 - age);
}

function blackHole(ctx: Ctx, p: PrinceAbilitySystem, progress: number, time: number): void {
  const { duration, radius } = PRINCE.blackHole;
  const pulled = p.pulling ? clamp((p.clock - p.strikeAt) / duration, 0, 1) : 0;
  const { x, y } = ABYSS;
  // Zone de l'explosion : visible dès l'annonce, de plus en plus vive
  ctx.fillStyle = SPELL_LOOK.void;
  ctx.globalAlpha = 0.22 + pulled * 0.26;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  strokeOutline(ctx);
  ctx.globalAlpha = 1;
  drawEmberRing(ctx, x, y, radius, SPELL_LOOK.ring, time * (1 + pulled * 3));
  // Matière aspirée en spirale
  const speed = p.pulling ? 0.9 : 0.35;
  for (let i = 0; i < 90; i++) {
    const t = (hash(i) + time * speed * (0.6 + hash(i + 200) * 0.6)) % 1;
    const d = 40 + (1 - t) ** 1.5 * (radius * 1.7);
    const a = hash(i + 100) * Math.PI * 2 + t * t * 5;
    ctx.fillStyle = i % 5 === 0 ? '#ffffff' : i % 2 ? SPELL_LOOK.voidLight : SPELL_LOOK.void;
    ctx.globalAlpha = Math.min(1, t * 3) * progress;
    dot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, t > 0.7 ? 8 : 4);
  }
  ctx.globalAlpha = 1;
  // Cœur : disque noir en pixels, bord clair
  const core = lerp(0, 46, progress) + pulled * 34;
  disc(ctx, x, y, core + 10, SPELL_LOOK.void);
  disc(ctx, x, y, core + 5, pulled > 0.8 ? '#ffffff' : SPELL_LOOK.voidLight);
  disc(ctx, x, y, core, '#07020c');
}

/** Disque en pixels de 4 px, une bande par rangée */
function disc(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let dy = -Math.ceil(r / PX) * PX; dy < r; dy += PX) {
    const w = Math.round(Math.sqrt(Math.max(0, r * r - (dy + PX / 2) ** 2)) / PX) * PX;
    // 1 px de recouvrement : la caméra n'est pas sur un pixel entier, sinon des rayures
    if (w > 0) ctx.fillRect(x - w, y + dy, w * 2, PX + 1);
  }
}

function implosion(ctx: Ctx, age: number): void {
  const r = PRINCE.blackHole.radius;
  const front = r * Math.min(1, age * 2.5);
  ctx.globalAlpha = (1 - age) * 0.8;
  disc(ctx, ABYSS.x, ABYSS.y, front, age < 0.2 ? '#ffffff' : SPELL_LOOK.void);
  ctx.globalAlpha = 1 - age;
  for (let i = 0; i < 80; i++) {
    const a = (i / 80) * Math.PI * 2;
    const d = front * (0.85 + hash(i) * 0.15);
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : SPELL_LOOK.voidLight;
    dot(ctx, ABYSS.x + Math.cos(a) * d, ABYSS.y + Math.sin(a) * d, 12);
  }
}

/** Les parts de l'île de la parité `turn`, d'un seul tracé */
function slices(ctx: Ctx, p: PrinceAbilitySystem, radius: number, turn: number): void {
  const n = PRINCE.judgment.slices;
  const step = (Math.PI * 2) / n;
  ctx.beginPath();
  for (let i = turn; i < n; i += 2) {
    const a = p.sliceAngle + i * step;
    ctx.moveTo(ABYSS.x, ABYSS.y);
    ctx.arc(ABYSS.x, ABYSS.y, radius, a, a + step);
  }
}

function judgment(ctx: Ctx, p: PrinceAbilitySystem, radius: number, progress: number): void {
  if (p.attack !== 'judgment') return;
  const n = PRINCE.judgment.slices;
  slices(ctx, p, radius, p.sliceTurn);
  ctx.fillStyle = PRINCE_LOOK.danger;
  // Clignote juste avant de tomber
  const blink = progress > 0.75 && Math.floor(progress * 40) % 2 === 0;
  ctx.globalAlpha = blink ? 0.6 : lerp(0.24, 0.48, progress);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = SPELL_LOOK.hot;
  for (let i = 0; i < n; i++) {
    const a = p.sliceAngle + (i / n) * Math.PI * 2;
    for (let d = 12; d < radius; d += 14)
      dot(ctx, ABYSS.x + Math.cos(a) * d, ABYSS.y + Math.sin(a) * d, 8);
  }
}

/** Le coup du Jugement : des colonnes de feu sur les parts condamnées */
function smite(ctx: Ctx, p: PrinceAbilitySystem, radius: number): void {
  const age = (p.clock - p.smittenAt) / SPELL_LOOK.smiteFor;
  if (age >= 1) return;
  // Après le 1er coup, `sliceTurn` désigne déjà les autres parts
  const turn = p.attack === 'judgment' ? 1 - p.sliceTurn : p.sliceTurn;
  const n = PRINCE.judgment.slices;
  slices(ctx, p, radius, turn);
  ctx.fillStyle = age < 0.2 ? '#ffe9b0' : '#ff7a2a';
  ctx.globalAlpha = (1 - age) * 0.55;
  ctx.fill();
  for (const [color, tall, wide] of SPELL_LOOK.wallFlames) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 1 - age;
    for (let i = 0; i < 64; i++) {
      const slice = turn + 2 * (i % (n / 2));
      const a = p.sliceAngle + ((slice + 0.12 + hash(i) * 0.76) / n) * Math.PI * 2;
      const d = radius * Math.sqrt(0.04 + hash(i + 80) * 0.94);
      const h = Math.round((tall * 1.6 * (1 - age) * (0.6 + hash(i + 9) * 0.4)) / PX) * PX;
      const x = ABYSS.x + Math.cos(a) * d;
      const y = ABYSS.y + Math.sin(a) * d;
      ctx.fillRect(Math.round((x - wide / 2) / PX) * PX, Math.round((y - h) / PX) * PX, wide, h);
    }
  }
}

/** Dans le sprite (64 × 72) : haut des yeux pour chaque image levée des griffes */
const EYE_ROWS = [17, 18, 16, 16] as const;
const EYES = [
  [26, 6],
  [34, 4],
] as const;

/**
 * Yeux d'un Prince pendant les Reflets : éteints sur les faux, en feu sur le vrai. `feet` : bas du
 * sprite, `scale` : px par pixel du sprite.
 */
export function renderMirrorEyes(
  ctx: Ctx,
  x: number,
  feet: number,
  scale: number,
  mirrored: boolean,
  frame: number,
  real: boolean,
  time: number,
): void {
  const top = feet - (72 - (EYE_ROWS[frame] ?? 16)) * scale;
  for (const [col, w] of EYES) {
    const left = Math.round(x) + (mirrored ? 32 - col - w : col - 32) * scale;
    if (!real) {
      ctx.fillStyle = SPELL_LOOK.deadEye;
      ctx.fillRect(left, top, w * scale, 3 * scale);
      continue;
    }
    // Flammes qui sortent des yeux
    for (let i = 0; i < 5; i++) {
      const rise = (time * 2.2 + hash(i + col)) % 1;
      ctx.fillStyle = rise < 0.4 ? '#fff6d6' : SPELL_LOOK.hot;
      const size = rise < 0.6 ? scale * 2 : scale;
      ctx.fillRect(
        left + Math.round(((i / 5) * w * scale) / scale) * scale,
        top + scale - Math.round((rise * 26) / scale) * scale,
        size,
        size,
      );
    }
  }
}
