import { Camera } from '../core/Camera';
import { sacrificeSoul, soulCount, soulFromDeath } from '../weapons/scythe';
import type { DebugOverlay } from '../core/DebugOverlay';
import type { Input } from '../core/Input';
import { Rng } from '../core/math';
import { Pool } from '../core/Pool';
import { ULTI_RULES, type UltiDef } from '../data/ultis';
import { UltiState } from '../systems/UltiState';
import type { UltiButton } from '../ui/UltiButton';
import type { Scene } from '../core/Scene';
import type { SpriteAtlas } from '../core/SpriteAtlas';
import type { EffectSheet } from '../core/EffectSheet';
import { weaponIconId, type EffectName, type SpriteDef } from '../data/sprites';
import { CONTACT_HIT_COOLDOWN, RESIST_TYPES } from '../data/combat';
import {
  LOW_HP,
  PARTICLES,
  SHAKE,
  SUPER_CARD_ARRIVAL,
  superCardRevealAt,
  superCardsArrivalEnd,
} from '../data/feel';
import { ParticleSystem } from '../systems/ParticleSystem';
import { RunFlow, type RunStats } from './game/RunFlow';
import { WorldRenderer } from './game/WorldRenderer';
import {
  buildDevView,
  devSetMutation,
  devPrepareAwakening,
  devSetSuperMutation,
  devSetPassive,
  devSetWeaponLevel,
  devToggleWeapon,
} from './game/devActions';
import { growBramble } from '../weapons/zone';
import type { HpBarSkin } from './game/hpBar';
import type { ResistIcons } from './game/WorldRenderer';
import { updateHpTrail } from '../systems/hpTrail';
import { applyOptionsAction } from './options';
import { CONTROLS } from '../data/controls';
import {
  MAX_WEAPONS,
  MAXED_XP_MULT,
  EARLY_PASSIVES,
  NEW_WEAPON_GUARANTEE_BELOW,
  REROLLS_PER_RUN,
  UPGRADE_CHOICE_COUNT,
  FOURTH_CARD_CHOICE_COUNT,
  BANISHES_PER_RUN,
  BONUS_REROLLS,
} from '../data/progression';
import { ENEMY_POOL_SIZE, SPAWN } from '../data/spawn';
import { ENEMY_BY_ID, ENEMY_TYPE_LIST, ENEMY_TYPES } from '../data/enemies';
import { DEFAULT_STAGE, type StageDef } from '../data/stages';
import { BOSS_ABILITIES } from '../data/waves';
import { RARE_RELIC, RARE_WEAPON, RARE_WEAPONS } from '../data/rareWeapons';
import { RareRelic } from './game/RareRelic';
import { PROJECTILE_POOL_SIZE, WEAPONS, type WeaponDef } from '../data/weapons';
import { PASSIVES } from '../data/upgrades';
import { FURNITURE, PICKUPS, RARE_DROPS, RARE_KINDS, type RareKind } from '../data/furniture';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../core/Renderer';
import { curseEffects } from '../data/curses';
import type { RuleId, Unlock } from '../data/feats';
import { applyShopBonuses, shopTotal } from '../data/shop';
import type { PlayerBaseStats } from '../data/player';
import { applyCharacterStats } from '../systems/playerStats';
import { PickupSystem } from '../systems/PickupSystem';
import { BossAbilitySystem } from '../systems/BossAbilitySystem';
import { FuseSystem, blastHits } from '../systems/FuseSystem';
import { EnemyShotSystem } from '../systems/EnemyShotSystem';
import { FireAbilitySystem } from '../systems/FireAbilitySystem';
import { PrinceAbilitySystem } from '../systems/PrinceAbilitySystem';
import { DuelAbilitySystem } from '../systems/DuelAbilitySystem';
import { ABYSS } from '../data/abyss';
import { ARENA_POOL_SIZE, DUEL_ARENA, DUEL_REWARD } from '../data/duel';
import { Quest, type ChallengeEvent } from './game/Quest';
import { CHALLENGES, KEY_CHESTS, SHRINES, QUEST } from '../data/quest';
import { Abyss } from './game/Abyss';
import { Duel, insideArena, keepInArena } from './game/Duel';
import { GroundFireSystem } from '../systems/GroundFireSystem';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { Weapon } from '../entities/Weapon';
import { KillEnchantments } from '../systems/KillEnchantments';
import { buildView } from '../systems/buildView';
import { CollisionSystem } from '../systems/CollisionSystem';
import { DamageNumberSystem } from '../systems/DamageNumberSystem';
import { EffectsSystem } from '../systems/EffectsSystem';
import { GemSystem } from '../systems/GemSystem';
import { MovementSystem } from '../systems/MovementSystem';
import { ProjectileSystem } from '../systems/ProjectileSystem';
import { IceBowlSystem } from '../systems/IceBowlSystem';
import { ShatterSystem } from '../systems/ShatterSystem';
import { SpawnSystem } from '../systems/SpawnSystem';
import { StatusSystem } from '../systems/status';
import { canFreeze, type HitEvents } from '../systems/damage';
import { Feedback } from './game/Feedback';
import { WeaponSystem } from '../systems/WeaponSystem';
import { XpSystem } from '../systems/XpSystem';
import {
  applyUpgrade,
  availableUpgrades,
  awakeningChoice,
  choiceIconId,
  choiceKey,
  enchantWeaponChoices,
  missingDamageType,
  rareWeaponChoices,
  replaceWeaponChoices,
  rollReplacement,
  rollUpgradeChoices,
  type Build,
  type UpgradeChoice,
} from '../systems/upgrades';
import { describeChoice } from '../systems/choiceDetails';
import type { EndOverlay } from '../ui/EndOverlay';
import { buildDamageReport } from '../systems/runReport';
import type { RunReport, UltiReport } from '../types/RunReport';
import type { Hud } from '../ui/Hud';
import type { LevelUpOverlay } from '../ui/LevelUpOverlay';
import type { PauseOverlay } from '../ui/PauseOverlay';
import type { OptionsOverlay } from '../ui/OptionsOverlay';
import type { DevAction, DevPanel } from '../ui/DevPanel';
import type { Settings } from '../data/settings';
import type { SoundPlayer } from '../core/AudioEngine';
import type { MusicControl } from '../core/MusicPlayer';
import type { MusicName, SfxName } from '../data/audio';

/** Constante quelconque pour dériver la seed de l'aléatoire visuel de celle du jeu. */
/** Ulti : n° d'onde de départ de chaque lancement (loin de ceux de la Fournaise du joueur) */
const ULTI_PULSE_INDEX_BASE = 1_000_000;
/** Jugement : demi-largeur et demi-hauteur de l'écran (px) autour du joueur, pour l'étourdissement */
const ULTI_STUN_HALF_WIDTH = 640;
const ULTI_STUN_HALF_HEIGHT = 360;
const VISUAL_SEED_SALT = 0x9e3779b9;
/** Idem pour les armes (Orage) : séparé, il ne change pas le reste de la partie */
const WEAPON_SEED_SALT = 0x6b43a9b5;
/** Idem pour les particules */
const PARTICLE_SEED_SALT = 0xc2b2ae35;
/** Idem pour l'or lâché par les ennemis (séparé : n'influe pas sur le reste de la partie) */
const GOLD_SEED_SALT = 0x165667b1;
/** Constante quelconque pour la seed du tirage des objets rares (séparé : la partie ne change pas) */
const LOOT_SEED_SALT = 0x27220a95;
/** Armes rares des boss : tirage à part, les autres tirages ne changent pas */
const RARE_WEAPON_SEED_SALT = 0x51e2c70d;
/** Et pour la place des bâtiments de la quête */
const QUEST_SEED_SALT = 0x4cf5ad43;
/** s : flash des élites touchées par la Bombe */
const BOMB_FLASH = 0.15;

/**
 * Ce dont la scène a besoin. Les `Pick` ne demandent que les méthodes utilisées :
 * les tests peuvent fournir de faux objets sans navigateur.
 */
export interface GameSceneDeps {
  input: Pick<Input, 'isDown' | 'wasPressed'>;
  pauseOverlay: Pick<PauseOverlay, 'setVisible' | 'takeAction' | 'askLeave'>;
  endOverlay: Pick<EndOverlay, 'show' | 'hide' | 'takeAction'>;
  levelUpOverlay: Pick<
    LevelUpOverlay,
    | 'show'
    | 'hide'
    | 'takeClick'
    | 'setRerolls'
    | 'takeReroll'
    | 'hideReroll'
    | 'markChosen'
    | 'setBanishes'
    | 'setRefuse'
    | 'takeBanish'
  >;
  hud: Pick<
    Hud,
    | 'setVisible'
    | 'setEndless'
    | 'setCurse'
    | 'setTest'
    | 'setGold'
    | 'setTime'
    | 'setProgress'
    | 'setHp'
    | 'setKills'
    | 'setInventory'
    | 'setBoss'
    | 'setLowHp'
  >;
  debug: Pick<DebugOverlay, 'setStat' | 'showHitboxes'>;
  /** Réglages du joueur (écran Options), lus en direct ; modifiables depuis la pause */
  settings: Settings;
  /** Écran Options, ouvert depuis le menu pause */
  optionsOverlay: Pick<OptionsOverlay, 'show' | 'hide' | 'refresh' | 'takeAction'>;
  /** Un réglage vient de changer : main.ts l'applique et le sauvegarde. */
  onSettingsChanged: () => void;
  /** Appelé quand le joueur demande à rejouer : main.ts crée une scène neuve. */
  onRestart: () => void;
  /** Partie gagnée : une seule fois, dès la victoire (elle peut continuer en sans fin) */
  onWon?: (testRun: boolean) => void;
  /** Le menu de test vient de servir pour la première fois dans cette partie */
  onTestRun?: () => void;
  /** Appelé quand le joueur demande le menu principal (écran de fin ou pause). */
  onMenu: () => void;
  /** Appelé une fois quand la partie se termine (mort ou victoire) : main.ts met le profil à jour. */
  onRunEnd: (report: RunReport) => void;
  /** Règles que cette partie débloque, annoncées sur l'écran de fin (absent : aucune) */
  newUnlocks?: (report: RunReport) => readonly Unlock[];
  /** Menu de test (F2), seulement en dev : absent du build et des tests qui n'en ont pas besoin. */
  devPanel?: Pick<DevPanel, 'setVisible' | 'takeActions' | 'refresh'>;
  /** Bouton de l'ulti du HUD. Absent (tests, bot) : seulement Espace. */
  ultiButton?: Pick<UltiButton, 'set' | 'takeClick'>;
  /** Atlas des sprites. Absent (pas encore chargé, tests) : on dessine des formes simples. */
  sprites?: SpriteAtlas | null;
  /** Atlas des effets (gemmes, projectiles, orbes). Absent : formes simples. */
  fx?: SpriteAtlas | null;
  /** Effets animés du pack PVFX (explosion, épée, auras, vague). Absents : formes simples. */
  effects?: Readonly<Partial<Record<EffectName, EffectSheet>>> | null;
  /** Cadre et remplissage des barres de PV (pack Dark Ages). Absents : rectangles. */
  hpBars?: HpBarSkin | null;
  /** Boucliers des résistances au-dessus des élites (pack Raven). Absents : rien. */
  resistIcons?: ResistIcons | null;
  /** Icônes dessinées comme sprites d'armes (Guillotine). Absentes : sprites du pack. */
  weaponIcons?: ReadonlyMap<string, CanvasImageSource> | null;
  /** Bruitages. Absent (tests) : partie muette. */
  sfx?: SoundPlayer<SfxName>;
  /** Musique. Absente (tests) : partie muette. */
  music?: MusicControl<MusicName>;
}

/** La partie en cours. Map infinie : pas de bords, le joueur va où il veut. */
export class GameScene implements Scene, Build {
  readonly player = new Player();
  readonly camera = new Camera();
  /** La horde (tout le niveau) */
  private readonly hordeEnemies = new Pool(ENEMY_POOL_SIZE, (i) => new Enemy(i));
  /**
   * Ennemis de l'arène du duel (le Champion). Ids après ceux de la horde : jamais deux ennemis
   * avec le même id.
   */
  private readonly arenaEnemies = new Pool(ARENA_POOL_SIZE, (i) => new Enemy(ENEMY_POOL_SIZE + i));
  /** Donjon du duel : portail, arène, retour */
  readonly duel = new Duel();
  /** Quête du cran IV : crypte et sanctuaires */
  readonly quest = new Quest();
  private readonly questRng: Rng;
  /** Mimique réveillée (défi de la Tanière) */
  private mimic: Enemy | null = null;
  /** Réutilisé à chaque mort (pas d'objet créé en jeu) */
  private readonly dropPoint = { x: 0, y: 0 };
  /** Duel gagné : armes mutées proposées en récompense (null = pas d'écran de récompense) */
  private duelRewards: Weapon[] | null = null;
  /** Temps passé sur l'écran de récompense du duel (arrivée des cartes, choix bloqué avant) */
  private duelRewardTime = 0;
  /** Carte choisie, et quand : on la montre `SUPER_CARD_ARRIVAL.outro` s avant de partir */
  private duelRewardPick: { index: number; at: number } | null = null;
  /** Armes rares : tirage à part, celle qui attend son écran, déjà proposée cette partie */
  private readonly rareRng: Rng;
  private rarePending: WeaponDef | null = null;
  /** Arme rare au sol (lue par le dessin) */
  readonly relic = new RareRelic();
  private rareOffered = false;
  /** Arme échangée contre une arme rare : ses dégâts restent dans le bilan */
  private readonly replacedWeapons: Weapon[] = [];
  /** Le Champion vient de tomber : écran de récompense à la fin de cette update */
  private championDown = false;
  /** L'autre monde et les attaques du Prince des démons (cran IV) */
  readonly abyss = new Abyss();
  readonly prince = new PrinceAbilitySystem();
  private princeDown = false;
  /** Prince des démons tué dans cette partie */
  private princeSlain = false;
  private readonly rng: Rng;
  private readonly spawner: SpawnSystem;
  private readonly collisions = new CollisionSystem(ENEMY_POOL_SIZE);
  private readonly movement = new MovementSystem(ENEMY_POOL_SIZE, this.collisions);
  /** Ennemis au contact du joueur à cette update (rempli par CollisionSystem, réutilisé). */
  private readonly touching = new Array<Enemy>(ENEMY_POOL_SIZE);
  private touchingCount = 0;
  /** Armes du joueur. Une seule au départ ; les autres se gagneront en montant de niveau (Phase 4b). */
  readonly weapons: Weapon[];
  readonly projectiles = new Pool(PROJECTILE_POOL_SIZE, () => new Projectile());
  private readonly weaponSystem: WeaponSystem;
  private readonly projectileSystem: ProjectileSystem;
  /** Zéro absolu : éclats des ennemis gelés tués */
  private readonly shatters: ShatterSystem;
  private readonly iceBowl: IceBowlSystem;
  /** Vampirisme et Moisson : kills des armes enchantées */
  private readonly killEnchants = new KillEnchantments();
  private readonly statusSystem: StatusSystem;
  readonly damageNumbers: DamageNumberSystem;
  /** Éclats purement visuels (morts, caisses, level up) */
  readonly particles: ParticleSystem;
  /** Le ressenti : sons, tremblement, particules, nombres de dégâts (écoute les événements) */
  private readonly feedback: Feedback;
  /** Tirages de l'or des ennemis : à part, pour qu'ajouter de l'or ne change pas les autres tirages */
  private readonly goldRng: Rng;
  /** Objets rares des caisses : aléatoire à part */
  private readonly lootRng: Rng;
  /** Sablier : les ennemis ordinaires restent figés jusqu'à cet instant (temps de partie) */
  private timeStopUntil = -Infinity;
  readonly gems = new GemSystem();
  /** Rangs de boutique de cette partie, et le bonus d'XP qu'ils donnent (Sagesse) */
  private readonly shopRanks: Readonly<Record<string, number>>;
  private readonly xpGainMult: number;
  /** Cran de malédiction de la partie (0 : aucune) */
  private readonly curse: number;
  /** Départ demandé une 1re fois depuis la pause (run de malédiction) */
  private leaveAsked: 'restart' | 'menu' | null = null;
  /** Fortune et malédiction : l'or gagné est multiplié une seule fois, au moment de l'afficher ou de l'inscrire */
  private readonly goldMult: number;
  private readonly bossAbilities = new BossAbilitySystem();
  private readonly fuses = new FuseSystem(ENEMY_POOL_SIZE);
  /** Sorts des Chamans et projectiles ennemis (lus par le rendu) */
  readonly enemyShots = new EnemyShotSystem();
  /** Flammes au sol laissées par les Kamikazes élites (lues par le rendu) */
  readonly groundFires = new GroundFireSystem();
  /** Attaques de la Bête de feu : traînée, bond, souffle de feu */
  readonly fireAbilities = new FireAbilitySystem();
  /** Pluie de lames et phase 2 du Champion (donjon du duel) */
  readonly duelAbilities = new DuelAbilitySystem();
  /** Pièces d'or et nourriture lâchées par le mobilier */
  readonly pickups = new PickupSystem();
  /** Or gagné pendant cette partie, sans le bonus de Fortune (voir `goldEarned`) */
  gold = 0;
  readonly effects: EffectsSystem;
  readonly progression = new XpSystem();
  /** Niveau de chaque passif possédé (absent = 0) */
  readonly passiveLevels = new Map<string, number>();
  /** id du perso joué (bilan de fin de partie) */
  private readonly characterId: string;
  private readonly skin: boolean;
  /** Level up gagnés mais pas encore choisis (plusieurs d'un coup avec une grosse gemme) */
  private pendingLevelUps = 0;
  /** Choix affichés à l'écran ; null = pas de level up en cours */
  private choices: UpgradeChoice[] | null = null;
  /** Relances de cartes restantes pour cette partie (une scène neuve à chaque partie) */
  rerollsLeft: number;
  /** Règles débloquées par des exploits (data/feats.ts) */
  private readonly rules: ReadonlySet<RuleId>;
  /** Bannir : cartes encore retirables, celles déjà retirées, et si on est en train d'en choisir une */
  banishesLeft: number;
  readonly banished = new Set<string>();
  private banishing = false;
  /** Augmente à chaque upgrade choisi : le HUD ne redessine l'inventaire que quand il change. */
  private buildVersion = 0;
  private paused = false;
  /** Écran Options ouvert par-dessus la pause */
  private optionsOpen = false;
  /** Tout le dessin du monde (la scène ne garde que le HUD) */
  private readonly renderer: WorldRenderer;
  /** Bilan de la partie une fois terminée (victoire ou défaite) ; null = partie en cours */
  /** secondes de survie (n'avance pas pendant la pause) */
  private elapsed = 0;
  private killCount = 0;
  /** Kills par type d'ennemi (id), pour le bestiaire */
  private readonly killsByType = new Map<string, number>();
  /** s passées sur l'écran de fin (temps réel : `elapsed` y est figé) */
  /** s depuis la mort du joueur, pendant l'animation (null : vivant ou partie finie) */
  /** s : moment où plus rien n'était améliorable ; null = build pas encore complet */
  private maxedAt: number | null = null;
  /** Mode sans fin lancé depuis l'écran de victoire */
  /** Menu de test ouvert (F2) */
  private devOpen = false;
  /** Ulti du perso : jauge, durée (systems/UltiState.ts) */
  readonly ulti: UltiState;
  private readonly autoUlti: boolean;
  /** Kills déjà comptés dans la jauge de l'ulti */
  private gaugeKills = 0;
  /** Coups reçus et blocages déjà rendus par le ressenti (son, tremblement) */
  private hitsFelt = 0;
  private blocksFelt = 0;
  private soulBlocksFelt = 0;
  /** Effets de l'ulti en cours appliqués au joueur (à retirer à sa fin) */
  private ultiApplied = false;
  /** Arme temporaire de l'ulti en cours (null : aucune), et fin de sa vie (durée + `linger`) */
  private ultiWeapon: Weapon | null = null;
  private ultiWeaponUntil = -1;
  /** 0 ou 1 arme : passée au WeaponSystem et au rendu sans créer de tableau */
  readonly ultiWeapons: Weapon[] = [];
  private ultiCasts = 0;
  /** Dégâts et kills des armes d'ulti déjà disparues (bilan de fin) */
  private ultiDamage = 0;
  private ultiKills = 0;
  /** Armes jamais proposées au level up (pas débloquées dans le profil) ; lu par availableUpgrades */
  readonly lockedWeapons: ReadonlySet<string>;
  /** Menu de test : le joueur ne prend plus de dégâts */
  private god = false;
  /** Le menu de test a servi : la partie ne compte pas au profil */
  /** La partie a déjà été ajoutée au profil */
  /** Déroulement de la partie : mort, victoire, prolongations, sans fin, inscription au profil */
  private readonly flow: RunFlow;
  /** Niveau joué (vagues, boss, sol, musiques) */
  private readonly stage: StageDef;

  /**
   * @param options.runDuration durée de la partie avant la victoire (s). Les tests la raccourcissent
   * pour ne pas simuler 10 minutes (sinon : celle du niveau).
   * @param options.stage niveau joué (le donjon par défaut)
   */
  constructor(
    private readonly deps: GameSceneDeps,
    seed: number,
    options: {
      runDuration?: number;
      stage?: StageDef;
      startWeapon?: WeaponDef;
      /** Apparence du perso choisi (purement visuel) */
      sprite?: SpriteDef;
      /** id du perso choisi, gardé dans le bilan (historique du profil) */
      characterId?: string;
      /** `sprite` est l'apparence spéciale du perso (notée dans l'historique) */
      skin?: boolean;
      /** Rangs achetés à la boutique (bonus de départ) */
      shopRanks?: Readonly<Record<string, number>>;
      /** Stats de base du perso choisi (PLAYER_BASE par défaut) */
      baseStats?: PlayerBaseStats;
      /** Ulti du perso choisi (aucun par défaut) */
      ulti?: UltiDef;
      /** Bot : lance l'ulti dès que sa jauge est pleine */
      autoUlti?: boolean;
      /** Armes que le profil n'a pas débloquées : jamais proposées au level up (aucune par défaut) */
      lockedWeapons?: ReadonlySet<string>;
      /** Règles débloquées dans le profil (aucune par défaut) */
      rules?: ReadonlySet<RuleId>;
      /** Cran de malédiction, 1 à 4 (0 par défaut : aucune) */
      curse?: number;
    } = {},
  ) {
    this.effects = new EffectsSystem(deps.effects ?? null, deps.sprites ?? null);
    if (options.sprite) this.player.sprite = options.sprite;
    this.characterId = options.characterId ?? '';
    this.skin = options.skin ?? false;
    this.lockedWeapons = options.lockedWeapons ?? new Set();
    // Run de malédiction : aucun bonus acheté à la Boutique
    this.shopRanks = options.curse ? {} : (options.shopRanks ?? {});
    this.ulti = new UltiState(
      options.ulti ?? null,
      undefined,
      1 + shopTotal(this.shopRanks, 'ultiPct'),
    );
    this.autoUlti = options.autoUlti ?? false;
    // Stats de base du perso, puis bonus de boutique par-dessus (sans emplacement de passif).
    if (options.baseStats) applyCharacterStats(this.player, options.baseStats);
    applyShopBonuses(this.player, this.shopRanks);
    this.xpGainMult = 1 + shopTotal(this.shopRanks, 'xpPct');
    this.curse = options.curse ?? 0;
    const curse = curseEffects(this.curse);
    this.player.damageTakenMult = curse.damageMult;
    for (const e of this.hordeEnemies.items) e.curse = curse;
    for (const e of this.arenaEnemies.items) e.curse = curse;
    this.goldMult = 1 + shopTotal(this.shopRanks, 'goldPct') + curse.goldPct;
    this.rules = options.rules ?? new Set();
    this.rerollsLeft =
      REROLLS_PER_RUN +
      shopTotal(this.shopRanks, 'rerolls') +
      (this.rules.has('bonusReroll') ? BONUS_REROLLS : 0);
    this.banishesLeft = this.rules.has('banish') ? BANISHES_PER_RUN : 0;
    this.player.hp = this.player.maxHp;
    // L'arme de départ dépend du perso choisi (Trait arcanique par défaut).
    this.weapons = [new Weapon(options.startWeapon ?? WEAPONS.arcaneBolt)];
    this.stage = options.stage ?? DEFAULT_STAGE;
    this.rng = new Rng(seed);
    this.spawner = new SpawnSystem(this.hordeEnemies, this.rng, this.stage);
    this.spawner.spawnMult = curse.spawnMult;
    this.flow = new RunFlow(
      deps,
      {
        stats: () => this.runStats(),
        startEndless: () => this.spawner.startEndless(this.stageTime),
      },
      options.runDuration ?? this.stage.duration,
    );
    // Systèmes → scène : les coups et les kills (règles), le reste va droit au ressenti.
    const hitEvents: HitEvents = {
      onHit: (e, damage, kind, source, reduction) => {
        this.feedback.enemyHit(e, damage, kind, source, reduction);
        // Garde : seuls les coups de l'arme enchantée sur un ennemi chargent le bouclier
        if (source.enchantment?.effect.kind === 'guard' && !e.type.prop) this.player.guard.hit();
      },
      onKill: (e) => this.killEnemy(e),
      onExecute: (e) => this.feedback.executed(e),
      onOverloadSpark: (x, y) => this.feedback.overloadSpark(x, y),
      onOverload: () => this.feedback.overload(),
      onFireworks: () => this.feedback.fireworks(),
      onSunReturn: () => this.feedback.sunReturn(),
      onStormCloud: () => this.feedback.stormCloud(),
      onArrowRain: () => this.feedback.arrowRain(),
      onOgive: (x, y, r) => this.feedback.ogive(x, y, r),
      onBallista: (x, y, r) => this.feedback.ballista(x, y, r),
      onRicochet: () => this.feedback.ricochet(),
      onTornado: () => this.feedback.tornado(),
      onTornadoMerge: (x, y, r) => this.feedback.tornadoMerge(x, y, r),
      onLightBurst: (x, y, r) => this.feedback.lightBurst(x, y, r),
      onComet: () => this.feedback.cometCrash(),
      onHydraHead: (x, y) => this.feedback.hydraHead(x, y),
      onOgivePull: () => this.feedback.ogivePull(),
      onRushHit: (x, y, r, fx) => this.feedback.rushHit(x, y, r, fx),
      onThorns: (x, y) => this.feedback.thorns(x, y),
      onStormBurst: () => this.feedback.stormBurst(),
      onOverloadBlast: (x, y, r) => this.feedback.overloadBlast(x, y, r),
      onRiftClose: (w) => this.feedback.riftClosed(w),
      onZenith: (x, y, r) => this.feedback.zenith(x, y, r),
      onSoul: (w) => this.feedback.soulFreed(w),
      onSoulBurst: (x, y, r) => this.feedback.soulBurst(x, y, r),
      onReaper: () => this.feedback.reaper(),
      onCelestial: () => this.feedback.celestial(),
      onExplosion: (x, y, r, color, look) => this.feedback.explosion(x, y, r, color, look),
      onAuraPulse: (x, y, r) => this.feedback.auraPulse(x, y, r),
      onThrust: (x, y, angle, arc, r, look) => this.feedback.thrust(x, y, angle, arc, r, look),
      onSlash: (x, y, angle, arc, r, color) => this.feedback.slash(x, y, angle, arc, r, color),
      onFire: (weapon) => this.feedback.fired(weapon),
      onEffect: (name, x, y, size, angle) => this.feedback.effect(name, x, y, size, angle),
    };
    this.weaponSystem = new WeaponSystem(
      ENEMY_POOL_SIZE,
      this.collisions,
      this.projectiles,
      hitEvents,
      new Rng(seed ^ WEAPON_SEED_SALT),
    );
    this.damageNumbers = new DamageNumberSystem(new Rng(seed ^ VISUAL_SEED_SALT));
    this.particles = new ParticleSystem(
      PARTICLES.poolSize,
      new Rng(seed ^ PARTICLE_SEED_SALT),
      PARTICLES.drag,
    );
    this.goldRng = new Rng(seed ^ GOLD_SEED_SALT);
    this.questRng = new Rng(seed ^ QUEST_SEED_SALT);
    this.lootRng = new Rng(seed ^ LOOT_SEED_SALT);
    this.rareRng = new Rng(seed ^ RARE_WEAPON_SEED_SALT);
    this.feedback = new Feedback(
      {
        camera: this.camera,
        particles: this.particles,
        effects: this.effects,
        damageNumbers: this.damageNumbers,
        settings: () => deps.settings,
        sfx: deps.sfx,
        now: () => this.elapsed,
      },
      seed,
    );
    this.renderer = new WorldRenderer(
      this,
      {
        sprites: deps.sprites ?? null,
        fx: deps.fx ?? null,
        effects: deps.effects ?? null,
        hpBars: deps.hpBars ?? null,
        resistIcons: deps.resistIcons ?? null,
        weaponIcons: deps.weaponIcons ?? null,
        showHitboxes: () => deps.debug.showHitboxes,
        floor: this.stage.floor,
      },
      seed,
    );
    this.projectileSystem = new ProjectileSystem(ENEMY_POOL_SIZE, this.collisions, hitEvents);
    this.shatters = new ShatterSystem(ENEMY_POOL_SIZE, this.collisions, hitEvents, (x, y, r) =>
      this.feedback.shatter(x, y, r),
    );
    this.iceBowl = new IceBowlSystem(
      ENEMY_POOL_SIZE,
      this.collisions,
      hitEvents,
      (x, y) => this.feedback.iceBowl(x, y),
      (e) => this.shatters.burst(e),
    );
    this.statusSystem = new StatusSystem(hitEvents);
    this.recomputeWeapons();
  }

  get kills(): number {
    return this.killCount;
  }

  /**
   * Ennemis en jeu : ceux de l'arène pendant le duel, la horde sinon. Tous les systèmes passent
   * par ici : pendant le duel, la horde n'est ni mise à jour, ni dessinée, ni visée (les armes
   * trouvent leurs cibles dans la grille, reconstruite avec cette réserve) : elle est gelée.
   */
  get enemies(): Pool<Enemy> {
    return this.isAway ? this.arenaEnemies : this.hordeEnemies;
  }

  /**
   * Temps de partie (timer, vagues, victoire, bilan) : l'horloge `elapsed` moins le temps passé
   * dans l'arène. `elapsed` continue pendant le duel : les armes et les ennemis en ont besoin.
   */
  get stageTime(): number {
    return this.elapsed - this.awayTime;
  }

  /** Dans l'arène du duel ou dans l'autre monde : dehors, tout est figé */
  get isAway(): boolean {
    return this.duel.inArena || this.abyss.inside;
  }

  private get awayTime(): number {
    return this.duel.time + this.abyss.time;
  }

  /**
   * Or de la partie, Fortune comprise, arrondi en dessous (HUD, bilan, profil). Calculé sur le
   * total : +5 % sur chaque pièce d'une unité serait perdu à l'arrondi.
   */
  get goldEarned(): number {
    return Math.floor(this.gold * this.goldMult + 1e-9);
  }

  /** Vrai pendant l'écran de choix d'upgrade (le jeu est figé). */
  get isChoosingUpgrade(): boolean {
    return this.choices !== null;
  }

  /** Les choix affichés (pour les tests et le debug). */
  get currentChoices(): readonly UpgradeChoice[] {
    return this.choices ?? [];
  }

  enter(): void {
    this.deps.hud.setVisible(true);
    this.deps.hud.setEndless(false);
    this.deps.hud.setCurse(this.curse);
    this.deps.hud.setTest(false);
    this.deps.devPanel?.setVisible(false);
    this.setPaused(false);
    this.deps.endOverlay.hide();
    this.deps.levelUpOverlay.hide();
    this.deps.music?.play(this.stage.music.run);
    // Afficher la seed permet de rejouer exactement la même partie pour reproduire un bug.
    this.deps.debug.setStat('seed', this.rng.seed);
  }

  exit(): void {
    this.flow.exit();
    this.setPaused(false);
    this.deps.optionsOverlay.hide();
    this.deps.endOverlay.hide();
    this.deps.levelUpOverlay.hide();
  }

  /** Onglet caché : on met en pause, pour ne pas reprendre en pleine horde au retour. */
  onHidden(): void {
    // Partie finie ou en plein choix d'upgrade : le jeu est déjà figé, pas besoin de pause.
    // Réglage désactivé : la partie reprend telle quelle au retour (la boucle s'arrête quand même).
    // Déjà en pause dans les options : ne pas réafficher le menu pause par-dessus.
    if (this.optionsOpen) return;
    if (!this.flow.isOver && !this.choices && this.deps.settings.pauseOnHidden)
      this.setPaused(true);
  }

  /**
   * Sortie du plein écran : souvent avec Échap, que le navigateur garde pour lui (le jeu ne le
   * reçoit pas). On met en pause pour ne pas reprendre la main en pleine horde.
   */
  onFullscreenExit(): boolean {
    if (this.flow.isOver || this.choices || this.paused || this.devOpen) return false;
    this.setPaused(true);
    return true;
  }

  /** Vrai quand la partie est terminée (mort ou victoire). */
  get isOver(): boolean {
    return this.flow.isOver;
  }

  /** Bilan de fin de partie, ou null si elle est en cours. */
  get result(): RunReport | null {
    return this.flow.result;
  }

  /** Temps de partie écoulé, en secondes (figé pendant la pause et les choix). */
  get runTime(): number {
    return this.elapsed;
  }

  /** s d'arrêt du temps restantes (Sablier), 0 hors arrêt : voile bleu du rendu. */
  get timeStopLeft(): number {
    return Math.max(0, this.timeStopUntil - this.elapsed);
  }

  /** Vrai pendant l'arrêt du temps du Sablier (écran bleuté, projectiles ennemis figés). */
  get isTimeStopped(): boolean {
    return this.elapsed < this.timeStopUntil;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  update(dt: number): void {
    const { input } = this.deps;

    if (this.flow.isOver) {
      this.freeze();
      this.flow.updateEndScreen(dt);
      return;
    }

    if (this.flow.isDying) {
      // Mort : tout est figé, seul le perso rétrécit, puis l'écran de fin.
      this.freeze();
      this.player.deathScale = this.flow.updateDying(dt);
      if (this.flow.isOver) this.setPaused(false);
      return;
    }

    if (this.duelRewards) {
      // Duel gagné : le jeu est figé, on attend le choix de l'arme récompensée.
      this.freeze();
      const count = this.duelRewards.length;
      const before = this.duelRewardTime;
      this.duelRewardTime += dt;
      for (let i = 0; i < count; i++) {
        const at = superCardRevealAt(i);
        if (before < at && this.duelRewardTime >= at) this.feedback.superCardRevealed();
      }
      // Lu dans tous les cas, pour qu'un clic fait pendant l'arrivée ne serve pas plus tard
      const index = this.readRewardInput(count);
      const pick = this.duelRewardPick;
      if (pick) {
        // Carte choisie montrée un instant (les autres tombent), puis retour dans le monde
        if (this.duelRewardTime - pick.at >= SUPER_CARD_ARRIVAL.outro) {
          this.chooseDuelReward(pick.index);
        }
      } else if (index !== null && this.duelRewardTime >= superCardsArrivalEnd(count)) {
        this.duelRewardPick = { index, at: this.duelRewardTime };
        this.feedback.uiClick();
        this.deps.levelUpOverlay.markChosen(index);
      }
      return;
    }

    if (this.choices) {
      // Écran de level up : le jeu est figé, on attend un choix (clic ou 1-2-3).
      this.freeze();
      const index = this.readChoiceInput();
      const banishClicked = this.readBanishInput();
      if (index !== null && this.banishing) this.banishChoice(index);
      else if (index !== null) this.chooseUpgrade(index);
      // « Refuser » : au clic seulement, la touche de relance ferait perdre l'arme par réflexe
      else if (this.isRareScreen) {
        if (this.deps.levelUpOverlay.takeReroll()) {
          this.feedback.uiClick();
          this.closeChoices();
        }
      } else if (this.readRerollInput()) this.rerollChoices();
      else if (banishClicked) this.toggleBanish();
      return;
    }

    // Menu de test (F2, dev seulement) : le jeu est figé pendant qu'on règle.
    if (this.deps.devPanel && (this.devOpen || input.wasPressed(CONTROLS.devPanel))) {
      this.freeze();
      this.updateDevPanel(this.deps.devPanel);
      return;
    }

    if (this.paused) {
      this.freeze();
      this.updatePauseMenu();
      return;
    }
    if (input.wasPressed(CONTROLS.pause)) {
      this.setPaused(true);
      return;
    }

    this.elapsed += dt;
    this.updateGuard();
    // dehors, le temps est figé
    if (this.duel.inArena) this.duel.time += dt;
    if (this.abyss.inside) this.abyss.time += dt;
    // Tremblement de l'écran (option) : purement visuel, il ne touche qu'au dessin.
    if (this.deps.settings.screenShake) this.camera.updateShake(dt, this.elapsed, SHAKE);
    else this.camera.resetShake();
    // Victoire (timer atteint, plus de boss) : tout se fige, écran de victoire. Jamais dans l'arène.
    const bossLeft = this.isBossAlive() || this.spawner.bossPending(this.stageTime);
    if (!this.isAway && !bossLeft) this.updateQuestGoal();
    if (!this.isAway && this.flow.reachedVictory(this.stageTime, bossLeft || this.questLeft)) {
      // Victoire pile au timer : on affiche 10:00, pas l'arrondi du dernier pas fixe.
      // Relique jamais ramassée (l'Œil tué, par exemple) : sa carte d'abord, rien n'est perdu
      if (this.relic.def) {
        this.openRareWeapon(this.relic.def);
        return;
      }
      if (this.stageTime - dt < this.flow.duration)
        this.elapsed = this.flow.duration + this.awayTime;
      this.setPaused(false);
      this.flow.end(true);
      return;
    }

    this.updateUlti(dt);

    const axisX = Number(input.isDown(CONTROLS.right)) - Number(input.isDown(CONTROLS.left));
    const axisY = Number(input.isDown(CONTROLS.down)) - Number(input.isDown(CONTROLS.up));
    this.player.update(dt, axisX, axisY);

    // Le portail d'abord : si le joueur vient d'entrer, la horde ne doit plus bouger (sinon le
    // spawner la replacerait autour de lui, dans l'arène)
    if (!this.isAway) this.updatePortal();
    if (this.duel.inArena) {
      keepInArena(this.player, this.player.radius);
    } else if (this.abyss.inside) {
      this.abyss.keepIn(this.player, this.player.radius);
    } else {
      this.quest.keepOut(this.player, this.player.radius);
      if (input.wasPressed(CONTROLS.debugSpawn)) {
        this.spawner.spawnBatch(SPAWN.debugBatch, this.stageTime, this.player.x, this.player.y);
      }
      this.spawner.update(dt, this.stageTime, this.player.x, this.player.y);
      if (this.quest.isDue(this.curse, this.stageTime)) this.openQuest();
      this.updateChallenges(dt);
      this.updateChests();
      this.updateRitual(dt);
    }
    this.freezeNewcomers();
    this.lockFrozenFacing();
    // Musique du boss tant qu'un boss est en vie (le lecteur ne fait rien si elle joue déjà), et
    // dans l'arène. Parcourir le pool à chaque update est bon marché : ~900 cases, aucune allocation.
    this.deps.music?.play(
      this.isAway || this.isBossAlive() ? this.stage.music.boss : this.stage.music.run,
    );
    const charges = this.bossAbilities.update(
      this.enemies,
      this.elapsed,
      this.player.x,
      this.player.y,
      this.spawner,
      this.player.radius,
    );
    if (charges > 0) this.feedback.bossCharge();
    if (this.bossAbilities.chargeWarnings > 0)
      this.feedback.chargeWarning(this.bossAbilities.chargeWarner);
    if (this.bossAbilities.summonWarnings > 0) this.feedback.summonWarning();
    if (this.bossAbilities.gazeWarnings > 0) this.feedback.gazeWarning();
    if (this.bossAbilities.gazeShots > 0) this.feedback.gazeFire();
    // Regard du boss à l'œil : dégâts au joueur (la mort est vue par applyContactDamage)
    const gaze = this.bossAbilities.gazeDamage;
    if (gaze > 0 && !this.god && !this.player.isDead) {
      this.player.takeHit(gaze, 'magical');
      this.playerStruck();
    }
    // Écrasement du boss à l'œil
    const abilities = this.bossAbilities;
    if (abilities.slamWarnings > 0) this.feedback.slamWarning();
    if (abilities.slamImpacts > 0)
      this.feedback.slamImpact(abilities.slamX, abilities.slamY, abilities.slamRadius);
    if (abilities.slamDamage > 0 && !this.god && !this.player.isDead) {
      this.player.takeHit(abilities.slamDamage, 'physical');
      this.playerStruck();
    }
    this.updateFireAbilities();
    this.updateDuelAbilities();
    if (this.abyss.inside) this.updatePrince(dt);
    this.enemyShots.updateCasters(this.enemies, this.elapsed, this.player);
    if (this.enemyShots.castWarnings > 0) this.feedback.castWarning(this.enemyShots.castWarner);
    this.collisions.rebuild(this.enemies);
    this.movement.update(this.enemies, this.player.x, this.player.y, dt, this.elapsed);
    if (this.duel.inArena) {
      for (const e of this.arenaEnemies.items) if (e.active) keepInArena(e, e.type.radius);
      // Les lames du Champion s'arrêtent au mur
      for (const shot of this.enemyShots.shots.items) {
        if (shot.active && !insideArena(shot.x, shot.y)) this.enemyShots.shots.release(shot);
      }
    } else if (this.abyss.inside) {
      for (const e of this.arenaEnemies.items) if (e.active) this.abyss.keepIn(e, e.type.radius);
      for (const shot of this.enemyShots.shots.items) {
        if (shot.active && !this.abyss.contains(shot.x, shot.y))
          this.enemyShots.shots.release(shot);
      }
    }
    this.touchingCount = this.collisions.pushOutOfPlayer(this.enemies, this.player, this.touching);
    this.iceBowl.update(
      this.enemies,
      this.touching,
      this.touchingCount,
      this.player,
      dt,
      this.elapsed,
    );
    this.updateFuses();
    this.applyShotDamage(dt);
    this.applyContactDamage();
    if (this.flow.isDying) return;

    // Élan (enchantement) : les coups de cette update comptent comme « en mouvement »
    const moving = this.player.vx !== 0 || this.player.vy !== 0;
    for (const weapon of this.weapons) {
      weapon.ownerMoving = moving;
      weapon.now = this.elapsed;
    }
    const ultiWeapon = this.ultiWeapon;
    if (ultiWeapon) {
      ultiWeapon.ownerMoving = moving;
      ultiWeapon.now = this.elapsed;
    }
    this.weaponSystem.update(
      dt,
      this.weapons,
      this.player.x,
      this.player.y,
      this.elapsed,
      this.player.facingX,
      this.player.facingY,
    );
    if (ultiWeapon) {
      this.weaponSystem.update(
        dt,
        this.ultiWeapons,
        this.player.x,
        this.player.y,
        this.elapsed,
        this.player.facingX,
        this.player.facingY,
      );
    }
    this.projectileSystem.update(dt, this.projectiles);
    this.statusSystem.update(this.enemies, this.elapsed);
    this.shatters.update(this.elapsed);
    this.updateHpTrails(dt);
    // Sagesse (boutique) : plus d'XP par gemme.
    const gemXp = this.gems.update(dt, this.player);
    if (gemXp > 0) this.feedback.gemsPicked();
    const levelsGained = this.progression.addXp(gemXp * this.xpGainMult);
    if (levelsGained > 0) this.feedback.levelUp(this.player.x, this.player.y);
    this.pendingLevelUps += levelsGained;
    this.pickups.update(dt, this.player);
    this.gold += this.pickups.gold;
    if (this.pickups.gold > 0) this.feedback.goldPicked();
    if (this.pickups.heal > 0) {
      this.player.heal(this.pickups.heal);
      this.feedback.healed();
    }
    for (const kind of RARE_KINDS) {
      for (let n = this.pickups.rares[kind]; n > 0; n--) this.useRare(kind);
    }
    this.damageNumbers.update(dt);
    this.effects.update(dt);
    this.feedback.update(dt, this.weapons, this.player.x, this.player.y);
    this.particles.update(dt);
    if (this.princeDown) {
      this.princeDown = false;
      this.princeDefeated();
    }
    if (this.abyss.isLeaving) {
      this.leaveAbyss();
      if (this.offerAwakening()) return; // les level up en attente suivront
    }
    if (this.championDown) {
      this.championDown = false;
      this.duelWon(); // les level up éventuels suivront, une fois la récompense choisie
      return;
    }
    // Arme rare avant les level up en attente ; pas dans une arène (on en sort d'abord)
    if (this.rarePending && !this.isAway) {
      const { x, y, facingX, facingY } = this.player;
      const { ahead } = RARE_RELIC;
      this.dropRelic(this.rarePending, x + facingX * ahead, y + facingY * ahead);
    }
    const found = this.isAway ? null : this.relic.touchedBy(this.player, this.elapsed);
    if (found) this.openRareWeapon(found);
    else if (this.pendingLevelUps > 0) this.openLevelUp();
  }

  /** Boss tué : une chance d'arme rare, une seule par partie. Tirage à part de ceux du jeu. */
  private rollRareWeapon(x: number, y: number): void {
    if (this.rareOffered || this.rareRng.next() >= RARE_WEAPON.bossChance) return;
    const def = RARE_WEAPONS[this.rareRng.int(0, RARE_WEAPONS.length - 1)];
    if (!def) return;
    this.rareOffered = true;
    // Dans une arène, on n'a plus rien à y faire : elle attend dehors, devant le joueur
    if (this.isAway) this.rarePending = def;
    else this.dropRelic(def, x, y);
  }

  /** Pose la relique en (x, y), écartée d'un bâtiment fermé. */
  private dropRelic(def: WeaponDef, x: number, y: number): void {
    this.rarePending = null;
    const point = { x, y }; // une fois par partie
    this.quest.keepReachable(point);
    this.relic.place(def, point.x, point.y, this.elapsed);
    this.feedback.relicDropped(point.x, point.y, def.damageType === 'light');
  }

  /** Écran de l'arme rare : sa carte, ou « Refuser ». */
  private openRareWeapon(def: WeaponDef): void {
    this.relic.clear();
    this.feedback.rareWeaponFound();
    this.choices = rareWeaponChoices(def);
    this.showChoices(0, 'ARME RARE', 'Lâchée par le boss');
    this.deps.levelUpOverlay.setRefuse();
  }

  /** Écran d'arme rare ouvert (carte de l'arme, ou choix de celle qu'elle remplace) */
  private get isRareScreen(): boolean {
    const kind = this.choices?.[0]?.kind;
    return kind === 'rareWeapon' || kind === 'replaceWeapon';
  }

  /** Carte prise. Build plein : 2e écran, l'arme à remplacer. */
  private takeRareWeapon(choice: UpgradeChoice): void {
    if (choice.kind === 'rareWeapon' && this.weapons.length >= MAX_WEAPONS) {
      this.choices = replaceWeaponChoices(this.weapons, choice.def);
      this.showChoices(0, 'ÉCHANGER', `${choice.def.name} : à la place de quelle arme ?`);
      this.deps.levelUpOverlay.setRefuse();
      return;
    }
    if (choice.kind === 'replaceWeapon') this.replacedWeapons.push(choice.weapon);
    applyUpgrade(choice, this);
    this.afterBuildChange();
    this.closeChoices();
  }

  private closeChoices(): void {
    this.choices = null;
    this.deps.levelUpOverlay.hide();
  }

  /** Une arme ou un passif a changé : stats, HUD, et XP du prochain niveau (build complet ou non). */
  private afterBuildChange(): void {
    this.recomputeWeapons();
    this.buildVersion++;
    // Plus rien à améliorer (mutations comprises) : les prochains niveaux demandent plus d'XP.
    const maxedOut = availableUpgrades(this).length === 0;
    this.progression.xpMult = maxedOut ? MAXED_XP_MULT : 1;
    // Noté une seule fois, pour l'équilibrage : à quel moment le build a été complet.
    if (maxedOut && this.maxedAt === null) this.maxedAt = this.stageTime;
  }

  /** Lu par `availableUpgrades` : les cartes Éveil sont dans le tirage (dès la mort du Prince) */
  get awakeningUnlocked(): boolean {
    return this.rules.has('awakening') || this.princeSlain;
  }

  /** 3 cartes, ou 4 avec la règle débloquée (et pas coupée dans les Options) */
  private get choiceCount(): number {
    return this.rules.has('fourthCard') && this.deps.settings.fourthCard
      ? FOURTH_CARD_CHOICE_COUNT
      : UPGRADE_CHOICE_COUNT;
  }

  /** Niveau atteint par le level up affiché (s'il en reste plusieurs, on les montre dans l'ordre) */
  private get choiceLevel(): number {
    return this.progression.level - this.pendingLevelUps + 1;
  }

  /** Début de partie : passifs moins souvent (un passif niv 1 pèse peu face à une arme) */
  private get passiveWeight(): number {
    return this.choiceLevel < EARLY_PASSIVES.untilLevel ? EARLY_PASSIVES.weight : 1;
  }

  /** Tire les choix (avec l'aléatoire du jeu : même seed → mêmes choix) et les affiche. */
  private openLevelUp(exclude: readonly UpgradeChoice[] = []): void {
    this.choices = rollUpgradeChoices(
      availableUpgrades(this, this.stageTime),
      this.rng,
      this.choiceCount,
      this.weapons.length < NEW_WEAPON_GUARANTEE_BELOW,
      exclude,
      this.passiveWeight,
      // Build d'un seul type de dégâts : une nouvelle arme de l'autre type est proposée.
      missingDamageType(this.weapons),
    );
    this.showLevelUp();
  }

  /** Affiche les cartes du level up avec ses boutons (relance, bannir). */
  private showLevelUp(): void {
    this.banishing = false;
    this.showChoices(this.choiceLevel);
    this.deps.levelUpOverlay.setRerolls(this.rerollsLeft, this.canReroll);
    this.updateBanishButton();
  }

  private updateBanishButton(): void {
    if (!this.rules.has('banish')) return;
    this.deps.levelUpOverlay.setBanishes(this.banishesLeft, this.canBanish, this.banishing);
  }

  /** Bannir possible : il en reste, et ce sont de vraies cartes (ni soin, ni or, ni enchanter). */
  get canBanish(): boolean {
    const kind = this.choices?.[0]?.kind;
    if (!kind || kind === 'heal' || kind === 'gold' || kind === 'enchantWeapon') return false;
    if (this.isRareScreen || this.isAwakeningGift) return false;
    return this.banishesLeft > 0;
  }

  private readBanishInput(): boolean {
    const clicked = this.deps.levelUpOverlay.takeBanish();
    return this.deps.input.wasPressed(CONTROLS.banish) || clicked;
  }

  /** Le prochain choix bannit la carte au lieu de la prendre ; une 2e fois : annule. */
  private toggleBanish(): void {
    if (!this.canBanish) return;
    this.banishing = !this.banishing;
    this.feedback.uiClick();
    this.updateBanishButton();
  }

  /**
   * Retire la carte du tirage jusqu'à la fin de la partie ; une autre prend sa place, celles d'à
   * côté ne changent pas. Le level up reste à choisir.
   */
  private banishChoice(index: number): void {
    const choice = this.choices?.[index];
    if (!choice || !this.choices || !this.canBanish) return;
    this.banishesLeft--;
    this.banished.add(choiceKey(choice));
    this.feedback.uiClick();
    const others = this.choices.filter((c) => c !== choice);
    const replacement = rollReplacement(
      availableUpgrades(this, this.stageTime),
      others,
      this.rng,
      this.weapons.length < NEW_WEAPON_GUARANTEE_BELOW,
      this.passiveWeight,
      missingDamageType(this.weapons),
    );
    if (replacement) this.choices[index] = replacement;
    else this.choices = others;
    // C'était la dernière carte possible : soin ou or
    if (this.choices.length === 0) this.openLevelUp();
    else this.showLevelUp();
  }

  /**
   * Affiche `this.choices`. `title` / `subtitle` : 2e écran d'un enchantement (choix de l'arme).
   * Créer ces petits objets est sans risque : seulement au level up.
   */
  private showChoices(level: number, title?: string, subtitle?: string): void {
    const choices = this.choices ?? [];
    this.deps.levelUpOverlay.show(
      level,
      choices.map((c) => {
        // Niveaux 7 et 8 d'une arme mutée : la carte de sa mutation (cadre, nom, couleur), pas
        // celle de l'arme d'avant (retour du 2026-12-02)
        const mutation =
          c.kind === 'mutation' ? c.mutation : c.kind === 'weaponLevel' ? c.weapon.mutation : null;
        return {
          ...c,
          ...describeChoice(c, this),
          kind: c.kind === 'weaponLevel' && mutation ? 'mutationLevel' : c.kind,
          iconId: choiceIconId(c),
          weaponName:
            c.kind === 'awakening'
              ? c.weapon.def.name
              : mutation && (c.kind === 'mutation' || c.kind === 'weaponLevel')
                ? c.weapon.def.name
                : undefined,
          accent: mutation?.color,
          rareType: c.kind === 'rareWeapon' ? c.def.damageType : undefined,
        };
      }),
      title,
      subtitle,
    );
  }

  /** Relance possible : il en reste, et il y a de vraies cartes (pas seulement le soin). */
  get canReroll(): boolean {
    // 2e écran d'un enchantement : on choisit l'arme, pas de relance
    if (this.choices?.[0]?.kind === 'enchantWeapon' || this.isRareScreen) return false;
    if (this.isAwakeningGift) return false;
    return this.rerollsLeft > 0 && availableUpgrades(this, this.stageTime).length > 0;
  }

  private readRerollInput(): boolean {
    const clicked = this.deps.levelUpOverlay.takeReroll();
    return this.deps.input.wasPressed(CONTROLS.reroll) || clicked;
  }

  /** Retire de nouvelles cartes à la place de celles affichées (même niveau, même aléatoire). */
  rerollChoices(): void {
    if (!this.choices || !this.canReroll) return;
    this.rerollsLeft--;
    this.feedback.uiClick();
    this.openLevelUp(this.choices);
  }

  /** Index choisi (0, 1, 2) au clavier ou à la souris, ou null s'il n'y a rien de valide. */
  private readChoiceInput(): number | null {
    const { input, levelUpOverlay } = this.deps;
    let index = levelUpOverlay.takeClick();
    if (input.wasPressed(CONTROLS.choice1)) index = 0;
    else if (input.wasPressed(CONTROLS.choice2)) index = 1;
    else if (input.wasPressed(CONTROLS.choice3)) index = 2;
    // Choix de l'arme d'un enchantement : jusqu'à 5 armes
    else if (input.wasPressed(CONTROLS.choice4)) index = 3;
    else if (input.wasPressed(CONTROLS.choice5)) index = 4;
    // Moins de 3 choix possible (fin de partie) : la touche 3 ne doit rien faire.
    if (index === null || !this.choices || index >= this.choices.length) return null;
    return index;
  }

  chooseUpgrade(index: number): void {
    const choice = this.choices?.[index];
    if (!choice) return;
    // Ici plutôt que sur le clic : le choix au clavier (1-2-3) sonne aussi.
    this.feedback.uiClick();
    if (choice.kind === 'enchant') {
      // Enchantement : 2e écran, une carte par arme sans enchantement (même level up)
      this.choices = enchantWeaponChoices(this.weapons, choice.enchant);
      this.showChoices(0, 'ENCHANTEMENT', `Choisis l’arme : ${choice.enchant.name}`);
      this.deps.levelUpOverlay.hideReroll();
      return;
    }
    if (choice.kind === 'rareWeapon' || choice.kind === 'replaceWeapon') {
      this.takeRareWeapon(choice);
      return;
    }
    applyUpgrade(choice, this);
    this.afterBuildChange();
    this.pendingLevelUps--;
    if (this.pendingLevelUps > 0) {
      this.openLevelUp();
    } else {
      this.closeChoices();
    }
  }

  /**
   * Ulti : la jauge se remplit (temps et kills), Espace / le bouton / le bot le lance, ses effets
   * sont retirés à sa fin. Temps de partie `elapsed` (le duel compte : l'ulti y est permis).
   */
  private updateUlti(dt: number): void {
    const now = this.elapsed;
    if (this.ultiApplied && !this.ulti.isActive(now)) this.endUlti();
    if (this.ultiWeapon && now >= this.ultiWeaponUntil) this.dropUltiWeapon();
    // Catalyse : le plafond des kills monte, et ceux de l'arme enchantée comptent double
    let maxKillSeconds: number | undefined;
    for (const w of this.weapons) {
      const effect = w.enchantment?.effect;
      if (effect?.kind === 'catalyst') maxKillSeconds = effect.maxKillSeconds;
    }
    this.ulti.charge(dt, this.gaugeKills, now, this.player.ultiPct, maxKillSeconds);
    this.gaugeKills = 0;
    const clicked = this.deps.ultiButton?.takeClick() ?? false;
    const asked = clicked || this.deps.input.wasPressed(CONTROLS.ulti) || this.autoUlti;
    if (asked && this.ulti.cast(now)) this.startUlti();
  }

  /** Garde : le bouclier suit l'arme enchantée et le temps de partie (avant tout coup reçu). */
  private updateGuard(): void {
    const { guard, soulGuard } = this.player;
    guard.now = soulGuard.now = this.elapsed;
    guard.effect = soulGuard.effect = null;
    for (const w of this.weapons) {
      const effect = w.enchantment?.effect;
      if (effect?.kind === 'guard') guard.effect = effect;
      // Armée des morts éveillée : prêt tant qu'il reste une âme
      const souls = w.awakening?.soulGuard;
      if (!souls) continue;
      soulGuard.effect = souls;
      if (soulCount(w) > 0) soulGuard.hit();
      else soulGuard.drain();
    }
  }

  /**
   * Après des dégâts au joueur : le ressenti du coup s'il a porté (ni bloqué, ni pendant une
   * invincibilité), ou celui du bouclier de Garde qui vient de le bloquer.
   */
  private playerStruck(): void {
    const { player } = this;
    if (player.hitsTaken > this.hitsFelt) this.feedback.playerHit();
    if (player.guard.blocked > this.blocksFelt) this.feedback.guardBlocked(player.x, player.y);
    if (player.soulGuard.blocked > this.soulBlocksFelt) {
      const army = this.weapons.find((w) => w.awakening?.soulGuard);
      const o = army ? sacrificeSoul(army, player.x, player.y) : -1;
      this.feedback.soulSacrificed(army?.souls?.[o] ?? player.x, army?.souls?.[o + 1] ?? player.y);
    }
    this.soulBlocksFelt = player.soulGuard.blocked;
    this.hitsFelt = player.hitsTaken;
    this.blocksFelt = player.guard.blocked;
  }

  private startUlti(): void {
    const def = this.ulti.def;
    const effect = def?.effect;
    if (!def || !effect) return;
    const now = this.elapsed;
    switch (effect.kind) {
      case 'rage':
        for (const type of RESIST_TYPES) {
          this.player.ultiTypeDamage[type] = effect.typeDamage[type] ?? 0;
        }
        this.player.ultiSpeedMult = 1 + effect.speed;
        this.recomputeWeapons();
        break;
      case 'weapon': {
        this.dropUltiWeapon();
        // Une arme neuve à chaque lancement (créée au lancement seulement, pas à chaque update)
        const weapon = new Weapon(effect.weapon);
        weapon.mutation = effect.mutation ?? null;
        weapon.superMutation = effect.superMutation ?? null;
        weapon.ultiDamageMult = this.spawner.hpMultAt(this.stageTime);
        weapon.bossDamageMult = ULTI_RULES.bossDamageMult;
        // N° d'onde à part : un ennemi déjà touché par l'onde n° N de la Fournaise ne doit pas
        // être pris pour déjà touché par celle de l'ulti
        weapon.pulseIndex = ULTI_PULSE_INDEX_BASE * ++this.ultiCasts;
        weapon.recompute(this.player);
        this.ultiWeapon = weapon;
        this.ultiWeapons.push(weapon);
        this.ultiWeaponUntil = now + effect.duration + effect.linger;
        this.player.invulnerable = effect.invulnerable === true;
        this.player.ultiSpeedMult = 1 + (effect.speed ?? 0);
        if (effect.stun) this.stunScreen(effect.stun);
        break;
      }
    }
    this.ultiApplied = true;
    this.feedback.ultiCast(this.player.x, this.player.y, def.castSound, def.castColor);
  }

  /** Fin de la durée de l'ulti : bonus retirés ; son arme n'attaque plus mais finit ce qu'elle a posé. */
  private endUlti(): void {
    for (const type of RESIST_TYPES) this.player.ultiTypeDamage[type] = 0;
    this.player.ultiSpeedMult = 1;
    this.player.invulnerable = false;
    const w = this.ultiWeapon;
    if (w) {
      w.cooldownTimer = Infinity;
      w.rainTimer = Infinity;
      w.cloudTimer = Infinity;
      w.nextPulseAt = Infinity;
    }
    this.recomputeWeapons();
    this.ultiApplied = false;
  }

  /** L'arme de l'ulti a fini sa vie : ses dégâts et kills vont au bilan, elle disparaît. */
  private dropUltiWeapon(): void {
    const w = this.ultiWeapon;
    if (!w) return;
    this.ultiDamage += w.totalDamage;
    this.ultiKills += w.kills;
    this.ultiWeapon = null;
    this.ultiWeapons.length = 0;
  }

  /** Jugement : les ennemis ordinaires à l'écran sont figés (ni élites, ni boss, ni mobilier). */
  private stunScreen(duration: number): void {
    const { x, y } = this.player;
    for (const e of this.enemies.items) {
      if (!e.active || !canFreeze(e)) continue;
      if (Math.abs(e.x - x) > ULTI_STUN_HALF_WIDTH || Math.abs(e.y - y) > ULTI_STUN_HALF_HEIGHT)
        continue;
      e.freeze(this.elapsed, duration);
    }
  }

  /** Après un changement de niveau d'arme ou de passif : recalcule les stats de chaque arme. */
  private recomputeWeapons(): void {
    for (const weapon of this.weapons) weapon.recompute(this.player);
    this.ultiWeapon?.recompute(this.player);
  }

  /** Vrai si un boss est encore actif (victoire, musique du boss). Parcours du pool. */
  private isBossAlive(): boolean {
    for (const e of this.enemies.items) if (e.active && e.type.boss) return true;
    return false;
  }

  /** Vrai pendant les prolongations : temps écoulé mais boss encore en vie. */
  get isOvertime(): boolean {
    return this.flow.isOvertime(this.stageTime);
  }

  /** Un ennemi tombe à 0 PV : il lâche sa gemme d'XP et retourne au pool. */
  private killEnemy(e: Enemy): void {
    // Où tombe ce qu'il lâche : jamais sous la crypte fermée ni dans ses murs
    const drop = this.dropPoint;
    drop.x = e.x;
    drop.y = e.y;
    this.quest.keepReachable(drop);
    // Zéro absolu : gelé par l'aura, il éclate (joué en fin d'update)
    this.shatters.enemyDied(e, this.elapsed);
    // Forêt vivante : tué dans une ronce, une ronce repousse à sa place
    if (e.forestBy && this.elapsed < e.forestUntil) {
      if (growBramble(e.forestBy, e.x, e.y, this.elapsed)) this.feedback.brambleGrow();
    }
    // Mobilier cassé : de l'or ou de la nourriture, pas d'XP ni de kill.
    if (e.type.prop) {
      this.feedback.crateBroken(e.x, e.y, e.type.radius);
      this.dropLoot(drop.x, drop.y);
      this.enemies.release(e);
      return;
    }
    // Champion tué : la récompense attend la fin de l'update (on est au milieu des armes)
    if (this.duel.inArena && e.type === ENEMY_TYPES.champion) this.championDown = true;
    if (this.abyss.inside && e.type === ENEMY_TYPES.demonPrince) this.princeDown = true;
    if (e.type.boss) {
      this.gold += FURNITURE.bossGold;
      this.rollRareWeapon(drop.x, drop.y);
    }
    if (e.type.elite) this.gold += BOSS_ABILITIES.eliteGold;
    // Objets lâchés en plus de la gemme : écartés de part et d'autre (sinon ils se superposent).
    const spreadAngle = this.goldRng.range(0, Math.PI * 2);
    const sx = Math.cos(spreadAngle) * PICKUPS.dropSpread;
    const sy = Math.sin(spreadAngle) * PICKUPS.dropSpread;
    // Nourriture des élites : pas pour ceux invoqués par un boss (un toutes les 10 s) ni en sans
    // fin, sinon le sol se couvre de soins en fin de partie.
    if (e.type.elite && FURNITURE.eliteFood && !e.summoned && !this.flow.isEndless)
      this.pickups.drop('food', FURNITURE.foodHeal, drop.x - sx, drop.y - sy);
    this.feedback.enemyKilled(e);
    // Faux des âmes : les morts des autres armes lui donnent aussi des âmes
    for (const w of this.weapons) {
      const { x, y } = this.player;
      if (soulFromDeath(w, e.killedBy, e.x, e.y, x, y, this.elapsed)) this.feedback.soulFreed(w);
    }
    // Gemme verte (basique) : tirée avec l'aléatoire de la partie, donc reproductible avec la seed.
    const bonusGem = 'bonusGem' in e.type ? e.type.bonusGem : undefined;
    const bonus = bonusGem !== undefined && this.rng.next() < bonusGem.chance;
    // Moisson : plus d'XP sur les kills de l'arme enchantée
    const xp =
      e.type.xp *
      e.xpMult *
      (bonus && bonusGem ? bonusGem.xpMult : 1) *
      this.killEnchants.xpMult(e.killedBy);
    // Vampirisme : quelques PV par kill de l'arme enchantée, plafonnés par seconde
    const stolen =
      this.killEnchants.lifesteal(e.killedBy, this.elapsed) + this.ulti.healForKill(this.elapsed);
    if (stolen > 0) this.player.heal(stolen);
    // Pas de gemme vide (le Champion ne rapporte pas d'XP : sa récompense est la super mutation)
    if (xp > 0) {
      this.gems.drop(drop.x, drop.y, xp, this.player.x, this.player.y, bonus, e.type.boss === true);
    }
    // Une pièce de temps en temps (même aimant que les gemmes). Aléatoire séparé.
    const goldChance = e.type.goldChance ?? 0;
    if (goldChance > 0 && this.goldRng.next() < goldChance) {
      this.pickups.drop('gold', 1, drop.x + sx, drop.y + sy);
    }
    this.splitEnemy(e);
    if (e === this.mimic) {
      this.mimic = null;
      const event = this.quest.mimicKilled(this.elapsed);
      if (event) this.questEvent(event);
    }
    this.killsByType.set(e.type.id, (this.killsByType.get(e.type.id) ?? 0) + 1);
    this.enemies.release(e);
    this.killCount++;
    this.gaugeKills += this.killEnchants.ultiKills(e.killedBy);
  }

  /**
   * Diviseur : ses petits apparaissent à sa place, écartés et lancés vers l'extérieur, avec les
   * multiplicateurs de sa vague. Réserve pleine : ceux qui ne rentrent pas n'apparaissent pas.
   */
  private splitEnemy(e: Enemy): void {
    const split = e.type.splits;
    if (!split) return;
    const into = ENEMY_BY_ID.get(split.into);
    if (!into) return;
    const start = this.rng.range(0, Math.PI * 2);
    for (let k = 0; k < split.count; k++) {
      const child = this.enemies.acquire();
      if (!child) return;
      const a = start + (k / split.count) * Math.PI * 2;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      child.spawn(
        into,
        e.x + dx * into.radius,
        e.y + dy * into.radius,
        e.xpMult, // = multiplicateur de PV de sa vague
        e.waveSpeedMult,
        e.damageMult,
        e.knockbackResist,
        e.slowResist,
      );
      child.resistTier = e.resistTier;
      child.vx = dx * split.burst;
      child.vy = dy * split.burst;
    }
  }

  /** Butin d'un meuble : or (un peu plus en fin de partie) ou nourriture. Tiré avec l'aléatoire du jeu. */
  private dropLoot(x: number, y: number): void {
    // Objet rare : tiré à part (la partie garde les mêmes tirages), à la place du butin normal
    if (this.stageTime >= RARE_DROPS.from && this.lootRng.next() < RARE_DROPS.chance) {
      this.pickups.drop(this.rollRare(), 0, x, y);
      return;
    }
    if (this.rng.next() < FURNITURE.goldChance) {
      const bonus = Math.floor(this.stageTime / FURNITURE.goldBonusEvery);
      this.pickups.drop('gold', this.rng.int(FURNITURE.goldMin, FURNITURE.goldMax) + bonus, x, y);
    } else {
      this.pickups.drop('food', FURNITURE.foodHeal, x, y);
    }
  }

  /** Champion : pluie de lames et phase 2. Dégâts au joueur et ressenti. */
  private updateDuelAbilities(): void {
    const duel = this.duelAbilities;
    duel.update(this.enemies, this.elapsed, this.player);
    if (duel.rainWarnings > 0) this.feedback.bladeRainWarning();
    if (duel.phase2Starts > 0) this.feedback.championPhase2();
    for (let i = 0; i < duel.landedCount; i++) {
      const s = duel.landed[i];
      if (s) this.feedback.bladeLanded(s.x, s.y, s.radius);
    }
    if (duel.damage > 0 && !this.god && !this.player.isDead) {
      this.player.takeHit(duel.damage, 'physical');
      this.playerStruck();
    }
  }

  /** Bête de feu : traînée, bond, souffle. Dégâts au joueur et ressenti. */
  private updateFireAbilities(): void {
    const fire = this.fireAbilities;
    fire.update(this.enemies, this.elapsed, this.player, this.groundFires);
    if (fire.leapWarnings > 0) this.feedback.leapWarning();
    if (fire.breathWarnings > 0) this.feedback.breathWarning();
    if (fire.breathStarts > 0) this.feedback.breathStart();
    if (fire.rageStarts > 0) this.feedback.beastRage();
    for (let i = 0; i < fire.landingCount; i++) {
      const e = fire.landings[i];
      const leap = e?.type.leap;
      if (e && leap) this.feedback.leapLanded(e.x, e.y, leap.radius);
    }
    if (fire.damage > 0 && !this.god && !this.player.isDead) {
      // Impact du bond : physique ; souffle : magique
      if (fire.leapDamage > 0) this.player.takeHit(fire.leapDamage, 'physical');
      const breath = fire.damage - fire.leapDamage;
      if (breath > 0) this.player.takeHit(breath, 'magical');
      this.playerStruck();
    }
  }

  /**
   * Projectiles ennemis et flammes au sol : ils avancent ou s'éteignent, et ceux qui touchent le
   * joueur le blessent.
   */
  /** Tirage pondéré d'un objet rare (RARE_DROPS.weights). */
  private rollRare(): RareKind {
    const w = RARE_DROPS.weights;
    let total = 0;
    for (const k of RARE_KINDS) total += w[k];
    let roll = this.lootRng.range(0, total);
    for (const k of RARE_KINDS) {
      roll -= w[k];
      if (roll < 0) return k;
    }
    return 'purse';
  }

  /** Objet rare ramassé (aussi par le menu F2). */
  useRare(kind: RareKind): void {
    switch (kind) {
      case 'purse':
        this.gold += RARE_DROPS.purseGold;
        this.feedback.rarePurse();
        return;
      case 'magnet':
        this.gems.attractAll();
        this.feedback.rareMagnet();
        return;
      case 'bomb':
        this.screenBomb();
        return;
      case 'hourglass':
        this.timeStop();
        return;
    }
  }

  /**
   * Bombe : les ennemis ordinaires à l'écran meurent (XP et kills comptés, hors damage meter),
   * les élites perdent une part de leurs PV max, les boss rien.
   */
  private screenBomb(): void {
    const halfW = LOGICAL_WIDTH / 2;
    const halfH = LOGICAL_HEIGHT / 2;
    const { x, y } = this.player;
    for (const e of this.enemies.items) {
      if (!e.active || e.type.prop || e.type.boss) continue;
      if (Math.abs(e.x - x) > halfW + e.type.radius || Math.abs(e.y - y) > halfH + e.type.radius)
        continue;
      if (e.type.elite) {
        e.hp -= e.maxHp * RARE_DROPS.bombEliteDamage;
        e.flashUntil = this.elapsed + BOMB_FLASH;
        if (e.hp <= 0) this.killEnemy(e);
        continue;
      }
      this.killEnemy(e);
    }
    this.feedback.rareBomb(x, y);
  }

  /**
   * Sablier : les ennemis présents se figent (boss et élites moins longtemps) ; ceux qui
   * apparaissent pendant l'arrêt du temps aussi (`freezeNewcomers`).
   */
  private timeStop(): void {
    this.timeStopUntil = this.elapsed + RARE_DROPS.timeStop;
    for (const e of this.enemies.items) {
      if (!e.active || e.type.prop) continue;
      const big = e.type.boss === true || e.type.elite === true;
      e.freeze(this.elapsed, big ? RARE_DROPS.timeStopBig : RARE_DROPS.timeStop);
    }
    this.feedback.rareTimeStop();
  }

  /**
   * Un ennemi qui vient d'être figé garde le côté vers lequel il regardait : sans ça, son sprite
   * se retournerait quand le joueur passe de l'autre côté (il serait figé, mais bougerait encore).
   */
  private lockFrozenFacing(): void {
    for (const e of this.enemies.items) {
      if (!e.active || e.frozenFacing !== 0 || !e.isFrozen(this.elapsed)) continue;
      e.frozenFacing = e.x > this.player.x ? 1 : -1;
    }
  }

  /** Pendant l'arrêt du temps : les ennemis ordinaires qui viennent d'apparaître se figent aussi. */
  private freezeNewcomers(): void {
    if (!this.isTimeStopped) return;
    for (const e of this.enemies.items) {
      if (!e.active || e.type.prop || e.type.boss || e.type.elite) continue;
      if (e.frozenUntil < this.timeStopUntil)
        e.freeze(this.elapsed, this.timeStopUntil - this.elapsed);
    }
  }

  private applyShotDamage(dt: number): void {
    // Sablier : les sorts en vol restent figés (ni déplacés, ni dangereux)
    const shots = this.isTimeStopped ? 0 : this.enemyShots.update(dt, this.player);
    const physical = this.isTimeStopped ? 0 : this.enemyShots.physicalDamage;
    // Sorts et flammes au sol : magiques ; lames du Champion : physiques
    const magical = shots - physical + this.groundFires.update(this.elapsed, this.player);
    if (physical + magical <= 0 || this.god || this.player.isDead) return;
    if (physical > 0) this.player.takeHit(physical, 'physical');
    if (magical > 0) this.player.takeHit(magical, 'magical');
    this.playerStruck();
  }

  /**
   * Kamikazes : mèche allumée près du joueur, puis explosion. Il meurt sans XP ni kill (il ne
   * compte pas comme tué par une arme). La mort du joueur est vue par `applyContactDamage`, juste après.
   */
  private updateFuses(): void {
    this.fuses.update(this.enemies, this.elapsed, this.player);
    if (this.fuses.lit > 0) this.feedback.fuseLit();
    for (let i = 0; i < this.fuses.blastCount; i++) {
      const e = this.fuses.blasts[i];
      const blast = e?.type.explodes;
      if (!e || !blast) continue;
      this.feedback.kamikazeBlast(e.x, e.y, blast.radius);
      // Kamikaze élite : il laisse des flammes au sol
      if (blast.fire) this.groundFires.spawn(blast.fire, e.x, e.y, this.elapsed, e.damageMult);
      if (!this.god && !this.player.isDead && blastHits(e, this.player)) {
        this.player.takeHit(blast.damage * e.damageMult, 'magical');
        this.playerStruck();
      }
      this.enemies.release(e);
    }
  }

  /**
   * Chaque ennemi au contact frappe, puis doit attendre CONTACT_HIT_COOLDOWN avant de
   * pouvoir refrapper. Les délais sont indépendants : 10 ennemis au contact = 10 coups.
   * On compare à `elapsed` (temps de partie) : rien à décompter sur chaque ennemi.
   */
  private applyContactDamage(): void {
    for (let i = 0; i < this.touchingCount; i++) {
      const e = this.touching[i];
      // Mobilier : on le casse en marchant dessus (sinon, avec le Trait seul, qui ne le vise pas,
      // il serait presque impossible à casser).
      if (e?.active && e.type.prop) {
        this.killEnemy(e);
        continue;
      }
      if (this.god) continue; // menu de test : invincible
      // Kamikaze (0 dégâts au contact) : il ne frappe pas, il explose (voir updateFuses).
      // Figé par le Sablier : il ne frappe pas non plus.
      if (!e?.active || e.type.contactDamage === 0 || this.elapsed < e.nextContactHitAt) continue;
      if (e.isFrozen(this.elapsed)) continue;
      // Chargeur : coup de corne plus fort s'il touche pendant sa charge
      const hit =
        e.chargeState === 'dash' && e.type.charges ? e.type.charges.damage : e.type.contactDamage;
      // Contact et coup de corne : physiques
      this.player.takeHit(hit * e.damageMult, 'physical');
      this.playerStruck();
      e.nextContactHitAt = this.elapsed + CONTACT_HIT_COOLDOWN;
      if (this.player.isDead) break;
    }
    // Musique de défaite tout de suite : elle accompagne l'animation de mort.
    if (this.player.isDead) this.flow.playerDied();
  }

  /** La crypte et ses sanctuaires apparaissent (cran IV à 6:00, ou menu de test). */
  private openQuest(): void {
    if (this.quest.open(this.player.x, this.player.y, this.questRng, this.stageTime))
      this.feedback.questOpened();
  }

  /** Défis des sanctuaires : la Mimique est un ennemi de la horde, le reste est dans Quest. */
  private updateChallenges(dt: number): void {
    const quest = this.quest;
    const mimic = this.mimic;
    if (mimic) quest.mimic = mimic; // sa position suit toute seule
    const event = quest.updateChallenges(dt, this.player, this.elapsed);
    if (event) this.questEvent(event);
    this.player.burdenMult = quest.active === 'fountains' ? CHALLENGES.fountains.speedMult : 1;
    if (quest.active === 'lair' && !this.mimic) this.wakeMimic();
    // Temps écoulé : elle rentre dans son coffre
    if (quest.active !== 'lair' && this.mimic) {
      this.enemies.release(this.mimic);
      this.mimic = null;
    }
  }

  /** Coffres scellés : la clé dans un, une Mimique qui mord dans les autres. */
  private updateChests(): void {
    const found = this.quest.openChest(this.player, this.elapsed);
    if (!found) return;
    this.feedback.chestOpened(found === 'key', this.player.x, this.player.y);
    if (found === 'key') return;
    const e = this.enemies.acquire();
    if (!e) return;
    e.spawn(ENEMY_TYPES.mimicBiter, found.x, found.y, this.spawner.hpMultAt(this.stageTime));
    e.nextContactHitAt = this.elapsed + KEY_CHESTS.biteDelay;
  }

  private wakeMimic(): void {
    const e = this.enemies.acquire();
    if (!e) return; // réserve pleine : à la prochaine update
    const { x, y } = this.quest.chest;
    e.spawn(ENEMY_TYPES.mimic, x, y, this.spawner.hpMultAt(this.stageTime));
    e.fleeStart = this.elapsed;
    this.mimic = e;
  }

  private questEvent(event: ChallengeEvent): void {
    this.feedback.challenge(event, this.player.x, this.player.y);
  }

  /** Boss de 20:00 tué au cran IV : pas de victoire, le rituel peut commencer. */
  private updateQuestGoal(): void {
    if (!this.quest.isOpen || this.quest.eyeDead || this.stageTime < this.flow.duration) return;
    this.quest.eyeDead = true;
    this.quest.announce('Boss de fin vaincu · le rituel de la crypte t’attend', this.elapsed);
  }

  /** Cran IV : la partie n'est pas gagnée tant que le Prince vit, ni avant 25:00. */
  private get questLeft(): boolean {
    return this.quest.isOpen && (!this.princeSlain || this.stageTime < QUEST.endAt);
  }

  /**
   * De retour de l'autre monde : l'arme prête s'éveille tout de suite. À 20:00 le build est souvent
   * complet et les level up sont rares : la carte aurait pu ne jamais sortir. Pas encore prête :
   * sa carte est dans le tirage.
   */
  private offerAwakening(): boolean {
    const weapon = this.weapons.find((w) => w.canAwaken);
    if (!this.princeSlain || !weapon) return false;
    this.pendingLevelUps++; // compté comme un choix de level up, retiré une fois la carte prise
    this.choices = [awakeningChoice(weapon)];
    this.showChoices(0, 'PRINCE VAINCU', 'Ton arme s’éveille');
    this.deps.levelUpOverlay.hideReroll();
    return true;
  }

  /** Écran de l'Éveil offert par le Prince : une seule carte, ni relance ni bannissement */
  private get isAwakeningGift(): boolean {
    return this.choices?.length === 1 && this.choices[0]?.kind === 'awakening';
  }

  /** Rituel de la crypte : possible une fois l'Œil tué. */
  private updateRitual(dt: number): void {
    if (this.flow.isEndless) this.quest.eyeDead = true;
    const event = this.quest.updateRitual(dt, this.player, this.elapsed);
    if (event) this.feedback.ritual(event);
    if (event === 'done') this.enterAbyss();
  }

  /** Rituel accompli : l'autre monde, seul contre le Prince des démons. */
  private enterAbyss(): void {
    if (!this.abyss.enter(this.player)) return;
    this.afterTeleport();
    this.clearShots();
    this.prince.start();
    const { x, y, bossStart } = ABYSS;
    const boss = this.arenaEnemies.acquire();
    boss?.spawn(ENEMY_TYPES.demonPrince, x + bossStart.x, y + bossStart.y);
    if (boss) boss.revives = 1;
    this.feedback.princeAppears();
  }

  private clearShots(): void {
    for (const s of this.enemyShots.shots.items) if (s.active) this.enemyShots.shots.release(s);
  }

  /** Attaques du Prince des démons : dégâts au joueur et ressenti. */
  private updatePrince(dt: number): void {
    let boss: Enemy | null = null;
    for (const e of this.arenaEnemies.items) {
      if (e.active && e.type === ENEMY_TYPES.demonPrince) boss = e;
    }
    const { prince, player } = this;
    prince.update(dt, this.elapsed, boss, player, this.abyss, this.enemyShots);
    // Harpon et Trou noir : le joueur est tiré, sans sortir de l'île
    player.x += prince.pullX;
    player.y += prince.pullY;
    this.abyss.keepIn(player, player.radius);
    for (const event of prince.events) {
      if (event === 'phase' || event === 'rebirth') this.clearShots(); // l'île tombe : on n'a que ça à regarder
      this.feedback.prince(event, boss?.x ?? player.x, boss?.y ?? player.y);
    }
    const { physicalDamage, magicalDamage } = prince;
    if (physicalDamage + magicalDamage <= 0 || this.god || player.isDead) return;
    if (physicalDamage > 0) player.takeHit(physicalDamage, 'physical');
    if (magicalDamage > 0) player.takeHit(magicalDamage, 'magical');
    this.playerStruck();
  }

  /** Boss secret tué : l'or, puis quelques secondes avant le retour devant le cercle rituel. */
  private princeDefeated(): void {
    this.clearShots();
    this.abyss.win();
    this.gold += ABYSS.gold;
    const unlocked = !this.awakeningUnlocked;
    this.princeSlain = true;
    this.flow.secureVictory();
    this.afterBuildChange(); // l'Éveil entre dans le tirage : le build n'est plus complet
    this.quest.announce(
      `Prince des démons vaincu · +${Math.floor(ABYSS.gold * this.goldMult)} or${unlocked ? ' · Éveil débloqué' : ''}`,
      this.elapsed,
    );
    this.feedback.princeDefeated(this.player.x, this.player.y);
  }

  private leaveAbyss(): void {
    for (const e of this.arenaEnemies.items) if (e.active) this.arenaEnemies.release(e);
    this.clearShots();
    this.abyss.leave(this.player);
    this.afterTeleport();
  }

  /** Portail du duel ouvert : le joueur entre en le touchant ; sinon il se referme. */
  private updatePortal(): void {
    // Le portail s'ouvre à l'heure du niveau (15:00), devant le joueur
    const at = this.stage.duelAt;
    if (at !== undefined && this.duel.state === 'idle' && this.stageTime >= at) {
      const p = this.player;
      if (this.duel.openPortal(p.x, p.y, p.facingX, p.facingY, this.stageTime))
        this.feedback.portalOpened();
    }
    if (this.duel.updatePortal(this.stageTime, this.player) === 'enter') this.enterArena();
  }

  /**
   * Entrée dans l'arène : le joueur y est posé, la horde reste où elle est (gelée : `enemies`
   * passe à la réserve de l'arène). Les projectiles en vol restent dehors : ils sont retirés.
   */
  private enterArena(): void {
    this.duel.enter(this.player);
    this.afterTeleport();
    this.spawnChampion();
  }

  /**
   * Le Champion, en haut de l'arène (face au joueur, arrivé en bas). Un court répit avant sa
   * première attaque : le temps de comprendre où l'on est.
   */
  private spawnChampion(): void {
    const e = this.arenaEnemies.acquire();
    if (!e) return;
    e.spawn(ENEMY_TYPES.champion, DUEL_ARENA.x, DUEL_ARENA.y - DUEL_ARENA.playerStart.y);
    e.nextCastAt = this.elapsed + DUEL_ARENA.firstAttack;
    e.nextChargeAt = this.elapsed + DUEL_ARENA.firstAttack + 1;
  }

  /**
   * Champion tué : une carte par arme mutée (la récompense). Sans arme mutée (seulement possible
   * par le menu de test), retour direct.
   */
  private duelWon(): void {
    this.feedback.duelWon();
    const rewards = this.weapons.filter((w) => w.mutation !== null);
    if (rewards.length === 0) {
      this.leaveArena();
      return;
    }
    this.duelRewards = rewards;
    this.duelRewardTime = 0;
    this.duelRewardPick = null;
    // Créer ces petits objets est sans risque : une fois par partie.
    this.deps.levelUpOverlay.show(
      0,
      rewards.map((w) => ({
        kind: 'superMutation',
        // Nom de la super mutation, et seulement l'arme dessous (pas le nom de la mutation :
        // retour du 2026-12-02)
        title: w.mutation?.superMutation.name ?? w.def.name,
        weaponName: w.def.name,
        accent: w.mutation?.color,
        iconId: w.mutation ? weaponIconId(w.mutation.id, true) : w.def.id,
        description: w.mutation?.superMutation.description ?? '',
        levelText: '',
        // Effet pas encore codé : ce que la carte donne vraiment pour l'instant (×2). Codé : ses
        // stats seules, dans la description.
        changes: w.mutation?.superMutation.coded
          ? []
          : [
              {
                label: `dégâts ×${DUEL_REWARD.damageMult}`,
                before: String(Math.ceil(w.damage)),
                after: String(Math.ceil(w.damage * DUEL_REWARD.damageMult)),
              },
            ],
        scope: 'Une seule par partie · ne se change plus',
      })),
      'DUEL GAGNÉ',
      'Choisis l’arme à sublimer',
    );
    this.deps.levelUpOverlay.hideReroll();
  }

  /** Index choisi au clavier ou à la souris parmi `count` cartes, ou null. */
  private readRewardInput(count: number): number | null {
    const { input, levelUpOverlay } = this.deps;
    let index = levelUpOverlay.takeClick();
    if (input.wasPressed(CONTROLS.choice1)) index = 0;
    else if (input.wasPressed(CONTROLS.choice2)) index = 1;
    else if (input.wasPressed(CONTROLS.choice3)) index = 2;
    else if (input.wasPressed(CONTROLS.choice4)) index = 3;
    else if (input.wasPressed(CONTROLS.choice5)) index = 4; // jusqu'à 5 armes mutées
    return index !== null && index < count ? index : null;
  }

  /** L'arme choisie gagne sa récompense, puis retour dans le monde. */
  chooseDuelReward(index: number): void {
    const weapon = this.duelRewards?.[index];
    if (!weapon) return;
    weapon.setSuperMutation(weapon.mutation?.superMutation ?? null);
    this.recomputeWeapons();
    this.buildVersion++;
    this.duelRewards = null;
    this.duelRewardPick = null;
    this.deps.levelUpOverlay.hide();
    this.leaveArena();
  }

  /** Écran de récompense du duel ouvert (tests) */
  get isChoosingDuelReward(): boolean {
    return this.duelRewards !== null;
  }

  /** Sortie de l'arène : retour là où il était, la horde repart telle qu'il l'a laissée. */
  private leaveArena(): void {
    for (const e of this.arenaEnemies.items) if (e.active) this.arenaEnemies.release(e);
    this.duel.leave(this.player);
    this.afterTeleport();
  }

  private afterTeleport(): void {
    this.player.syncPrevious(); // pas de traînée entre les deux endroits au rendu
    this.camera.resetShake();
    for (const p of this.projectiles.items) if (p.active) this.projectiles.release(p);
    // Les haches en vol reviennent vers le joueur : restées de l'autre côté (arène à 1 000 000 px),
    // elles mettaient des dizaines de secondes à revenir. Elles sont rattrapées tout de suite.
    for (const w of this.weapons) w.catchFlights();
    this.feedback.duelTeleport();
  }

  /** Chiffres de la partie pour le bilan (la victoire et le sans fin sont ajoutés par RunFlow). */
  /** Dégâts de tous les ulti de la partie (ceux finis et celui en cours) */
  get ultiTotalDamage(): number {
    return this.ultiDamage + (this.ultiWeapon?.totalDamage ?? 0);
  }

  /** Ligne « Ulti » du damage meter (null : l'ulti n'a rien touché, ou pas d'ulti qui frappe) */
  private ultiReport(): UltiReport | null {
    const def = this.ulti.def;
    const damage = this.ultiTotalDamage;
    if (!def || damage <= 0) return null;
    const sum = (list: readonly Weapon[]) => list.reduce((n, w) => n + w.totalDamage, 0);
    const weaponsDamage = sum(this.weapons) + sum(this.replacedWeapons);
    return {
      name: def.name,
      icon: def.icon,
      damage: Math.round(damage),
      kills: this.ultiKills + (this.ultiWeapon?.kills ?? 0),
      share: damage / (damage + weaponsDamage),
    };
  }

  private runStats(): RunStats {
    return {
      time: this.stageTime,
      kills: this.killCount,
      enemyKills: Object.fromEntries(this.killsByType),
      gold: this.goldEarned,
      level: this.progression.level,
      character: this.characterId,
      skin: this.skin,
      curse: this.curse,
      maxedAt: this.maxedAt,
      weapons: buildDamageReport(this.weapons, this.ultiTotalDamage, this.replacedWeapons),
      ulti: this.ultiReport(),
      // Une seule fois, en fin de partie : créer ce tableau ici est sans risque.
      passives: PASSIVES.flatMap((p) => {
        const level = this.passiveLevels.get(p.id) ?? 0;
        return level > 0 ? [{ id: p.id, level }] : [];
      }),
    };
  }

  /** Vrai en mode sans fin (après avoir continué depuis l'écran de victoire). */
  get isEndless(): boolean {
    return this.flow.isEndless;
  }

  /** Plus rien ne bouge : sans ça, l'interpolation ferait osciller les entités sur place. */
  private freeze(): void {
    this.camera.resetShake();
    this.player.syncPrevious();
    for (const e of this.enemies.items) e.syncPrevious();
    for (const p of this.projectiles.items) {
      p.prevX = p.x;
      p.prevY = p.y;
    }
    this.damageNumbers.freeze();
    this.particles.freeze();
    this.gems.freeze();
    this.pickups.freeze();
    for (const w of this.weapons) w.syncPrevious();
    this.ultiWeapon?.syncPrevious();
  }

  render(ctx: CanvasRenderingContext2D, alpha: number): void {
    this.renderer.render(ctx, alpha);
    this.deps.hud.setTime(this.stageTime);
    this.deps.hud.setProgress(this.progression.level, this.progression.progress);
    this.deps.hud.setHp(this.player.hp, this.player.maxHp);
    this.deps.hud.setKills(this.killCount);
    this.deps.hud.setGold(this.goldEarned);
    this.deps.hud.setInventory(this.buildVersion, this.weapons, this.passiveLevels);
    this.deps.ultiButton?.set(
      this.ulti.def,
      this.ulti.isActive(this.elapsed) ? 1 : this.ulti.fill,
      this.ulti.ready(this.elapsed),
      this.ulti.isActive(this.elapsed),
    );
    this.renderBossHud();
    const hpRatio = this.player.hp / this.player.maxHp;
    this.deps.hud.setLowHp(
      this.flow.isOver || hpRatio > LOW_HP.warn
        ? 'none'
        : hpRatio > LOW_HP.critical
          ? 'warn'
          : 'critical',
      this.deps.settings.screenShake,
    );
    this.deps.debug.setStat('gemmes', this.gems.gems.activeCount);
    this.deps.debug.setStat('ennemis', this.enemies.activeCount);
    this.deps.debug.setStat('contacts', this.touchingCount);
    this.deps.debug.setStat('projectiles', this.projectiles.activeCount);
    this.deps.debug.setStat('kills', this.killCount);
  }

  private updateDevPanel(panel: NonNullable<GameSceneDeps['devPanel']>): void {
    const { input } = this.deps;
    if (!this.devOpen) {
      this.devOpen = true;
      panel.setVisible(true);
      panel.refresh(buildDevView(this.weapons, this.passiveLevels, this.god));
      return;
    }
    let close = input.wasPressed(CONTROLS.devPanel) || input.wasPressed(CONTROLS.back);
    for (const action of panel.takeActions()) {
      if (action.kind === 'close') close = true;
      else this.applyDevAction(action);
    }
    panel.refresh(buildDevView(this.weapons, this.passiveLevels, this.god));
    // +N niveaux : on ferme pour laisser place à l'écran de level up.
    if (close || this.choices) {
      this.devOpen = false;
      panel.setVisible(false);
    }
  }

  /** Applique une action du menu de test. Toute action fait de la partie une partie de test. */
  /** Grande barre du HUD : le premier boss en vie (il n'y en a qu'un à la fois, sauf en test). */
  private renderBossHud(): void {
    for (const e of this.enemies.items) {
      if (e.active && e.type.boss) {
        this.deps.hud.setBoss(
          e.hp / e.maxHp,
          e.hpTrail / e.maxHp,
          e.resistances,
          e.armorBroken(this.elapsed),
        );
        return;
      }
    }
    this.deps.hud.setBoss(null, 0);
  }

  /** Traînées des barres de PV : seulement celles qui sont dessinées (joueur, boss, élites). */
  private updateHpTrails(dt: number): void {
    updateHpTrail(this.player, dt);
    for (const e of this.enemies.items) {
      if (e.active && (e.type.boss || e.type.elite)) updateHpTrail(e, dt);
    }
  }

  applyDevAction(action: DevAction): void {
    this.flow.markTestRun();
    this.deps.hud.setTest(true);
    const player = this.player;
    switch (action.kind) {
      case 'god':
        this.god = !this.god;
        return;
      case 'heal':
        player.hp = player.maxHp;
        return;
      case 'levels':
        this.progression.level += action.count;
        this.pendingLevelUps += action.count;
        if (!this.choices) this.openLevelUp();
        return;
      case 'weaponToggle':
        if (!devToggleWeapon(this.weapons, action.id)) return;
        break;
      case 'weaponLevel':
        if (!devSetWeaponLevel(this.weapons, action.id, action.delta)) return;
        break;
      case 'mutation':
        if (!devSetMutation(this.weapons, action.id, action.index)) return;
        break;
      case 'superMutation':
        if (!devSetSuperMutation(this.weapons, action.id)) return;
        break;
      case 'awakening': {
        const weapon = devPrepareAwakening(this.weapons, action.id);
        if (!weapon) return;
        // Prête : sa vraie carte, comme à un level up
        if (weapon.canAwaken && !this.choices) {
          this.progression.level++;
          this.pendingLevelUps++;
          this.recomputeWeapons();
          this.choices = [awakeningChoice(weapon)];
          this.showLevelUp();
        }
        break;
      }
      case 'passive':
        if (!devSetPassive(player, this.passiveLevels, this.shopRanks, action.id, action.delta))
          return;
        break;
      case 'time':
        this.elapsed = action.seconds + this.awayTime;
        this.spawner.jumpTo(action.seconds);
        return;
      case 'endless':
        if (this.flow.isEndless) return;
        this.elapsed = Math.max(this.stageTime, this.flow.duration) + this.awayTime;
        this.flow.startEndless();
        return;
      case 'rareWeapon':
        if (!this.choices && !this.isAway) {
          const def = RARE_WEAPONS.find((w) => w.id === action.id);
          const ahead = RARE_RELIC.ahead;
          if (def)
            this.dropRelic(
              def,
              player.x + player.facingX * ahead,
              player.y + player.facingY * ahead,
            );
        }
        return;
      case 'spawn':
        this.spawner.spawnBatch(action.count, this.stageTime, player.x, player.y);
        return;
      case 'portal':
        if (
          this.duel.openPortal(player.x, player.y, player.facingX, player.facingY, this.stageTime)
        )
          this.feedback.portalOpened();
        return;
      case 'quest':
        this.openQuest();
        return;
      case 'chests': {
        this.openQuest();
        for (const id of SHRINES) this.quest.done.add(id);
        this.quest.active = null;
        const chest = this.quest.chests.find((c) => !c.opened);
        if (!chest || this.quest.hasKey) return;
        player.x = chest.x;
        player.y = chest.y + 200;
        this.afterTeleport();
        return;
      }
      case 'shrine': {
        this.openQuest();
        const start = this.quest.startOf(action.id);
        player.x = start.x;
        player.y = start.y + 260;
        this.afterTeleport();
        return;
      }
      case 'questKey':
        this.openQuest();
        for (const id of SHRINES) this.quest.done.add(id);
        this.quest.active = null;
        this.quest.hasKey = true;
        if (action.eyeDead) this.quest.eyeDead = true;
        if (this.quest.crypt) {
          // Devant la porte : la crypte est à 1 500 px
          player.x = this.quest.crypt.x;
          player.y = this.quest.crypt.y + 330;
          this.afterTeleport();
        }
        return;
      case 'leaveArena':
        if (this.duel.inArena) this.leaveArena();
        if (this.abyss.inside) this.leaveAbyss();
        return;
      case 'abyss':
        if (!this.isAway) this.enterAbyss();
        if (action.spell) this.prince.force(action.spell);
        return;
      case 'rare':
        if (!action.drop) {
          this.useRare(action.item);
          return;
        }
        // Les 4 en ligne, à 120 px devant le joueur : on les voit, puis on va les ramasser
        RARE_KINDS.forEach((item, k) => {
          this.pickups.drop(item, 0, player.x + (k - 1.5) * 50, player.y - 120);
        });
        return;
      case 'killAll':
        for (const e of this.enemies.items) {
          if (e.active && !e.type.boss) this.killEnemy(e);
        }
        return;
      case 'boss':
        this.spawner.spawnBoss(player.x, player.y, this.stageTime);
        return;
      case 'gold':
        this.gold += action.amount;
        return;
      case 'ultiFill':
        this.ulti.fill = 1;
        return;
      case 'elite':
        this.spawner.spawnElite(action.index, player.x, player.y, this.stageTime);
        return;
      case 'enemy': {
        const type = ENEMY_TYPE_LIST.find((t) => t.id === action.id);
        if (type) this.spawner.spawnType(type, player.x, player.y, this.stageTime);
        return;
      }
      case 'close':
        return;
    }
    // Armes ou passifs changés : stats recalculées, inventaire du HUD redessiné.
    this.recomputeWeapons();
    this.buildVersion++;
  }

  /** Vrai si le menu de test a servi pendant cette partie. */
  get isTestRun(): boolean {
    return this.flow.isTestRun;
  }

  /**
   * Quitter la partie depuis la pause. Run de malédiction au-delà du cran I : on perdrait ses crans
   * gagnés, il faut confirmer (appuyer une 2e fois).
   */
  private leave(action: 'restart' | 'menu'): void {
    const atStake = this.curse > 1 && !this.flow.isWon && !this.flow.isTestRun;
    if (atStake && this.leaveAsked !== action) {
      this.leaveAsked = action;
      this.deps.pauseOverlay.askLeave(action);
    } else if (action === 'restart') this.deps.onRestart();
    else this.deps.onMenu();
  }

  /** Menu pause : clic sur un bouton, ou raccourci clavier (Échap/P, O, R, M). */
  private updatePauseMenu(): void {
    if (this.optionsOpen) {
      this.updateOptions();
      return;
    }
    const { input, pauseOverlay } = this.deps;
    // Le clic d'abord : `takeAction` le consomme même si une touche est aussi pressée.
    const clicked = pauseOverlay.takeAction();
    if (clicked === 'resume' || input.wasPressed(CONTROLS.pause)) this.setPaused(false);
    else if (clicked === 'options' || input.wasPressed(CONTROLS.options)) this.setOptionsOpen(true);
    else if (clicked === 'restart' || input.wasPressed(CONTROLS.restart)) this.leave('restart');
    else if (clicked === 'menu' || input.wasPressed(CONTROLS.menu)) this.leave('menu');
  }

  /**
   * Écran Options ouvert depuis la pause (le même que celui du menu principal).
   * Échap ou Retour ramène au menu pause, sans reprendre la partie.
   */
  private updateOptions(): void {
    const { input, optionsOverlay, settings } = this.deps;
    const action = optionsOverlay.takeAction();
    if (action?.kind === 'back' || input.wasPressed(CONTROLS.back)) {
      this.setOptionsOpen(false);
    } else if (applyOptionsAction(action, settings)) {
      optionsOverlay.refresh(settings);
      this.deps.onSettingsChanged();
    }
  }

  private setOptionsOpen(open: boolean): void {
    this.optionsOpen = open;
    if (open) this.deps.optionsOverlay.show(this.deps.settings);
    else this.deps.optionsOverlay.hide();
    // Un seul écran à la fois : le menu pause revient quand on ferme les options.
    this.deps.pauseOverlay.setVisible(!open);
    // L'écran Options est haut : son titre passerait sur le timer du HUD.
    this.deps.hud.setVisible(!open);
  }

  /** Vrai pendant que l'écran Options est ouvert par-dessus la pause. */
  get isOptionsOpen(): boolean {
    return this.optionsOpen;
  }

  private setPaused(paused: boolean): void {
    this.leaveAsked = null;
    this.paused = paused;
    this.deps.music?.setDucked(paused);
    // Le build n'est calculé qu'à la mise en pause (jamais pendant la partie)
    this.deps.pauseOverlay.setVisible(
      paused,
      paused ? buildView(this.weapons, this.passiveLevels, this.curse) : undefined,
    );
  }
}
