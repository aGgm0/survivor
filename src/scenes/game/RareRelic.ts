// Relique : une arme rare lâchée par un boss flotte là où il est mort, jusqu'à ce que le joueur
// marche dessus (0.6, choisie sur tools/ui/rare-card-preview.html). Le combat n'est pas coupé.
import type { Camera } from '../../core/Camera';
import { RARE_RELIC } from '../../data/rareWeapons';
import { RELIC_LOOK } from '../../data/feel';
import type { WeaponDef } from '../../data/weapons';
import { renderEdgeArrow } from './edgeArrow';

export class RareRelic {
  /** L'arme au sol ; null : pas de relique */
  def: WeaponDef | null = null;
  x = 0;
  y = 0;
  private bornAt = 0;

  place(def: WeaponDef, x: number, y: number, now: number): void {
    this.def = def;
    this.x = x;
    this.y = y;
    this.bornAt = now;
  }

  clear(): void {
    this.def = null;
  }

  /** L'arme si le joueur la touche. Pas pendant son arrivée : on doit la voir se poser. */
  touchedBy(player: { x: number; y: number; radius: number }, now: number): WeaponDef | null {
    if (!this.def || now - this.bornAt < RARE_RELIC.wake) return null;
    const reach = RARE_RELIC.radius + player.radius;
    return Math.hypot(player.x - this.x, player.y - this.y) <= reach ? this.def : null;
  }

  /** Halo au sol, étincelles et icône qui flotte, par-dessus la horde ; flèche hors de l'écran. */
  render(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    icons: ReadonlyMap<string, CanvasImageSource> | null,
    time: number,
  ): void {
    const { def, x, y } = this;
    const age = time - this.bornAt;
    if (!def) return;
    const light = def.damageType === 'light';
    const color = light ? RELIC_LOOK.light : RELIC_LOOK.dark;
    const { lightCore, darkCore } = RELIC_LOOK.pillar;
    this.renderPillar(ctx, camera, age, color, light ? lightCore : darkCore);
    if (age < RELIC_LOOK.hidden) return;
    const { dots, dot, ringX, ringY, sparks, rise, icon } = RELIC_LOOK;
    ctx.fillStyle = color;
    for (let k = 0; k < dots; k++) {
      const a = (k / dots) * Math.PI * 2 + time * RELIC_LOOK.spin;
      const px = Math.round(x + Math.cos(a) * ringX - dot / 2);
      ctx.fillRect(px, Math.round(y + Math.sin(a) * ringY - dot / 2), dot, dot);
    }
    for (let k = 0; k < sparks; k++) {
      // Départs et places décalés par le nombre d'or : jamais alignés, sans tirage
      const t = (time * 0.6 + k * 0.618) % 1;
      ctx.globalAlpha = 1 - t;
      const px = x - ringX * 0.7 + ((k * 0.382) % 1) * ringX * 1.4;
      ctx.fillRect(Math.round(px), Math.round(y - t * rise), 3, 3);
    }
    ctx.globalAlpha = 1;
    const cy = y - RELIC_LOOK.float + Math.sin(time * 3) * 4;
    const image = icons?.get(def.id);
    if (image) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, Math.round(x - icon / 2), Math.round(cy - icon / 2), icon, icon);
    } else {
      // Pack d'icônes absent : un losange à sa couleur
      ctx.save();
      ctx.translate(x, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-icon / 4, -icon / 4, icon / 2, icon / 2);
      ctx.restore();
    }
    renderEdgeArrow(ctx, camera, x, y, time, color, 'Arme rare');
  }

  /** Grand rayon du haut de l'écran jusqu'au sol, puis trait fin tant que la relique est là. */
  private renderPillar(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    age: number,
    color: string,
    core: string,
  ): void {
    const { width, thin, open, hold, close, step, bands, thinAlpha } = RELIC_LOOK.pillar;
    const { x, y } = this;
    const top = Math.floor(camera.top / step) * step;
    const bottom = Math.min(y, camera.bottom);
    if (bottom <= top || x < camera.left - width || x > camera.right + width) return;
    const shut = Math.min(1, Math.max(0, (age - open - hold) / close));
    const big = Math.min(1, age / open) * (1 - shut) ** 2;
    const w = thin + (width - thin) * big;
    // Le trait fin reste discret : il ne doit pas cacher la horde
    const strength = thinAlpha + (1 - thinAlpha) * big;
    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      if (!band) continue;
      ctx.fillStyle = b === bands.length - 1 ? core : color;
      ctx.globalAlpha = band.alpha * strength;
      for (let sy = top; sy < bottom; sy += step) {
        // Bords en marches qui montent : le rayon a l'air de couler, sans dégradé flou
        const wave = big * step * Math.round(Math.sin(sy * 0.045 + age * 14 + b * 2));
        const bw = Math.max(2, Math.round((w * band.share + wave) / 2) * 2);
        ctx.fillRect(Math.round(x - bw / 2), sy, bw, Math.min(step, Math.round(bottom) - sy));
      }
      // Pied arrondi, posé sur le sol : coupé net, le rayon avait l'air d'un rectangle
      const foot = w * band.share * 0.2;
      for (let dy = 0; bottom === y && dy < foot; dy += 4) {
        const fw = Math.round((w * band.share * Math.sqrt(1 - (dy / foot) ** 2)) / 8) * 8;
        ctx.fillRect(Math.round(x - fw / 2), Math.round(y) + dy, fw, 4);
      }
    }
    ctx.globalAlpha = 1;
  }
}
