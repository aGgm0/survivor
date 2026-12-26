import { NO_CURSE, type CurseEffects } from '../data/curses';
import { lerp } from '../core/math';
import type { Poolable } from '../core/Pool';
import { BOSS_DAMAGE_MULT } from '../data/combat';
import { ENEMY_TYPES, tieredResistances, type EnemyType, type Resistances } from '../data/enemies';
import { MAX_FLAIL_HEADS, MAX_MOONS, MAX_ORBS } from '../data/weapons';
import type { Weapon } from './Weapon';

/** Un ennemi. Les instances vivent dans un Pool : on ne les crée jamais en cours de partie. */
export class Enemy implements Poolable {
  active = false;
  x = 0;
  y = 0;
  prevX = 0;
  prevY = 0;
  /** Vitesse actuelle en px/s. Elle évolue progressivement (voir MovementSystem). */
  vx = 0;
  vy = 0;
  hp = 0;
  /** PV au moment du spawn (pour la barre de vie du boss) */
  maxHp = 0;
  /** Multiplicateur de la vague au spawn : un ennemi plus résistant rapporte autant de fois plus d'XP. */
  xpMult = 1;
  /** Multiplicateur de vitesse de la vague au spawn (paliers de fin de partie) */
  speedMult = 1;
  /** Multiplicateur de vitesse de sa vague, sans la malédiction (repris par les petits du Diviseur) */
  waveSpeedMult = 1;
  /** Malédiction de la partie (data/curses.ts), fixée une fois par la scène */
  curse: CurseEffects = NO_CURSE;
  /** Sans fin : dégâts au contact × ce facteur (1 sinon) */
  damageMult = 1;
  /** Sans fin : part du recul ignorée, de 0 à 1 (0 sinon) */
  knockbackResist = 0;
  /** Sans fin : part des ralentissements ignorée, de 0 à 1 (0 sinon), en plus de celle du type */
  slowResist = 0;
  /** Boss : s d'annonce de sa charge (0 : valeur par défaut de BOSS_ABILITIES) */
  chargeWindup = 0;
  /** Boss : multiplicateur de vitesse de sa charge (0 : celui de sa marche, `speedMult`) */
  dashSpeedMult = 0;
  /** Invoqué par un boss (ses élites ne lâchent pas de nourriture) */
  summoned = false;
  /** N° de la dernière onde de Fournaise qui l'a touché : une seule brûlure par onde */
  waveHit = -1;
  /** Cœur de soleil : n° de la dernière onde dont le retour l'a touché */
  waveReturnHit = -1;
  /** Idem pour la 2e onde du Cœur de soleil éveillé */
  waveEchoHit = -1;
  type: EnemyType = ENEMY_TYPES.basic;
  /** Index dans `stage.bosses` pour un boss prévu (0 = 5:00, 1 = 9:00) ; -1 sinon (défis des persos) */
  bossIndex = -1;
  // Capacités de boss (voir BossAbilitySystem). Dates en temps de partie, comme les autres délais.
  /** Traînée claire de la barre de PV (boss, élites : voir systems/hpTrail.ts) */
  hpTrail = 0;
  hpTrailHold = 0;
  /** Charge : rien, arrêt annoncé (ligne rouge), ou charge en ligne droite */
  chargeState: 'none' | 'windup' | 'dash' = 'none';
  /** Fin de l'étape de charge en cours */
  chargeUntil = 0;
  nextChargeAt = Infinity;
  /** Direction de la charge, fixée au début de l'annonce (longueur 1) */
  chargeDirX = 0;
  chargeDirY = 0;
  /** Invocation : prochaine, et fin de l'annonce en cours (0 = pas d'annonce) */
  nextSummonAt = Infinity;
  summonAt = 0;
  /** Kamikaze : instant de l'explosion, mèche allumée (0 = pas allumée) */
  fuseAt = 0;
  /** Lanceur de sorts : fin de l'annonce en cours (0 = pas de sort), prochain sort possible */
  castAt = 0;
  nextCastAt = 0;
  /** Rafale en cours (Chaman élite) : tirs restants, date du prochain */
  burstLeft = 0;
  burstAt = 0;
  /** Chargeur élite : charges qui restent à enchaîner après celle en cours */
  chargeChainLeft = 0;
  /** Regard (boss à l'œil) : étape, fin de l'étape, prochain regard, direction, joueur déjà touché */
  gazeState: 'none' | 'aim' | 'lock' | 'fire' = 'none';
  gazeUntil = 0;
  nextGazeAt = Infinity;
  gazeDirX = 1;
  gazeDirY = 0;
  gazeHit = false;
  /** Rayons du regard en cours (plus d'un en rage, voir GazeDef.rage) */
  gazeBeams = 1;
  /** Écrasement (boss à l'œil) : annonce en cours, sa date de début et de coup, cercle */
  slamState: 'none' | 'windup' = 'none';
  slamStart = 0;
  slamUntil = 0;
  nextSlamAt = Infinity;
  slamRadius = 0;
  /** Écrasements encore à suivre (rage : un 2e) */
  slamLeft = 0;
  /** Traînée de flammes (Bête de feu) : prochaine flamme posée */
  trailAt = 0;
  /**
   * Bond (Bête de feu) : rien, ramassée sur place (cercle marqué), ou en l'air. Point d'arrivée
   * figé au début de l'annonce, vitesse en l'air, début du saut, impact, prochain bond.
   */
  leapState: 'none' | 'crouch' | 'air' = 'none';
  leapToX = 0;
  leapToY = 0;
  leapVx = 0;
  leapVy = 0;
  leapAirAt = 0;
  leapUntil = 0;
  nextLeapAt = Infinity;
  /**
   * Souffle de feu (Bête de feu) : étape, fin de l'étape, prochain souffle, direction du cône (rad),
   * dernière update (pour le balayage), prochaine brûlure du joueur.
   */
  breathState: 'none' | 'aim' | 'lock' | 'fire' = 'none';
  breathUntil = 0;
  nextBreathAt = Infinity;
  breathDir = 0;
  breathLast = 0;
  breathHitAt = 0;
  /**
   * Pluie de lames (Champion) : cercles qui restent à marquer, date du prochain, prochaine pluie.
   */
  rainLeft = 0;
  rainAt = 0;
  nextRainAt = Infinity;
  /** Phase 2 (Champion, sous 50 % des PV) : déjà commencée */
  phase2 = false;
  /** Rage (Bête de feu sous 50 % des PV) : déjà annoncée */
  enraged = false;
  /** Délais des capacités × ce facteur (boss du sans fin : de plus en plus rapides) */
  abilityRate = 1;
  /** Instant (temps de partie, en s) à partir duquel il peut de nouveau toucher le joueur. */
  nextContactHitAt = 0;
  /** Sablier (objet rare) : figé jusqu'à cet instant (temps de partie, en s) */
  frozenUntil = -Infinity;
  /** Début du gel en cours, et sa vitesse² à ce moment : le dessin fige son image et sa pose */
  frozenAt = 0;
  frozenSpeedSq = 0;
  /** Côté vers lequel il regardait en se figeant : 1 à gauche, -1 à droite, 0 pas encore noté */
  frozenFacing = 0;
  /** Zéro absolu : coups d'affilée de l'aura reçus (gelé au 4e) */
  chillHits = 0;
  /** Zéro absolu : l'arme qui l'a gelé ; s'il meurt encore gelé, il éclate (null : gel du Sablier) */
  shatterBy: Weapon | null = null;
  /** Illuminé (Rayon prismatique) : dégâts en plus de toutes les armes, jusqu'à cette date */
  litBonus = 0;
  litUntil = -Infinity;
  /** Dernière brûlure du rayon qui l'a touché : jamais deux fois par la même */
  beamHitAt = -Infinity;
  /** Zéro absolu éveillé : lancé en glissade jusqu'à cet instant (-Infinity : non) */
  slideUntil = -Infinity;
  slideVx = 0;
  slideVy = 0;
  /** Prochain choc possible par un ennemi lancé */
  nextSlideHitAt = 0;
  /** Haches en orbite (Tempête de fer éveillée) : prochain coup possible */
  nextAxeHitAt = 0;
  /** Forêt vivante : enraciné (immobile) jusqu'à cet instant, puis pas avant `nextRootAt` */
  rootUntil = -Infinity;
  nextRootAt = 0;
  /** Forêt vivante : ronce posée qu'il touche (jusqu'à `forestUntil`) ; s'il meurt dedans, une ronce repousse */
  forestBy: Weapon | null = null;
  forestUntil = -Infinity;
  /** Arme du coup qui l'a tué (null : pas encore mort, ou tué sans arme : Bombe, explosion…) */
  killedBy: Weapon | null = null;
  /** Baliste : le carreau qui l'a embroché (null : libre) ; embroché, il est figé et traîné */
  skeweredBy: object | null = null;
  /** Instant (temps de partie, en s) jusqu'auquel il est affiché en blanc (vient d'être touché). */
  flashUntil = -Infinity;
  /**
   * Pour chaque orbe (index = n° de l'orbe) : instant à partir duquel il peut de nouveau le
   * toucher. Tableau typé créé une seule fois avec l'ennemi : aucune allocation en jeu.
   */
  // Orbes, puis lunes du Système solaire (case MAX_ORBS + n° de la lune), puis boules du Fléau
  readonly orbitHitAt = new Float64Array(MAX_ORBS + MAX_MOONS + MAX_FLAIL_HEADS);
  /** Instant (temps de partie, en s) à partir duquel l'aura peut de nouveau le brûler. */
  nextAuraHitAt = 0;
  /** Zones au sol (Chausse-trapes) : temps de partie du prochain coup possible (horloge à part) */
  nextZoneHitAt = 0;
  /** Zones électriques de l'Orage : temps de partie du prochain coup possible (horloge à part) */
  nextFieldHitAt = 0;
  /** Tornades de l'Ouragan d'acier : prochain coup possible (une horloge pour toutes) */
  nextTornadoHitAt = 0;
  /** Marteau sismique : n° de la dernière onde qui l'a touché, prochain étourdissement possible */
  quakeHit = 0;
  /** N° du dernier coup de marteau dont une crevasse s'est refermée sur lui (Gouffre) */
  chasmHit = 0;
  nextQuakeStunAt = 0;
  /** Crevasses de la Faille : prochain coup possible (une horloge pour toutes) */
  nextCrevasseHitAt = 0;
  /** Anneaux de flammes du Cœur de soleil : prochain coup possible (une horloge pour tous) */
  nextSunRingHitAt = 0;
  /** Résistances propres à ce boss (BossSpawn), à la place de celles du type ; undefined sinon */
  resistancesOverride: Resistances | undefined = undefined;

  /**
   * Intouchable : les armes ne le visent pas, ne le blessent pas, ne le repoussent pas, et les
   * projectiles le traversent. Kamikaze mèche allumée : il explose forcément.
   */
  get untouchable(): boolean {
    return this.fuseAt > 0 || this.airborne || this.shielded || this.hidden;
  }

  /** Prince des démons : immobile (il attaque), intouchable (changement de phase), disparu */
  held = false;
  shielded = false;
  hidden = false;
  /** Prince des démons : fois où il se relève encore à 0 PV, et s'il vient de tomber */
  revives = 0;
  fallen = false;
  /** Image imposée de sa pose d'attaque (-1 : l'animation tourne toute seule) */
  attackFrame = -1;

  /**
   * Figé par le Sablier (ou embroché par la Baliste) : ne bouge pas, n'attaque pas, ne frappe
   * pas au contact.
   */
  isFrozen(now: number): boolean {
    return now < this.frozenUntil || this.skeweredBy !== null;
  }

  /**
   * Fige l'ennemi `duration` s. Ses attaques prévues sont repoussées d'autant : sans ça, toutes
   * celles dont la date passe pendant le gel partiraient d'un coup au dégel (mèche comprise).
   */
  freeze(now: number, duration: number): void {
    const until = now + duration;
    // Déjà figé plus longtemps : rien à faire. Sinon on ne décale que du temps en plus.
    const shift = until - Math.max(now, this.frozenUntil);
    if (shift <= 0) return;
    // Nouveau gel (pas une prolongation) : on retient l'image et la pose où il se fige
    if (now >= this.frozenUntil) {
      this.frozenAt = now;
      this.frozenSpeedSq = this.vx * this.vx + this.vy * this.vy;
      this.frozenFacing = 0; // noté par la scène (elle seule connaît la position du joueur)
    }
    this.frozenUntil = until;
    const later = (t: number): number => (t > now && Number.isFinite(t) ? t + shift : t);
    this.chargeUntil = later(this.chargeUntil);
    this.nextChargeAt = later(this.nextChargeAt);
    this.nextSummonAt = later(this.nextSummonAt);
    this.summonAt = later(this.summonAt);
    this.fuseAt = later(this.fuseAt);
    this.castAt = later(this.castAt);
    this.nextCastAt = later(this.nextCastAt);
    this.burstAt = later(this.burstAt);
    this.gazeUntil = later(this.gazeUntil);
    this.nextGazeAt = later(this.nextGazeAt);
    this.slamStart = later(this.slamStart);
    this.slamUntil = later(this.slamUntil);
    this.nextSlamAt = later(this.nextSlamAt);
    this.trailAt = later(this.trailAt);
    this.leapAirAt = later(this.leapAirAt);
    this.leapUntil = later(this.leapUntil);
    this.nextLeapAt = later(this.nextLeapAt);
    this.breathUntil = later(this.breathUntil);
    this.nextBreathAt = later(this.nextBreathAt);
    this.breathHitAt = later(this.breathHitAt);
    this.rainAt = later(this.rainAt);
    this.nextRainAt = later(this.nextRainAt);
    this.nextContactHitAt = later(this.nextContactHitAt);
  }

  /** En plein bond (Bête de feu) : passe au-dessus de tout, ni touchée ni au contact du joueur. */
  get airborne(): boolean {
    return this.leapState === 'air';
  }

  /** Palier de résistances (data/enemies.ts : RESIST_TIERS), fixé à son apparition */
  resistTier = 0;
  /** Étourdissement (enchantement) : pas de nouvel étourdissement avant cette date */
  nextStunAt = 0;
  /** Brise-armure (enchantement) : résistances retirées (aux deux types) jusqu'à `armorBreakUntil` */
  armorBreak = 0;
  armorBreakUntil = 0;

  /** Résistances retirées par Brise-armure à cet instant (0 : rien ou c'est fini) */
  armorBroken(now: number): number {
    return now < this.armorBreakUntil ? this.armorBreak : 0;
  }

  /** Résistances de cet ennemi : celles de son type à son palier, sauf un boss qui a les siennes */
  get resistances(): Resistances | undefined {
    return this.resistancesOverride ?? tieredResistances(this.type, this.resistTier);
  }

  // Effets d'état (voir systems/status.ts). Chacun a une date de fin en temps de partie.
  /** Fraction de vitesse retirée (0,3 = 30 % plus lent) tant que `now < slowUntil` */
  slowAmount = 0;
  slowUntil = 0;
  /** Dégâts de poison par seconde tant que `now < poisonUntil` */
  poisonDps = 0;
  poisonUntil = 0;
  nextPoisonTickAt = 0;
  /** Arme qui a empoisonné l'ennemi : les dégâts de poison comptent pour elle (damage meter) */
  poisonSource: Weapon | null = null;

  /**
   * @param id identifiant stable = place dans le pool. Sert de départage déterministe
   * (ex. ennemis superposés). Pas un compteur global : sinon une partie relancée avec la même
   * seed aurait d'autres ids, donc un autre déroulement.
   */
  constructor(readonly id: number = 0) {}

  /** Fuyard (Mimique) : d'où il part et quand (rythme course / souffle) ; mis à son apparition */
  homeX = 0;
  homeY = 0;
  fleeStart = 0;

  /**
   * Réinitialise TOUT l'état : un ennemi recyclé ne doit rien garder de sa vie précédente.
   * `hpMult` / `speedMult` : les vagues tardives donnent plus de PV et de vitesse (voir waves.ts).
   */
  spawn(
    type: EnemyType,
    x: number,
    y: number,
    hpMult = 1,
    speedMult = 1,
    damageMult = 1,
    knockbackResist = 0,
    slowResist = 0,
  ): void {
    this.waveSpeedMult = speedMult;
    this.slideUntil = -Infinity;
    this.nextSlideHitAt = 0;
    this.nextAxeHitAt = 0;
    // La malédiction s'ajoute après le plafond : elle doit se sentir aussi sur un Kamikaze
    const cursed = !type.prop && !type.boss;
    this.speedMult =
      Math.min(speedMult, type.maxSpeedMult ?? Infinity) * (cursed ? this.curse.speedMult : 1);
    this.damageMult = damageMult * (type.boss ? BOSS_DAMAGE_MULT : 1);
    this.knockbackResist = knockbackResist;
    this.slowResist = slowResist;
    this.homeX = x;
    this.homeY = y;
    this.fleeStart = 0;
    this.held = false;
    this.shielded = false;
    this.revives = 0;
    this.fallen = false;
    this.hidden = false;
    this.attackFrame = -1;
    this.summoned = false;
    this.chargeWindup = 0;
    this.dashSpeedMult = 0;
    this.waveHit = -1;
    this.waveReturnHit = -1;
    this.waveEchoHit = -1;
    this.type = type;
    this.resistancesOverride = undefined;
    this.resistTier = 0;
    this.nextStunAt = 0;
    this.armorBreak = 0;
    this.armorBreakUntil = 0;
    this.bossIndex = -1;
    this.chargeState = 'none';
    this.chargeUntil = 0;
    // Chargeur : peut charger dès qu'il est à portée ; boss : date fixée à son apparition
    this.nextChargeAt = type.charges ? 0 : Infinity;
    this.nextSummonAt = Infinity;
    this.summonAt = 0;
    this.fuseAt = 0;
    this.castAt = 0;
    this.nextCastAt = 0;
    this.burstLeft = 0;
    this.burstAt = 0;
    this.chargeChainLeft = 0;
    this.gazeState = 'none';
    this.gazeUntil = 0;
    // NaN : pas encore armé (la date du 1er regard est fixée à sa 1re update, voir BossAbilitySystem)
    this.nextGazeAt = type.gaze ? NaN : Infinity;
    this.gazeHit = false;
    this.gazeBeams = 1;
    this.slamState = 'none';
    this.slamStart = 0;
    this.slamUntil = 0;
    this.nextSlamAt = type.slam ? NaN : Infinity;
    this.slamRadius = 0;
    this.slamLeft = 0;
    this.trailAt = 0;
    this.leapState = 'none';
    this.leapToX = 0;
    this.leapToY = 0;
    this.leapVx = 0;
    this.leapVy = 0;
    this.leapAirAt = 0;
    this.leapUntil = 0;
    // NaN : pas encore armé (dates fixées à sa 1re update, voir FireAbilitySystem)
    this.nextLeapAt = type.leap ? NaN : Infinity;
    this.breathState = 'none';
    this.breathUntil = 0;
    this.nextBreathAt = type.breath ? NaN : Infinity;
    this.breathDir = 0;
    this.breathLast = 0;
    this.breathHitAt = 0;
    this.enraged = false;
    this.rainLeft = 0;
    this.rainAt = 0;
    this.nextRainAt = type.bladeRain ? NaN : Infinity;
    this.phase2 = false;
    this.abilityRate = 1;
    const curseHp = type.prop ? 1 : type.boss ? this.curse.bossHpMult : this.curse.hpMult;
    this.maxHp = type.hp * hpMult * curseHp;
    this.hp = this.maxHp;
    this.hpTrail = this.maxHp;
    this.hpTrailHold = 0;
    // Plus de PV à percer = plus d'XP : sinon monter de niveau ralentit à chaque vague. Pas pour la
    // malédiction : elle rendrait en XP ce qu'elle prend en PV.
    this.xpMult = hpMult;
    this.nextContactHitAt = 0;
    this.flashUntil = -Infinity; // jamais flashé : le 1er coup flashe toujours
    this.frozenUntil = -Infinity;
    this.chillHits = 0;
    this.shatterBy = null;
    this.litBonus = 0;
    this.litUntil = this.beamHitAt = -Infinity;
    this.rootUntil = -Infinity;
    this.nextRootAt = 0;
    this.forestBy = null;
    this.forestUntil = -Infinity;
    this.killedBy = null;
    this.skeweredBy = null;
    this.orbitHitAt.fill(0);
    this.nextAuraHitAt = 0;
    this.nextZoneHitAt = 0;
    this.nextFieldHitAt = 0;
    this.nextTornadoHitAt = 0;
    this.quakeHit = 0;
    this.chasmHit = 0;
    this.nextQuakeStunAt = 0;
    this.nextCrevasseHitAt = 0;
    this.nextSunRingHitAt = 0;
    this.slowAmount = 0;
    this.slowUntil = 0;
    this.poisonDps = 0;
    this.poisonUntil = 0;
    this.nextPoisonTickAt = 0;
    this.poisonSource = null;
    this.teleport(x, y);
  }

  /**
   * Déplace sans interpolation (sinon on le verrait "glisser" depuis l'ancienne position).
   * La vitesse repart de zéro : l'ancienne direction n'a plus de sens au nouvel endroit.
   */
  teleport(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.syncPrevious();
  }

  /** Masse = rayon² (proportionnelle à la surface) : plus il est gros, plus il pousse. */
  get mass(): number {
    return this.type.radius * this.type.radius;
  }

  syncPrevious(): void {
    this.prevX = this.x;
    this.prevY = this.y;
  }

  renderX(alpha: number): number {
    return lerp(this.prevX, this.x, alpha);
  }

  renderY(alpha: number): number {
    return lerp(this.prevY, this.y, alpha);
  }
}
