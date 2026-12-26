// Bestiaire, onglet Armes : ce que les cartes de level up ne disent pas (elles ne montrent que des
// stats) : comportement et exceptions. Clé : id de l'arme ou de la mutation, `superKey` pour une
// super mutation, `awakeningKey` pour son Éveil. Les chiffres viennent de weapons.ts, jamais recopiés.

import { CLOSE_RANGE } from './combat';
import { awakeningKey, superKey } from './profile';
import { WEAPON_LIST, type SuperMutationDef } from './weapons';

/** Super mutation d'une mutation, par id (pour lire ses chiffres) */
function superOf(mutationId: string): SuperMutationDef | undefined {
  return WEAPON_LIST.flatMap((w) => w.mutations ?? []).find((m) => m.id === mutationId)
    ?.superMutation;
}

const eliteThreshold = Math.round((superOf('executionerAxe')?.execute?.eliteThreshold ?? 0) * 100);
const lanceMax = superOf('piercingBolt')?.lance?.maxMult ?? 1;

/** Règle commune des armes à courte portée */
const CLOSE_NOTE = `De près, à moins de ${CLOSE_RANGE.distance} px, dégâts +${CLOSE_RANGE.bonus * 100} %.`;

export const WEAPON_NOTES: Readonly<Record<string, string>> = {
  arcaneBolt: 'S’arrête au premier ennemi touché. Sans cible à portée, il attend.',
  bow: 'Lent, mais frappe fort et de loin.',
  caltrops:
    'Blesse dès l’entrée, puis en continu. Juste avant de disparaître, un grand pic frappe très fort ; les mutations ne l’ont pas. ' +
    CLOSE_NOTE,
  throwingAxe: 'Touche chaque ennemi à l’aller, puis au retour. Elle revient là où tu es.',
  chainLightning:
    'Une chaîne ne touche jamais deux fois le même ennemi. La Taille allonge les sauts.',
  burningAura:
    'Brûle dès qu’un ennemi entre, puis tant qu’il reste dedans. Le Duplicateur ne lui fait rien. ' +
    CLOSE_NOTE,
  runicOrbs:
    'Chaque orbe a son propre délai avant de retoucher un ennemi : contre un boss, tous comptent. La Hâte ne leur fait rien. ' +
    CLOSE_NOTE,
  sword:
    'À l’arrêt, elle garde ta dernière direction. Le Duplicateur ne lui fait rien. Chaque ennemi touché a sa propre chance de critique. ' +
    CLOSE_NOTE,
  seismicHammer:
    'L’onde touche chaque ennemi une seule fois. Sans cible à portée, il attend. Les ondes du Duplicateur partent tout autour de toi, sans toucher deux fois le même ennemi.',
  flail:
    'Plus la boule va vite, plus elle frappe fort : ×0,6 en marchant tout droit, ×1 à l’arrêt, jusqu’à ×2 juste après un demi-tour. La Hâte ne lui fait rien. ' +
    CLOSE_NOTE,

  piercingBolt: 'Le trait ne perd pas de dégâts en traversant.',
  burstBolt: 'Explose sur l’ennemi touché et blesse ses voisins.',
  heavyArrow: 'Perce une bonne partie de l’armure : Blindés, Chargeurs, boss.',
  volley: 'Les flèches partent en éventail : forte contre la horde, moins sur une cible seule.',
  mines:
    'Une fois armée, saute au premier contact. Les coffres ne la déclenchent pas. Le Duplicateur n’ajoute que la moitié des mines.',
  brambles: 'Ni les élites ni les boss ne sont ralentis.',
  twinAxes: 'Une hache vise l’ennemi le plus proche, les autres partent tout autour.',
  executionerAxe: 'Lente et énorme : elle balaie large, à l’aller comme au retour.',
  thunderstorm:
    'En plus de la chaîne normale, des foudres tombent sur des ennemis au hasard, sans sauter.',
  unbrokenArc: 'Plus le saut est long, plus il perd : redoutable dans une horde serrée.',
  frostAura: 'Ni les élites ni les boss ne sont ralentis.',
  furnace:
    'Chaque onde touche un ennemi une seule fois. Faite pour les gros : tanks, Blindés, élites et boss.',
  giantOrbs: 'Perce presque toute la résistance à la magie.',
  orbStorm: 'Repousse très peu : la horde vient se faire broyer par les orbes.',
  whirlwind: 'Plus besoin de viser : elle sert à te dégager.',
  thrust:
    'Vise l’ennemi le plus proche au lieu de ta direction, et attend s’il n’y en a pas. Il n’a pas le bonus de près de l’Épée.',
  quake:
    'Ni les élites ni les boss ne sont étourdis. Un même ennemi l’est toutes les 1,5 s au plus. Duplicateur : rien avant son niveau max, puis 1 cercle de plus, à 50 % des dégâts.',
  rift: 'Ni les élites ni les boss ne sont ralentis, mais la crevasse les blesse. Duplicateur : rien avant son niveau max, puis 1 crevasse de plus.',
  wreckingBall: 'Lente à lancer : garde de l’élan. Chaque boule du Duplicateur est aussi énorme.',
  threeHeads: 'Les trois chaînes ont des longueurs différentes : elles balaient plus large.',

  prismaticBeam:
    'Arme rare. Un ennemi touché prend 20 % de dégâts en plus de toutes tes armes, 2 s. La charge ne redescend que s’il n’y a personne à portée. Divisions : 50 % des dégâts.',
  soulScythe:
    'Arme rare. Un ennemi tué près de toi par une autre arme libère une âme 1 fois sur 3. Une âme qui tue en libère une autre, 2 fois de suite au plus. Récolte : toutes les 25 âmes, +1 % de dégâts jusqu’à la fin de la partie, +100 % au plus.',
  prism:
    'Les 3 rayons partent si possible dans des directions différentes. Le Duplicateur ajoute des divisions, pas des rayons.',
  focusedBeam:
    'Il reste allumé tant qu’il y a quelqu’un à portée : il pivote vers sa cible (un demi-tour en 1,25 s) et brûle tout ce qu’il balaie. Il lâche un petit ennemi dès qu’une élite ou un boss est à portée. Le Duplicateur ne lui sert à rien.',
  legion: 'Les trois âmes partent en éventail et choisissent chacune leur cible.',
  harvester: 'Chaque âme explose sur le premier ennemi qu’elle touche.',

  [superKey('prism')]: 'Jusqu’à 27 divisions à la fois, 45 avec le Duplicateur au maximum.',
  [superKey('focusedBeam')]:
    'La colonne vaut 10 brûlures à pleine charge. Elle tombe tant qu’il reste quelqu’un à portée.',
  [superKey('legion')]:
    'Les âmes ne s’éteignent plus. Elles bondissent sur ce qui approche, puis reprennent leur place.',
  [superKey('harvester')]: 'Les ennemis tués par la faux géante ne libèrent pas d’âme.',
  [superKey('piercingBolt')]: `Chaque ennemi traversé augmente les dégâts, jusqu’à ×${lanceMax}.`,
  [superKey('burstBolt')]:
    'Une étincelle éclate au premier ennemi, ou en fin de vol sans rien toucher.',
  [superKey('heavyArrow')]:
    'Les embrochés sont traînés sans pouvoir frapper. Il explose sur une élite ou un boss, qui ne s’embrochent pas.',
  [superKey('volley')]:
    'En plus des tirs de la Volée. Chaque flèche vise un ennemi de la zone, sans le repousser.',
  [superKey('mines')]:
    'Une seule Ogive à la fois. Si personne ne la touche, elle explose toute seule.',
  [superKey('brambles')]:
    'Ni les élites ni les boss ne sont enracinés. Une ronce qui a repoussé n’en fait pas pousser d’autre.',
  [superKey('twinAxes')]:
    'Chaque ricochet vise un ennemi pas encore touché, puis la hache revient vers toi.',
  [superKey('executionerAxe')]: `Élites : sous ${eliteThreshold} % de leurs PV. Jamais les boss.`,
  [superKey('thunderstorm')]:
    'Un nuage te suit et frappe au hasard, en plus des foudres de l’Orage.',
  [superKey('unbrokenArc')]: 'Les dégâts montent à chaque saut au lieu de baisser.',
  [superKey('frostAura')]:
    'Un gelé tué, par n’importe quelle arme, éclate et gèle ses voisins, en chaîne. Ni les élites ni les boss ne gèlent.',
  [superKey('furnace')]:
    'Au retour, l’onde ramène les ennemis vers toi. L’anneau de flammes reste sur place.',
  [superKey('giantOrbs')]: 'Les lunes comblent le vide entre toi et tes orbes.',
  [superKey('orbStorm')]: 'Un second anneau fait l’aller-retour, le premier reste autour de toi.',
  [superKey('whirlwind')]:
    'La tornade part dans ta direction de marche. Elle n’aspire pas les boss.',
  [superKey('thrust')]:
    'Chaque ennemi tué relance un estoc vers le plus proche, qui ne repousse pas.',
  [superKey('quake')]:
    'Les 3 cercles partent du même endroit. Les 2 derniers repoussent moins, pour garder la horde à portée.',
  [superKey('wreckingBall')]:
    'Vise d’abord les élites et les boss, sinon l’ennemi le plus proche. La boule ne frappe pas pendant son vol.',
  [superKey('threeHeads')]:
    'Une fois au maximum, chaque série de 10 kills prolonge la tête la plus ancienne.',
  [superKey('rift')]:
    'Elle n’aspire ni les élites ni les boss, mais les blesse en se refermant s’ils sont dedans.',

  [awakeningKey('piercingBolt')]: 'La lance frappe tout le monde une 2e fois en revenant.',
  [awakeningKey('burstBolt')]:
    'Les étincelles en plus partent vers l’extérieur, sans gerbe à elles.',
  [awakeningKey('heavyArrow')]: 'Le carreau vole moins loin : son étoile éclate près de toi.',
  [awakeningKey('volley')]: 'Elles repartent un instant après la pluie, sans repousser personne.',
  [awakeningKey('mines')]: 'Les élites sont peu aspirées, les boss jamais.',
  [awakeningKey('brambles')]: 'Même les ronces qui ont repoussé éclatent.',
  [awakeningKey('twinAxes')]: 'Elles te couvrent pendant que les 12 autres sont loin.',
  [awakeningKey('executionerAxe')]: 'La hache repart du mort vers l’ennemi le plus proche.',
  [awakeningKey('thunderstorm')]: 'Plus il y a de zones au sol, plus le coup couvre de terrain.',
  [awakeningKey('unbrokenArc')]: 'L’explosion part du dernier ennemi touché.',
  [awakeningKey('frostAura')]:
    'Il part dans ta direction. Ceux qu’il gèle peuvent être lancés à leur tour.',
  [awakeningKey('furnace')]: 'Cette 2e onde ne revient pas et ne pose pas d’anneau.',
  [awakeningKey('giantOrbs')]: 'Chaque lune choisit une cible, explose, puis reprend sa place.',
  [awakeningKey('orbStorm')]: 'Les traits partent vers l’intérieur, à travers la horde.',
  [awakeningKey('whirlwind')]: 'Les tornades s’attirent. La géante avale les suivantes.',
  [awakeningKey('thrust')]: 'Seuls les morts du coup principal comptent, pas ceux des rebonds.',
  [awakeningKey('quake')]: 'Du plus grand au plus petit : ils ramènent un peu la horde.',
  [awakeningKey('rift')]: 'Les petites crevasses aspirent aussi, mais n’en ouvrent pas d’autres.',
  [awakeningKey('wreckingBall')]: 'Le cratère reste là où la comète est tombée.',
  [awakeningKey('threeHeads')]:
    'Chaque boule prend une cible différente. Ensuite, il faut refaire pousser les têtes.',
  [awakeningKey('prism')]: 'Un éclat qui tue n’en déclenche pas d’autre.',
  [awakeningKey('focusedBeam')]: 'Cible morte : elle glisse vers l’ennemi le plus proche.',
  [awakeningKey('legion')]: 'Les petits coups passent : l’âme se garde pour les gros.',
  [awakeningKey('harvester')]: 'Ces âmes ne comptent pas pour la prochaine faux géante.',
};
