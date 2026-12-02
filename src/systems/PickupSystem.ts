import type { Camera } from '../core/Camera';
import { lerp } from '../core/math';
import { Pool, type Poolable } from '../core/Pool';
import { PICKUPS, RARE_KINDS, type RareKind } from '../data/furniture';
import { PICKUP_SPRITES, RARE_BOMB_SPRITE, RARE_PIXEL_ART, type PixelArt } from '../data/sprites';
import { frameAt, type SpriteAtlas } from '../core/SpriteAtlas';
import { GEM_MAGNET } from '../data/xp';
import type { Collector } from './GemSystem';

export type PickupKind = 'gold' | 'food' | RareKind;

/** px par pixel des dessins d'objets rares (comme les sprites du pack, ×2) */
const RARE_PIXEL = 3;
/** Scintillement autour d'un objet rare : rayon (px) et tours par seconde */
const SPARKLE_RADIUS = 21;
const SPARKLE_SPEED = 0.6;

/** Une pièce d'or ou de la nourriture au sol (lâchée par le mobilier). */
class Pickup implements Poolable {
  active = false;
  kind: PickupKind = 'gold';
  /** Or rapporté, ou PV rendus */
  value = 0;
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  attracted = false;
  speed = 0;
}

/**
 * Pièces et nourriture : même aimant que les gemmes d'XP (attirées dans le rayon de ramassage,
 * puis elles accélèrent jusqu'au joueur). En pool : aucune allocation en jeu.
 */
export class PickupSystem {
  private readonly pickups = new Pool(PICKUPS.poolSize, () => new Pickup());
  /** Ramassé pendant la dernière update (lu par la scène) */
  gold = 0;
  heal = 0;
  /** Objets rares ramassés pendant la dernière update, par sorte (objet créé une seule fois) */
  readonly rares: Record<RareKind, number> = { hourglass: 0, purse: 0, bomb: 0, magnet: 0 };

  /** Réserve pleine : l'objet est perdu (rare : 200 objets au sol, 8 meubles au maximum). */
  drop(kind: PickupKind, value: number, x: number, y: number): void {
    const p = this.pickups.acquire();
    if (!p) return;
    p.kind = kind;
    p.value = value;
    p.x = p.prevX = x;
    p.y = p.prevY = y;
    p.attracted = false;
    p.speed = 0;
  }

  update(dt: number, collector: Collector): void {
    this.gold = 0;
    this.heal = 0;
    for (const k of RARE_KINDS) this.rares[k] = 0;
    const pickupSq = collector.pickupRadius * collector.pickupRadius;
    for (const p of this.pickups.items) {
      if (!p.active) continue;
      p.prevX = p.x;
      p.prevY = p.y;
      const dx = collector.x - p.x;
      const dy = collector.y - p.y;
      const distSq = dx * dx + dy * dy;
      if (!p.attracted) {
        if (distSq > pickupSq) continue;
        p.attracted = true;
        p.speed = GEM_MAGNET.startSpeed;
      }
      p.speed += GEM_MAGNET.acceleration * dt;
      const dist = Math.sqrt(distSq);
      const step = p.speed * dt;
      if (dist <= collector.radius || step >= dist) {
        if (p.kind === 'gold') this.gold += p.value;
        else if (p.kind === 'food') this.heal += p.value;
        else this.rares[p.kind]++;
        this.pickups.release(p);
        continue;
      }
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
    }
  }

  /** Fige les objets (pause, fin) : sans ça, l'interpolation les ferait trembler. */
  freeze(): void {
    for (const p of this.pickups.items) {
      p.prevX = p.x;
      p.prevY = p.y;
    }
  }

  /** Objets au sol (tests, debug). */
  get activeCount(): number {
    return this.pickups.activeCount;
  }

  /** Objets au sol, en lecture (le bot de simulation y cherche la nourriture). */
  get items(): readonly Readonly<Pickup>[] {
    return this.pickups.items;
  }

  /**
   * À appeler entre `camera.begin` et `camera.end` (coordonnées monde). Avec l'atlas : pièce
   * animée et potion, posées sur leur position ; sans : des ronds de couleur.
   */
  render(
    ctx: CanvasRenderingContext2D,
    alpha: number,
    camera: Camera,
    sprites?: SpriteAtlas | null,
    time = 0,
  ): void {
    this.renderRares(ctx, alpha, camera, sprites ?? null, time);
    if (sprites) {
      this.renderSprites(ctx, alpha, camera, sprites, time);
      return;
    }
    for (const kind of ['gold', 'food'] as const) {
      const radius = kind === 'gold' ? PICKUPS.goldRadius : PICKUPS.foodRadius;
      ctx.beginPath();
      for (const p of this.pickups.items) {
        if (!p.active || p.kind !== kind) continue;
        const x = lerp(p.prevX, p.x, alpha);
        const y = lerp(p.prevY, p.y, alpha);
        if (x < camera.left - radius || x > camera.right + radius) continue;
        if (y < camera.top - radius || y > camera.bottom + radius) continue;
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
      ctx.fillStyle = kind === 'gold' ? PICKUPS.goldColor : PICKUPS.foodColor;
      ctx.fill();
    }
  }

  private renderSprites(
    ctx: CanvasRenderingContext2D,
    alpha: number,
    camera: Camera,
    sprites: SpriteAtlas,
    time: number,
  ): void {
    const items = this.pickups.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p?.active || (p.kind !== 'gold' && p.kind !== 'food')) continue;
      const look = PICKUP_SPRITES[p.kind];
      // Décalage par objet : les pièces ne tournent pas toutes en même temps.
      const frame = frameAt(sprites.animation(look.anim), time + i * 0.17, look.frameTime);
      if (!frame) continue;
      const x = lerp(p.prevX, p.x, alpha);
      const y = lerp(p.prevY, p.y, alpha);
      const half = frame.h * look.scale;
      if (x < camera.left - half || x > camera.right + half) continue;
      if (y < camera.top - half || y > camera.bottom + half) continue;
      // Centré sur sa position (le bas du sprite à mi-hauteur sous le centre).
      sprites.draw(ctx, frame, x, y + half / 2, look.scale, false);
    }
  }

  /**
   * Objets rares : leur dessin en pixels (la bombe du pack si l'atlas est là), avec 4 éclats qui
   * tournent et clignotent autour pour qu'on les repère dans la horde.
   */
  private renderRares(
    ctx: CanvasRenderingContext2D,
    alpha: number,
    camera: Camera,
    sprites: SpriteAtlas | null,
    time: number,
  ): void {
    const reach = SPARKLE_RADIUS + 4;
    for (const p of this.pickups.items) {
      if (!p.active || p.kind === 'gold' || p.kind === 'food') continue;
      const x = Math.round(lerp(p.prevX, p.x, alpha));
      const y = Math.round(lerp(p.prevY, p.y, alpha));
      if (x < camera.left - reach || x > camera.right + reach) continue;
      if (y < camera.top - reach || y > camera.bottom + reach) continue;
      // Éclats : 4 carrés de 2 px, un sur deux allumé à tour de rôle
      const turn = time * SPARKLE_SPEED * Math.PI * 2;
      const blink = Math.floor(time * 4) % 2;
      ctx.fillStyle = PICKUPS.rareColor;
      for (let k = 0; k < 4; k++) {
        const a = turn + (k * Math.PI) / 2;
        const size = (k + blink) % 2 === 0 ? 4 : 2;
        ctx.fillRect(
          Math.round(x + Math.cos(a) * SPARKLE_RADIUS) - size / 2,
          Math.round(y + Math.sin(a) * SPARKLE_RADIUS) - size / 2,
          size,
          size,
        );
      }
      if (p.kind === 'bomb' && sprites) {
        const frame = frameAt(
          sprites.animation(RARE_BOMB_SPRITE.anim),
          time,
          RARE_BOMB_SPRITE.frameTime,
        );
        if (frame) {
          const h = frame.h * RARE_BOMB_SPRITE.scale;
          sprites.draw(ctx, frame, x, y + h / 2, RARE_BOMB_SPRITE.scale, false);
          continue;
        }
      }
      drawPixelArt(ctx, RARE_PIXEL_ART[p.kind], x, y);
    }
  }
}

/** Dessine un petit dessin en pixels centré sur (x, y). */
function drawPixelArt(ctx: CanvasRenderingContext2D, art: PixelArt, x: number, y: number): void {
  const w = (art.rows[0]?.length ?? 0) * RARE_PIXEL;
  const h = art.rows.length * RARE_PIXEL;
  const left = x - w / 2;
  const top = y - h / 2;
  for (let r = 0; r < art.rows.length; r++) {
    const row = art.rows[r] ?? '';
    for (let c = 0; c < row.length; c++) {
      const color = art.palette[row[c] ?? '.'];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(left + c * RARE_PIXEL, top + r * RARE_PIXEL, RARE_PIXEL, RARE_PIXEL);
    }
  }
}
