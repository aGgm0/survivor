// Stats du joueur : la base du perso joué, à laquelle passifs et Boutique ajoutent leurs bonus.

import type { PlayerBaseStats } from '../data/player';
import type { Player } from '../entities/Player';

/**
 * Remet toutes les stats du joueur à la base de son perso (`player.base`), sans aucun bonus :
 * les passifs (rebuildPassiveStats) et la Boutique (applyShopBonuses) s'ajoutent ensuite.
 * Les PV actuels ne sont pas touchés.
 */
export function resetPlayerStats(player: Player): void {
  const base = player.base;
  player.maxHp = base.maxHp;
  player.speed = base.speed;
  player.pickupRadius = base.pickupRadius;
  player.regen = base.regen;
  player.physicalResist = base.physicalResist;
  player.magicalResist = base.magicalResist;
  player.damageMult = 1;
  player.cooldownMult = 1;
  player.knockbackMult = 1;
  player.sizeMult = 1;
  player.projectileSpeedMult = 1;
  player.extraCount = 0;
  player.penetration = 0;
  player.ultiPct = 0;
  // Pénétration par type : celle du perso (la Boutique et les passifs n'en donnent pas)
  player.typePenetration.physical = base.bonus?.typePenetration?.physical ?? 0;
  player.typePenetration.magical = base.bonus?.typePenetration?.magical ?? 0;
}

/** Début de partie : le joueur prend les stats de base du perso choisi, PV pleins. */
export function applyCharacterStats(player: Player, stats: PlayerBaseStats): void {
  player.base = stats;
  resetPlayerStats(player);
  player.hp = player.maxHp;
}
