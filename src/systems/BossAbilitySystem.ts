import type { Pool } from '../core/Pool';
import { BOSS_ABILITIES } from '../data/waves';
import type { GazeDef, SlamDef } from '../data/enemies';
import type { Enemy } from '../entities/Enemy';
import type { SpawnSystem } from './SpawnSystem';

/**
 * Vitesse de la charge (px/s). Le boss de 9:00 marche ×2 mais charge sur ×1,2 (`dashSpeedMult`) :
 * le mouvement ET l'annonce passent par ici, pour que la ligne annoncée soit la vraie trajectoire.
 */
export function chargeSpeed(e: Enemy): number {
  // Chargeur : sa propre vitesse de charge (× palier de vitesse de la vague)
  const own = e.type.charges;
  if (own) return own.speed * e.speedMult;
  return e.type.speed * (e.dashSpeedMult || e.speedMult) * BOSS_ABILITIES.charge.speedMult;
}

/** Durée de la charge (s) */
export function chargeDuration(e: Enemy): number {
  return e.type.charges?.duration ?? BOSS_ABILITIES.charge.duration;
}

/** Durée de l'annonce de la charge (s) */
export function chargeWindup(e: Enemy): number {
  return e.type.charges?.windup ?? (e.chargeWindup || BOSS_ABILITIES.charge.windup);
}

/** Charges enchaînées d'affilée (Chargeur élite ; Champion, plus en phase 2) */
export function chargeChain(e: Enemy): number {
  if (e.phase2 && e.type.phase2) return e.type.phase2.chain;
  return e.type.charges?.chain ?? 1;
}

/** Distance parcourue pendant la charge (px) : longueur de l'annonce. */
export function chargeDistance(e: Enemy): number {
  return chargeSpeed(e) * chargeDuration(e);
}

/**
 * Capacités des boss : charge et invocation (réglages dans BOSS_ABILITIES). La charge sert aussi
 * aux ennemis qui ont `charges` (Chargeur), avec leurs propres réglages, à portée du joueur.
 * Chaque capacité passe par une étape d'ANNONCE (dessinée par la scène) avant d'agir :
 * c'est ce qui permet au joueur de l'esquiver. Le mouvement pendant la charge est géré par
 * MovementSystem, qui lit `chargeState`.
 */
export class BossAbilitySystem {
  /** Charges annoncées pendant la dernière update (la scène joue le son d'avertissement). */
  chargeWarnings = 0;
  /** Type du dernier ennemi qui a annoncé une charge (son propre à certains : l'Œil rugit) */
  chargeWarner = '';
  /** Invocations annoncées pendant la dernière update */
  summonWarnings = 0;
  /** Regards : visées commencées et tirs partis pendant la dernière update (sons, tremblement) */
  gazeWarnings = 0;
  gazeShots = 0;
  /** Dégâts des regards reçus par le joueur pendant la dernière update (appliqués par la scène) */
  gazeDamage = 0;
  /** Écrasements : annonces commencées et coups partis pendant la dernière update (sons) */
  slamWarnings = 0;
  slamImpacts = 0;
  /** Dernier coup : centre et rayon (secousse, onde au sol) */
  slamX = 0;
  slamY = 0;
  slamRadius = 0;
  /** Dégâts des écrasements reçus par le joueur pendant la dernière update */
  slamDamage = 0;

  update(
    enemies: Pool<Enemy>,
    now: number,
    playerX: number,
    playerY: number,
    spawner: Pick<SpawnSystem, 'summonAround'>,
    playerRadius = 0,
  ): number {
    let charges = 0;
    this.chargeWarnings = 0;
    this.summonWarnings = 0;
    this.gazeWarnings = 0;
    this.gazeShots = 0;
    this.gazeDamage = 0;
    this.slamWarnings = 0;
    this.slamImpacts = 0;
    this.slamDamage = 0;
    for (const e of enemies.items) {
      if (!e.active || e.isFrozen(now)) continue;
      if (e.type.slam) this.updateSlam(e, e.type.slam, now, playerX, playerY, playerRadius);
      if (e.type.gaze) this.updateGaze(e, e.type.gaze, now, playerX, playerY, playerRadius);
      // Charge à ses propres réglages (Chargeurs, boss à l'œil) ; les boss font trembler l'écran
      if (e.type.charges) {
        if (this.updateCharge(e, now, playerX, playerY) && e.type.boss) charges++;
        continue;
      }
      if (!e.type.boss || e.type.ownAbilities) continue;
      if (this.updateCharge(e, now, playerX, playerY)) charges++;
      this.updateSummon(e, now, spawner);
    }
    return charges;
  }

  /**
   * none → windup (arrêt + ligne rouge) → dash (ligne droite) → none.
   * Renvoie vrai quand le boss se lance (la scène fait trembler l'écran). Un Chargeur ne se
   * lance qu'à portée du joueur (`charges.triggerRange`).
   */
  private updateCharge(e: Enemy, now: number, playerX: number, playerY: number): boolean {
    const interval = e.type.charges?.interval ?? BOSS_ABILITIES.charge.interval;
    switch (e.chargeState) {
      case 'none': {
        if (now < e.nextChargeAt) return false;
        if (e.gazeState !== 'none' || e.slamState !== 'none') return false; // jamais pendant un regard
        if (e.castAt > 0 || e.burstLeft > 0 || e.rainLeft > 0) return false; // une attaque à la fois
        const range = e.type.charges?.triggerRange;
        if (range !== undefined && Math.hypot(playerX - e.x, playerY - e.y) > range) return false;
        e.chargeChainLeft = chargeChain(e) - 1;
        this.aim(e, playerX, playerY);
        e.chargeState = 'windup';
        e.chargeUntil = now + chargeWindup(e);
        this.chargeWarnings++;
        this.chargeWarner = e.type.id;
        return false;
      }
      case 'windup':
        if (now < e.chargeUntil) return false;
        e.chargeState = 'dash';
        e.chargeUntil = now + chargeDuration(e);
        return true;
      case 'dash':
        if (now < e.chargeUntil) return false;
        // Arrêt net à la fin de la charge : sinon il gardait son élan et, freiné comme la horde
        // (accélération limitée), glissait encore loin (~450 px pour le Chargeur élite).
        e.vx = 0;
        e.vy = 0;
        // Chargeur élite : la charge suivante est annoncée tout de suite, vers le joueur
        if (e.chargeChainLeft > 0) {
          e.chargeChainLeft--;
          this.aim(e, playerX, playerY);
          e.chargeState = 'windup';
          e.chargeUntil = now + chargeWindup(e);
          this.chargeWarnings++;
          this.chargeWarner = e.type.id;
          return false;
        }
        e.chargeState = 'none';
        e.nextChargeAt = now + interval * e.abilityRate;
        return false;
    }
  }

  /**
   * Regard : none → aim (la ligne suit le joueur) → lock (figée, clignote) → fire (rayon) → none.
   * Jamais pendant une charge. Le joueur est touché une fois par tir s'il croise le rayon.
   */
  private updateGaze(
    e: Enemy,
    g: GazeDef,
    now: number,
    playerX: number,
    playerY: number,
    playerRadius: number,
  ): void {
    if (Number.isNaN(e.nextGazeAt)) e.nextGazeAt = now + g.firstDelay;
    switch (e.gazeState) {
      case 'none':
        if (now < e.nextGazeAt || e.chargeState !== 'none' || e.slamState !== 'none') return;
        e.gazeState = 'aim';
        e.gazeUntil = now + g.aim;
        // Rage fixée au début : le nombre de rayons ne change pas en cours de regard
        e.gazeBeams = g.rage && e.hp < e.maxHp * g.rage.below ? g.rage.beams : 1;
        this.aimGaze(e, g, playerX, playerY);
        this.gazeWarnings++;
        return;
      case 'aim':
        this.aimGaze(e, g, playerX, playerY);
        if (now < e.gazeUntil) return;
        e.gazeState = 'lock';
        e.gazeUntil = now + g.lock;
        return;
      case 'lock':
        if (now < e.gazeUntil) return;
        e.gazeState = 'fire';
        e.gazeUntil = now + g.fire;
        e.gazeHit = false;
        this.gazeShots++;
        return;
      case 'fire':
        if (!e.gazeHit && gazeHits(e, g, playerX, playerY, playerRadius)) {
          e.gazeHit = true;
          this.gazeDamage += g.damage * e.damageMult;
        }
        if (now < e.gazeUntil) return;
        e.gazeState = 'none';
        e.nextGazeAt = now + g.interval * e.abilityRate;
    }
  }

  /**
   * Écrasement : none → windup (immobile, cercle annoncé autour de lui) → coup → none. En rage,
   * un 2e coup suit, annoncé `rage.delay` s sur un cercle plus grand. Jamais pendant une charge
   * ni un regard : une attaque à la fois.
   */
  private updateSlam(
    e: Enemy,
    slam: SlamDef,
    now: number,
    playerX: number,
    playerY: number,
    playerRadius: number,
  ): void {
    if (Number.isNaN(e.nextSlamAt)) e.nextSlamAt = now + slam.firstDelay;
    if (e.slamState === 'none') {
      if (now < e.nextSlamAt || e.chargeState !== 'none' || e.gazeState !== 'none') return;
      if (Math.hypot(playerX - e.x, playerY - e.y) > slam.triggerRange) return;
      e.slamState = 'windup';
      e.slamStart = now;
      e.slamUntil = now + slam.windup;
      e.slamRadius = slam.radius;
      // Rage fixée au début : le 2e coup est décidé avant le premier
      e.slamLeft = slam.rage && e.hp < e.maxHp * slam.rage.below ? 1 : 0;
      this.slamWarnings++;
      return;
    }
    if (now < e.slamUntil) return;
    this.slamImpacts++;
    this.slamX = e.x;
    this.slamY = e.y;
    this.slamRadius = e.slamRadius;
    if (Math.hypot(playerX - e.x, playerY - e.y) < e.slamRadius + playerRadius)
      this.slamDamage += slam.damage * e.damageMult;
    if (e.slamLeft > 0 && slam.rage) {
      e.slamLeft--;
      e.slamStart = now;
      e.slamUntil = now + slam.rage.delay;
      e.slamRadius = slam.rage.radius;
      return;
    }
    e.slamState = 'none';
    e.nextSlamAt = now + slam.interval * e.abilityRate;
  }

  /** Le regard part de l'œil vers le joueur. */
  private aimGaze(e: Enemy, g: GazeDef, playerX: number, playerY: number): void {
    const dx = playerX - (e.x + g.origin.x);
    const dy = playerY - (e.y + g.origin.y);
    const d = Math.hypot(dx, dy) || 1;
    e.gazeDirX = dx / d;
    e.gazeDirY = dy / d;
  }

  /** Direction fixée MAINTENANT : la ligne rouge montre exactement où il va foncer. */
  private aim(e: Enemy, playerX: number, playerY: number): void {
    const dx = playerX - e.x;
    const dy = playerY - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.chargeDirX = dx / dist;
    e.chargeDirY = dy / dist;
  }

  /** Annonce (cercle violet qui grandit) puis sbires autour du boss. */
  private updateSummon(e: Enemy, now: number, spawner: Pick<SpawnSystem, 'summonAround'>): void {
    const s = BOSS_ABILITIES.summon;
    if (e.summonAt === 0) {
      if (now >= e.nextSummonAt) {
        e.summonAt = now + s.cast;
        this.summonWarnings++;
      }
      return;
    }
    if (now < e.summonAt) return;
    spawner.summonAround(e.x, e.y, now);
    e.summonAt = 0;
    e.nextSummonAt = now + s.interval * e.abilityRate;
  }
}

/**
 * Le rayon du regard touche-t-il le joueur ? Distance du centre du joueur au segment (de l'œil,
 * longueur `length`), comparée à la demi-largeur du rayon plus le rayon du joueur.
 */
export function gazeHits(
  e: Enemy,
  g: GazeDef,
  playerX: number,
  playerY: number,
  playerRadius: number,
): boolean {
  const ox = e.x + g.origin.x;
  const oy = e.y + g.origin.y;
  for (let i = 0; i < e.gazeBeams; i++) {
    // Direction du rayon i : celle du regard tournée de son décalage dans l'éventail
    const a = gazeBeamOffset(e, g, i);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const dx = e.gazeDirX * c - e.gazeDirY * s;
    const dy = e.gazeDirX * s + e.gazeDirY * c;
    const along = Math.max(0, Math.min(g.length, (playerX - ox) * dx + (playerY - oy) * dy));
    const cx = ox + dx * along;
    const cy = oy + dy * along;
    if (Math.hypot(playerX - cx, playerY - cy) < g.width / 2 + playerRadius) return true;
  }
  return false;
}

/** Décalage (rad) du rayon `i` dans l'éventail de la rage ; 0 pour un regard à un seul rayon. */
export function gazeBeamOffset(e: Enemy, g: GazeDef, i: number): number {
  if (e.gazeBeams <= 1 || !g.rage) return 0;
  return ((i - (e.gazeBeams - 1) / 2) * g.rage.spreadDeg * Math.PI) / 180;
}
