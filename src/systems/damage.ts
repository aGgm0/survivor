import type { BurstLookName, ThrustLookName } from '../data/feel';
import {
  CLOSE_RANGE,
  isResistType,
  KNOCKBACK,
  MIN_DAMAGE,
  rareTypeMult,
  resistReduction,
} from '../data/combat';
import type { Enemy } from '../entities/Enemy';
import type { Weapon } from '../entities/Weapon';
import type { EnchantEffect } from '../data/enchantments';
import type { OneShotName } from '../data/sprites';
import { applySlow } from './status';

/**
 * `direct` : coup d'arme ; `poison` : dégâts d'un effet d'état (affichés en vert, sans recul) ;
 * `crit` : coup critique (Épée, enchantement Critique) ; `echo` : 2e coup de l'enchantement Écho.
 * Les deux derniers ne servent qu'à l'affichage : les armes frappent toujours en `direct`.
 */
export type HitKind = 'direct' | 'poison' | 'crit' | 'echo';

/** Ce que la scène veut savoir des coups portés aux ennemis (retour visuel, kills, gemmes...). */
export interface HitEvents {
  /**
   * Un ennemi vient d'être touché (appelé à chaque coup, y compris le coup fatal).
   * `source` : l'arme qui frappe (le bruitage dépend de l'arme). `reduction` : part des dégâts
   * retirée par la résistance de l'ennemi (0 à 1), pour l'affichage.
   */
  onHit(enemy: Enemy, damage: number, kind: HitKind, source: Weapon, reduction: number): void;
  /** Un ennemi tombe à 0 PV : la scène le retire, compte le kill, etc. */
  onKill(enemy: Enemy): void;
  /** Optionnel : un ennemi vient d'être exécuté (Guillotine), avant son `onKill` */
  onExecute?(enemy: Enemy, source: Weapon): void;
  /** Optionnel : une explosion a eu lieu (pour l'effet visuel ; `look` absent : celle du pack). */
  onExplosion?(x: number, y: number, radius: number, color: string, look?: BurstLookName): void;
  /** Optionnel : souffle d'une aura (Fournaise), pour l'effet visuel, le son et le tremblement. */
  onAuraPulse?(x: number, y: number, radius: number, color: string): void;
  /** Optionnel : un coup d'estoc. Mêmes paramètres qu'`onSlash`, avec son apparence. */
  onThrust?(
    x: number,
    y: number,
    angle: number,
    arc: number,
    range: number,
    look: ThrustLookName,
  ): void;
  /** Optionnel : un coup d'épée (pour l'effet visuel). `angle` = direction, `arc` = ouverture (rad). */
  onSlash?(x: number, y: number, angle: number, arc: number, range: number, color: string): void;
  /** Optionnel : un effet du pack à jouer en (x, y), large de `size` px (mine, foudre, coup). */
  onEffect?(name: OneShotName, x: number, y: number, size: number, angle?: number): void;
  /** Optionnel : un saut de Surcharge loin dans la chaîne (étincelles en (x, y)) */
  onOverloadSpark?(x: number, y: number): void;
  /** Optionnel : une chaîne de Surcharge passe le saut des étincelles (son, une fois par chaîne) */
  onOverload?(): void;
  /** Optionnel : l'onde du Cœur de soleil commence son retour (son) */
  onSunReturn?(): void;
  /** Percée céleste : le coup principal part (tout l'écran) */
  onCelestial?(): void;
  /** Ouragan d'acier : une tornade part (son) */
  onTornado?(): void;
  /** Ouragan éveillé : deux tornades fusionnent en (x, y) */
  onTornadoMerge?(x: number, y: number, radius: number): void;
  /** Aurore éveillée : un ennemi tué éclate en lumière */
  onLightBurst?(x: number, y: number, radius: number): void;
  /** Comète : elle s'écrase en (x, y) */
  onComet?(x: number, y: number, radius: number): void;
  /** Hydre : une tête pousse, joueur en (x, y) */
  onHydraHead?(x: number, y: number): void;
  /** Ogive éveillée : elle commence à aspirer (son) */
  onOgivePull?(): void;
  /** Ruée (Hydre, Système solaire éveillés) : une boule s'écrase en (x, y), avec son effet */
  onRushHit?(x: number, y: number, radius: number, fx: OneShotName): void;
  /** Forêt vivante éveillée : une ronce éclate en (x, y) */
  onThorns?(x: number, y: number): void;
  /** Jugement éveillé : la foudre frappe toutes les zones */
  onStormBurst?(): void;
  /** Surcharge éveillée : la chaîne explose en (x, y) */
  onOverloadBlast?(x: number, y: number, radius: number): void;
  /** Faille, Gouffre : une crevasse de cette arme se referme */
  onRiftClose?(weapon: Weapon): void;
  /** Zénith : la colonne de lumière touche le sol en (x, y) */
  onZenith?(x: number, y: number, radius: number): void;
  /** Faux des âmes : un ennemi libère ses âmes (son) */
  onSoul?(source: Weapon): void;
  /** Moissonneuse : une âme explose en (x, y) */
  onSoulBurst?(x: number, y: number, radius: number): void;
  /** La Faucheuse : la faux géante part */
  onReaper?(): void;
  /** Tempête de fer : une hache ricoche (son) */
  onRicochet?(): void;
  /** Baliste : le carreau explose en (x, y) */
  onBallista?(x: number, y: number, radius: number): void;
  /** Ogive : elle explose en (x, y) */
  onOgive?(x: number, y: number, radius: number): void;
  /** Ciel de flèches : une pluie commence */
  onArrowRain?(): void;
  /** Jugement : le nuage apparaît */
  onStormCloud?(): void;
  /** Optionnel : un trait du Feu d'artifice éclate en étincelles (son) */
  onFireworks?(): void;
  /** Optionnel : une arme à projectiles vient de tirer (pour le bruitage). */
  onFire?(weapon: Weapon): void;
}

/** Marge de l'arrondi des dégâts (erreurs de calcul en virgule flottante) */
const DAMAGE_CEIL_EPSILON = 1e-6;

/**
 * Blesse un ennemi avec une arme. Point de passage unique pour toutes les armes
 * (projectile, aura, orbite) : les stats du damage meter et le recul restent cohérents.
 * (`dirX`, `dirY`) : direction du recul, de longueur 1 (ex. sens du projectile).
 * `knockbackMult` : part du recul de l'arme (lunes du Système solaire : ×0,5).
 * Les dégâts sont réduits par la résistance de l'ennemi au type de l'arme (moins sa
 * pénétration), puis arrondis à l'entier supérieur ; jamais moins de MIN_DAMAGE.
 */
export function damageEnemy(
  source: Weapon,
  enemy: Enemy,
  amount: number,
  events: HitEvents,
  dirX: number,
  dirY: number,
  kind: HitKind = 'direct',
  knockbackMult = 1,
): void {
  // Kamikaze mèche allumée : aucune arme ne le blesse ni ne le repousse, il explose forcément.
  if (enemy.untouchable) return;
  // Enchantements au coup (Élan, Critique), avant la résistance comme les autres bonus de dégâts.
  // Un écho est déjà le coup modifié : il ne retire rien.
  const effect = echoing ? undefined : source.enchantment?.effect;
  if (effect?.kind === 'momentum' && source.ownerMoving) amount *= effect.damageMult;
  // Critique : celui de l'arme (Épée) et de l'enchantement, déjà additionnés
  if (!echoing && source.critChance > 0 && source.procRng.next() < source.critChance) {
    amount *= source.critMult;
    kind = 'crit';
  }
  // Corps à corps : ni le poison (pas un coup), ni l'écho (son coup l'a déjà compté)
  if (!echoing && kind !== 'poison' && source.closeRange && isClose(source, enemy))
    amount *= 1 + CLOSE_RANGE.bonus;
  // Ulti : les boss n'en prennent qu'une part
  if (enemy.type.boss) amount *= source.bossDamageMult;
  const raw = amount;
  // Lumière et Ténèbres : plus fortes sur les gros, ou sur tous les autres
  amount *= rareTypeMult(source.damageType, enemy.type.boss === true || enemy.type.elite === true);
  // Résistance de l'ennemi au type de l'arme, moins la pénétration de l'arme.
  // Brise-armure : ce que les coups enchantés ont retiré compte pour toutes les armes.
  const resistance = Math.max(
    0,
    (isResistType(source.damageType) ? (enemy.resistances?.[source.damageType] ?? 0) : 0) -
      enemy.armorBroken(source.now),
  );
  const reduction = resistance > 0 ? resistReduction(resistance, source.penetration) : 0;
  amount *= 1 - reduction;
  // Illuminé (Rayon prismatique) : toutes les armes en profitent
  if (source.now < enemy.litUntil) amount *= 1 + enemy.litBonus;
  // Arrondi à l'entier supérieur : un petit bonus en % (Puissance, boutique) compte toujours.
  // La marge évite qu'une erreur de virgule (16,0000001) ne coûte un point de plus.
  amount = Math.max(MIN_DAMAGE, Math.ceil(amount - DAMAGE_CEIL_EPSILON));
  // Exécution (Guillotine) : un coup qui le laisse sous le seuil le tue, avec tous ses PV restants
  const executed = isExecuted(source, enemy, amount);
  if (executed) {
    amount = enemy.hp;
    source.executions++;
  }
  // Seuls les dégâts réellement utiles comptent : 10 sur un ennemi à 3 PV = 3.
  // Le mobilier ne compte ni dans le damage meter ni dans les kills (défis des persos).
  const prop = enemy.type.prop === true;
  if (!prop) source.totalDamage += Math.min(amount, enemy.hp);
  enemy.hp -= amount;
  events.onHit(enemy, amount, kind, source, reduction);
  if (executed) events.onExecute?.(enemy, source);
  // Il se relèvera (Prince des démons) : pas un kill, et plus rien ne le touche d'ici là
  if (enemy.hp <= 0 && enemy.revives > 0) {
    enemy.revives--;
    enemy.hp = 1;
    enemy.fallen = true;
    enemy.shielded = true;
    return;
  }
  if (enemy.hp <= 0) {
    if (!prop) source.kills++;
    // Vampirisme, Moisson : la scène lit l'arme du coup fatal
    enemy.killedBy = source;
    events.onKill(enemy);
    return;
  }
  applyKnockback(enemy, source.knockback * knockbackMult, dirX, dirY);
  if (effect) applyOnHit(effect, enemy, source.now);
  // Écho : le coup frappe une 2e fois, plus faible, sans recul ; un écho n'en lance jamais un autre
  if (effect?.kind === 'echo' && source.procRng.next() < effect.chance) {
    echoing = true;
    damageEnemy(source, enemy, raw * effect.damageMult, events, dirX, dirY, 'echo', 0);
    echoing = false;
  }
}

/**
 * Peut être figé (Zéro absolu, Étourdissement) : ni les élites, ni les boss, ni le mobilier (ils
 * résistent déjà au ralentissement).
 */
export function canFreeze(e: Enemy): boolean {
  return !e.type.elite && !e.type.boss && !e.type.prop;
}

/**
 * Enchantements qui laissent un état sur l'ennemi touché (s'il survit) : Étourdissement (ni
 * élites, ni boss, ni mobilier ; une fois par `cooldown` par ennemi), Entrave (ralentissement :
 * élites et boss y sont insensibles), Brise-armure (cumul jusqu'au plafond, durée renouvelée).
 */
function applyOnHit(effect: EnchantEffect, enemy: Enemy, now: number): void {
  switch (effect.kind) {
    case 'stun':
      if (!canFreeze(enemy) || now < enemy.nextStunAt) return;
      enemy.freeze(now, effect.duration);
      enemy.nextStunAt = now + effect.cooldown;
      return;
    case 'snare':
      applySlow(enemy, effect.amount, effect.duration, now);
      return;
    case 'armorBreak':
      enemy.armorBreak = Math.min(effect.max, enemy.armorBroken(now) + effect.amount);
      enemy.armorBreakUntil = now + effect.duration;
      return;
    default:
      return;
  }
}

/** Le bord de l'ennemi est au corps à corps avec le porteur de l'arme. */
function isClose(source: Weapon, enemy: Enemy): boolean {
  const reach = CLOSE_RANGE.distance + enemy.type.radius;
  const dx = enemy.x - source.ownerX;
  const dy = enemy.y - source.ownerY;
  return dx * dx + dy * dy <= reach * reach;
}

/** Vrai pendant le 2e coup d'un Écho (pas d'enchantement sur l'écho lui-même) */
let echoing = false;

/**
 * Vrai si ce coup exécute l'ennemi : l'arme a une super mutation qui exécute, et le coup le laisse
 * vivant mais sous le seuil (élites : seuil plus bas). Jamais les boss (le Champion en est un),
 * ni le mobilier.
 */
export function isExecuted(source: Weapon, enemy: Enemy, amount: number): boolean {
  const execute = source.superMutation?.execute;
  if (!execute || enemy.type.boss || enemy.type.prop) return false;
  const left = enemy.hp - amount;
  const threshold = enemy.type.elite ? execute.eliteThreshold : execute.threshold;
  return left > 0 && left <= enemy.maxHp * threshold;
}

/** Masse de l'ennemi de référence (rayon², comme dans la physique de la horde). */
const REFERENCE_MASS = KNOCKBACK.referenceRadius * KNOCKBACK.referenceRadius;

/**
 * Le recul s'ajoute à la VITESSE de l'ennemi (pas à sa position) : il est projeté, puis son
 * accélération limitée le ramène vers le joueur en douceur. Pas de téléportation, pas de saut.
 * Plus l'ennemi est lourd, moins il recule.
 */
export function applyKnockback(enemy: Enemy, force: number, dirX: number, dirY: number): void {
  if (force <= 0 || enemy.type.knockbackImmune) return;
  // Multiplicateur global (réglage du « ressenti » de toutes les armes à la fois).
  const factor =
    KNOCKBACK.forceMult *
    (enemy.type.knockbackFactor ?? Math.min(KNOCKBACK.maxFactor, REFERENCE_MASS / enemy.mass));
  // Sans fin : les ennemis résistent de plus en plus au recul.
  const kept = factor * (1 - enemy.knockbackResist);
  enemy.vx += dirX * force * kept;
  enemy.vy += dirY * force * kept;
}
