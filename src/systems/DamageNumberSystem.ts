import type { Camera } from '../core/Camera';
import { lerp, type Rng } from '../core/math';
import { Pool } from '../core/Pool';
import { PROC_NUMBERS } from '../data/feel';
import { DamageNumber, type DamageNumberStyle } from '../entities/DamageNumber';
import { formatNumber } from '../ui/formatNumber';

// Réglages purement visuels (aucun effet sur le jeu).
const POOL_SIZE = 300;
/** s avant de disparaître */
const LIFETIME = 0.6;
/** px/s vers le haut */
const RISE_SPEED = 50;
/** px : décalage horizontal aléatoire, pour que des nombres simultanés ne se superposent pas */
const JITTER_X = 10;
/** Police pixel de l'interface (chargée par style.css) ; monospace tant qu'elle n'est pas prête */
const FONT = '16px DungeonMode, monospace';
const COLOR = '#ffffff';
const OUTLINE = '#000000';

/**
 * Cache des textes "1", "2"... : convertir un nombre en texte crée une nouvelle chaîne à chaque
 * fois. Les dégâts sont des petits entiers qui reviennent sans cesse : on garde chaque texte.
 */
const textCache: string[] = [];
function damageText(value: number): string {
  const n = Math.round(value);
  return (textCache[n] ??= formatNumber(n));
}
/** Même cache pour les critiques (avec leur suffixe, vide aujourd'hui) */
const critCache: string[] = [];
function critText(value: number): string {
  const n = Math.round(value);
  return (critCache[n] ??= formatNumber(n) + PROC_NUMBERS.crit.suffix);
}

/** Durée de vie d'un nombre selon son style */
function lifetimeOf(style: DamageNumberStyle): number {
  return style === 'crit' ? LIFETIME * PROC_NUMBERS.crit.lifetimeMult : LIFETIME;
}

/** Nombres de dégâts flottants : apparition, montée, fondu, rendu. */
export class DamageNumberSystem {
  readonly numbers = new Pool(POOL_SIZE, () => new DamageNumber());

  /**
   * @param rng générateur DÉDIÉ à l'affichage : utiliser celui du jeu décalerait sa séquence,
   * et une même seed ne donnerait plus la même partie selon les effets visuels.
   */
  constructor(private readonly rng: Rng) {}

  spawn(x: number, y: number, value: number, color: string = COLOR): void {
    // Réserve pleine : on saute ce nombre. C'est du visuel, rien n'est perdu.
    const n = this.numbers.acquire();
    if (!n) return;
    n.show(x + this.rng.range(-JITTER_X, JITTER_X), y, damageText(value), color);
  }

  /** Coup critique : gros nombre rouge */
  spawnCrit(x: number, y: number, value: number): void {
    const n = this.numbers.acquire();
    if (!n) return;
    const { color } = PROC_NUMBERS.crit;
    n.show(x + this.rng.range(-JITTER_X, JITTER_X), y, critText(value), color, 'crit');
  }

  /** Écho : petit nombre violet, décalé à côté du coup qu'il répète */
  spawnEcho(x: number, y: number, value: number): void {
    const n = this.numbers.acquire();
    if (!n) return;
    const { color, offsetX, offsetY } = PROC_NUMBERS.echo;
    n.show(
      x + offsetX + this.rng.range(0, JITTER_X),
      y + offsetY,
      damageText(value),
      color,
      'echo',
    );
  }

  update(dt: number): void {
    const items = this.numbers.items;
    for (let i = 0; i < items.length; i++) {
      const n = items[i];
      if (!n?.active) continue;
      n.prevY = n.y;
      n.y -= RISE_SPEED * dt;
      n.age += dt;
      if (n.age >= lifetimeOf(n.style)) this.numbers.release(n);
    }
  }

  /** Fige les nombres (pause, mort) : sans ça l'interpolation les ferait trembler. */
  freeze(): void {
    for (const n of this.numbers.items) n.prevY = n.y;
  }

  /** À appeler entre `camera.begin` et `camera.end` (coordonnées monde). */
  render(ctx: CanvasRenderingContext2D, alpha: number, camera: Camera): void {
    ctx.font = FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUTLINE;
    ctx.fillStyle = COLOR;
    const items = this.numbers.items;
    for (let i = 0; i < items.length; i++) {
      const n = items[i];
      if (!n?.active) continue;
      const y = lerp(n.prevY, n.y, alpha);
      if (n.x < camera.left || n.x > camera.right || y < camera.top || y > camera.bottom) continue;
      // Fondu sur la seconde moitié de la vie.
      ctx.globalAlpha = Math.min(1, 2 * (1 - n.age / lifetimeOf(n.style)));
      ctx.fillStyle = n.color;
      if (n.style === 'normal') {
        // Contour noir d'abord : le nombre reste lisible sur n'importe quelle couleur d'ennemi.
        ctx.strokeText(n.text, n.x, y);
        ctx.fillText(n.text, n.x, y);
        continue;
      }
      // Critique et écho : leur propre police ; le critique grossit d'un coup puis revient
      ctx.font = PROC_NUMBERS[n.style].font;
      const { pop, popTime } = PROC_NUMBERS.crit;
      const scale = n.style === 'crit' && n.age < popTime ? lerp(pop, 1, n.age / popTime) : 1;
      if (scale !== 1) {
        ctx.save();
        ctx.translate(n.x, y);
        ctx.scale(scale, scale);
        ctx.strokeText(n.text, 0, 0);
        ctx.fillText(n.text, 0, 0);
        ctx.restore();
      } else {
        ctx.strokeText(n.text, n.x, y);
        ctx.fillText(n.text, n.x, y);
      }
      ctx.font = FONT;
    }
    ctx.globalAlpha = 1;
  }
}
