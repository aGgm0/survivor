// Ce qui se passe pendant une partie, annoncé par les règles (GameScene, systèmes) à qui veut
// l'entendre. Aujourd'hui un seul écouteur : Feedback (son, tremblement, particules, nombres
// de dégâts). Les règles ne savent pas ce qu'on en fait : la simulation tourne sans aucun effet.
// Des méthodes plutôt que des objets « événement » : aucune allocation par événement.

import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import type { OneShotName } from '../data/sprites';
import type { HitKind } from '../systems/damage';

export interface RunEvents {
  /**
   * Un ennemi (ou une caisse) vient d'être touché, coup fatal compris. `reduction` : part des
   * dégâts retirée par sa résistance (0 à 1)
   */
  enemyHit(enemy: Enemy, damage: number, kind: HitKind, source: Weapon, reduction: number): void;
  /** Un ennemi tombe (pas le mobilier : voir `crateBroken`) */
  enemyKilled(enemy: Enemy): void;
  /** Une caisse ou un tonneau est cassé */
  crateBroken(x: number, y: number, radius: number): void;
  /** Le joueur prend un coup d'un ennemi au contact */
  playerHit(): void;
  /** Un ou plusieurs niveaux gagnés d'un coup, le joueur en (x, y) */
  levelUp(x: number, y: number): void;
  /** Ramassages de cette update */
  gemsPicked(): void;
  goldPicked(): void;
  healed(): void;
  /**
   * Capacités des boss : début d'une charge, annonce d'une charge (`typeId` : type de l'ennemi qui
   * charge, pour son son), annonce d'une invocation
   */
  bossCharge(): void;
  chargeWarning(typeId?: string): void;
  summonWarning(): void;
  /** Regard du boss à l'œil : début de la visée, départ du rayon */
  gazeWarning(): void;
  gazeFire(): void;
  /** Écrasement du boss à l'œil : début de l'annonce, puis coup de rayon `radius` en (x, y) */
  slamWarning(): void;
  slamImpact(x: number, y: number, radius: number): void;
  /** Lanceur de sorts (Chaman) : début de l'annonce d'un sort */
  castWarning(): void;
  /** Kamikaze : mèche allumée, puis explosion de rayon `radius` en (x, y) */
  fuseLit(): void;
  kamikazeBlast(x: number, y: number, radius: number): void;
  /** Explosion (Trait éclaté) */
  explosion(x: number, y: number, radius: number, color: string): void;
  /** Départ d'une onde de feu (Fournaise) */
  auraPulse(x: number, y: number, radius: number): void;
  /** Coup d'épée en arc, ou d'estoc. `angle` = direction, `arc` = ouverture (rad) */
  slash(x: number, y: number, angle: number, arc: number, range: number, color: string): void;
  thrust(x: number, y: number, angle: number, arc: number, range: number, color: string): void;
  /** Effet du pack à jouer (explosion d'une mine, foudre de l'Orage, étincelles d'un coup) */
  effect(name: OneShotName, x: number, y: number, size: number, angle?: number): void;
  /** Une arme vient de tirer, lancer ou poser (le son dépend de son type) */
  fired(source: Weapon): void;
  /** Un choix validé dans un écran de la partie (carte de level up, relance) */
  uiClick(): void;
}
