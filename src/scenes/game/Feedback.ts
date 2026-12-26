// Le ressenti de la partie : bruitages, tremblement de l'écran, particules, flash des ennemis
// touchés, nombres de dégâts. Écoute les événements de partie (RunEvents) ; ne change jamais une
// règle. Tout son aléatoire est séparé de celui du jeu : il ne change pas le déroulement.

import type { PrinceEvent } from '../../systems/PrinceAbilitySystem';
import type { SoundPlayer } from '../../core/AudioEngine';
import type { Camera } from '../../core/Camera';
import { Rng } from '../../core/math';
import {
  ARROW_FIRE_SOUND,
  CAST_WARNING_SOUNDS,
  CHARGE_WARNING_SOUNDS,
  FIRE_SOUNDS,
  HIT_SOUNDS,
  HUM_SOUND,
  PRINCE_SOUNDS,
  SHAPE_SOUNDS,
  type SfxName,
} from '../../data/audio';
import {
  GUARD_LOOK,
  AURA_LOOKS,
  AURA_PULSE,
  OGIVE_LOOK,
  SLAM_TELEGRAPH,
  BALLISTA_LOOK,
  type BurstLookName,
  PARTICLES,
  RELIC_LOOK,
  RESISTED_NUMBERS,
  SHAKE_EVENTS,
  THORN_LOOK,
  type ThrustLookName,
} from '../../data/feel';
import type { Settings } from '../../data/settings';
import { STATUS } from '../../data/status';
import type { Enemy } from '../../entities/Enemy';
import type { Weapon } from '../../entities/Weapon';
import type { HitKind } from '../../systems/damage';
import type { DamageNumberSystem } from '../../systems/DamageNumberSystem';
import type { EffectsSystem } from '../../systems/EffectsSystem';
import type { ParticleSystem } from '../../systems/ParticleSystem';
import type { ChallengeEvent } from './Quest';
import type { RunEvents } from '../../types/RunEvents';
import type { OneShotName } from '../../data/sprites';

/** s pendant lesquelles un ennemi touché est affiché en blanc */
const ENEMY_HIT_FLASH = 0.08;
/** s minimum entre la fin d'un flash et le suivant (un ennemi pris sous un gros DPS clignote) */
const ENEMY_FLASH_GAP = 0.25;
/** Constante quelconque pour dériver la seed des étincelles d'aura de celle du jeu */
const AURA_SEED_SALT = 0x27d4eb2f;
/** px : explosion de la Bombe (objet rare), dessinée en grand autour du joueur */
const BOMB_BLAST_SIZE = 480;
/** px : tentacules d'une tête de l'Hydre qui pousse */
const HYDRA_HEAD_SIZE = 90;
/** px : éclat d'une âme qui se sacrifie */
const SOUL_SACRIFICE_SIZE = 90;

export interface FeedbackDeps {
  readonly camera: Camera;
  readonly particles: ParticleSystem;
  readonly effects: EffectsSystem;
  readonly damageNumbers: DamageNumberSystem;
  /** Réglages lus à chaque fois : ils changent dans les Options en pleine partie */
  readonly settings: () => Settings;
  /** Bruitages ; absent (tests, simulation) : partie muette */
  readonly sfx?: SoundPlayer<SfxName>;
  /** Temps de partie (s) */
  readonly now: () => number;
}

/** Son propre à la forme de l'arme : super mutation d'abord, puis mutation */
function shapeSound(source: Weapon, event: 'fire' | 'hum' | 'souls'): SfxName | undefined {
  const id = source.mutation?.id;
  if (!id) return undefined;
  const own = source.superMutation ? SHAPE_SOUNDS[`super:${id}`]?.[event] : undefined;
  return own ?? SHAPE_SOUNDS[id]?.[event];
}

export class Feedback implements RunEvents {
  /** Aléatoire visuel des étincelles et des flammes d'aura */
  private readonly auraRng: Rng;
  /** Étincelles d'aura dues mais pas encore émises (fraction qui s'accumule d'une update à l'autre) */
  private auraSparkDebt = 0;
  /** Dernier moment où un rayon brûlait (temps de partie) */
  private humAt = -Infinity;

  constructor(
    private readonly deps: FeedbackDeps,
    seed: number,
  ) {
    this.auraRng = new Rng(seed ^ AURA_SEED_SALT);
  }

  /** Effets continus (étincelles des auras) : appelé à chaque update de la partie. */
  update(dt: number, weapons: readonly Weapon[], playerX: number, playerY: number): void {
    this.emitAuraSparks(dt, weapons, playerX, playerY);
    this.humBeams(weapons);
  }

  /** Rayon prismatique : bourdonnement tenu tant qu'il a une cible, qui monte avec sa charge */
  private humBeams(weapons: readonly Weapon[]): void {
    for (const w of weapons) {
      const { beam } = w;
      if (!beam || beam.mains === 0 || !beam.targets[0]) continue;
      const charge = Math.min(1, beam.heldFor / w.beamRampTime);
      this.humAt = this.deps.now();
      this.deps.sfx?.sustain?.(shapeSound(w, 'hum') ?? HUM_SOUND.name, 1 + HUM_SOUND.rise * charge);
    }
  }

  /** Retour visuel d'un impact : son, flash blanc et nombre de dégâts au-dessus de l'ennemi. */
  enemyHit(e: Enemy, damage: number, kind: HitKind, source: Weapon, reduction: number): void {
    // Bruitage selon l'arme (le poison n'en a pas : il tique sans arrêt). Une caisse ne fait
    // pas de bruit d'impact, seulement celui de sa casse.
    // (L'écho ne rejoue pas le bruit : il double déjà le coup qui l'a lancé.)
    if ((kind === 'direct' || kind === 'crit') && !e.type.prop) {
      // Orbes géants et planètes : un choc lourd
      const heavy = source.mutation?.id === 'giantOrbs';
      const name = heavy ? 'planet-hit' : HIT_SOUNDS[source.def.kind];
      if (name) this.sound(name);
    }
    const { damageNumbers } = this.deps;
    const showNumbers = this.deps.settings().damageNumbers; // réglage Options
    if (kind === 'poison') {
      // Poison : nombre vert, sans flash (sinon les empoisonnés clignoteraient sans arrêt).
      if (showNumbers) damageNumbers.spawn(e.x, e.y - e.type.radius, damage, STATUS.poisonColor);
      return;
    }
    // Pas de nouveau flash juste après le précédent : sous un gros DPS, l'ennemi resterait blanc.
    const now = this.deps.now();
    if (now - e.flashUntil >= ENEMY_FLASH_GAP) e.flashUntil = now + ENEMY_HIT_FLASH;
    // Critique : petite gerbe dorée, visible même sans les nombres de dégâts
    if (kind === 'crit') this.deps.particles.burst(e.x, e.y, PARTICLES.crit, PARTICLES.critColor);
    if (!showNumbers) return;
    if (kind === 'crit') {
      damageNumbers.spawnCrit(e.x, e.y - e.type.radius, damage);
      return;
    }
    if (kind === 'echo') {
      damageNumbers.spawnEcho(e.x, e.y - e.type.radius, damage);
      return;
    }
    // Coup bien réduit par la résistance : nombre gris (« cet ennemi encaisse ce type »).
    if (reduction >= RESISTED_NUMBERS.minReduction) {
      damageNumbers.spawn(e.x, e.y - e.type.radius, damage, RESISTED_NUMBERS.color);
    } else {
      damageNumbers.spawn(e.x, e.y - e.type.radius, damage);
    }
  }

  enemyKilled(e: Enemy): void {
    this.deathBurst(e);
    const boss = e.type.boss;
    this.sound(boss ? 'boss-death' : 'enemy-death');
    if (boss) this.shake('bossKill');
    else if (e.type.elite) this.shake('eliteKill');
  }

  crateBroken(x: number, y: number, radius: number): void {
    this.deps.effects.chestOpen(x, y, radius);
    this.deps.particles.burst(x, y, PARTICLES.crate, PARTICLES.crateColor);
    this.sound('crate-break');
  }

  playerHit(): void {
    this.shake('playerHit');
    this.sound('player-hurt');
  }

  levelUp(x: number, y: number): void {
    this.sound('level-up');
    // Anneau d'étincelles : il part au moment du level up, puis reprend après le choix.
    this.deps.particles.burst(
      x,
      y,
      PARTICLES.levelUp,
      PARTICLES.levelUpColor,
      PARTICLES.levelUp.count,
      true,
    );
  }

  gemsPicked(): void {
    this.sound('gem-pickup');
  }

  goldPicked(): void {
    this.sound('coin-pickup');
  }

  healed(): void {
    this.sound('heal');
  }

  bossCharge(): void {
    this.shake('bossCharge');
  }

  chargeWarning(typeId?: string): void {
    this.sound((typeId && CHARGE_WARNING_SOUNDS[typeId]) || 'boss-charge');
  }

  summonWarning(): void {
    this.sound('boss-summon');
  }

  gazeWarning(): void {
    this.sound('gaze-aim');
  }

  gazeFire(): void {
    this.shake('bossCharge');
    this.sound('gaze-fire');
  }

  /** Écrasement de l'Œil : grognement pendant l'annonce, puis choc au sol et anneau de choc */
  slamWarning(): void {
    this.sound('eye-slam-warn');
  }

  slamImpact(x: number, y: number, radius: number): void {
    this.deps.effects.explosion(x, y, radius, SLAM_TELEGRAPH.shockColor);
    this.sound('eye-slam');
    this.shake('bossCharge');
  }

  castWarning(typeId?: string): void {
    // Chaman : pas encore de son à lui, le grésillement de l'Éclair ; Champion : ses lames
    this.sound((typeId && CAST_WARNING_SOUNDS[typeId]) || 'chain-zap');
  }

  fuseLit(): void {
    // Grésillement de la mèche (pas encore de son à lui : celui de l'Éclair)
    this.sound('chain-zap');
  }

  /** Bête de feu : grognement puis saut */
  leapWarning(): void {
    this.sound('beast-leap');
  }

  leapLanded(x: number, y: number, radius: number): void {
    this.deps.effects.play('blast', x, y, radius * 2, 0);
    this.sound('beast-land');
    this.shake('bossCharge');
  }

  breathWarning(): void {
    this.sound('breath-inhale');
  }

  breathStart(): void {
    this.sound('breath-fire');
    this.shake('mineBlast');
  }

  /** Ulti lancé : son de l'ulti, secousse, anneau d'étincelles à sa couleur */
  ultiCast(x: number, y: number, sound: SfxName, color: string): void {
    this.sound(sound);
    this.shake('bossCharge');
    this.deps.particles.burst(x, y, PARTICLES.levelUp, color, PARTICLES.levelUp.count, true);
  }

  beastRage(): void {
    this.sound('beast-roar');
    this.shake('bossCharge');
  }

  /** Donjon du duel : portail, passage, Champion, victoire */
  portalOpened(): void {
    this.sound('portal-open');
  }

  /** La crypte apparaît : même grondement que le portail (son propre son : à venir) */
  questOpened(): void {
    this.sound('portal-open');
  }

  /** Défis des sanctuaires : départ, dalle atteinte, eau renversée, réussi, raté */
  challenge(event: ChallengeEvent, x: number, y: number): void {
    if (event === 'started') this.sound('champion-dash');
    if (event === 'step') this.sound('card-reveal');
    if (event === 'spilled') this.sound('bramble-grow');
    if (event === 'failed') this.sound('time-stop');
    if (event !== 'done') return;
    this.sound('duel-victory');
    this.deps.particles.burst(x, y, PARTICLES.levelUp, '#ffd54f');
  }

  /** Coffre scellé ouvert : la clé, ou une Mimique */
  chestOpened(key: boolean, x: number, y: number): void {
    this.sound('crate-break');
    if (!key) {
      this.sound('champion-roar');
      this.shake('playerHit');
      return;
    }
    this.sound('duel-victory');
    this.deps.particles.burst(x, y, PARTICLES.levelUp, '#ffd54f');
  }

  /** Rituel de la crypte : grondement au début, tremblement tant qu'on tient, puis le départ */
  ritual(event: 'started' | 'running' | 'cancelled' | 'done'): void {
    if (event === 'started') this.sound('storm-cloud');
    if (event === 'running') this.shake('ritual');
    if (event !== 'done') return;
    this.sound('duel-teleport');
    this.shake('bossKill');
  }

  /** Prince des démons : annonces, coups, effondrement de l'île */
  prince(event: PrinceEvent, x: number, y: number): void {
    this.sound(PRINCE_SOUNDS[event]);
    if (event === 'slash') this.shake('playerHit');
    if (event === 'hook' || event === 'sweep') this.shake('playerHit');
    if (event === 'burst' || event === 'shatter' || event === 'smite') this.shake('mineBlast');
    if (event === 'implode') this.shake('ogive');
    if (event !== 'phase' && event !== 'reborn') return;
    if (event === 'phase') this.sound('abyss-collapse');
    this.shake('bossKill');
    this.deps.particles.burst(x, y, PARTICLES.levelUp, '#ff4a3c', PARTICLES.levelUp.count, true);
  }

  /** Arrivée dans l'autre monde : il t'attendait */
  princeAppears(): void {
    this.sound('prince-roar');
  }

  princeDefeated(x: number, y: number): void {
    this.sound('prince-death');
    this.shake('bossKill');
    this.deps.particles.burst(x, y, PARTICLES.levelUp, '#ffd54f', PARTICLES.levelUp.count, true);
  }

  duelTeleport(): void {
    this.sound('duel-teleport');
  }

  bladeRainWarning(): void {
    this.sound('blade-rain');
  }

  bladeLanded(x: number, y: number, radius: number): void {
    this.deps.effects.play('clang', x, y, radius * 2, 0);
    this.sound('blade-land');
  }

  championPhase2(): void {
    this.sound('champion-roar');
    this.shake('bossCharge');
  }

  duelWon(): void {
    this.sound('duel-victory');
  }

  /** Ennemi exécuté (Guillotine) : la lame tombe, gerbe rouge, son (limité dans la horde) */
  executed(e: Enemy): void {
    this.deps.effects.execute(e.x, e.y, e.type.radius);
    this.deps.particles.burst(e.x, e.y, PARTICLES.execute, PARTICLES.executeColor);
    this.sound('guillotine');
  }

  /** Surcharge : étincelles sur une cible loin dans la chaîne */
  overloadSpark(x: number, y: number): void {
    this.deps.particles.burst(x, y, PARTICLES.overloadSpark, PARTICLES.overloadSparkColor);
  }

  /** Surcharge : une chaîne passe le 20e saut (son limité : une décharge peut en lancer 5) */
  overload(): void {
    this.sound('overload');
  }

  fireworks(): void {
    this.sound('firework');
  }

  sunReturn(): void {
    this.sound('solar-return');
  }

  /** Ogive : boule de feu géante, anneau de choc, gros tremblement, détonation grave */
  ogive(x: number, y: number, radius: number): void {
    // Pas `effect('blast')` : il jouerait aussi le son et le tremblement d'une mine normale.
    this.deps.effects.play('blast', x, y, radius * 2, 0);
    this.deps.effects.explosion(x, y, radius, OGIVE_LOOK.shockColor);
    this.shake('ogive');
    this.sound('ogive-boom');
  }

  /** Ouragan d'acier : une tornade part (souffle qui monte) */
  tornado(): void {
    this.sound('tornado-gust');
  }

  /** Ouragan éveillé : deux tornades n'en font plus qu'une, géante */
  tornadoMerge(x: number, y: number, radius: number): void {
    this.deps.effects.explosion(x, y, radius, '#b0e0ff');
    this.sound('tornado-gust');
    this.shake('chasm');
  }

  /** Aurore éveillée : un ennemi tué éclate en lumière */
  lightBurst(x: number, y: number, radius: number): void {
    this.deps.effects.explosion(x, y, radius, '#fff2c0');
    this.deps.particles.burst(x, y, PARTICLES.overloadSpark, '#ffe27a');
    this.sound('light-burst');
  }

  /** Garde : le bouclier vient de bloquer un coup */
  guardBlocked(x: number, y: number): void {
    this.deps.effects.play('shockRing', x, y, GUARD_LOOK.blockSize);
    this.sound('guard-block');
  }

  /** Comète : la boule s'écrase (l'effet du météore a commencé à sa chute) */
  cometCrash(): void {
    this.sound('comet-crash');
    this.shake('comet');
  }

  /** Hydre : une tête pousse aux pieds du joueur */
  hydraHead(x: number, y: number): void {
    this.deps.effects.play('tendrils', x, y, HYDRA_HEAD_SIZE);
    this.sound('hydra-grow');
  }

  /** Ogive éveillée : elle aspire tout avant d'exploser */
  ogivePull(): void {
    this.sound('ogive-pull');
  }

  /** Forêt vivante éveillée : une ronce éclate */
  thorns(x: number, y: number): void {
    this.deps.particles.burst(x, y, PARTICLES.shatter, THORN_LOOK.light);
    this.sound('spike-place');
  }

  /** Jugement éveillé : toutes les zones frappées à la fois */
  stormBurst(): void {
    this.sound('thunder');
    this.shake('comet');
  }

  /** Hydre, Système solaire éveillés : une boule s'écrase au bout de sa ruée */
  rushHit(x: number, y: number, radius: number, fx: OneShotName): void {
    this.deps.effects.play(fx, x, y, radius * 2);
    // La ruée des lunes et celle de l'Hydre se reconnaissent à leur effet
    this.sound(fx === 'magicHit' ? 'moon-crash' : 'flail-hit');
    this.shake('explosion');
  }

  /** Surcharge éveillée : la foudre tombe là où la chaîne s'arrête */
  overloadBlast(x: number, y: number, radius: number): void {
    this.deps.effects.play('strike', x, y, radius);
    this.deps.effects.play('shockRing', x, y, radius * 2);
    this.sound('thunder');
    this.shake('comet');
  }

  /** Armée des morts éveillée : une âme encaisse le coup à la place du joueur */
  soulSacrificed(x: number, y: number): void {
    this.deps.effects.play('shadowBurst', x, y, SOUL_SACRIFICE_SIZE);
    this.sound('guard-block');
  }

  /** Zéro absolu éveillé : un ennemi gelé part en glissade */
  iceBowl(x: number, y: number): void {
    this.deps.particles.burst(x, y, PARTICLES.shatter, PARTICLES.shatterColor);
    this.sound('ice-bowl');
  }

  /** Zénith : la colonne de lumière touche le sol (l'effet du pack est parti avant elle) */
  zenith(x: number, y: number, radius: number): void {
    this.deps.effects.explosion(x, y, radius, '#ffe27a');
    this.shake('zenith');
    this.sound('zenith');
  }

  /** Faux des âmes : des âmes partent */
  soulFreed(source: Weapon): void {
    this.sound(shapeSound(source, 'souls') ?? 'soul-free');
  }

  /** Moissonneuse : une âme explose */
  soulBurst(x: number, y: number, radius: number): void {
    this.effect('shadowBurst', x, y, radius * 2);
    this.sound('soul-burst');
  }

  /** La Faucheuse : la faux géante */
  reaper(): void {
    this.shake('reaper');
    this.sound('reaper');
  }

  /** Un boss lâche une arme rare */
  rareWeaponFound(): void {
    this.sound('card-reveal');
  }

  /** Une relique se pose : colonne de lumière, ou explosion d'ombre */
  relicDropped(x: number, y: number, light: boolean): void {
    const { beamSize, shadowSize } = RELIC_LOOK;
    if (light) this.deps.effects.play('divineBeam', x, y, beamSize);
    else this.deps.effects.play('shadowBurst', x, y, shadowSize);
    this.sound('relic-beam');
    this.shake('eliteKill');
  }

  /** Une crevasse se referme : la Faille gronde, le Gouffre claque (il blesse) */
  riftClosed(source: Weapon): void {
    if (!source.superMutation?.chasm) {
      this.sound('rift-close');
      return;
    }
    this.sound('chasm-close');
    this.shake('chasm');
  }

  /** Tempête de fer : une hache ricoche (tintement métallique, quelques voix au plus) */
  ricochet(): void {
    this.sound('iron-ricochet');
  }

  /** Baliste : le carreau éclate (explosion des Mines à sa taille, poussière, choc sourd) */
  ballista(x: number, y: number, radius: number): void {
    this.deps.effects.play('blast', x, y, radius * 2, 0);
    this.deps.effects.explosion(x, y, radius, BALLISTA_LOOK.shockColor);
    this.shake('ballista');
    this.sound('ballista-burst');
  }

  /** Percée céleste : le coup qui traverse l'écran (tintement clair par-dessus le coup d'épée) */
  celestial(): void {
    this.sound('celestial-pierce');
  }

  /** Forêt vivante : une ronce repousse sur un ennemi tué (craquement de bois) */
  brambleGrow(): void {
    this.sound('bramble-grow');
  }

  /** Ciel de flèches : une pluie commence (nuée de flèches qui sifflent) */
  arrowRain(): void {
    this.sound('arrow-rain');
  }

  /** Jugement : le nuage d'orage arrive au-dessus du joueur */
  stormCloud(): void {
    this.sound('storm-cloud');
  }

  /** Zéro absolu : un gelé éclate (cristaux dessinés, éclats de glace, verre qui casse) */
  shatter(x: number, y: number, radius: number): void {
    this.deps.effects.explosion(x, y, radius, PARTICLES.shatterColor, 'ice');
    this.deps.particles.burst(x, y, PARTICLES.shatter, PARTICLES.shatterColor);
    this.sound('ice-shatter');
  }

  /** Une carte de super mutation se révèle */
  superCardRevealed(): void {
    this.sound('card-reveal');
  }

  /** Objets rares des caisses */
  rarePurse(): void {
    this.sound('purse');
  }

  rareMagnet(): void {
    this.sound('magnet-pull');
  }

  rareBomb(x: number, y: number): void {
    // Gerbe de l'explosion des Mines, à la taille de l'écran ; gros tremblement
    this.deps.effects.play('blast', x, y, BOMB_BLAST_SIZE, 0);
    this.deps.particles.burst(
      x,
      y,
      PARTICLES.rareBomb,
      PARTICLES.rareBombColor,
      PARTICLES.rareBomb.count,
      true,
    );
    this.sound('screen-bomb');
    this.shake('bossKill');
  }

  rareTimeStop(): void {
    this.sound('time-stop');
  }

  kamikazeBlast(x: number, y: number, radius: number): void {
    // Même explosion que les Mines (effet, son, tremblement), à la taille du cercle annoncé.
    this.effect('blast', x, y, radius * 2);
  }

  explosion(x: number, y: number, radius: number, color: string, look?: BurstLookName): void {
    this.deps.effects.explosion(x, y, radius, color, look);
    this.shake('explosion');
    this.sound('bolt-burst');
  }

  auraPulse(x: number, y: number, radius: number): void {
    this.emitPulseFlames(x, y, radius);
    this.shake('auraPulse');
    this.sound('bolt-burst');
  }

  slash(x: number, y: number, angle: number, arc: number, range: number, color: string): void {
    this.deps.effects.slash(x, y, angle, arc, range, color);
    this.sound('sword-slash');
  }

  thrust(
    x: number,
    y: number,
    angle: number,
    arc: number,
    range: number,
    look: ThrustLookName,
  ): void {
    this.deps.effects.thrust(x, y, angle, arc, range, look);
    this.sound('sword-slash');
  }

  effect(name: OneShotName, x: number, y: number, size: number, angle = 0): void {
    this.deps.effects.play(name, x, y, size, angle);
    // Les grosses explosions se sentent et s'entendent ; les étincelles restent discrètes.
    if (name === 'blast') {
      this.shake('mineBlast');
      this.sound('mine-boom');
    } else if (name === 'strike') {
      this.sound('thunder');
    }
  }

  fired(source: Weapon): void {
    const def = source.def;
    if (def.kind === 'shockwave') this.shake(source.mutation?.quake ? 'quake' : 'hammer');
    // En plus du coup de marteau, à chaque cercle
    if (source.superMutation?.cataclysm) this.sound('cataclysm-wave');
    else if (source.mutation?.quake) this.sound('quake-boom');
    if (source.mutation?.crevasse) this.sound('rift-open'); // en plus du coup de marteau
    if (source.superMutation?.lance) {
      this.sound('void-lance');
      return;
    }
    if (source.superMutation?.ballista) {
      this.sound('ballista-shot');
      return;
    }
    if (source.superMutation?.belt) {
      this.sound('rune-belt');
      return;
    }
    // Le rayon qui change de cible ne se rallume pas
    if (def.kind === 'beam' && this.deps.now() - this.humAt < HUM_SOUND.silence) return;
    const arrow = def.kind === 'projectile' && def.look === 'arrow';
    const name = shapeSound(source, 'fire') ?? (arrow ? ARROW_FIRE_SOUND : FIRE_SOUNDS[def.kind]);
    if (name) this.sound(name);
  }

  uiClick(): void {
    this.sound('ui-click');
  }

  /** Bruitage (réglages et limites dans data/audio.ts). */
  private sound(name: SfxName): void {
    this.deps.sfx?.play(name);
  }

  /** Choc qui fait trembler l'écran (voir SHAKE_EVENTS dans data/feel.ts). */
  private shake(event: keyof typeof SHAKE_EVENTS): void {
    const { amount, cap } = SHAKE_EVENTS[event];
    this.deps.camera.addTrauma(amount, cap);
  }

  /** Éclats à la couleur du monstre : plus il est gros, plus il y en a ; une gerbe pour le boss. */
  private deathBurst(e: Enemy): void {
    const particles = this.deps.particles;
    if (e.type.boss) {
      particles.burst(e.x, e.y, PARTICLES.bossDeath, e.type.color);
      return;
    }
    const d = PARTICLES.death;
    particles.burst(e.x, e.y, d, e.type.color, d.count + Math.round(e.type.radius * d.perRadius));
  }

  /** Onde de la Fournaise : des flammes jaillissent de toute la zone. */
  private emitPulseFlames(x: number, y: number, radius: number): void {
    const f = AURA_PULSE;
    const rng = this.auraRng;
    for (let i = 0; i < f.flames; i++) {
      // Point au hasard dans le disque (racine carrée : réparti partout, pas tassé au centre).
      const a = rng.range(0, Math.PI * 2);
      const d = Math.sqrt(rng.next()) * radius;
      const color = f.flameColors[rng.int(0, f.flameColors.length - 1)] ?? f.flameColors[1];
      this.deps.particles.spawn(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        rng.range(-f.flameSpread, f.flameSpread),
        -f.flameRise * rng.range(0.6, 1),
        f.flameSize,
        f.flameLife * rng.range(0.6, 1),
        color,
      );
    }
  }

  /** Étincelles qui montent de l'intérieur des auras (celles qui ont une apparence AURA_LOOKS). */
  private emitAuraSparks(dt: number, weapons: readonly Weapon[], px: number, py: number): void {
    const rng = this.auraRng;
    for (const w of weapons) {
      if (w.def.kind !== 'aura') continue;
      const look = AURA_LOOKS[w.mutation?.id ?? w.def.id];
      if (!look) continue;
      this.auraSparkDebt += look.sparksPerSecond * dt;
      while (this.auraSparkDebt >= 1) {
        this.auraSparkDebt -= 1;
        // Point au hasard dans le disque (racine carrée : répartition uniforme, pas tassée au centre).
        const a = rng.range(0, Math.PI * 2);
        const d = Math.sqrt(rng.next()) * w.radius;
        this.deps.particles.spawn(
          px + Math.cos(a) * d,
          py + Math.sin(a) * d,
          rng.range(-15, 15),
          -look.sparkRise * rng.range(0.7, 1),
          look.sparkSize,
          look.sparkLife * rng.range(0.6, 1),
          look.sparkColor,
        );
      }
    }
  }
}
