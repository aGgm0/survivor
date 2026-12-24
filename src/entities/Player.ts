import { GuardShield } from './GuardShield';
import { lerp, normalizeInto, type Vec2 } from '../core/math';
import { PLAYER_BASE, type CharacterBonus, type PlayerBaseStats } from '../data/player';
import { playerDamage, type ResistType } from '../data/combat';
import { frameAt, type SpriteAtlas } from '../core/SpriteAtlas';
import { HIT_FLASH_TINT, PLAYER_SPRITE, type SpriteDef } from '../data/sprites';

const PLAYER_COLOR = '#8a6cff';
/** Couleur et durée (s) du flash quand le joueur prend un coup */
const HIT_FLASH_COLOR = '#ffffff';
const HIT_FLASH_TIME = 0.1;

export class Player {
  x = 0;
  y = 0;
  /** Position à l'update précédente : sert à l'interpolation au rendu. */
  prevX = 0;
  prevY = 0;
  /** Vitesse actuelle en px/s (sert à transmettre l'élan aux ennemis que le joueur bouscule). */
  vx = 0;
  vy = 0;
  speed: number = PLAYER_BASE.speed;
  readonly radius: number = PLAYER_BASE.radius;
  maxHp: number = PLAYER_BASE.maxHp;
  hp: number = PLAYER_BASE.maxHp;
  /** Traînée claire de la barre de PV sous le joueur (voir systems/hpTrail.ts) */
  hpTrail: number = PLAYER_BASE.maxHp;
  hpTrailHold = 0;
  /**
   * Stats de base du perso joué (PV, vitesse, résistances...) : les passifs et la Boutique en
   * ajoutent un pourcentage (systems/playerStats.ts). Celles de PLAYER_BASE par défaut.
   */
  base: PlayerBaseStats = PLAYER_BASE;
  /** Résistances aux coups reçus, par type (réduction = A / (A + 100)) */
  physicalResist: number = PLAYER_BASE.physicalResist;
  magicalResist: number = PLAYER_BASE.magicalResist;
  /** PV rendus par seconde */
  regen: number = PLAYER_BASE.regen;
  /** px : les gemmes d'XP dans ce rayon sont attirées */
  pickupRadius: number = PLAYER_BASE.pickupRadius;
  /** Multiplicateurs appliqués à toutes les armes (modifiés par les passifs) */
  damageMult = 1;
  cooldownMult = 1;
  knockbackMult = 1;
  /** Taille des projectiles, orbes, aura, explosions (passif Taille) */
  sizeMult = 1;
  /** Vitesse des projectiles et rotation des orbes (passif Vélocité) */
  projectileSpeedMult = 1;
  /** Projectiles / orbes en plus (passif Duplicateur) */
  extraCount = 0;
  /** Retirée de la résistance des ennemis, pour toutes les armes (passif Pénétration) */
  penetration = 0;
  /** Ulti rechargé plus vite, en fraction (passif Ferveur) ; s'ajoute au bonus de la Boutique */
  ultiPct = 0;
  /** En plus, seulement pour les armes de ce type (bonus des persos, bloc B de la 0.5) */
  readonly typePenetration: Record<ResistType, number> = { physical: 0, magical: 0 };

  /** Pendant un ulti (Rage) : dégâts en plus par type et vitesse de marche ×. Remis à 0 / 1 à sa fin */
  readonly ultiTypeDamage: Record<ResistType, number> = { physical: 0, magical: 0 };
  ultiSpeedMult = 1;
  /** Marche × quand il porte l'eau pure (défi des Fontaines) */
  burdenMult = 1;
  /** Coups reçus depuis le début (l'eau se renverse à chacun) */
  hitsTaken = 0;
  /** Ulti (Rempart runique, Danse des lames) : aucun coup ne porte */
  invulnerable = false;
  /** Bouclier de l'enchantement Garde */
  readonly guard = new GuardShield();
  /** Armée des morts éveillée : une âme se sacrifie (même règle, chargé tant qu'il y a une âme) */
  readonly soulGuard = new GuardShield();

  /** Bonus du perso sur ses armes (dégâts par type, famille) : lu par Weapon.recompute */
  get characterBonus(): CharacterBonus | undefined {
    return this.base.bonus;
  }
  /** Secondes de flash restantes (retour visuel d'un coup reçu, aucun effet de jeu). */
  hitFlashTimer = 0;
  /** Temps (s) qui fait avancer l'animation du sprite (aucun effet de jeu). */
  animTime = 0;
  /** Taille d'affichage (1 : normale, 0 : disparu), mise par la scène pendant la mort */
  deathScale = 1;
  /** Apparence (celle du perso choisi) : purement visuel */
  sprite: SpriteDef = PLAYER_SPRITE;

  /** Direction regardée (vecteur de longueur 1) : vers la droite au départ */
  facingX = 1;
  facingY = 0;

  // Réutilisé à chaque update pour ne pas allouer d'objet.
  private readonly dir: Vec2 = { x: 0, y: 0 };

  get isDead(): boolean {
    return this.hp <= 0;
  }

  /**
   * `axisX` / `axisY` valent -1, 0 ou 1 (directions demandées par le joueur).
   * On reçoit des nombres plutôt que l'Input : Player reste testable sans clavier.
   */
  update(dt: number, axisX: number, axisY: number): void {
    this.syncPrevious();
    this.animTime += dt;
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    // Régénération multipliée par dt comme tout le reste : même vitesse quel que soit le FPS.
    // Pas de régén en pause / level up / fin de partie : cette update ne tourne alors pas.
    this.heal(this.regen * dt);
    // Sans normalisation, la diagonale (1, 1) a une longueur de ~1,41 : on irait 41 % plus vite.
    normalizeInto(axisX, axisY, this.dir);
    // Direction du regard (Épée) : la dernière direction de marche, gardée à l'arrêt.
    if (axisX !== 0 || axisY !== 0) {
      this.facingX = this.dir.x;
      this.facingY = this.dir.y;
    }
    this.vx = this.dir.x * this.speed * this.ultiSpeedMult * this.burdenMult;
    this.vy = this.dir.y * this.speed * this.ultiSpeedMult * this.burdenMult;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }

  /** Malédiction : multiplie tous les coups reçus */
  damageTakenMult = 1;

  /**
   * Encaisse un coup de `rawDamage` (avant résistance), physique ou magique. Pas d'invincibilité :
   * c'est chaque ennemi qui a son propre délai entre deux coups (voir GameScene). Renvoie vrai si
   * le coup a porté.
   */
  takeHit(rawDamage: number, type: ResistType): boolean {
    if (this.isDead || this.invulnerable) return false;
    if (this.guard.blocks(rawDamage * this.damageTakenMult)) return false;
    if (this.soulGuard.blocks(rawDamage * this.damageTakenMult)) return false;
    const resistance = type === 'physical' ? this.physicalResist : this.magicalResist;
    this.hp = Math.max(0, this.hp - playerDamage(rawDamage * this.damageTakenMult, resistance));
    this.hitFlashTimer = HIT_FLASH_TIME;
    this.hitsTaken++;
    return true;
  }

  /** Rend des PV, sans dépasser le maximum. */
  heal(amount: number): void {
    if (this.isDead) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  /** Aligne la position précédente sur l'actuelle (début d'update, pause, téléportation). */
  syncPrevious(): void {
    this.prevX = this.x;
    this.prevY = this.y;
  }

  renderX(alpha: number): number {
    return lerp(this.prevX, this.x, alpha);
  }

  renderY(alpha: number): number {
    return lerp(this.prevY, this.y, alpha);
  }

  /** `sprites` absent (image pas encore chargée, ou introuvable) : on dessine un cercle. */
  render(ctx: CanvasRenderingContext2D, alpha: number, sprites?: SpriteAtlas | null): void {
    const x = this.renderX(alpha);
    const y = this.renderY(alpha);
    const flashing = this.hitFlashTimer > 0;

    const moving = this.vx !== 0 || this.vy !== 0;
    // Perso repeint (atlas des héros) : celui du pack s'il n'a pas chargé
    const own = this.sprite;
    const look = own.fallback && sprites?.animation(own.run).length === 0 ? own.fallback : own;
    const anim = sprites?.animation(moving ? look.run : look.idle);
    const frame = anim && frameAt(anim, this.animTime, look.frameTime);
    if (this.deathScale <= 0) return;
    if (sprites && frame) {
      // Pieds posés sur le bas de la hitbox : le sprite dépasse vers le haut, comme un perso debout.
      const tint = flashing ? HIT_FLASH_TINT : undefined;
      const feet = y + this.radius;
      if (this.deathScale < 1) {
        // Mort : s'écrase d'abord (la hauteur baisse plus vite que la largeur), pieds au sol.
        const s = this.deathScale;
        ctx.save();
        ctx.translate(x, feet);
        ctx.scale(Math.sqrt(s), s);
        sprites.draw(ctx, frame, 0, 0, look.scale, this.facingX < 0, tint);
        ctx.restore();
      } else sprites.draw(ctx, frame, x, feet, look.scale, this.facingX < 0, tint);
    } else {
      ctx.fillStyle = flashing ? HIT_FLASH_COLOR : PLAYER_COLOR;
      ctx.beginPath();
      ctx.arc(x, y, this.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
