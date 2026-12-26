// Sprites du pack 0x72 DungeonTileset II (CC0, voir public/assets/LICENSES.md).
// Noms des animations : fichier tile_list_v1.7 du pack, sans le suffixe `_fN`.
import type { SpriteTint } from '../core/SpriteAtlas';
import type { ENEMY_TYPES } from './enemies';
import { SKIN_NAMES } from './skins';

const BASE = `${import.meta.env.BASE_URL}assets/sprites/0x72/`;

/** Barres de PV du monde : morceaux du pack Dark Ages (ignoré par git : absent = rectangles). */
export const HP_BAR_URLS = {
  frame: `${import.meta.env.BASE_URL}assets/ui/darkages/bar-body.png`,
  fill: `${import.meta.env.BASE_URL}assets/ui/darkages/bar-red.png`,
} as const;

/** Icône Raven (copiée par tools/ui/copy-raven.mjs, ignorée par git) */
export function ravenIconUrl(id: string): string {
  return `${import.meta.env.BASE_URL}assets/ui/raven/${id}.png`;
}

/**
 * Icône d'une arme : celle de sa super mutation (`super-<mutation>`), sinon de sa mutation, sinon
 * de l'arme. `iconId` : l'id de la mutation si l'arme a muté, sinon celui de l'arme.
 */
export function weaponIconId(iconId: string, superMutation: boolean): string {
  return superMutation ? `super-${iconId}` : iconId;
}

/** Icône d'un enchantement (« enchant-<id> », tools/ui/raven-icons.mjs) */
export function enchantIconId(enchantId: string): string {
  return `enchant-${enchantId}`;
}

export const ATLAS_URLS = {
  image: `${BASE}0x72_DungeonTilesetII_v1.7.png`,
  list: `${BASE}tile_list_v1.7`,
} as const;

/**
 * Monstres faits maison à partir du pack (`node tools/sprites/monsters.mjs`), collés sous
 * l'atlas du pack au chargement : leurs animations se lisent comme celles du pack.
 */
export const MONSTERS_ATLAS_URLS = {
  image: `${import.meta.env.BASE_URL}assets/sprites/monsters/monsters.png`,
  list: `${import.meta.env.BASE_URL}assets/sprites/monsters/monsters_list`,
} as const;

/**
 * Golem orange du pack « Golems » (Blindé, 0.4) : 2 images du pack, copiées sans modification par
 * `node tools/sprites/import-golem.mjs` (licence : ni modification ni redistribution, dossier
 * ignoré par git). Collées sous les autres atlas au chargement ; absentes : l'ogre du pack 0x72.
 */
const GOLEMS = `${import.meta.env.BASE_URL}assets/sprites/golems/`;
export const GOLEM_ATLAS_URLS = [
  { image: `${GOLEMS}Golem_1_idle.png`, list: `${GOLEMS}Golem_1_idle_list` },
  { image: `${GOLEMS}Golem_1_walk.png`, list: `${GOLEMS}Golem_1_walk_list` },
] as const;

/** Apparence d'une entité animée */
export interface SpriteDef {
  /** Animation à l'arrêt */
  readonly idle: string;
  /** Animation en mouvement */
  readonly run: string;
  /** Agrandissement (pixels nets) : ×2 pour tous, ×3 pour le boss et les élites */
  readonly scale: number;
  /** s par image d'animation */
  readonly frameTime: number;
  /** Teinte permanente (élites) */
  readonly tint?: SpriteTint;
  /** Apparence de secours si l'animation manque à l'atlas (monstre fait maison non chargé) */
  readonly fallback?: SpriteDef;
  /** Pose enragée, à la place de `idle` / `run` pendant l'annonce et la charge (boss à l'œil) */
  readonly rage?: { readonly idle: string; readonly run: string };
  /** Marche en dernière phase (Prince des démons), à la place de `idle` / `run` */
  readonly lastPhase?: { readonly idle: string; readonly run: string };
}

/** Animations à jouer : la pose enragée pendant une charge (annonce comprise), sinon la normale. */
export function poseOf(
  look: SpriteDef,
  charging: boolean,
  enraged = false,
): { readonly idle: string; readonly run: string } {
  if (charging && look.rage) return look.rage;
  return enraged && look.lastPhase ? look.lastPhase : look;
}

export const PLAYER_SPRITE: SpriteDef = {
  idle: 'wizzard_m_idle_anim',
  run: 'wizzard_m_run_anim',
  scale: 2,
  frameTime: 0.1,
};

/**
 * Persos repeints (`node tools/sprites/heroes.mjs`) : héros du pack aux couleurs changées pour
 * ceux qui se ressemblaient. Collés sous l'atlas du pack au chargement ; absents : le héros du pack.
 */
export const HEROES_ATLAS_URLS = {
  image: `${import.meta.env.BASE_URL}assets/sprites/heroes/heroes.png`,
  list: `${import.meta.env.BASE_URL}assets/sprites/heroes/heroes_list`,
} as const;

/** Apparence d'un perso, et où trouver son portrait animé (CSS) */
export type CharacterLook = SpriteDef & {
  /**
   * Ligne de son animation de repos dans l'atlas du pack (tile_list : x 128, 4 images de
   * 16 × 28 côte à côte), pour le portrait animé en CSS (choix du perso, historique).
   */
  readonly portraitY: number;
  /** Perso repeint : sa rangée dans heroes.png (le portrait lit cette image-là) */
  readonly heroRow?: number | undefined;
  /** Apparence spéciale : sa rangée dans skins.png */
  readonly skinRow?: number;
};

/** Un héros du pack repeint par tools/sprites/heroes.mjs (rangée `row`), celui du pack en secours */
function recolored(anim: string, row: number, pack: CharacterLook): CharacterLook {
  return {
    ...pack,
    idle: `${anim}_idle_anim`,
    run: `${anim}_run_anim`,
    fallback: pack,
    heroRow: row,
  };
}

/**
 * Apparence de chaque perso (id de data/characters.ts), en jeu et sur sa carte du menu.
 * Pyromancien, Runiste et Tempêtiste sont repeints (2026-12-06) : ils ressemblaient trop à
 * l'Arcaniste, à l'Archère et à la Piégeuse.
 */
export const CHARACTER_SPRITES: Readonly<Record<string, CharacterLook>> = {
  arcanist: { ...PLAYER_SPRITE, portraitY: 164 },
  pyromancer: recolored('pyromancer_hero', 0, {
    idle: 'wizzard_f_idle_anim',
    run: 'wizzard_f_run_anim',
    scale: 2,
    frameTime: 0.1,
    portraitY: 132,
  }),
  runist: recolored('runist_hero', 1, {
    idle: 'elf_m_idle_anim',
    run: 'elf_m_run_anim',
    scale: 2,
    frameTime: 0.1,
    portraitY: 36,
  }),
  bladeMage: {
    idle: 'knight_m_idle_anim',
    run: 'knight_m_run_anim',
    scale: 2,
    frameTime: 0.1,
    portraitY: 100,
  },
  // 0.3.5 : un perso par arme du bloc C, héros du pack pas encore utilisés.
  archer: {
    idle: 'elf_f_idle_anim',
    run: 'elf_f_run_anim',
    scale: 2,
    frameTime: 0.1,
    portraitY: 4,
  },
  berserker: {
    idle: 'dwarf_m_idle_anim',
    run: 'dwarf_m_run_anim',
    scale: 2,
    frameTime: 0.1,
    portraitY: 292,
  },
  trapper: {
    idle: 'lizard_f_idle_anim',
    run: 'lizard_f_run_anim',
    scale: 2,
    frameTime: 0.1,
    portraitY: 196,
  },
  stormcaller: recolored('stormcaller_hero', 2, {
    idle: 'lizard_m_idle_anim',
    run: 'lizard_m_run_anim',
    scale: 2,
    frameTime: 0.1,
    portraitY: 228,
  }),
};

/** Apparences des persos (`node tools/sprites/skins-atlas.mjs`), chargées comme heroes.png */
export const SKINS_ATLAS_URLS = {
  image: `${import.meta.env.BASE_URL}assets/sprites/skins/skins.png`,
  list: `${import.meta.env.BASE_URL}assets/sprites/skins/skins_list`,
} as const;

/** Apparence spéciale de chaque perso, le héros du pack en secours */
const SKIN_SPRITES: Readonly<Record<string, CharacterLook>> = Object.fromEntries(
  Object.keys(SKIN_NAMES).flatMap((id, row) => {
    const base = CHARACTER_SPRITES[id];
    if (!base) return [];
    const look: CharacterLook = {
      ...base,
      idle: `skin_${id}_idle_anim`,
      run: `skin_${id}_run_anim`,
      fallback: base.fallback ?? base,
      heroRow: undefined,
      skinRow: row,
    };
    return [[id, look]];
  }),
);

/** Apparence d'un perso, la spéciale s'il la porte */
export function characterLook(characterId: string, skin: boolean): CharacterLook | undefined {
  return (skin ? SKIN_SPRITES[characterId] : undefined) ?? CHARACTER_SPRITES[characterId];
}

/** Silhouette blanche quand on prend un coup (joueur et ennemis) */
export const HIT_FLASH_TINT: SpriteTint = { color: '#ffffff', mode: 'silhouette' };
/** Ennemi gelé par le Zéro absolu : silhouette bleu glacé par-dessus le sprite (à demi transparente) */
export const FROZEN_TINT: SpriteTint = { color: '#a8e4ff', mode: 'silhouette' };
/** Illuminé (Rayon prismatique) : voile doré, léger pour qu'on reconnaisse encore l'ennemi */
export const LIT_TINT: SpriteTint = { color: '#ffe27a', mode: 'silhouette' };
export const LIT_ALPHA = 0.35;
/** Filtre doré des mini-boss : on garde le dessin du monstre, mais il « brille » */
export const ELITE_TINT: SpriteTint = { color: '#ffd36b', mode: 'multiply' };

/**
 * Apparence de chaque type d'ennemi. Un type absent (mobilier) garde sa forme simple.
 * Les élites reprennent le sprite de leur version normale, ×3 et teintés.
 */
export const ENEMY_SPRITES: Partial<Record<keyof typeof ENEMY_TYPES, SpriteDef>> = {
  basic: { idle: 'chort_idle_anim', run: 'chort_run_anim', scale: 2, frameTime: 0.1 },
  fast: { idle: 'imp_idle_anim', run: 'imp_run_anim', scale: 2, frameTime: 0.08 },
  // Démon fait à partir de l'orc `ogre` du pack (tools/sprites/tank-demon.mjs), même animation.
  tank: {
    idle: 'tank_demon_idle_anim',
    run: 'tank_demon_run_anim',
    scale: 2,
    frameTime: 0.13,
    fallback: { idle: 'ogre_idle_anim', run: 'ogre_run_anim', scale: 2, frameTime: 0.13 },
  },
  boss: { idle: 'big_demon_idle_anim', run: 'big_demon_run_anim', scale: 3, frameTime: 0.13 },
  // Golem orange du pack Golems (choisi le 2026-11-27), même taille de pixel que le pack 0x72
  // (31 × 38 visibles, ×2 comme le tank). Sans le pack : l'ogre du pack 0x72 (le démon en armure
  // fait maison qui servait de secours est devenu le Chargeur le 2026-11-29).
  armored: {
    idle: 'golem_idle_anim',
    run: 'golem_run_anim',
    scale: 2,
    frameTime: 0.1,
    fallback: { idle: 'ogre_idle_anim', run: 'ogre_run_anim', scale: 2, frameTime: 0.13 },
  },
  // Imp violet à cornes rouges et ailes (tools/sprites/swarm-demon.mjs), plus petit que le rapide ;
  // l'imp du pack en secours si l'atlas des monstres manque.
  // Coffre à dents du pack : il claque des mâchoires en courant
  mimic: {
    idle: 'chest_mimic_open_anim',
    run: 'chest_mimic_open_anim',
    scale: 2,
    frameTime: 0.09,
  },
  mimicBiter: {
    idle: 'chest_mimic_open_anim',
    run: 'chest_mimic_open_anim',
    scale: 2,
    frameTime: 0.09,
  },
  swarm: {
    idle: 'swarm_demon_idle_anim',
    run: 'swarm_demon_run_anim',
    scale: 1.3,
    frameTime: 0.06,
    fallback: { idle: 'imp_idle_anim', run: 'imp_run_anim', scale: 1.3, frameTime: 0.06 },
  },
  // Démon trapu à cornes de taureau (tools/sprites/charger-demon.mjs), ×2 comme le tank ; le
  // big_zombie du pack en secours.
  charger: {
    idle: 'charger_demon_idle_anim',
    run: 'charger_demon_run_anim',
    scale: 2,
    frameTime: 0.13,
    fallback: {
      idle: 'big_zombie_idle_anim',
      run: 'big_zombie_run_anim',
      scale: 2,
      frameTime: 0.13,
    },
  },
  // Siamois rose-magenta à deux têtes et ses petits (tools/sprites/splitter-demon.mjs) ; le goblin
  // du pack en secours.
  splitter: {
    idle: 'splitter_demon_idle_anim',
    run: 'splitter_demon_run_anim',
    scale: 2,
    frameTime: 0.1,
    fallback: { idle: 'goblin_idle_anim', run: 'goblin_run_anim', scale: 2, frameTime: 0.1 },
  },
  splitterChild: {
    idle: 'splitter_child_idle_anim',
    run: 'splitter_child_run_anim',
    scale: 1.5,
    frameTime: 0.08,
    fallback: { idle: 'goblin_idle_anim', run: 'goblin_run_anim', scale: 1.5, frameTime: 0.08 },
  },
  // Orc chaman en démon, cornes et grand bâton à orbe violet (tools/sprites/shaman-demon.mjs) ;
  // l'orc_shaman du pack en secours.
  shaman: {
    idle: 'shaman_demon_idle_anim',
    run: 'shaman_demon_run_anim',
    scale: 2,
    frameTime: 0.12,
    fallback: {
      idle: 'orc_shaman_idle_anim',
      run: 'orc_shaman_run_anim',
      scale: 2,
      frameTime: 0.12,
    },
  },
  // Boss à l'œil (design de l'utilisateur, tools/sprites/eye-boss.mjs) : pose enragée pendant la
  // charge ; le grand démon du pack en secours.
  eyeBoss: {
    idle: 'eye_boss_idle_anim',
    run: 'eye_boss_run_anim',
    scale: 3,
    frameTime: 0.14,
    rage: { idle: 'eye_boss_rage_idle_anim', run: 'eye_boss_rage_run_anim' },
    fallback: { idle: 'big_demon_idle_anim', run: 'big_demon_run_anim', scale: 3, frameTime: 0.13 },
  },
  // Bête de feu (tools/sprites/fire-beast.mjs) : cycle de marche de 8 images, pose cabrée pour la
  // rage ; le grand démon du pack en secours.
  fireBeast: {
    idle: 'fire_beast_idle_anim',
    run: 'fire_beast_run_anim',
    scale: 3,
    frameTime: 0.14,
    rage: { idle: 'fire_beast_rage_idle_anim', run: 'fire_beast_rage_run_anim' },
    fallback: { idle: 'big_demon_idle_anim', run: 'big_demon_run_anim', scale: 3, frameTime: 0.13 },
  },
  // Prince des démons (tools/sprites/demon-prince.mjs) : griffes levées puis abattues pendant ses
  // attaques (image choisie par PrinceAbilitySystem), flammes en dernière phase.
  demonPrince: {
    idle: 'demon_prince_idle_anim',
    run: 'demon_prince_run_anim',
    scale: 3,
    frameTime: 0.12,
    rage: { idle: 'demon_prince_attack_idle_anim', run: 'demon_prince_attack_run_anim' },
    lastPhase: { idle: 'demon_prince_rage_idle_anim', run: 'demon_prince_rage_run_anim' },
    fallback: { idle: 'big_demon_idle_anim', run: 'big_demon_run_anim', scale: 5, frameTime: 0.12 },
  },
  // Champion du duel (tools/sprites/champion.mjs) : épée levée pendant l'annonce de ses attaques ;
  // le grand démon du pack en secours.
  champion: {
    idle: 'champion_idle_anim',
    run: 'champion_run_anim',
    scale: 3,
    frameTime: 0.14,
    rage: { idle: 'champion_attack_idle_anim', run: 'champion_attack_run_anim' },
    fallback: { idle: 'big_demon_idle_anim', run: 'big_demon_run_anim', scale: 3, frameTime: 0.13 },
  },
  // Wogol à la bombe sur la tête (tools/sprites/kamikaze-demon.mjs) ; le wogol du pack en secours.
  kamikaze: {
    idle: 'kamikaze_demon_idle_anim',
    run: 'kamikaze_demon_run_anim',
    scale: 2,
    frameTime: 0.08,
    fallback: { idle: 'wogol_idle_anim', run: 'wogol_run_anim', scale: 2, frameTime: 0.08 },
  },
  // Élites des nouveaux ennemis : leur sprite ×3, dorées (comme les 2 élites actuelles)
  shamanElite: {
    idle: 'shaman_demon_idle_anim',
    run: 'shaman_demon_run_anim',
    scale: 3,
    frameTime: 0.12,
    tint: ELITE_TINT,
  },
  chargerElite: {
    idle: 'charger_demon_idle_anim',
    run: 'charger_demon_run_anim',
    scale: 3,
    frameTime: 0.13,
    tint: ELITE_TINT,
  },
  kamikazeElite: {
    idle: 'kamikaze_demon_idle_anim',
    run: 'kamikaze_demon_run_anim',
    scale: 3,
    frameTime: 0.08,
    tint: ELITE_TINT,
  },
  splitterElite: {
    idle: 'splitter_demon_idle_anim',
    run: 'splitter_demon_run_anim',
    scale: 3,
    frameTime: 0.1,
    tint: ELITE_TINT,
  },
  fastElite: {
    idle: 'imp_idle_anim',
    run: 'imp_run_anim',
    scale: 3,
    frameTime: 0.08,
    tint: ELITE_TINT,
  },
  // Coffre du pack (2026-11-27, à la place de la caisse) : fermé = 1re image de son ouverture ;
  // image figée (durée énorme), l'ouverture est jouée à part quand on le casse (CHEST_OPEN).
  crate: { idle: 'chest_full_open_anim', run: 'chest_full_open_anim', scale: 2, frameTime: 1e6 },
  basicElite: {
    idle: 'chort_idle_anim',
    run: 'chort_run_anim',
    scale: 3,
    frameTime: 0.1,
    tint: ELITE_TINT,
  },
};

/**
 * Sol : un motif de `size` × `size` dalles tirées au hasard (seed de la partie), préparé une
 * fois puis répété à l'infini. `weight` = chances relatives de chaque dalle.
 */
export const FLOOR = {
  tiles: [
    { name: 'floor_1', weight: 40 },
    { name: 'floor_2', weight: 1 },
    { name: 'floor_3', weight: 1 },
    { name: 'floor_4', weight: 1 },
    { name: 'floor_5', weight: 1 },
    { name: 'floor_6', weight: 1 },
    { name: 'floor_7', weight: 1 },
    { name: 'floor_8', weight: 1 },
  ],
  size: 16,
  scale: 2,
  /**
   * Assombrissement (0 à 1) : le sol doit rester en retrait derrière les monstres, mais assez
   * clair pour qu'ils s'en détachent (0,55 → 0,4 : retour de testeur, ennemis peu contrastés).
   */
  darken: 0.4,
} as const;

/** Atlas des effets, généré par `node tools/sprites/build.mjs` (ce que le pack 0x72 n'a pas). */
export const FX_ATLAS_URLS = {
  image: `${import.meta.env.BASE_URL}assets/sprites/fx/fx.png`,
  list: `${import.meta.env.BASE_URL}assets/sprites/fx/fx_list`,
} as const;

/** Gemme de chaque palier de GEM_TIERS (même ordre), dessinée ×2 */
export const GEM_SPRITES = ['gem_1', 'gem_2', 'gem_3'] as const;
/** Gemme verte boostée (voir BONUS_GEM dans data/xp.ts) */
export const BONUS_GEM_SPRITE = 'gem_bonus';
/** Gemme d'un boss (voir BOSS_GEM dans data/xp.ts) */
export const BOSS_GEM_SPRITE = 'gem_boss';
export const GEM_SCALE = 2;

/**
 * Flèche (Arc) : sprite `weapon_arrow` du pack 0x72, vertical (pointe en haut), dessiné à sa
 * couleur (sans teinte ni halo) et tourné dans le sens du tir. `scale` : largeur ≈ la hitbox.
 */
/** Flèche en vol (effet du pack, en boucle, pointe sur la position du projectile) */
export const ARROW_FLIGHT_FX = { effect: 'arrowFlight', scale: 1 } as const;

export const ARROW_SPRITE = {
  frame: 'weapon_arrow',
  scale: 1.5,
  /** Le sprite pointe vers le haut : un quart de tour de plus que le sens du tir */
  rotation: Math.PI / 2,
} as const;

/** Hache de lancer : sprite `weapon_throwing_axe` du pack 0x72, qui tourne sur elle-même. */
export const THROWING_AXE_SPRITE = {
  frame: 'weapon_throwing_axe',
  /** rad/s de rotation */
  spin: 14,
} as const;

/**
 * Chausse-trapes : tuiles de pointes du pack (`floor_spikes_anim`, 4 images : rentrées → sorties)
 * posées en grille dans la zone ; bombe du pack pour les Mines.
 */
export const CALTROPS_SPRITE = {
  spikes: 'floor_spikes_anim',
  bomb: 'bomb',
  scale: 2,
  /** s pour sortir les pointes à la pose (puis les rentrer à la fin) */
  riseTime: 0.25,
  /** s par image de la bombe qui clignote */
  bombFrameTime: 0.15,
} as const;

// ---------------------------------------------------------------- effets PVFX Foundry (CC0)
// Style « strict » (pixels nets). Chaque dossier contient sprite-sheet.png + manifest.json.

const PVFX = `${import.meta.env.BASE_URL}assets/sprites/pvfx/`;
// Pixel Spells (Odd Jelly Games) : licence sans redistribution, dossier ignoré par git, créé par
// tools/vfx/import-pixel-spells.mjs. Un effet absent est simplement sauté (dessin de secours).
const SPELLS = `${import.meta.env.BASE_URL}assets/sprites/pixel-spells/`;

export const EFFECT_DIRS = {
  burst: `${PVFX}arcane-burst/`,
  // 0.3, bloc C (retour de jeu : « visuel trop simple, pas dans le thème de l'arme »)
  spikes: `${SPELLS}bone-spikes/`, // Unholy/Gold/BoneSpikes (0.3.1)
  clang: `${PVFX}metal-clang/`,
  blast: `${SPELLS}fireball-blast/`, // Inferno/Fire/FireballBlast : explosion des Mines (2026-11-27)
  strike: `${SPELLS}storm-strike/`, // Storm/Azure/LightningStrike (0.3.1)
  // Demandés par l'utilisateur (2026-11-23) : neige dans l'Aura de givre, fouet électrique au
  // premier coup de l'Éclair en chaîne, éclair en chaîne à chaque ricochet.
  whip: `${PVFX}lightning-whip/`,
  chainBolt: `${SPELLS}storm-chain/`, // Storm/Azure/ChainLightning (0.3.1)
  // Arc (demandé par l'utilisateur) : la flèche en vol, puis son impact quand elle s'arrête.
  arrowFlight: `${PVFX}arrow-flight/`,
  arrowImpact: `${PVFX}arrow-impact/`,
  nova: `${SPELLS}flame-nova/`, // Inferno/Fire/FlameNova ; absent : anneau de braises
  thornWall: `${PVFX}thorn-wall/`, // Champ de ronces
  groundFlames: `${PVFX}ground-flames/`, // flammes laissées par une mine (2026-11-27)
  immolate: `${SPELLS}immolate/`, // Inferno/Fire/Immolate : anneau du Cœur de soleil (2026-12-02)
  stormField: `${PVFX}storm-field/`, // zone électrique de l'Orage (2026-11-27)
  tornado: `${PVFX}tornado/`, // tornades de l'Ouragan d'acier (2026-12-03)
  groundSlam: `${PVFX}ground-slam/`, // rochers du Marteau sismique (0.6)
  // Fléau (0.6) : coups forts (un par variante), Comète, tête de l'Hydre qui pousse
  magicHit: `${PVFX}magic-hit/`,
  shadowClaw: `${PVFX}shadow-claw/`,
  shockRing: `${PVFX}shockwave-ring/`,
  meteor: `${PVFX}meteor-strike/`,
  tendrils: `${PVFX}shadow-tendrils/`,
  // Armes rares (0.6) : colonne du Zénith, âme de la Moissonneuse qui explose
  divineBeam: `${PVFX}divine-beam/`,
  shadowBurst: `${PVFX}shadow-burst/`,
  // Souffle de la Bête de feu (2026-12-01, choisis sur la planche)
  flamethrower: `${PVFX}flamethrower/`,
  fireBreath: `${PVFX}fire-breath/`,
} as const;
export type EffectName = keyof typeof EFFECT_DIRS;

/**
 * Onde de la Fournaise : la Flame Nova du pack Inferno, calée sur l'onde du gameplay. Images
 * `start` à `peak` pendant que l'onde avance (`pulse.travel`), l'image `peak` à la taille exacte
 * de sa portée ; puis les images suivantes en `fade` s (l'anneau s'éteint). Les images avant
 * `start` (préparation du sort) sont sautées : l'onde part dès qu'elle touche.
 * `roundness` : le pack dessine un anneau en perspective (ellipse ~2 fois plus large que haute) ;
 * 0 = tel quel, 1 = étiré en cercle (la vraie zone de dégâts est un cercle).
 */
export const FURNACE_NOVA_FX = {
  effect: 'nova',
  start: 4,
  peak: 8,
  fade: 0.3,
  roundness: 0.5,
} as const satisfies { effect: EffectName; [key: string]: unknown };

/**
 * Effets joués une fois là où il se passe quelque chose (coup, explosion, foudre) : `speed` =
 * vitesse de lecture (2 = deux fois plus vite que dans le pack).
 */
export const ONE_SHOT_FX = {
  /** Étincelles d'acier sur un ennemi touché par les chausse-trapes */
  clang: { speed: 1.5 },
  /** Explosion d'une mine : boule de feu qui éclate puis retombe en braises */
  blast: { speed: 1.2 },
  /** Foudre de l'Orage, qui tombe sur l'ennemi */
  strike: { speed: 1.4 },
  /** Flèche qui se fiche (dans un ennemi ou au sol, en bout de course) puis s'efface */
  arrowImpact: { speed: 1.3 },
  /** Éclat d'un ennemi gelé (Zéro absolu) : cristaux de glace qui jaillissent et se brisent */
  /** Fléau : coup fort de la boule (Boule de démolition : anneau ; trois têtes : griffes) */
  magicHit: { speed: 2 },
  shadowClaw: { speed: 1.8 },
  shockRing: { speed: 2 },
  /** Comète : le météore touche le sol à l'image 6 (0,36 s), pile à la fin de sa chute */
  meteor: { speed: 1 },
  /** Hydre : une tête pousse */
  tendrils: { speed: 2 },
  /** Zénith : la colonne s'allume à l'image 8 (0,56 s dans le pack), soit 0,28 s : `zenith.fall` */
  divineBeam: { speed: 2 },
  shadowBurst: { speed: 2.4 },
} as const satisfies Partial<Record<EffectName, { speed: number }>>;
export type OneShotName = keyof typeof ONE_SHOT_FX;

/**
 * Zones au sol qui vivent avec leur effet : il se joue jusqu'à `holdFrame` à la pose, reste sur
 * cette image tant que la zone dure, puis joue sa fin pendant les derniers instants de la zone.
 * `cover` : part du diamètre de la zone couverte par la largeur visible de l'effet.
 */
/**
 * Éclair en chaîne : chaque saut est un effet du pack étiré entre ses deux bouts (`whip` pour le
 * premier coup, du joueur à la cible ; `chainBolt` pour les ricochets). `life` : s pour jouer
 * toute l'animation ; `thickness` : agrandissement en travers du trait.
 */
export const CHAIN_FX = { first: 'whip', jump: 'chainBolt', life: 0.45, thickness: 0.9 } as const;

/**
 * Pointes des Chausse-trapes : BoneSpikes (Pixel Spells: Unholy) ; image `holdFrame` (pointes
 * sorties) tenue tant que la zone dure ; `cover` : largeur de l'effet / diamètre de la zone.
 */
export const ZONE_FX = {
  spikes: { effect: 'spikes', holdFrame: 9, cover: 1.15, alpha: 1 },
} as const satisfies Record<
  string,
  { effect: EffectName; holdFrame: number; cover: number; alpha: number }
>;

/**
 * Champ de ronces : des buissons de ronces (`thorn-wall` du pack PVFX) qui remplissent tout le
 * disque de la zone, sans contour ni fond (retours de jeu : une liane au centre « c'est
 * bizarre », le rond vert « pas beau », buissons de tailles différentes « faut qu'ils soient tous
 * pareils »). Tous les buissons ont la même taille (`bushWidth` × le rayon) ; chaque rangée en
 * aligne autant qu'il en faut pour couvrir le cercle à sa hauteur, espacés de `spacing` × leur
 * largeur (moins de 1 : ils se chevauchent, pas de trou).
 * `rows` : y du pied de chaque rangée, en fraction du rayon, du fond vers l'avant (celles de
 * devant se dessinent par-dessus) ; les buissons poussent depuis le pied, donc la rangée du fond
 * monte jusqu'au bord du haut. `squash` : hauteur ÷ largeur en plus (ronces basses). Un buisson
 * sur deux est retourné ; chaque rangée pousse `stagger` s après la précédente.
 */
export const BRAMBLE_FX = {
  effect: 'thornWall',
  hold: 10,
  bushWidth: 1,
  spacing: 0.72,
  rows: [-0.58, -0.3, -0.02, 0.26, 0.54, 0.82],
  squash: 0.7,
  alpha: 0.85,
  stagger: 0.05,
} as const satisfies { effect: EffectName; rows: readonly number[]; [key: string]: unknown };

/**
 * Flammes au sol laissées par une mine : copies de `ground-flames` (boucle) qui remplissent le
 * disque, comme les buissons des ronces. `width` : largeur d'une flamme (× rayon) ; `rows` :
 * hauteur de chaque rangée (× rayon) ; `fadeOut` : s pour s'éteindre à la fin.
 */
export const MINE_FIRE_FX = {
  effect: 'groundFlames',
  width: 0.9,
  spacing: 0.7,
  rows: [-0.5, -0.1, 0.3, 0.7],
  squash: 0.8,
  alpha: 0.9,
  fadeOut: 0.5,
} as const satisfies { effect: EffectName; rows: readonly number[]; [key: string]: unknown };

/**
 * Anneau de flammes du Cœur de soleil : flammes Immolate du pack Inferno (boucle) posées tout le
 * long du cercle, pieds sur la bande qui brûle (choisi sur `tools/vfx/sun-ring-preview.html`).
 * `width` : largeur d'une flamme (× épaisseur de l'anneau) ; `spacing` : pas entre deux flammes
 * (× leur largeur) ; `rise` : s pour sortir du sol à la pose ; `fadeOut` : s pour s'éteindre à la
 * fin ; `drop` : px sous le cercle où sont posés leurs pieds.
 */
export const SUN_RING_FX = {
  effect: 'immolate',
  width: 1.53,
  spacing: 0.6,
  squash: 1,
  alpha: 1,
  rise: 0.3,
  fadeOut: 0.5,
  drop: 12,
} as const satisfies { effect: EffectName; [key: string]: unknown };

/**
 * Souffle de la Bête de feu : `jet` (`flamethrower`, en boucle) dessiné en éventail, un jet tous
 * les `jetEvery` degrés d'ouverture du cône (au moins 2), chacun étiré de la gueule jusqu'au bout
 * du cône ; `thickness` : agrandissement en travers (× celui en longueur). Par-dessus, la bouffée
 * `puff` (`fire-breath`, jouée une fois au début du souffle, en `puffTime` s) au centre du cône.
 */
export const BREATH_FX = {
  jet: 'flamethrower',
  puff: 'fireBreath',
  jetEvery: 18,
  thickness: 1,
  alpha: 0.95,
  puffTime: 0.9,
} as const satisfies { jet: EffectName; puff: EffectName; [key: string]: unknown };

/**
 * Coffre cassé : il s'ouvre (`open` s pour ses images), reste ouvert `linger` s puis s'efface ;
 * dessiné comme le coffre au sol (pieds en bas de sa hitbox, même agrandissement).
 */
export const CHEST_OPEN = {
  anim: 'chest_full_open_anim',
  scale: 2,
  open: 0.25,
  linger: 0.5,
  fadeOut: 0.25,
} as const;

/**
 * Zone électrique laissée par une foudre de l'Orage : `storm-field` en boucle, sa largeur
 * visible = `cover` × le diamètre de la zone ; s'éteint en fondu pendant `fadeOut` s.
 */
export const STORM_FIELD_FX = {
  effect: 'stormField',
  cover: 1.1,
  alpha: 0.85,
  fadeOut: 0.3,
} as const satisfies { effect: EffectName; [key: string]: unknown };

/** Explosion du Trait éclaté : la zone visible de l'effet = le diamètre de l'explosion. */
export const EXPLOSION_FX = {
  /** s : l'animation (1,3 s dans le pack) est jouée en accéléré, sinon elles s'empilent */
  duration: 0.5,
} as const;

/** Sortes de montagnes de l'écran d'accueil : chacune a sa silhouette et sa roche */
export type MountainKind = 'peak' | 'needle' | 'mesa' | 'horn';

/** Pic du fond : x, demi-base et hauteur */
export interface Peak {
  readonly x: number;
  readonly half: number;
  readonly h: number;
}

export interface Mountain {
  readonly kind: MountainKind;
  readonly x: number;
  readonly half: number;
  readonly h: number;
  /** px : décalage du sommet (corne qui se courbe) */
  readonly lean?: number;
}

/**
 * Fond animé du menu : le sol du donjon qui défile lentement, des démons qui le traversent, et
 * des bords assombris (vignette). Positions en coordonnées logiques (1280 × 720).
 */
export const MENU_BACKDROP = {
  /** Assombrissement du sol du donjon (salle de « CHOISIS TA PARTIE ») */
  floorDarken: 0.3,
  /** Opacité du noir sur les bords (le centre reste clair pour le titre et les boutons) */
  vignette: 0.45,
  /** px en jeu d'un pixel dessiné. Tout ce qui suit est en pixels dessinés (640 × 360). */
  px: 2,
  /** ms de peinture par image affichée tant que le paysage n'est pas prêt, puis fondu (s) */
  paintBudget: 10,
  fadeIn: 0.6,
  embers: 70,
  /** Éclipse derrière le titre ; couronne : du halo le plus large au liseré ; images par seconde */
  sun: {
    x: 320,
    y: 84,
    radius: 66,
    color: '#0b0308',
    step: 8,
    corona: [
      { size: 16, color: '#701d20' },
      { size: 9, color: '#c8461e' },
      { size: 4, color: '#ffb060' },
    ],
  },
  sky: ['#0b0308', '#16050c', '#240811', '#380d17', '#51141c', '#701d20', '#96301f'],
  emberColors: ['#ffd27a', '#ff9a3c', '#e8482a'],
  /** Brume entre les chaînes : opacité, vitesse (px/s), px au-dessus du pied */
  mist: { alpha: 0.4, speed: 1.6, above: 14 },
  /**
   * Ce qui bouge sur les pics du fond : ombre des nuages qui glisse sur les pentes (`from` : seuil
   * du motif, plus haut = taches plus rares ; px/s), un peu de cendre soufflée des sommets d'au
   * moins `minHeight` px (`length` : traînée en px).
   */
  life: {
    shade: { color: '#0b0308', alpha: 0.3, speed: 7, from: 0.52 },
    plume: { grains: 18, minHeight: 80, length: 40, pace: 0.28, color: '#c8685a' },
  },
  /**
   * Chaînes de montagnes, de la plus lointaine à la plus proche : pied (y), épaisseur et teinte
   * (n° dans `sky`) de la brume à leur pied, teintes de l'ombre à la crête, `peaks` : pics
   * pointus d'une même crête (au fond) ; `mountains` : montagnes à part, la dernière
   * devant. Plus basses au milieu, sous l'éclipse.
   */
  ridges: [
    {
      base: 232,
      seed: 3,
      fog: 20,
      fogTint: 3,
      colors: ['#3a101b', '#4a1520', '#642026', '#8a322c'],
      peaks: [
        { x: 36, half: 110, h: 88 },
        { x: 128, half: 70, h: 58 },
        { x: 196, half: 80, h: 72 },
        { x: 262, half: 60, h: 34 },
        { x: 392, half: 70, h: 40 },
        { x: 452, half: 70, h: 70 },
        { x: 530, half: 80, h: 62 },
        { x: 606, half: 90, h: 104 },
      ],
      mountains: [],
    },
    {
      base: 268,
      seed: 14,
      fog: 24,
      fogTint: 2,
      colors: ['#240c16', '#33121c', '#4a1a22', '#74302e'],
      peaks: [
        { x: -6, half: 90, h: 78 },
        { x: 92, half: 84, h: 122 },
        { x: 176, half: 66, h: 56 },
        { x: 250, half: 60, h: 26 },
        { x: 410, half: 60, h: 30 },
        { x: 480, half: 70, h: 64 },
        { x: 556, half: 84, h: 112 },
        { x: 650, half: 70, h: 72 },
      ],
      mountains: [],
    },
    {
      base: 312,
      seed: 27,
      fog: 18,
      fogTint: 1,
      colors: ['#14070e', '#260f19', '#45192a', '#7e3438'],
      peaks: [],
      mountains: [
        { kind: 'horn', x: 34, half: 40, h: 96, lean: -30 },
        { kind: 'peak', x: 96, half: 64, h: 70 },
        { kind: 'peak', x: 206, half: 40, h: 36 },
        { kind: 'peak', x: 434, half: 50, h: 50 },
        { kind: 'peak', x: 528, half: 88, h: 98 },
        { kind: 'needle', x: 616, half: 18, h: 82 },
        { kind: 'needle', x: 634, half: 16, h: 60 },
      ],
    },
    {
      base: 364,
      seed: 41,
      fog: 0.01,
      fogTint: 0,
      colors: ['#080306', '#12070d', '#241019', '#54242a'],
      peaks: [],
      mountains: [
        { kind: 'peak', x: -6, half: 90, h: 112 },
        { kind: 'mesa', x: 112, half: 62, h: 66 },
        { kind: 'peak', x: 196, half: 50, h: 44 },
        { kind: 'needle', x: 452, half: 14, h: 66 },
        { kind: 'needle', x: 470, half: 16, h: 92 },
        { kind: 'mesa', x: 548, half: 50, h: 58 },
        { kind: 'horn', x: 632, half: 46, h: 118, lean: -34 },
      ],
    },
  ],
} as const;

/**
 * Salle aux 2 portes de « CHOISIS TA PARTIE » (ui/modeArt.ts), en px de l'interface (1280 × 720) :
 * 16 × 9 dalles du pack agrandies ×5.
 */
export const MODE_ROOM = {
  width: 1280,
  height: 720,
  scale: 5,
  /** px d'une dalle agrandie */
  tile: 80,
  /** s par image des sprites */
  frameTime: 0.1,
  background: '#0b0a0e',
  /** Haut du mur et bas du mur (le sol commence là) */
  wallTop: 144,
  floorY: 320,
  /** Le sol du menu est déjà agrandi ×2 */
  floorScale: 2.5,
  /** Décor accroché au mur, en dalles */
  wall: [
    { name: 'wall_banner_yellow', col: 1, row: 2 },
    { name: 'wall_banner_yellow', col: 6, row: 2 },
    { name: 'wall_hole_1', col: 7, row: 3 },
    { name: 'wall_hole_2', col: 8, row: 3 },
    { name: 'wall_banner_red', col: 9, row: 2 },
    { name: 'wall_banner_red', col: 14, row: 2 },
  ],
  props: [
    { name: 'crate', x: 178, y: 380, scale: 4 },
    { name: 'crate', x: 110, y: 400, scale: 4 },
    { name: 'skull', x: 1180, y: 350, scale: 4 },
    { name: 'skull', x: 830, y: 372, scale: 4 },
    { name: 'skull', x: 1100, y: 392, scale: 4 },
  ],
  /** `inside` : ce qu'on voit derrière la porte ouverte ; `light` : lumière au sol (r, v, b) */
  doors: {
    normal: { x: 320, inside: ['#ffdf8a', '#fff3c4'], light: '255, 208, 110' },
    curse: { x: 960, inside: ['#2a0610'], light: '255, 50, 40' },
  },
  /** Lumière au sol : bandes de `band` px, chacune plus large de `spread` px de chaque côté */
  glow: { alphas: [0.34, 0.29, 0.24, 0.19, 0.14, 0.09], band: 32, spread: 28, closed: 0.25 },
  /** Rouge ajouté par dalle en allant vers la droite */
  redden: { color: '110, 10, 24', step: 0.05 },
  /** Paires d'yeux derrière la porte maudite */
  eyes: { base: 3, perLevel: 3, perRow: 4, colors: ['#ff4a3d', '#ffb347'] },
  /** Place de départ et vitesse (px/s) du perso */
  hero: { x: 640, y: 486, speed: 420 },
  /** Bas de l'écran assombri, derrière les textes */
  shade: { color: '8, 6, 10', y: 504, band: 12, alphas: [0.3, 0.55, 0.8] },
} as const;

/** Objets ramassables */
export const PICKUP_SPRITES = {
  gold: { anim: 'coin_anim', scale: 2, frameTime: 0.12 },
  food: { anim: 'flask_red', scale: 2, frameTime: 1 },
} as const;

/**
 * Objets rares des caisses : petits dessins en pixels (une lettre = une couleur, `.` = vide),
 * dessinés ×3 (plus gros que les pièces). Ni sablier, ni bourse, ni aimant dans le pack 0x72 ;
 * la bombe prend celle du pack quand il est chargé.
 */
export interface PixelArt {
  readonly rows: readonly string[];
  readonly palette: Readonly<Record<string, string>>;
}
export const RARE_PIXEL_ART: Readonly<Record<'hourglass' | 'purse' | 'bomb' | 'magnet', PixelArt>> =
  {
    hourglass: {
      rows: [
        'wwwwwwwwww',
        '.gssssssg.',
        '.gssssssg.',
        '..gssssg..',
        '...gssg...',
        '....gg....',
        '....sg....',
        '...g.sg...',
        '..g..s.g..',
        '.g..sss.g.',
        '.gssssssg.',
        'wwwwwwwwww',
      ],
      palette: { w: '#8d5a2b', g: '#bfe3ff', s: '#ffd54f' },
    },
    purse: {
      rows: [
        '..dd..dd..',
        '...dyyd...',
        '...yyyy...',
        '..dbbbbd..',
        '.dbbbbbbd.',
        'dbbbyybbbd',
        'dbbyyyybbd',
        'dbbbyybbbd',
        'dbbbbbbbbd',
        '.dddddddd.',
      ],
      palette: { d: '#5a3a1a', b: '#a8743a', y: '#ffd54f' },
    },
    bomb: {
      rows: [
        '.......yo.',
        '......d...',
        '...kkkd...',
        '..kkkkkk..',
        '.kkwkkkkk.',
        '.kwkkkkkk.',
        '.kkkkkkkk.',
        '.kkkkkkkk.',
        '..kkkkkk..',
        '...kkkk...',
      ],
      palette: { k: '#2b2b3a', w: '#8888a8', d: '#8d5a2b', y: '#ffd54f', o: '#ff7043' },
    },
    magnet: {
      rows: [
        '..rrrrrr..',
        '.rrRRRRrr.',
        'rrR....Rrr',
        'rR......Rr',
        'rR......Rr',
        'rR......Rr',
        'ww......ww',
        'ww......ww',
      ],
      palette: { r: '#e53935', R: '#8e1c1c', w: '#e0e0e0' },
    },
  };
/** Bombe du pack (animation), quand l'atlas est chargé */
export const RARE_BOMB_SPRITE = { anim: 'bomb', scale: 3, frameTime: 0.15 } as const;

/** Apparence d'un type d'ennemi par son id ; undefined = forme simple. */
export function enemySprite(typeId: string): SpriteDef | undefined {
  return (ENEMY_SPRITES as Readonly<Record<string, SpriteDef | undefined>>)[typeId];
}

/** px/s : en dessous, l'ennemi est considéré à l'arrêt (animation de repos, ex. boss qui annonce sa charge) */
export const ENEMY_IDLE_SPEED = 5;
/** s : décalage d'animation entre deux ennemis voisins dans le pool, pour que la horde ne marche pas au pas */
export const ENEMY_ANIM_OFFSET = 0.137;

/**
 * Ouragan d'acier : tornade du pack (vent, en boucle), pieds posés sous le centre de la zone
 * (`footOffset` × rayon) ; sa largeur visible couvre `cover` × le diamètre de la zone.
 * Lisibilité (retour de jeu : « pas très lisible » avec Taille et Hâte au max) : dessinée sous les
 * ennemis, à moitié transparente, plus étroite que la zone, et sa taille suit la Taille à moitié.
 */
export const TORNADO_FX = {
  effect: 'tornado',
  footOffset: 0.5,
  cover: 0.8,
  alpha: 0.5,
  sizeShare: 0.5,
} as const;

/**
 * Onde du Marteau sismique : gerbes de rochers (`ground-slam`) qui jaillissent l'une après l'autre
 * au passage du front. Ligne : largeur = `cover` × celle de l'onde, une tous les `spacing` × cette
 * largeur.
 */
export const QUAKE_FX = {
  effect: 'groundSlam',
  /** ms sautées au début (simple trait au sol) : les rochers jaillissent dès le passage du front */
  skipMs: 140,
  speed: 1.5,
  cover: 1.3,
  spacing: 0.5,
} as const satisfies { effect: EffectName; [key: string]: unknown };

/** Zénith : `cover` = largeur visible de l'effet (cercle au sol) / diamètre de la zone */
export const ZENITH_FX = { effect: 'divineBeam', cover: 1.1 } as const;
/** Zénith éveillé : 1re image pleine de la colonne, images en boucle tant qu'elle reste */
export const ZENITH_COLUMN_FX = { lit: 5, loop: 3, fps: 16, height: 260 } as const;

/** Comète : `cover` = largeur de tout l'effet / diamètre de l'explosion (la fumée déborde) */
export const METEOR_FX = { effect: 'meteor', cover: 1.12 } as const;

/** Icône d'une règle débloquée par un exploit (data/feats.ts) */
export function ruleIconId(ruleId: string): string {
  return `rule-${ruleId}`;
}
