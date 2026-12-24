import type { Weapon } from '../entities/Weapon';

/**
 * Enchantements qui agissent sur les kills de leur arme : Vampirisme (PV rendus, plafonnés par
 * seconde de partie), Moisson (XP de la gemme) et Catalyse (jauge de l'ulti). Un seul objet par partie : un passif n'enchante
 * qu'une arme, donc un seul plafond de Vampirisme.
 */
export class KillEnchantments {
  /** Seconde de partie en cours (entière) et PV déjà rendus pendant celle-ci */
  private second = -1;
  private healed = 0;

  /** PV à rendre pour un kill de `weapon` à l'instant `now` (0 sans Vampirisme ou plafond atteint). */
  lifesteal(weapon: Weapon | null, now: number): number {
    const effect = weapon?.enchantment?.effect;
    if (effect?.kind !== 'lifesteal') return 0;
    const second = Math.floor(now);
    if (second !== this.second) {
      this.second = second;
      this.healed = 0;
    }
    const amount = Math.min(effect.perKill, effect.maxPerSecond - this.healed);
    if (amount <= 0) return 0;
    this.healed += amount;
    return amount;
  }

  /** Ce que vaut un kill de `weapon` pour la jauge de l'ulti (Catalyse : ×2). */
  ultiKills(weapon: Weapon | null): number {
    const effect = weapon?.enchantment?.effect;
    return effect?.kind === 'catalyst' ? effect.killMult : 1;
  }

  /** Multiplicateur d'XP de la gemme d'un ennemi tué par `weapon` (Moisson). */
  xpMult(weapon: Weapon | null): number {
    const effect = weapon?.enchantment?.effect;
    return effect?.kind === 'harvest' ? effect.xpMult : 1;
  }
}
