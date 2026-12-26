// Bestiaire (0.5, bloc D) : nom, groupe et comportement de chaque ennemi. Les chiffres sont lus
// dans enemies.ts et stages.ts, jamais recopiés : ils suivent l'équilibrage tout seuls.

import { PRINCE } from './abyss';
import { BOSS_DAMAGE_MULT } from './combat';
import { ENEMY_TYPES, type EnemyType, type Resistances } from './enemies';
import { QUEST } from './quest';
import type { StageDef } from './stages';
import { BOSS_ABILITIES } from './waves';

export type BestiaryGroup = 'ordinary' | 'elite' | 'boss';

export const BESTIARY_GROUPS: Readonly<Record<BestiaryGroup, string>> = {
  ordinary: 'Ordinaires',
  elite: 'Élites',
  boss: 'Boss',
};

export interface BestiaryEntry {
  readonly type: EnemyType;
  readonly name: string;
  readonly group: BestiaryGroup;
  /** Ce qu'il fait, et ses exceptions (absentes des cartes de level up) */
  readonly text: string;
  /** Attaques en plus du contact, avec leurs dégâts */
  readonly attacks?: readonly { readonly name: string; readonly damage: string }[];
  /** Type montré sur la même fiche (les petits du Diviseur) */
  readonly child?: EnemyType;
  /** Nom de sa ligne ; absent : « Petits » */
  readonly childLabel?: string;
}

const T = ENEMY_TYPES;
const { basics, elites } = BOSS_ABILITIES.summon;

export const BESTIARY: readonly BestiaryEntry[] = [
  {
    type: T.basic,
    name: 'Basique',
    group: 'ordinary',
    text: 'Fonce sur toi. Lâche parfois une gemme verte, qui vaut le double.',
  },
  {
    type: T.fast,
    name: 'Rapide',
    group: 'ordinary',
    text: 'Fonce sur toi. Fragile, mais il passe devant la horde.',
  },
  {
    type: T.swarm,
    name: 'Essaim',
    group: 'ordinary',
    text: `Arrive par paquets de ${T.swarm.pack.min} à ${T.swarm.pack.max}, plus vite que toi, et bouscule la horde pour passer.`,
  },
  {
    type: T.mimic,
    name: 'Mimique',
    group: 'ordinary',
    text: `Un coffre qui s’enfuit, plus vite que toi, mais il souffle ${T.mimic.flees.rest} s toutes les ${T.mimic.flees.run} s. Il se cache dans la Tanière, au cran IV des malédictions. Trois autres attendent dans les coffres scellés : celles-là attaquent.`,
    child: T.mimicBiter,
    childLabel: 'Coffres',
  },
  {
    type: T.tank,
    name: 'Tank',
    group: 'ordinary',
    text: 'Lourd, il recule peu et pousse les autres. Résiste à la magie : frappe-le au physique.',
  },
  {
    type: T.shaman,
    name: 'Chaman',
    group: 'ordinary',
    text: 'Garde ses distances et lance des boules à travers la horde. Un pas de côté suffit à les éviter.',
    attacks: [{ name: 'Boule', damage: `${T.shaman.caster.shot.damage}` }],
  },
  {
    type: T.splitter,
    name: 'Diviseur',
    group: 'ordinary',
    text: `Tué, il se coupe en ${T.splitter.splits.count} petits plus rapides, qui ne se divisent plus.`,
    child: T.splitterChild,
  },
  {
    type: T.kamikaze,
    name: 'Kamikaze',
    group: 'ordinary',
    text: 'Près de toi, il allume sa mèche : plus rien ne peut l’arrêter, éloigne-toi. S’il explose, il ne rapporte rien.',
    attacks: [{ name: 'Explosion', damage: `${T.kamikaze.explodes.damage}` }],
  },
  {
    type: T.armored,
    name: 'Blindé',
    group: 'ordinary',
    text: 'Résiste au physique : frappe-le à la magie. Recule à peine.',
  },
  {
    type: T.charger,
    name: 'Chargeur',
    group: 'ordinary',
    text: 'S’arrête, marque sa trajectoire, puis charge à travers la horde. Rien ne le repousse pendant ce temps.',
    attacks: [{ name: 'Charge', damage: `${T.charger.charges.damage}` }],
  },
  {
    type: T.fastElite,
    name: 'Rapide élite',
    group: 'elite',
    text: 'Un Rapide géant, bien plus solide. Résiste à la magie.',
  },
  {
    type: T.basicElite,
    name: 'Basique élite',
    group: 'elite',
    text: 'Un Basique géant. Résiste au physique. Le Grand démon en invoque aussi.',
  },
  {
    type: T.shamanElite,
    name: 'Chaman élite',
    group: 'elite',
    text: `Lance ${T.shamanElite.caster.burst.count} grosses boules d’affilée, deux fois plus rapides.`,
    attacks: [{ name: 'Boule', damage: `${T.shamanElite.caster.shot.damage}` }],
  },
  {
    type: T.chargerElite,
    name: 'Chargeur élite',
    group: 'elite',
    text: `Enchaîne ${T.chargerElite.charges.chain} charges, avec une annonce plus courte.`,
    attacks: [{ name: 'Charge', damage: `${T.chargerElite.charges.damage}` }],
  },
  {
    type: T.kamikazeElite,
    name: 'Kamikaze élite',
    group: 'elite',
    text: 'Même mèche, explosion plus large. Laisse des flammes au sol.',
    attacks: [
      { name: 'Explosion', damage: `${T.kamikazeElite.explodes.damage}` },
      {
        name: 'Flammes',
        damage: `${T.kamikazeElite.explodes.fire.damage} / ${comma(T.kamikazeElite.explodes.fire.tick)} s`,
      },
    ],
  },
  {
    type: T.splitterElite,
    name: 'Diviseur élite',
    group: 'elite',
    text: `Tué, il se coupe en ${T.splitterElite.splits.count} Diviseurs, qui se divisent encore.`,
  },
  {
    type: T.boss,
    name: 'Grand démon',
    group: 'boss',
    text: `Charge en ligne droite. À son retour, il est plus rapide, plus solide, et invoque ${basics} Basiques et ${elites} Basique élite.`,
    attacks: [{ name: 'Charge', damage: `${bossDamage(T.boss.contactDamage)}` }],
  },
  {
    type: T.fireBeast,
    name: 'Bête de feu',
    group: 'boss',
    text: 'Laisse des flammes en marchant, bondit sur toi et souffle un cône de feu. Enragée sous la moitié de ses PV : souffle plus large.',
    attacks: [
      { name: 'Bond', damage: `${bossDamage(T.fireBeast.leap.damage)}` },
      {
        name: 'Souffle',
        damage: `${bossDamage(T.fireBeast.breath.damage)} / ${comma(T.fireBeast.breath.tick)} s`,
      },
      {
        name: 'Flammes',
        damage: `${bossDamage(T.fireBeast.trail.fire.damage)} / ${comma(T.fireBeast.trail.fire.tick)} s`,
      },
    ],
  },
  {
    type: T.champion,
    name: 'Champion',
    group: 'boss',
    text: 'Seul à seul, dans l’arène du portail. Fentes enchaînées, éventail de lames, pluie de lames ; tout s’accélère sous la moitié de ses PV.',
    attacks: [
      { name: 'Fente', damage: `${bossDamage(T.champion.charges.damage)}` },
      { name: 'Lame', damage: `${bossDamage(T.champion.caster.shot.damage)}` },
      { name: 'Pluie de lames', damage: `${bossDamage(T.champion.bladeRain.damage)}` },
    ],
  },
  {
    type: T.eyeBoss,
    name: 'L’Œil',
    group: 'boss',
    text: `Charge, tire un rayon et écrase le sol si tu restes collé à lui. Enragé sous la moitié de ses PV : ${T.eyeBoss.gaze.rage.beams} rayons, double écrasement.`,
    attacks: [
      { name: 'Charge', damage: `${bossDamage(T.eyeBoss.charges.damage)}` },
      { name: 'Rayon', damage: `${bossDamage(T.eyeBoss.gaze.damage)}` },
      { name: 'Écrasement', damage: `${bossDamage(T.eyeBoss.slam.damage)}` },
    ],
  },
  {
    type: T.demonPrince,
    name: 'Prince des démons',
    group: 'boss',
    text: 'Attend dans l’autre monde, au bout du rituel de la crypte (cran IV). Deux fois, l’île s’effondre et il gagne de nouveaux sorts. À 0 PV, il se relève une fois avec la moitié de sa vie : dégâts ×1,5 et sorts bien plus rapprochés.',
    attacks: [
      { name: 'Griffes', damage: `${bossDamage(PRINCE.claws.damage)}` },
      { name: 'Orbes d’abîme', damage: `${bossDamage(PRINCE.orbs.shot.damage)}` },
      {
        name: 'Failles',
        damage: `${bossDamage(PRINCE.rifts.damage)}, puis ${bossDamage(PRINCE.rifts.burnDamage)} / ${comma(PRINCE.rifts.tick)} s`,
      },
      { name: 'Harpon', damage: `${bossDamage(PRINCE.harpoon.damage)}` },
      { name: 'Mur de l’abîme', damage: `${bossDamage(PRINCE.wall.damage)}` },
      {
        name: 'Faux du vide',
        damage: `${bossDamage(PRINCE.scythes.damage)} / ${comma(PRINCE.scythes.tick)} s`,
      },
      { name: 'Reflets', damage: `${bossDamage(PRINCE.mirrors.damage)}` },
      { name: 'Trou noir', damage: `${bossDamage(PRINCE.blackHole.damage)}` },
      { name: 'Jugement', damage: `${bossDamage(PRINCE.judgment.damage)}` },
    ],
  },
];

/** Dégâts au contact, tels que le joueur les reçoit */
export function contactText(type: EnemyType): string {
  return type.boss ? bossDamage(type.contactDamage) : comma(type.contactDamage);
}

/** Dégâts d'un boss, multiplicateur commun compris, à 0,1 près */
function bossDamage(damage: number): string {
  return comma(Math.round(damage * BOSS_DAMAGE_MULT * 10) / 10);
}

function comma(n: number): string {
  return String(n).replace('.', ',');
}

/** s : première apparition d'un type dans le niveau (null : il n'y est pas). */
export function arrivalOf(stage: StageDef, type: EnemyType): number | null {
  const times = [
    ...stage.waves.filter((w) => w.weights.some(([t]) => t === type)).map((w) => w.start),
    ...stage.bonusWaves.filter((w) => w.type === type).map((w) => w.start),
    ...stage.elites.filter((e) => e.type === type).map((e) => e.time),
    ...stage.bosses.filter((b) => b.type === type).map((b) => b.time),
  ];
  // Le Champion n'est pas dans les vagues : il attend derrière le portail
  if (type === ENEMY_TYPES.champion && stage.duelAt !== undefined) times.push(stage.duelAt);
  // La Mimique non plus : elle attend dans la Tanière (cran IV)
  if (type === ENEMY_TYPES.mimic) times.push(QUEST.at);
  // Le Prince des démons : après la victoire, au bout du rituel
  if (type === ENEMY_TYPES.demonPrince) times.push(stage.duration);
  return times.length > 0 ? Math.min(...times) : null;
}

/** Stats à montrer : une ligne, sauf pour un boss qui revient plus fort (une par apparition). */
export interface BestiaryStats {
  /** s de l'apparition, null : la même fiche à tout moment */
  readonly time: number | null;
  readonly hp: number;
  readonly speed: number;
  readonly resistances: Resistances;
}

export function statsOf(stage: StageDef, type: EnemyType): readonly BestiaryStats[] {
  const spawns = stage.bosses.filter((b) => b.type === type);
  if (spawns.length === 0) {
    return [{ time: null, hp: type.hp, speed: type.speed, resistances: type.resistances ?? {} }];
  }
  return spawns.map((b) => ({
    time: spawns.length > 1 ? b.time : null,
    hp: type.hp * b.hpMult,
    speed: type.speed * b.speedMult,
    resistances: b.resistances ?? type.resistances ?? {},
  }));
}

/** Traits communs à plusieurs ennemis, tirés de leurs données. */
export function traitsOf(type: EnemyType): string[] {
  const traits: string[] = [];
  if (type.knockbackImmune) traits.push('Aucun recul');
  else if (type.knockbackFactor !== undefined) traits.push('Recul réduit');
  if (type.slowResist === 1) traits.push('Insensible au ralentissement');
  return traits;
}

/** Fiche révélée : au moins un tué dans une partie terminée (ou révélée par une ancienne sauvegarde). */
export function isDiscovered(
  enemyKills: Readonly<Record<string, number>>,
  type: EnemyType,
): boolean {
  return Object.hasOwn(enemyKills, type.id);
}
