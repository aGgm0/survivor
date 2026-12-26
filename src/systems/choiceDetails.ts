// Détails d'une carte de level up : niveau actuel, ce qui change (avant → après) et la ligne de
// portée du bas. Logique pure, sans DOM : calculée une fois au level up, testée à part.

import { MAX_PASSIVES, MAX_WEAPONS } from '../data/progression';
import { GOLD_UPGRADE, HEAL_UPGRADE, type PassiveDef, passiveAmountTotal } from '../data/upgrades';
import { CLOSE_RANGE, DAMAGE_TYPE_NAMES, RARE_TYPE_BONUS, type DamageType } from '../data/combat';
import { weaponShownLevel, type WeaponDef } from '../data/weapons';
import { Weapon } from '../entities/Weapon';
import { formatNumber as fmt } from '../ui/formatNumber';
import { behaviorOf } from '../weapons/registry';
import { RARE_WEAPON } from '../data/rareWeapons';
import type { Build, UpgradeChoice } from './upgrades';

/** Une stat qui change, avec sa valeur avant et après (déjà mises en forme). */
export interface StatChange {
  readonly label: string;
  readonly before: string;
  readonly after: string;
}

export interface ChoiceDetails {
  /** Niveau actuel (0 : pas encore possédé) et niveau max, pour les crans ; absents : pas de crans */
  readonly level?: number;
  readonly maxLevel?: number;
  readonly changes: readonly StatChange[];
  /** Bas de la carte : ce que l'upgrade touche, ou l'emplacement qu'il prend */
  readonly scope: string;
  /** Pourquoi la carte apparaît (soin, or : tout est au maximum) */
  readonly reason?: string;
}

/** Bas de la carte d'une arme : son type de dégâts d'abord (« Magique · Projectile... »). */
function weaponScope(def: WeaponDef): string {
  return `${DAMAGE_TYPE_NAMES[def.damageType]} · ${def.scope}`;
}

/** Stats comparables d'une arme, mises en forme ; seules celles qui changent seront montrées. */
export function weaponStats(w: Weapon): [string, string][] {
  // Les dégâts d'abord, puis ce qui dépend du type (voir src/weapons/).
  const stats: [string, string][] = [
    ['dégâts', fmt(Math.ceil(w.damage))],
    ...behaviorOf(w.def).cardStats(w, w.def),
  ];
  // « crit » : « critique » passait à la ligne, et l'écran de l'arme de départ débordait
  if (w.critChance > 0) stats.push([`crit ×${fmt(w.critMult, 1)}`, `${fmt(w.critChance * 100)} %`]);
  return stats;
}

/** Ce qui change entre l'arme actuelle et la même au niveau suivant (avec les passifs du joueur). */
function weaponLevelChanges(weapon: Weapon, build: Build): StatChange[] {
  const next = new Weapon(weapon.def);
  next.level = weapon.level + 1;
  // Niveaux 7 et 8 : la mutation et la récompense du duel comptent aussi
  next.mutation = weapon.mutation;
  next.superMutation = weapon.superMutation;
  next.superDamageMult = weapon.superDamageMult;
  // Sans lui, la carte annoncerait la perte de Frénésie, Gigantisme ou Critique
  next.enchantment = weapon.enchantment;
  next.recompute(build.player);
  const before = weaponStats(weapon);
  const after = weaponStats(next);
  const changes: StatChange[] = [];
  for (let i = 0; i < before.length; i++) {
    const [label, a] = before[i] ?? ['', ''];
    const b = after[i]?.[1] ?? '';
    if (a !== b) changes.push({ label, before: a, after: b });
  }
  return changes;
}

/**
 * Stats d'une arme qu'on n'a pas encore, au niveau 1 avec les passifs du joueur : `before` vide,
 * la carte n'écrit que « dégâts : 19 » (pas de phrase sur les cartes d'armes, 2026-12-02).
 */
function newWeaponStats(def: WeaponDef, build: Build, level = 1): StatChange[] {
  const weapon = new Weapon(def);
  weapon.level = level;
  weapon.recompute(build.player);
  return weaponStats(weapon).map(([label, after]) => ({ label, before: '', after }));
}

/**
 * Ce que fait un type rare, écrit avec les stats de l'arme. (En bas de la carte, « +25 % sur élites
 * et boss » ne disait pas 25 % de quoi : retour de jeu du 2026-12-24.)
 */
const RARE_BONUS_LABELS: Readonly<Partial<Record<DamageType, string>>> = {
  light: 'dégâts sur élites et boss',
  dark: 'dégâts sur ennemis ordinaires',
};

function rareBonus(type: DamageType): StatChange[] {
  const label = RARE_BONUS_LABELS[type];
  return label ? [{ label, before: '', after: `+${fmt(RARE_TYPE_BONUS * 100)} %` }] : [];
}

/** Corps à corps : les armes à courte portée frappent plus fort de près. */
export function closeRangeBonus(def: WeaponDef): StatChange[] {
  if (!def.closeRange) return [];
  const { distance, bonus } = CLOSE_RANGE;
  const label = `dégâts à moins de ${distance} px`;
  return [{ label, before: '', after: `+${fmt(bonus * 100)} %` }];
}

/** Stats laissées au Bestiaire : la place va à l'effet qui rend l'arme unique */
const RARE_HIDDEN_STATS: ReadonlySet<string> = new Set(['délai', 'largeur']);

/** Ce qu'une arme rare fait de plus que les autres (Illuminé, Récolte). */
function rareEffect(def: WeaponDef): StatChange[] {
  if (def.kind === 'beam')
    return [
      {
        label: 'dégâts reçus par ses cibles',
        before: '',
        after: `+${fmt(def.light.amount * 100)} %`,
      },
    ];
  if (def.kind === 'scythe') {
    const { every, gain } = def.soul.harvest;
    return [
      { label: `dégâts toutes les ${every} âmes`, before: '', after: `+${fmt(gain * 100)} %` },
    ];
  }
  return [];
}

/** Nom de la stat d'un passif devant son bonus total (« total : +16 % » ne disait pas de quoi) */
export const PASSIVE_LABELS: Readonly<Record<PassiveDef['stat'], string>> = {
  maxHp: 'PV max',
  speedPct: 'vitesse',
  pickupPct: 'aimant',
  damagePct: 'dégâts',
  cooldownPct: 'délai',
  knockbackPct: 'recul',
  sizePct: 'taille',
  velocityPct: 'vitesse des tirs',
  extraCount: 'tirs en plus',
  penetration: 'pénétration',
  resist: 'armure et résistance',
  ultiPct: 'recharge de l’ulti',
};

/** Bonus total d'un passif à `level` niveaux, mis en forme selon sa stat. */
export function passiveTotal(passive: PassiveDef, level: number): string {
  const n = passiveAmountTotal(passive, level);
  switch (passive.stat) {
    case 'maxHp':
      return `+${fmt(n)}`;
    case 'extraCount':
    case 'penetration':
    case 'resist':
      return `+${fmt(n)}`;
    // La Hâte RÉDUIT le délai : même signe que sa description (« −8 % cooldown »)
    case 'cooldownPct':
      return `−${fmt(n * 100)} %`;
    default:
      return `+${fmt(n * 100)} %`;
  }
}

function passiveChanges(passive: PassiveDef, level: number): StatChange[] {
  const label = PASSIVE_LABELS[passive.stat];
  const changes: StatChange[] = [
    { label, before: passiveTotal(passive, level), after: passiveTotal(passive, level + 1) },
  ];
  if (passive.regenPerLevel) {
    changes.push({
      label: 'régénération',
      before: `+${fmt(passive.regenPerLevel * level, 1)} PV/s`,
      after: `+${fmt(passive.regenPerLevel * (level + 1), 1)} PV/s`,
    });
  }
  return changes;
}

export function describeChoice(choice: UpgradeChoice, build: Build): ChoiceDetails {
  switch (choice.kind) {
    case 'weaponLevel':
      return {
        level: choice.weapon.level,
        maxLevel: weaponShownLevel(choice.weapon.def, choice.weapon.mutation !== null),
        changes: weaponLevelChanges(choice.weapon, build),
        scope: weaponScope(choice.weapon.def),
      };
    case 'newWeapon':
      return {
        level: 0,
        maxLevel: weaponShownLevel(choice.def, false),
        changes: [...newWeaponStats(choice.def, build), ...closeRangeBonus(choice.def)],
        scope: `${weaponScope(choice.def)} · emplacement ${build.weapons.length + 1} / ${MAX_WEAPONS}`,
      };
    case 'mutation':
      return {
        changes: [],
        scope: `${DAMAGE_TYPE_NAMES[choice.weapon.damageType]} · Choix parmi 2 · ne se change plus`,
      };
    case 'passive': {
      const level = build.passiveLevels.get(choice.passive.id) ?? 0;
      const slot =
        level === 0 ? ` · emplacement ${build.passiveLevels.size + 1} / ${MAX_PASSIVES}` : '';
      return {
        level,
        maxLevel: choice.passive.maxLevel,
        changes: passiveChanges(choice.passive, level),
        scope: `${choice.passive.scope}${slot}`,
      };
    }
    case 'enchant':
      return {
        changes: [],
        scope: 'Une arme au choix · ne se change plus',
      };
    // Pas de crans : enchanter ne change pas le niveau de l'arme (le nom de l'enchantement à la place)
    case 'enchantWeapon':
      return {
        changes: [],
        scope: weaponScope(choice.weapon.def),
      };
    case 'awakening':
      return {
        changes: [],
        scope: 'S’ajoute à la super mutation · un seul par partie',
      };
    case 'rareWeapon':
      return {
        changes: [
          ...newWeaponStats(choice.def, build, RARE_WEAPON.level).filter(
            ({ label }) => !RARE_HIDDEN_STATS.has(label),
          ),
          ...rareEffect(choice.def),
          ...rareBonus(choice.def.damageType),
        ],
        scope: weaponScope(choice.def),
      };
    // Ce qu'on perd en la remplaçant : sa part des dégâts et son enchantement
    case 'replaceWeapon': {
      const { weapon } = choice;
      const total = build.weapons.reduce((sum, w) => sum + w.totalDamage, 0);
      const share = total > 0 ? Math.round((weapon.totalDamage / total) * 100) : 0;
      return {
        changes: [
          { label: 'dégâts de la partie', before: '', after: `${share} %` },
          ...(weapon.enchantment
            ? [{ label: 'enchantement perdu', before: '', after: weapon.enchantment.name }]
            : []),
        ],
        scope: `Remplacée par ${choice.def.name}`,
      };
    }
    case 'heal': {
      const { hp, maxHp } = build.player;
      return {
        changes: [
          {
            label: 'PV',
            before: fmt(hp),
            after: `${fmt(Math.min(maxHp, hp + HEAL_UPGRADE.amount))} / ${fmt(maxHp)}`,
          },
        ],
        scope: 'Immédiat',
        reason: 'Tout est au maximum',
      };
    }
    case 'gold': {
      const gold = build.gold ?? 0;
      return {
        changes: [{ label: 'or', before: fmt(gold), after: fmt(gold + GOLD_UPGRADE.amount) }],
        scope: 'Immédiat',
        reason: 'Tout est au maximum',
      };
    }
  }
}
