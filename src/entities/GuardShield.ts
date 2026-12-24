import type { EnchantEffect } from '../data/enchantments';

type GuardEffect = Extract<EnchantEffect, { kind: 'guard' }>;

/**
 * Bouclier de l'enchantement Garde : les coups de l'arme enchantée le chargent, il bloque un gros
 * coup, puis protège un court instant. La scène lui donne le temps de partie et les coups ; le
 * joueur lui demande si un coup est bloqué. Un seul par partie (un passif n'enchante qu'une arme).
 */
export class GuardShield {
  /** Réglages de l'enchantement, null tant qu'aucune arme ne le porte */
  effect: GuardEffect | null = null;
  /** Temps de partie, noté par la scène à chaque update */
  now = 0;
  /** Blocages faits (la scène en déduit le son et l'effet) */
  blocked = 0;
  private charge = 0;
  private nextAt = 0;
  private safeUntil = -1;

  /** Un coup de l'arme enchantée a touché */
  hit(): void {
    if (this.effect) this.charge = Math.min(this.effect.hits, this.charge + 1);
  }

  /** Vide la charge (Armée des morts : plus d'âme à sacrifier) */
  drain(): void {
    this.charge = 0;
  }

  get ready(): boolean {
    return this.effect !== null && this.charge >= this.effect.hits && this.now >= this.nextAt;
  }

  /** Invincible juste après un blocage */
  get protecting(): boolean {
    return this.now < this.safeUntil;
  }

  /** Vrai si ce coup (avant résistance) est annulé ; use le bouclier s'il le faut. */
  blocks(damage: number): boolean {
    if (this.protecting) return true;
    const { effect } = this;
    if (!effect || !this.ready || damage < effect.minDamage) return false;
    this.charge = 0;
    this.nextAt = this.now + effect.cooldown;
    this.safeUntil = this.now + effect.shield;
    this.blocked++;
    return true;
  }
}
