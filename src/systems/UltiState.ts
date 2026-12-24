import { ULTI_GAUGE, type UltiDef } from '../data/ultis';

/**
 * Jauge et durée de l'ulti d'une partie (logique pure, testée). La scène l'avance à chaque update
 * avec le temps écoulé et les kills, et applique les effets quand il est lancé.
 */
export class UltiState {
  /** 0 à 1 */
  fill: number;
  /** Temps de partie où l'ulti en cours s'arrête ; -1 : pas d'ulti en cours */
  activeUntil = -1;
  /** Seconde de partie en cours (entière) et PV déjà rendus pendant celle-ci (Rage) */
  private healSecond = -1;
  private healed = 0;

  constructor(
    readonly def: UltiDef | null,
    fill: number = ULTI_GAUGE.startFill,
    /** Vitesse de recharge (Ferveur, Boutique) : 1.1 = 10 % plus vite */
    private readonly rate = 1,
  ) {
    this.fill = fill;
  }

  /** Faux tant que l'ulti du perso n'est pas codé : pas de bouton, Espace ne fait rien. */
  get available(): boolean {
    return this.def?.effect !== undefined;
  }

  isActive(now: number): boolean {
    return now < this.activeUntil;
  }

  ready(now: number): boolean {
    return this.available && this.fill >= 1 && !this.isActive(now);
  }

  /**
   * Remplit la jauge : `dt` s de partie et `kills` kills (0,1 s chacun, au plus 1 s par seconde).
   * `ratePct` : passif Ferveur ; `maxKillSeconds` : plafond des kills (relevé par Catalyse).
   * Rien pendant que l'ulti agit : la jauge repart de zéro à sa fin.
   */
  charge(
    dt: number,
    kills: number,
    now: number,
    ratePct = 0,
    maxKillSeconds: number = ULTI_GAUGE.maxKillSecondsPerSecond,
  ): void {
    if (!this.available || this.isActive(now)) return;
    const fromKills = Math.min(kills * ULTI_GAUGE.secondsPerKill, dt * maxKillSeconds);
    const fill = this.fill + ((dt + fromKills) * (this.rate + ratePct)) / ULTI_GAUGE.chargeTime;
    // Arrondi : 5 400 pas de 1/60 s n'additionnent pas pile 1 en virgule flottante
    this.fill = fill > 1 - 1e-9 ? 1 : fill;
  }

  /** Lance l'ulti s'il est prêt : vide la jauge et note sa fin. Faux sinon. */
  cast(now: number): boolean {
    if (!this.ready(now)) return false;
    this.fill = 0;
    const effect = this.def?.effect;
    this.activeUntil = effect ? now + effect.duration : now;
    return true;
  }

  /** PV à rendre pour un kill pendant la Rage (plafonnés par seconde de partie), sinon 0. */
  healForKill(now: number): number {
    const effect = this.def?.effect;
    if (effect?.kind !== 'rage' || !this.isActive(now)) return 0;
    const second = Math.floor(now);
    if (second !== this.healSecond) {
      this.healSecond = second;
      this.healed = 0;
    }
    const amount = Math.min(effect.healPerKill, effect.maxHealPerSecond - this.healed);
    if (amount <= 0) return 0;
    this.healed += amount;
    return amount;
  }
}
