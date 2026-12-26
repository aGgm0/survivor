import { Rng } from '../core/math';
import { isResistType, WEAPON_DAMAGE_MULT, type DamageType, type ResistType } from '../data/combat';
import { DUEL_REWARD } from '../data/duel';
import type { CharacterBonus, FamilyBonus } from '../data/player';
import type { EnchantDef } from '../data/enchantments';
import {
  MAX_RAIN_ARROWS,
  FLAIL_ROPE_STRIDE,
  FLAIL_STRIDE,
  MAX_FLAIL_HEADS,
  MAX_MOONS,
  MAX_REBOUNDS,
  MAX_TORNADOES,
  MAX_SUN_RINGS,
  POST_MUTATION_LEVELS,
  weaponFinalLevel,
  weaponMaxLevel,
  type AwakeningDef,
  type MutationDef,
  type SuperMutationDef,
  type WeaponDef,
} from '../data/weapons';
import { weaponIconId } from '../data/sprites';
import { FLIGHT_STRIDE } from '../weapons/boomerang';
import { releaseBeam, type BeamState } from '../weapons/beam';
import { behaviorOf } from '../weapons/registry';
import { clearSouls, SOUL_STRIDE } from '../weapons/scythe';
import type { LevelTotals } from '../weapons/WeaponBehavior';

/** Multiplicateurs venant du joueur (passifs), appliqués à toutes ses armes. */
export interface WeaponModifiers {
  readonly damageMult: number;
  readonly cooldownMult: number;
  readonly knockbackMult: number;
  /** Taille (passif Taille). Absent = ×1 */
  readonly sizeMult?: number;
  /** Vitesse des projectiles et rotation des orbes (passif Vélocité). Absent = ×1 */
  readonly projectileSpeedMult?: number;
  /** Projectiles / orbes en plus (passif Duplicateur). Absent = 0 */
  readonly extraCount?: number;
  /** Retirée de la résistance des ennemis (passif Pénétration). Absent = 0 */
  readonly penetration?: number;
  /** En plus, seulement pour les armes de ce type (bonus des persos). Absent = 0 */
  readonly typePenetration?: Readonly<Record<ResistType, number>>;
  /** Bonus du perso : dégâts par type et bonus de famille (0.5). Absent = aucun */
  readonly characterBonus?: CharacterBonus | undefined;
  /** Dégâts en plus par type pendant un ulti (Rage), additionnés comme le bonus du perso */
  readonly ultiTypeDamage?: Readonly<Record<ResistType, number>>;
}

/** Bonus des niveaux additionnés : un seul objet réutilisé par tous les recalculs. */
const TOTALS: LevelTotals = {
  damage: 0,
  count: 0,
  radius: 0,
  cooldownPct: 0,
  orbitDistance: 0,
  arcDeg: 0,
  range: 0,
  jumps: 0,
  duration: 0,
  speedPct: 0,
};

/**
 * Une arme possédée par le joueur : sa définition (stats fixes) + son état pendant la partie.
 * Les stats de dégâts/kills servent au "damage meter" (classement des armes).
 */
export class Weapon {
  level = 1;
  /** Variante choisie après le niveau max (null = pas encore mutée) */
  mutation: MutationDef | null = null;
  /**
   * Récompense du donjon du duel (PROVISOIRE, en attendant les super mutations) : dégâts ×N.
   * 1 = pas de récompense.
   */
  superDamageMult = 1;
  /** Ulti (0.5) : multiplicateur de PV de la vague au lancement (1 pour les armes du joueur) */
  ultiDamageMult = 1;
  /** Part des dégâts faite aux boss (ulti : ×0,25 ; 1 pour les armes du joueur) */
  bossDamageMult = 1;
  /**
   * Tirages des enchantements au coup (Critique, Écho) : un aléatoire par arme, seedé par son id,
   * séparé de celui du jeu. Critique de base (Épée) compris ; les autres armes ne tirent jamais.
   */
  readonly procRng: Rng;
  /** Le joueur bouge pendant cette update (Élan) ; noté par la scène avant les armes */
  ownerMoving = false;
  /** Où est le joueur (corps à corps) ; noté par WeaponSystem avant chaque update */
  ownerX = 0;
  ownerY = 0;
  /** Temps de partie de cette update (étourdissement, ralentissement, brise-armure au coup) */
  now = 0;
  /** Orbes : délai de re-touche par orbe et par ennemi (celui de l'arme ; Frénésie le réduit) */
  rehitDelay = 0;
  /** Enchantement (passif au niveau max), un seul par arme ; null : aucun */
  enchantment: EnchantDef | null = null;
  /** Super mutation gagnée au donjon du duel (null : aucune) */
  superMutation: SuperMutationDef | null = null;
  /** Éveil pris (voir AwakeningDef) */
  awakened = false;
  /** Ennemis exécutés par cette arme (Guillotine) */
  executions = 0;
  /** s avant de pouvoir tirer / frapper ; ≤ 0 = prête (projectile) */
  cooldownTimer = 0;
  /** Angle actuel des orbes (orbite), et celui de l'update précédente pour l'interpolation */
  /** Aura à souffle (Fournaise) : temps de partie du prochain souffle, et du dernier (visuel) */
  nextPulseAt = 0;
  lastPulseAt = -Infinity;
  /** N° de l'onde en cours (compare à `Enemy.waveHit`) */
  pulseIndex = 0;
  /** Cœur de soleil éveillé : départ de la 2e onde (elle porte le n° de la 1re) */
  echoPulseAt = -Infinity;
  echoPulse = -1;
  /** Cœur de soleil : n° de la dernière onde qui a posé son anneau de flammes */
  ringPulse = 0;
  /** Cœur de soleil : anneaux de flammes posés (centre, rayon, fin), tableaux fixes */
  readonly sunRingX = new Float64Array(MAX_SUN_RINGS);
  readonly sunRingY = new Float64Array(MAX_SUN_RINGS);
  readonly sunRingRadius = new Float64Array(MAX_SUN_RINGS);
  readonly sunRingUntil = new Float64Array(MAX_SUN_RINGS);
  angle = 0;
  prevAngle = 0;
  /** Système solaire : angle des lunes (autour de leur orbe), rayon et distance (px, × Taille) */
  moonAngle = 0;
  prevMoonAngle = 0;
  moonRadius = 0;
  moonDistance = 0;
  /**
   * Ceinture runique : s depuis le début du cycle, part déployée (0 à 1), demi-axes de son ovale
   * (px), taille de ses orbes et son angle ; « prev » : à l'update précédente (interpolation)
   */
  beltClock = 0;
  beltOut = 0;
  beltX = 0;
  beltY = 0;
  prevBeltX = 0;
  prevBeltY = 0;
  beltOrbRadius = 0;
  beltAngle = 0;
  prevBeltAngle = 0;
  /** Dégâts réellement infligés (sans l'excédent sur un ennemi déjà presque mort) */
  totalDamage = 0;
  kills = 0;
  /**
   * Dégâts et kills au moment où l'arme a pris sa mutation : le Profil range ce qui est fait
   * avant dans « sans mutation », et le reste dans la mutation.
   */
  damageAtMutation = 0;
  killsAtMutation = 0;
  /** Même chose au moment de la super mutation et de l'enchantement (stats du Profil) */
  damageAtSuper = 0;
  killsAtSuper = 0;
  damageAtEnchant = 0;
  killsAtEnchant = 0;
  damageAtAwakening = 0;
  killsAtAwakening = 0;

  /** Donne l'enchantement, en notant où en étaient les dégâts et les kills. */
  setEnchantment(enchantment: EnchantDef | null): void {
    if (enchantment && !this.enchantment) {
      this.damageAtEnchant = this.totalDamage;
      this.killsAtEnchant = this.kills;
    }
    this.enchantment = enchantment;
  }

  /** Prend l'Éveil, en notant où en étaient les dégâts et les kills. */
  awaken(): void {
    this.damageAtAwakening = this.totalDamage;
    this.killsAtAwakening = this.kills;
    this.awakened = true;
  }

  /** Donne (ou retire, null) la mutation, en notant où en étaient les dégâts et les kills. */
  setMutation(mutation: MutationDef | null): void {
    if (mutation && !this.mutation) {
      this.damageAtMutation = this.totalDamage;
      this.killsAtMutation = this.kills;
    }
    // Autre mutation (menu de test) : la super mutation de l'ancienne ne va plus avec
    if (mutation !== this.mutation) this.setSuperMutation(null);
    this.mutation = mutation;
  }

  /** Règles de l'Éveil, null tant qu'il n'est pas pris */
  get awakening(): AwakeningDef | null {
    return this.awakened ? (this.superMutation?.awakening ?? null) : null;
  }

  /** Prête à s'éveiller : super mutation (dont l'Éveil existe), niveau max et enchantée */
  get canAwaken(): boolean {
    return (
      !this.awakened &&
      this.superMutation?.awakening !== undefined &&
      this.enchantment !== null &&
      this.level >= weaponFinalLevel(this.def)
    );
  }

  /**
   * Donne la super mutation (récompense du duel), ou la retire avec null. Pas encore codée : le
   * ×2 dégâts provisoire à la place de son effet. Appeler `recompute` ensuite.
   */
  setSuperMutation(superMutation: SuperMutationDef | null): void {
    if (superMutation && !this.superMutation) {
      this.damageAtSuper = this.totalDamage;
      this.killsAtSuper = this.kills;
    }
    this.superMutation = superMutation;
    this.awakened = false;
    this.superDamageMult = superMutation && !superMutation.coded ? DUEL_REWARD.damageMult : 1;
  }

  // Stats actuelles = base + bonus des niveaux + mutation + passifs du joueur. Recalculées par
  // `recompute()` seulement quand elles changent (level up), pas à chaque tir.
  damage: number;
  /** s entre deux tirs (projectile) ou deux brûlures d'un même ennemi (aura) ; 0 pour l'orbite */
  cooldown = 0;
  /** Projectiles par tir (projectile) ou nombre d'orbes (orbite) */
  count = 0;
  /** px, rayon de l'aura */
  radius = 0;
  /** Retirée de la résistance de l'ennemi : arme + mutation + joueur */
  penetration = 0;
  /** Coup critique : chances (0 à 1) et multiplicateur, enchantement Critique compris */
  critChance = 0;
  critMult = 1;
  /** px/s de recul donné à un ennemi de poids moyen */
  knockback: number;
  /** Orbite : taille d'un orbe (px) et vitesse de rotation (rad/s) ; 0 pour les autres armes */
  orbRadius = 0;
  angularSpeed = 0;
  /** Orbite : distance joueur → centre des orbes (px) ; 0 pour les autres armes */
  orbitDistance = 0;
  /** Projectile : vitesse (px/s), taille (px) et portée (px) ; 0 pour les autres armes */
  projectileSpeed = 0;
  projectileRadius = 0;
  range = 0;
  /** Projectile : ennemis traversés avant de disparaître (1 = s'arrête au premier) */
  pierce = 1;
  /** Trait éclaté : rayon de l'explosion (px) ; 0 sans explosion */
  explosionRadius = 0;
  /** Mêlée : ouverture du coup en radians (2π = tout autour) ; 0 pour les autres armes */
  arc = 0;
  /** Chaîne : sauts après la première cible, distance max d'un saut (px), perte par saut */
  jumps = 0;
  jumpRange = 0;
  falloff = 0;
  /** Chaîne : perte en plus par px de saut (Arc continu) */
  falloffPerPx = 0;
  /**
   * Chaîne : segments d'éclairs récents, pour le dessin (x1, y1, x2, y2, temps de partie).
   * Tableau fixe créé une fois par l'arme (null pour les autres types) : pas d'allocation en jeu.
   */
  bolts: Float64Array | null = null;
  /** Prochain emplacement libre de `bolts` (tourne en boucle) */
  boltNext = 0;
  /**
   * Boomerang : état des armes en vol, créé une fois par l'arme (null pour les autres types).
   * Voir src/weapons/boomerang.ts pour le rangement des valeurs.
   */
  flights: Float64Array | null = null;
  /** Zone : durée d'une zone (s) */
  duration = 0;
  /** Zone : zones posées (voir src/weapons/zone.ts), créé une fois par l'arme ; null sinon */
  zones: Float64Array | null = null;
  /** Chaîne (Orage) : zones électriques au sol (voir src/weapons/chain.ts) ; null sinon */
  fields: Float64Array | null = null;
  /**
   * Ciel de flèches : flèches de la pluie, par emplacement : x, y (point d'impact), temps
   * d'impact, déjà tombée (0 / 1). Libre quand l'impact est passé de plus de `stuck` s.
   */
  readonly rainArrows = new Float64Array(MAX_RAIN_ARROWS * 4).fill(-Infinity);
  /** Ciel de flèches : temps avant la prochaine pluie (s), délai entre deux pluies (Hâte comprise) */
  rainTimer = 0;
  rainInterval = 0;
  /** Ciel de flèches : flèches par pluie (Duplicateur compris) */
  rainCount = 0;
  /** Ciel de flèches : Taille du joueur (zone et impacts) */
  rainSize = 1;
  /** Ciel de flèches : pluie en cours (flèches qui restent à lâcher, prochaine, centre) */
  rainLeft = 0;
  rainNextAt = 0;
  /** Ciel de flèches éveillé : quand les flèches plantées repartent */
  rainRecallAt = Infinity;
  rainX = 0;
  rainY = 0;
  /** Percée céleste : ricochets en attente (x, y en boucle), premier, nombre, prochain départ */
  readonly rebounds = new Float64Array(MAX_REBOUNDS * 2);
  reboundHead = 0;
  reboundCount = 0;
  reboundAt = 0;
  /** Percée céleste : ricochets qu'il reste le droit de lancer pour l'attaque en cours */
  reboundsLeft = 0;
  /** Percée céleste : ricochets par attaque, Duplicateur compris */
  maxRebounds = 0;
  /**
   * Ouragan d'acier : tornades (x, y, x et y à l'update d'avant, direction x et y, naissance ;
   * naissance -Infinity = place libre)
   */
  readonly tornadoes = new Float64Array(MAX_TORNADOES * 7).fill(-Infinity);
  /** Ouragan d'acier : pas de nouvelle tornade avant cet instant (écart minimum) */
  tornadoReadyAt = 0;
  /** Ouragan éveillé : 1 = tornade géante (même index que `tornadoes`) */
  readonly tornadoGiant = new Uint8Array(MAX_TORNADOES);
  /** Percée céleste éveillée : temps de partie du prochain coup gratuit possible */
  followUpAt = 0;
  /** Onde de choc : ondes et crevasses (voir src/weapons/shockwave.ts) ; null pour les autres types */
  quakes: Float64Array | null = null;
  /** N° de la dernière onde lancée (compare à `Enemy.quakeHit`) */
  quakeIndex = 0;
  /** Dernier coup de marteau : temps de partie */
  quakeAt = -Infinity;
  /** Fléau : état de chaque boule (voir src/weapons/flail.ts) ; null pour les autres types */
  flails: Float64Array | null = null;
  /** Fléau : points de chaque chaîne (x, y, x et y précédents), pour qu'elle se courbe */
  flailRope: Float64Array | null = null;
  /** Fléau : joueur à l'update précédente, sa dernière direction, élan du coup de fouet */
  flailX = 0;
  flailY = 0;
  flailMoved = false;
  flailHeading = 0;
  flailWhip = 0;
  /** Comète : s avant la prochaine, départ, point d'impact, déjà tombée, rayon (Taille comprise) */
  cometTimer = 0;
  cometAt = -Infinity;
  cometX = 0;
  cometY = 0;
  cometLanded = true;
  cometRadius = 0;
  /** Comète éveillée : cratère en feu (fin, prochaine brûlure) */
  craterUntil = -Infinity;
  craterTickAt = 0;
  craterX = 0;
  craterY = 0;
  /** Hydre : fin de chaque tête en plus, et kills déjà comptés */
  readonly hydraUntil = new Float64Array(MAX_FLAIL_HEADS);
  hydraKills = 0;
  /** Hydre et Système solaire éveillés : ruée en cours (départ, boules, points visés x / y), et la prochaine possible */
  rushAt = -Infinity;
  rushHeads = 0;
  rushLanded = true;
  rushReadyAt = 0;
  readonly rushTargets = new Float64Array(MAX_MOONS * 2);
  /** Rayon : ses cibles et sa charge (voir src/weapons/beam.ts) ; null pour les autres types */
  beam: BeamState | null = null;
  /** Rayon : distance d'une division (px), charge max (× les dégâts) et s pour l'atteindre */
  beamSplitRange = 0;
  /** Rayon : rayons principaux (Prisme : 3) et leur largeur (px) */
  beamCount = 1;
  beamWidth = 0;
  beamRampMax = 1;
  beamRampTime = 0;
  /** Faux : âmes en vol (voir src/weapons/scythe.ts) ; null pour les autres types */
  souls: Float64Array | null = null;
  /** Faux : dernier coup, puis dernier coup géant (x, y, angle, temps), pour le dessin */
  scytheSwing: Float64Array | null = null;
  /** La Faucheuse : âmes libérées depuis son dernier coup, prochain coup permis, rayon */
  soulsFreed = 0;
  /** Faux : âmes libérées dans la partie (Récolte) */
  soulsHarvested = 0;
  reaperReadyAt = 0;
  reaperRadius = 0;
  /** Ogive : poses faites depuis la super mutation (une sur `every` porte l'Ogive) */
  ogivePoses = 0;
  /** Jugement : temps avant la prochaine foudre du nuage (s) */
  cloudTimer = 0;
  /** Jugement : temps de partie de la dernière foudre du nuage (éclair dans le nuage) */
  cloudFlashAt = -Infinity;
  /** Jugement : le nuage s'est annoncé (grondement une seule fois) */
  cloudShown = false;
  /** Jugement éveillé : foudres du nuage depuis le dernier embrasement */
  cloudStrikes = 0;
  /** Boomerang : ids des ennemis déjà touchés par chaque arme en vol, pendant l'aller ou le retour */
  flightHits: Int32Array | null = null;
  /** Mêlée : coups du combo en cours qui restent à porter, et quand porter le prochain */
  strikesLeft = 0;
  nextStrikeAt = 0;

  constructor(readonly def: WeaponDef) {
    this.procRng = new Rng(seedOf(def.id));
    this.damage = def.damage;
    this.knockback = def.knockback;
    this.penetration = def.penetration ?? 0;
    this.critChance = def.crit?.chance ?? 0;
    this.critMult = def.crit?.mult ?? 1;
    // Les stats propres au type (délai, nombre, rayon, portée...) : voir src/weapons/.
    behaviorOf(def).init(this, def);
  }

  /**
   * Jeu figé (level up, pause, fin) : la position « précédente » de ce qui bouge rejoint
   * l'actuelle, sinon l'interpolation ferait trembler les orbes et les haches sur place.
   */
  syncPrevious(): void {
    this.prevAngle = this.angle;
    // Boules du Fléau : angle et longueur (index 0 et 2), précédents aux index 1 et 3
    const balls = this.flails;
    if (balls)
      for (let o = 0; o < balls.length; o += FLAIL_STRIDE) {
        balls[o + 1] = balls[o] ?? 0;
        balls[o + 3] = balls[o + 2] ?? 0;
      }
    const rope = this.flailRope;
    if (rope)
      for (let o = 0; o < rope.length; o += FLAIL_ROPE_STRIDE) {
        rope[o + 2] = rope[o] ?? 0;
        rope[o + 3] = rope[o + 1] ?? 0;
      }
    // Âmes de la Faux : x, y aux index 0, 1 ; précédents aux index 2, 3
    const souls = this.souls;
    if (souls)
      for (let o = 0; o < souls.length; o += SOUL_STRIDE) {
        souls[o + 2] = souls[o] ?? 0;
        souls[o + 3] = souls[o + 1] ?? 0;
      }
    const f = this.flights;
    if (!f) return;
    // Haches en vol : x, y aux index 1, 2 ; précédents aux index 3, 4 (voir boomerang.ts).
    for (let o = 0; o + 4 < f.length; o += FLIGHT_STRIDE) {
      f[o + 3] = f[o + 1] ?? 0;
      f[o + 4] = f[o + 2] ?? 0;
    }
  }

  /** Toutes les haches en vol sont rattrapées (téléportation du duel). */
  catchFlights(): void {
    // La Comète en l'air est rattrapée aussi : son point d'impact est resté de l'autre côté
    this.cometAt = -Infinity;
    this.cometLanded = true;
    this.rushAt = -Infinity;
    this.rushLanded = true;
    // Ciel de flèches éveillé : les flèches plantées ne traversent pas les mondes
    if (this.rainRecallAt !== Infinity) this.rainArrows.fill(-Infinity);
    this.rainRecallAt = Infinity;
    // Le Rayon lâche sa cible, les âmes de la Faux disparaissent : restées de l'autre côté
    if (this.beam) {
      releaseBeam(this.beam);
      this.beam.zenithLanded = true;
      this.beam.zenithAt = -Infinity;
    }
    clearSouls(this);
    const f = this.flights;
    if (!f) return;
    // État de chaque hache à l'index 0 de son bloc : 0 = libre (voir boomerang.ts).
    for (let o = 0; o < f.length; o += FLIGHT_STRIDE) f[o] = 0;
  }

  /** Icône : celle de la super mutation, sinon de la mutation, sinon de l'arme. */
  get iconId(): string {
    return weaponIconId(this.mutation?.id ?? this.def.id, this.superMutation !== null);
  }

  /** Nom affiché : celui de la super mutation, sinon de la mutation, sinon de l'arme. */
  get displayName(): string {
    return this.superMutation?.name ?? this.mutation?.name ?? this.def.name;
  }

  /** Bonus de corps à corps : pas pour l'Estoc, qui touche déjà de loin */
  get closeRange(): boolean {
    return this.def.closeRange === true && !this.mutation?.thrust;
  }

  get damageType(): DamageType {
    return this.def.damageType;
  }

  get color(): string {
    return this.mutation?.color ?? this.def.color;
  }

  get short(): string {
    return this.mutation?.short ?? this.def.short;
  }

  /** Vrai quand l'arme est au niveau max, a des mutations, et n'a pas encore muté. */
  get canMutate(): boolean {
    return (
      this.mutation === null &&
      this.def.mutations !== undefined &&
      this.level >= weaponMaxLevel(this.def)
    );
  }

  recompute(mods: WeaponModifiers): void {
    const def = this.def;
    const behavior = behaviorOf(def);
    const t = TOTALS;
    t.damage = def.damage;
    t.count = 0;
    t.radius = 0;
    t.cooldownPct = 0;
    t.orbitDistance = 0;
    t.arcDeg = 0;
    t.range = 0;
    t.jumps = 0;
    t.duration = 0;
    t.speedPct = 0;
    behavior.levelBase(def, t);
    let critChance = def.crit?.chance ?? 0;
    // Bonus des niveaux 2 à `level` (index 0 = niveau 2).
    for (let i = 0; i < this.level - 1; i++) {
      const bonus = def.levels[i];
      if (!bonus) continue;
      t.damage += bonus.damage ?? 0;
      t.count += bonus.count ?? 0;
      t.radius += bonus.radius ?? 0;
      t.cooldownPct += bonus.cooldownPct ?? 0;
      t.orbitDistance += bonus.orbitDistance ?? 0;
      t.arcDeg += bonus.arcDeg ?? 0;
      t.range += bonus.range ?? 0;
      t.jumps += bonus.jumps ?? 0;
      t.duration += bonus.duration ?? 0;
      t.speedPct += bonus.speedPct ?? 0;
      critChance += bonus.critChance ?? 0;
    }
    // Bonus de famille du perso (null si l'arme n'est pas de sa famille)
    const bonus = mods.characterBonus;
    const family: FamilyBonus | null = bonus?.family?.family === def.family ? bonus.family : null;
    t.jumps += family?.jumps ?? 0;
    // Niveaux 7 et 8 (après la mutation) : bonus en % de dégâts et de taille
    let postDamage = 1;
    let postSize = 1;
    const afterMutation = this.level - weaponMaxLevel(def) - 1;
    for (let i = 0; i < afterMutation; i++) {
      postDamage += POST_MUTATION_LEVELS[i]?.damagePct ?? 0;
      postSize += POST_MUTATION_LEVELS[i]?.sizePct ?? 0;
    }
    // La mutation transforme les stats du niveau max, avant les passifs du joueur.
    const m = this.mutation;
    // Lumière et Ténèbres : ni les bonus de type, ni la Pénétration ne comptent
    const type = isResistType(def.damageType) ? def.damageType : null;
    this.damage =
      t.damage *
      (m?.damageMult ?? 1) *
      postDamage *
      (mods.damageMult +
        ((type && bonus?.typeDamage?.[type]) ?? 0) +
        ((type && mods.ultiTypeDamage?.[type]) ?? 0) +
        (family?.damage ?? 0)) *
      WEAPON_DAMAGE_MULT *
      this.superDamageMult *
      (this.superMutation?.damageMult ?? 1) *
      this.ultiDamageMult;
    this.knockback =
      def.knockback * (m?.knockbackMult ?? 1) * (mods.knockbackMult + (family?.knockback ?? 0));
    // Pénétration : celle de l'arme, de sa mutation et du joueur s'additionnent.
    this.penetration = type
      ? (def.penetration ?? 0) +
        (m?.penetration ?? 0) +
        (mods.penetration ?? 0) +
        (mods.typePenetration?.[type] ?? 0)
      : 0;
    // Le reste dépend du type (Taille, Vélocité, Duplicateur, Hâte...). Taille du niveau 8 et
    // enchantements Gigantisme / Frénésie : ajoutés à ceux des passifs (créer un objet ici est
    // sans risque : seulement au level up).
    const effect = this.enchantment?.effect;
    const enchantCrit = effect?.kind === 'crit' ? effect : null;
    this.critChance = critChance + (enchantCrit?.chance ?? 0);
    this.critMult = Math.max(def.crit?.mult ?? 1, enchantCrit?.mult ?? 1);
    const enchantSize = effect?.kind === 'giant' ? effect.sizeMult : 1;
    const enchantCooldown = effect?.kind === 'frenzy' ? effect.cooldownMult : 1;
    const sizeMult = postSize * enchantSize;
    // Bonus de famille du perso : ajoutés aux passifs de même nature (Taille, Vélocité, Hâte)
    const sized =
      sizeMult === 1 && enchantCooldown === 1 && family === null
        ? mods
        : {
            ...mods,
            sizeMult: ((mods.sizeMult ?? 1) + (family?.size ?? 0)) * sizeMult,
            projectileSpeedMult: (mods.projectileSpeedMult ?? 1) + (family?.speed ?? 0),
            cooldownMult: (mods.cooldownMult - (family?.cooldown ?? 0)) * enchantCooldown,
          };
    behavior.applyStats(this, def, t, sized);
  }
}

/** Seed stable tirée de l'id de l'arme (même arme, mêmes tirages d'une partie à l'autre) */
function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}
