// Icônes du pack Raven Fantasy Icons utilisées par le jeu. Partagé par copy-raven.mjs (copie)
// et icons-preview.html (planche) : un seul endroit où changer un choix.

/** Par sorte : id dans le jeu → numéro de l'icône dans le pack (fichiers `faN.png`, en 16 × 16). */
export const ICON_GROUPS = {
  Armes: {
    arcaneBolt: 783, // comète bleue
    burningAura: 758, // spirale de feu
    runicOrbs: 776, // cercle runique violet
    sword: 156, // épée bleue
    bow: 1564, // arc
    throwingAxe: 1464, // petite hache (1457 jusqu'au 2026-11-27)
    caltrops: 1016, // pointes qui sortent du sol
    chainLightning: 1025, // éclair (celui de la Hâte jusqu'au 2026-11-23)
    prismaticBeam: 1034, // rayon doré
    soulScythe: 1695, // faux violette
    flail: 1634, // fléau d'acier bleu
    seismicHammer: 1477, // marteau d'acier (l'Impact a le marteau doré)
  },
  Mutations: {
    piercingBolt: 1010, // lance de glace
    burstBolt: 774, // éclat violet
    furnace: 767, // explosion de feu (ex-Brasier)
    frostAura: 788, // comète de glace (787 jusqu'au 2026-11-27 : même étoile que la Fournaise)
    giantOrbs: 830, // amas de grosses bulles violettes (773 jusqu'au 2026-11-27 : même spirale que la Tempête)
    orbStorm: 826, // croissant violet qui tourne (786 jusqu'au 2026-11-27)
    whirlwind: 725, // coup en tourbillon
    thrust: 728, // épée pointée qui scintille (coup d'estoc)
    heavyArrow: 401, // flèche à pointe d'acier
    volley: 1136, // pluie de flèches
    mines: 764, // bombe à mèche
    brambles: 251, // rameau épineux (241 jusqu'au 2026-11-27 : on aurait dit des ciseaux)
    twinAxes: 1467, // grande hache à double tranchant (1458 jusqu'au 2026-11-27 : comme la Hache de lancer)
    executionerAxe: 1547, // grosse hache double orange (1539 jusqu'au 2026-11-27)
    thunderstorm: 1031, // nuage d'orage
    unbrokenArc: 1037, // arcs entrelacés
    wreckingBall: 1710, // boule violette au bout d'un manche
    prism: 1045, // éventail de rayons
    focusedBeam: 1026, // rayon fin
    legion: 1232, // trois crânes (repeints en violet)
    harvester: 1770, // faux à chaîne rouge
    threeHeads: 828, // traits violets en éventail
    quake: 988, // ondes qui s'étendent
    rift: 1108, // pierre fendue
  },
  Passifs: {
    vitality: 659, // cœur
    swiftness: 667, // botte ailée
    attraction: 118, // aimant
    power: 657, // bras musclé
    haste: 98, // grimoire ouvert (lancer plus vite) ; l'éclair 1025 va à l'Éclair en chaîne
    impact: 1044, // marteau doré
    size: 865, // flèche vers le haut
    velocity: 1018, // trait rapide
    duplicator: 969, // éclats en double
    carapace: 1256, // plastron
    fervor: 1245, // silhouette en feu
    penetration: 870, // bouclier fendu orange, flèche rouge
  },
  // Résistances des ennemis, à côté des barres de PV du boss et des élites (0.3). Les malus
  // (flèche rouge) attendent un effet qui baisse l'armure d'un ennemi (enchantements, 0.4).
  Résistances: {
    'armor-physical': 597, // bouclier gris
    'armor-magical': 598, // bouclier bleu
    'armor-physical-down': 621, // bouclier gris, flèche rouge
    'armor-magical-down': 622, // bouclier bleu, flèche rouge
  },
  // Boutique (2026-11-27) : les bonus de départ reprennent l'icône de leur passif.
  Boutique: {
    startVitality: 659, // cœur (Vitalité)
    startPower: 657, // bras musclé (Puissance)
    startSwiftness: 667, // botte ailée (Célérité)
    startAttraction: 118, // aimant (Attraction)
    wisdom: 101, // livre bleu fermé (la Hâte a le grimoire rouge ouvert)
    startReroll: 668, // trèfle : la chance
    startRegen: 1042, // cœur doré (le rouge est la Vitalité)
    startArmor: 597, // bouclier gris (comme l'armure des ennemis)
    startWard: 598, // bouclier bleu (comme leur résistance magique)
    fortune: 131, // pièce d'or
    curse: 1231, // crâne rouge : malédiction (HUD et pause)
  },
  // Ultis (0.5, 2026-12-10, reco sur tools/ui/ulti-icons-preview.html) : « ulti-<id> » (data/ultis.ts)
  Ultis: {
    'ulti-arcaneBarrage': 775, // traits violets en rafale
    'ulti-solarNova': 987, // anneau qui rayonne
    'ulti-runicRampart': 856, // bouclier runique bleu
    'ulti-bladeDance': 729, // épées croisées
    'ulti-arrowSky': 821, // gerbe de flèches
    'ulti-rage': 864, // crâne rouge
    'ulti-minefield': 761, // bombe qui crépite
    'ulti-judgement': 1015, // nuage d'orage
  },
  // Enchantements (2026-12-06, choisis sur tools/ui/enchant-super-icons-preview.html) :
  // « enchant-<id de l'enchantement> » (data/enchantments.ts). Écho : icône maison (custom-icons.mjs).
  Enchantements: {
    'enchant-lifesteal': 742, // goutte de sang
    'enchant-momentum': 894, // coureur violet
    'enchant-harvest': 939, // épis de blé
    'enchant-crit': 1197, // éclat rouge
    'enchant-frenzy': 1202, // entailles rouges en rafale
    'enchant-stun': 1243, // étoiles autour de la tête
    'enchant-giant': 868, // grande flèche orange vers le haut
    'enchant-snare': 127, // chaîne
    'enchant-guard': 1247, // silhouette dans une bulle
    'enchant-catalyst': 986, // étoile dorée
    'enchant-armorBreak': 873, // armure orange qui se fend
  },
  // Super mutations (2026-12-06) : « super-<id de la mutation> ». Système solaire : icône maison ;
  // Ceinture runique repeinte en violet par copy-raven.mjs (RECOLORS).
  'Super mutations': {
    'super-piercingBolt': 843, // Lance du néant : trait violet qui perce
    'super-burstBolt': 1338, // Feu d'artifice : gerbe d'étincelles
    'super-heavyArrow': 1642, // Baliste : arbalète lourde
    'super-volley': 814, // Ciel de flèches : éventail doré
    'super-mines': 816, // Ogive : nuage de feu
    'super-brambles': 1115, // Forêt vivante : feuillage
    'super-twinAxes': 1626, // Tempête de fer : hache d'acier bleue
    'super-executionerAxe': 1701, // Guillotine : hache double rouge (aussi le sprite de la hache en vol)
    'super-thunderstorm': 1030, // Jugement : foudre dorée
    'super-unbrokenArc': 832, // Surcharge : décharge blanche
    'super-frostAura': 789, // Zéro absolu : rune de glace
    'super-furnace': 990, // Cœur de soleil : soleil
    'super-orbStorm': 1145, // Ceinture runique : galaxie (repeinte en violet)
    'super-whirlwind': 792, // Ouragan d'acier : tornade
    'super-wreckingBall': 829, // Comète : comète violette
    'super-threeHeads': 1054, // Hydre : tentacules
    'super-quake': 1000, // Cataclysme : éruption
    'super-rift': 793, // Gouffre : tourbillon gris
    'super-prism': 1047, // Aurore : soleil éclaté
    'super-focusedBeam': 1149, // Zénith : colonne de lumière
    'super-legion': 1049, // Armée des morts : crâne violet
    'super-harvester': 1118, // La Faucheuse : spectre au manteau violet
    'super-thrust': 731, // Percée céleste : épée de glace qui scintille
  },
  // Règles débloquées par des exploits (2026-12-23) : « rule-<id> », data/feats.ts
  Règles: {
    'rule-banish': 108, // page déchirée
    'rule-bonusReroll': 668, // trèfle, comme les Relances de départ
    'rule-fourthCard': 106, // page écrite
    'rule-awakening': 991, // silhouette qui rayonne (Éveil)
    'rule-curse': 225, // crâne (malédictions)
  },
  // Cartes de fin de build (tout est au maximum)
  'Fin de build': {
    heal: 281, // potion rouge (comme la nourriture au sol)
    gold: 158, // bourse
  },
};

/**
 * Icônes du pack repeintes par copy-raven.mjs : teinte (en degrés) donnée à chaque pixel coloré,
 * saturation et luminosité gardées (le dessin reste celui du pack, au pixel près).
 */
export const RECOLORS = {
  legion: { hue: 280 }, // rouge → violet, comme la Faux
  'super-orbStorm': { hue: 275 }, // violet, comme les Orbes runiques
};

/** Toutes les icônes : id dans le jeu → numéro dans le pack. */
export const ICONS = Object.assign({}, ...Object.values(ICON_GROUPS));
