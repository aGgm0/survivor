// Dessin du monde de la partie (sol, ennemis, armes, effets). Sorti de GameScene : la scène
// garde les règles, ce fichier ne fait que lire l'état et dessiner (voir CLAUDE.md § 4).

import type { Camera } from '../../core/Camera';
import type { EffectSheet } from '../../core/EffectSheet';
import {
  renderMirrorEyes,
  renderRebirth,
  renderSpellsAbove,
  renderSpellsGround,
} from './princeSpells';
import { clamp, lerp, Rng } from '../../core/math';
import type { Pool } from '../../core/Pool';
import { frameAt, type SpriteAtlas } from '../../core/SpriteAtlas';
import { RESIST_TYPES, type ResistType } from '../../data/combat';
import { ENEMY_TYPES, ENEMY_TYPE_LIST } from '../../data/enemies';
import {
  CHARGE_TELEGRAPH,
  FUSE_TELEGRAPH,
  GAZE_LOOK,
  GUARD_LOOK,
  HP_BARS,
  LEAP_TELEGRAPH,
  SLAM_TELEGRAPH,
  SUMMON_TELEGRAPH,
  TIME_STOP_LOOK,
  ROOT_LOOK,
  ICE_SLIDE_LOOK,
  ABYSS_LOOK,
} from '../../data/feel';
import {
  ENEMY_ANIM_OFFSET,
  ENEMY_IDLE_SPEED,
  ENEMY_SPRITES,
  enemySprite,
  poseOf,
  FROZEN_TINT,
  LIT_ALPHA,
  LIT_TINT,
  HIT_FLASH_TINT,
  type EffectName,
  type SpriteDef,
} from '../../data/sprites';
import { BOSS_ABILITIES } from '../../data/waves';
import type { GazeDef } from '../../data/enemies';
import type { Enemy } from '../../entities/Enemy';
import type { Player } from '../../entities/Player';
import type { Projectile } from '../../entities/Projectile';
import type { Weapon } from '../../entities/Weapon';
import { drawHpBar, hpBarHeight, type HpBarSkin } from './hpBar';
import { chargeDistance, chargeWindup, gazeBeamOffset } from '../../systems/BossAbilitySystem';
import { square, type EnemyShotSystem } from '../../systems/EnemyShotSystem';
import { isRearing, type FireAbilitySystem } from '../../systems/FireAbilitySystem';
import type { GroundFireSystem } from '../../systems/GroundFireSystem';
import type { DuelAbilitySystem } from '../../systems/DuelAbilitySystem';
import type { DamageNumberSystem } from '../../systems/DamageNumberSystem';
import type { EffectsSystem } from '../../systems/EffectsSystem';
import type { GemSystem } from '../../systems/GemSystem';
import type { ParticleSystem } from '../../systems/ParticleSystem';
import type { PickupSystem } from '../../systems/PickupSystem';
import { drawIceBlock } from '../../weapons/frostFloor';
import { behaviorOf } from '../../weapons/registry';
import { prepareSolarNova } from '../../weapons/solarNova';
import type { WeaponRenderContext } from '../../weapons/WeaponBehavior';
import { dangerFill, drawDangerCircle, drawEmberRing, strokeOutline } from './embers';
import type { PrinceAbilitySystem } from '../../systems/PrinceAbilitySystem';
import type { Abyss } from './Abyss';
import { AbyssRenderer, renderPrinceAbove, renderPrinceGround } from './abyssRender';
import type { Duel } from './Duel';
import type { RareRelic } from './RareRelic';
import { renderArena, renderPortal, renderPortalGround } from './duelRender';
import type { Quest } from './Quest';
import { CryptRenderer } from './cryptRender';
import {
  renderBuildings,
  renderCarriedWater,
  renderCryptRoof,
  renderQuestArrows,
  renderQuestText,
  renderRitualVeil,
} from './questRender';
import type { FloorDef } from '../../data/stages';
import { buildFloor } from '../floor';

/** px entre deux lignes de la grille de fond */
const GRID_SIZE = 64;
const GRID_COLOR = '#2c2c3d';
const HITBOX_COLOR = '#00e5ff';

/** Opacité du flash sur les sprites */
const ENEMY_FLASH_ALPHA = 0.65;
/** Opacité du bleu glacé sur un ennemi gelé par le Zéro absolu (on voit encore le monstre) */
const FROZEN_ALPHA = 0.6;
const ENEMY_FLASH_COLOR = '#ffffff';

/** Constante quelconque pour dériver la seed du tirage des dalles du sol de celle du jeu. */
const FLOOR_SEED_SALT = 0x85ebca6b;

/** Calque de dessin des armes */
type WeaponLayer = 'floor' | 'ground' | 'above';

/** Mini-boss : anneau doré pulsant (réglages purement visuels) */
const ELITE_LOOK = {
  ringColor: '#ffd54f',
  ringWidth: 3,
  ringGap: 5,
  ringPulse: 4,
  pulseSpeed: 6,
} as const;

/**
 * Ce que le rendu lit dans la partie : rien d'autre ne lui est accessible. Les pools ont encore
 * leurs méthodes (acquire, release) : la règle « render() ne modifie rien » reste à respecter.
 */
export interface WorldView {
  readonly player: Player;
  readonly camera: Camera;
  readonly enemies: Pool<Enemy>;
  readonly weapons: readonly Weapon[];
  /** Arme temporaire de l'ulti en cours (0 ou 1) */
  readonly ultiWeapons?: readonly Weapon[];
  readonly projectiles: Pool<Projectile>;
  readonly gems: GemSystem;
  readonly pickups: PickupSystem;
  readonly particles: ParticleSystem;
  readonly effects: EffectsSystem;
  readonly damageNumbers: DamageNumberSystem;
  /** Sorts des Chamans et projectiles ennemis */
  readonly enemyShots: EnemyShotSystem;
  /** Flammes au sol qui brûlent le joueur (Kamikaze élite) */
  readonly groundFires: GroundFireSystem;
  /** Bonds et souffles de la Bête de feu */
  readonly fireAbilities: FireAbilitySystem;
  /** Pluie de lames du Champion */
  readonly duelAbilities: DuelAbilitySystem;
  /** Temps de partie (s) : animations, clignotements */
  readonly runTime: number;
  /** Donjon du duel (portail, arène) et temps de partie sans le duel (fermeture du portail) */
  readonly duel: Duel;
  /** Autre monde du cran IV, et les attaques de son boss */
  readonly abyss: Abyss;
  readonly prince: PrinceAbilitySystem;
  /** Dans l'arène ou l'autre monde : rien du donjon n'est dessiné */
  readonly isAway: boolean;
  /** Arme rare lâchée par un boss, au sol */
  readonly relic: RareRelic;
  /** Crypte et sanctuaires (cran IV) */
  readonly quest: Quest;
  readonly stageTime: number;
  /** s d'arrêt du temps restantes (Sablier) ; 0 hors arrêt */
  readonly timeStopLeft: number;
}

/** Icône de résistance de chaque type de dégâts (bouclier gris, bouclier bleu) */
export type ResistIcons = Readonly<Record<ResistType, CanvasImageSource>> & {
  /** Boucliers à flèche rouge : résistance baissée par Brise-armure (absents : boucliers normaux) */
  readonly down?: Readonly<Record<ResistType, CanvasImageSource>>;
};

/** Ressources graphiques (absentes dans les tests ou avant chargement : formes simples). */
export interface WorldRendererDeps {
  readonly sprites: SpriteAtlas | null;
  readonly fx: SpriteAtlas | null;
  readonly effects: Readonly<Partial<Record<EffectName, EffectSheet>>> | null;
  /** Cadre et remplissage des barres de PV (pack Dark Ages) ; null : rectangles */
  readonly hpBars: HpBarSkin | null;
  /** Boucliers des résistances au-dessus des élites ; null : rien */
  readonly resistIcons: ResistIcons | null;
  /** Icônes dessinées comme sprites d'armes (Guillotine) ; null : sprites du pack */
  readonly weaponIcons?: ReadonlyMap<string, CanvasImageSource> | null;
  /** Lu à chaque frame : l'overlay F3 peut l'allumer en cours de partie */
  readonly showHitboxes: () => boolean;
  /** Sol du niveau joué */
  readonly floor: FloorDef;
}

/** Le Prince tel qu'affiché : place, bouclier, image de sa pose d'attaque */
interface PrinceView {
  readonly x: number;
  readonly y: number;
  readonly shielded: boolean;
  readonly frame: number;
}

export class WorldRenderer {
  /** Image du sol (dalles tirées au hasard), préparée une fois ; null = pas de sprites, grille */
  private readonly floorTiles: HTMLCanvasElement | null;
  /** Motif répété tiré de `floorTiles`, créé au premier rendu (il faut le contexte du canvas) */
  private floorPattern: CanvasPattern | null = null;
  private crypt: CryptRenderer | null = null;
  private abyssWorld: AbyssRenderer | null = null;
  /** Contexte de dessin passé aux armes : un seul objet, mis à jour à chaque rendu */
  private readonly weaponContext: WeaponRenderContext;

  constructor(
    private readonly world: WorldView,
    private readonly deps: WorldRendererDeps,
    seed: number,
  ) {
    this.floorTiles = deps.sprites
      ? buildFloor(deps.sprites, new Rng(seed ^ FLOOR_SEED_SALT), deps.floor)
      : null;
    prepareSolarNova();
    this.weaponContext = {
      alpha: 0,
      playerX: 0,
      playerY: 0,
      time: 0,
      fx: deps.fx,
      sprites: deps.sprites,
      effects: deps.effects,
      projectiles: world.projectiles,
      weaponIcons: deps.weaponIcons ?? null,
      isOnScreen: (x, y, r) => this.isOnScreen(x, y, r),
    };
  }

  render(ctx: CanvasRenderingContext2D, alpha: number): void {
    // La caméra est un réglage d'affichage, pas de l'état de jeu : la placer ici
    // sur la position interpolée évite que le joueur "tremble" par rapport au décor.
    this.world.camera.lookAt(this.world.player.renderX(alpha), this.world.player.renderY(alpha));

    this.world.camera.begin(ctx);
    this.renderGrid(ctx);
    if (!this.world.isAway) {
      const { camera, quest, runTime } = this.world;
      const { sprites } = this.deps;
      // Peinte à son apparition seulement : la plupart des parties n'ont pas de crypte
      if (quest.isOpen && sprites) this.crypt ??= new CryptRenderer(sprites);
      renderBuildings(ctx, camera, quest, sprites, this.crypt, runTime);
      // L'autre monde se peint pendant le rituel : pas d'à-coup à la téléportation
      if (quest.ritualProgress > 0 && sprites) {
        this.abyssWorld ??= new AbyssRenderer();
        this.abyssWorld.prepare(ABYSS_LOOK.prepareBudget);
      }
    }
    if (this.world.abyss.inside && this.deps.sprites) {
      this.abyssWorld ??= new AbyssRenderer();
      this.abyssWorld.render(ctx, this.world.camera, this.world.abyss, this.world.runTime);
    }
    if (this.world.duel.inArena) renderArena(ctx, this.world.camera, this.world.runTime);
    this.renderWeapons(ctx, alpha, 'floor'); // ronces : avec le décor, sous tout ce qu'on doit lire
    const { duel, stageTime: portalTime, runTime: portalClock } = this.world;
    if (!this.world.isAway) renderPortalGround(ctx, duel, portalTime, portalClock);
    this.world.effects.renderChests(ctx, this.world.camera); // sous l'objet qu'ils lâchent
    // Les gemmes sont au sol : dessinées sous les ennemis.
    this.world.gems.render(ctx, alpha, this.world.camera, this.deps.fx);
    this.world.pickups.render(ctx, alpha, this.world.camera, this.deps.sprites, this.world.runTime);
    this.renderWeapons(ctx, alpha, 'ground'); // auras : au sol, sous les ennemis
    this.world.groundFires.render(ctx, this.world.camera, this.deps, this.world.runTime);
    this.renderBossTelegraphs(ctx, alpha); // au sol aussi : la zone à éviter
    this.world.fireAbilities.render(
      ctx,
      this.world.camera,
      this.deps,
      this.world.enemies,
      this.world.runTime,
    );
    this.world.duelAbilities.render(ctx, this.world.camera, this.world.runTime);
    this.renderFuseTelegraphs(ctx, alpha);
    const boss = this.princeAt(alpha);
    if (boss) {
      const { prince, abyss, runTime } = this.world;
      renderPrinceGround(ctx, prince, this.deps, boss, runTime);
      renderSpellsGround(ctx, prince, boss, abyss.radius, runTime);
      // Pendant les Reflets ou l'Éclipse, ses flammes le trahiraient
      if (prince.attack !== 'mirrors' && prince.attack !== 'eclipse')
        renderRebirth(ctx, prince, boss, runTime);
      if (prince.attack === 'mirrors') this.renderMirrors(ctx, boss, alpha);
    }
    this.renderEnemies(ctx, alpha);
    if (boss) {
      const { prince, abyss, runTime } = this.world;
      renderPrinceAbove(ctx, prince, boss, runTime);
      renderSpellsAbove(ctx, prince, boss, abyss.radius, runTime);
      if (prince.attack === 'mirrors') {
        const feet = boss.y + ENEMY_TYPES.demonPrince.radius;
        const scale = ENEMY_SPRITES.demonPrince?.scale ?? 3;
        const mirrored = boss.x > this.world.player.renderX(alpha);
        renderMirrorEyes(ctx, boss.x, feet, scale, mirrored, boss.frame, true, runTime);
      }
    }
    this.renderCasts(ctx, alpha); // orbe au bout du bâton, par-dessus le Chaman
    this.renderGazes(ctx, alpha); // le regard part de l'œil : par-dessus le corps du boss
    this.world.particles.render(ctx, alpha, this.world.camera); // éclats par-dessus les corps, sous le joueur
    this.renderEliteRings(ctx, alpha);
    this.renderEliteBars(ctx, alpha);
    if (!this.world.isAway) {
      const { camera, quest, player, runTime } = this.world;
      renderCryptRoof(ctx, camera, quest, this.crypt, player, runTime);
    }
    if (!this.world.isAway) {
      const { relic, camera, runTime, stageTime } = this.world;
      renderPortal(ctx, camera, this.world.duel, stageTime, runTime);
      relic.render(ctx, camera, this.deps.weaponIcons ?? null, runTime);
    }
    this.renderTimeStop(ctx);
    this.renderGuard(ctx, alpha);
    this.world.player.render(ctx, alpha, this.deps.sprites);
    const { player, quest, runTime } = this.world;
    renderCarriedWater(
      ctx,
      quest,
      this.deps.sprites,
      player.renderX(alpha),
      player.renderY(alpha),
      runTime,
    );
    this.renderPlayerBar(ctx, alpha);
    this.renderWeapons(ctx, alpha, 'above'); // orbes, projectiles
    this.world.enemyShots.render(ctx, alpha, this.world.camera);
    this.world.effects.render(ctx, this.world.camera);
    this.world.damageNumbers.render(ctx, alpha, this.world.camera);
    // Par-dessus tout : on doit les voir à travers la horde
    if (!this.world.isAway) {
      const { camera, quest, stageTime, runTime } = this.world;
      renderQuestArrows(ctx, camera, quest, stageTime, runTime);
      renderQuestText(ctx, camera, quest, this.world.player, runTime);
    }
    if (this.world.abyss.state === 'won')
      renderQuestText(ctx, this.world.camera, quest, player, runTime);
    renderRitualVeil(ctx, this.world.camera, quest, runTime); // le flash continue de l'autre côté
    if (this.deps.showHitboxes()) this.renderHitboxes(ctx, alpha);
    this.world.camera.end(ctx);
  }

  /** Le Prince des démons là où il est dessiné, null hors de l'autre monde. */
  private princeAt(alpha: number): PrinceView | null {
    if (!this.world.abyss.inside) return null;
    for (const e of this.world.enemies.items) {
      if (e.active && e.type === ENEMY_TYPES.demonPrince)
        return {
          x: e.renderX(alpha),
          y: e.renderY(alpha),
          shielded: e.shielded,
          frame: Math.max(0, e.attackFrame),
        };
    }
    return null;
  }

  /** Reflets : les faux Princes, yeux éteints. Ceux du vrai brûlent (dessinés avec ses griffes). */
  private renderMirrors(ctx: CanvasRenderingContext2D, boss: PrinceView, alpha: number): void {
    const { prince, player } = this.world;
    const sprites = this.deps.sprites;
    const look = sprites && this.enemyLook('demonPrince', sprites);
    const type = ENEMY_TYPES.demonPrince;
    const anim = look && sprites.animation(poseOf(look, true, false).idle);
    const frame = anim?.[boss.frame];
    for (const m of prince.mirrors) {
      if (!look || !frame) {
        ctx.fillStyle = type.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, type.radius, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const mirrored = m.x > player.renderX(alpha);
      sprites.draw(ctx, frame, m.x, m.y + type.radius, look.scale, mirrored, look.tint);
      renderMirrorEyes(ctx, m.x, m.y + type.radius, look.scale, mirrored, boss.frame, false, 0);
    }
  }

  /** Voile bleu de l'arrêt du temps, sur tout ce qui est déjà dessiné (pas sur le joueur). */
  private renderTimeStop(ctx: CanvasRenderingContext2D): void {
    const left = this.world.timeStopLeft;
    if (left <= 0) return;
    const cam = this.world.camera;
    ctx.save();
    ctx.globalAlpha = TIME_STOP_LOOK.alpha * Math.min(1, left / TIME_STOP_LOOK.fadeOut);
    ctx.fillStyle = TIME_STOP_LOOK.color;
    ctx.fillRect(cam.left, cam.top, cam.right - cam.left, cam.bottom - cam.top);
    ctx.restore();
  }

  /** Barre de PV au-dessus des mini-boss : on suit leur combat au milieu de la horde. */
  private renderEliteBars(ctx: CanvasRenderingContext2D, alpha: number): void {
    const skin = this.deps.hpBars;
    const items = this.world.enemies.items;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      // Pas le boss : sa barre est en haut de l'écran (HUD), une seule barre suffit.
      if (!e?.active || !(e.type.elite || e.type.flees)) continue;
      const look = HP_BARS.elite;
      const x = e.renderX(alpha);
      const y = e.renderY(alpha);
      // Au-dessus de la tête (le sprite dépasse la hitbox vers le haut).
      const barY = this.enemyTop(e, y) - look.offset - hpBarHeight(skin, look.scale);
      if (!this.isOnScreen(x, y, Math.max(y - barY, look.width / 2))) continue;
      drawHpBar(ctx, skin, x, barY, look.width, look.scale, e.hp / e.maxHp, e.hpTrail / e.maxHp);
      this.renderResistIcons(ctx, e, x - look.width / 2, barY + hpBarHeight(skin, look.scale) / 2);
    }
  }

  /**
   * Boucliers des résistances d'un élite, à gauche de sa barre de PV (un par type auquel il
   * résiste) : on voit de loin qu'il faut changer de type de dégâts.
   */
  private renderResistIcons(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    barLeft: number,
    barMidY: number,
  ): void {
    const icons = this.deps.resistIcons;
    const resistances = e.resistances;
    if (!icons || !resistances) return;
    const { size, gap } = HP_BARS.resistIcon;
    let x = barLeft - gap - size;
    // Dernier type le plus près de la barre : on dessine de droite à gauche.
    for (let i = RESIST_TYPES.length - 1; i >= 0; i--) {
      const type = RESIST_TYPES[i];
      if (!type || (resistances[type] ?? 0) <= 0) continue;
      const broken = e.armorBroken(this.world.runTime) > 0;
      const icon = broken && icons.down ? icons.down[type] : icons[type];
      ctx.drawImage(icon, Math.round(x), Math.round(barMidY - size / 2), size, size);
      x -= size + gap;
    }
  }

  /** Garde : carrés dorés qui tournent autour du joueur quand le bouclier est prêt. */
  private renderGuard(ctx: CanvasRenderingContext2D, alpha: number): void {
    const { player } = this.world;
    const { guard } = player;
    const { protecting } = guard;
    if (player.isDead || (!guard.ready && !protecting)) return;
    const { dots, spin, color } = GUARD_LOOK;
    const radius = protecting ? GUARD_LOOK.protectRadius : GUARD_LOOK.radius;
    const size = protecting ? GUARD_LOOK.protectSize : GUARD_LOOK.size;
    ctx.globalAlpha = protecting ? 1 : GUARD_LOOK.alpha;
    ctx.fillStyle = color;
    for (let i = 0; i < dots; i++) {
      const a = this.world.runTime * spin + (i / dots) * Math.PI * 2;
      ctx.fillRect(
        Math.round(player.renderX(alpha) + Math.cos(a) * radius - size / 2),
        Math.round(player.renderY(alpha) + Math.sin(a) * radius - size / 2),
        size,
        size,
      );
    }
    ctx.globalAlpha = 1;
  }

  /** Petite barre sous le joueur, seulement s'il a perdu des PV (le HUD donne le chiffre exact). */
  private renderPlayerBar(ctx: CanvasRenderingContext2D, alpha: number): void {
    const p = this.world.player;
    if (p.deathScale < 1) return; // mort : la barre vide sous un perso qui disparaît
    if (p.hpTrail >= p.maxHp && p.hp >= p.maxHp) return;
    const look = HP_BARS.player;
    const y = p.renderY(alpha) + p.radius + look.offset;
    drawHpBar(
      ctx,
      this.deps.hpBars,
      p.renderX(alpha),
      y,
      look.width,
      look.scale,
      p.hp / p.maxHp,
      p.hpTrail / p.maxHp,
    );
  }

  /** Anneau doré qui pulse autour des mini-boss : on les repère au milieu de la horde. */
  private renderEliteRings(ctx: CanvasRenderingContext2D, alpha: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.world.runTime * ELITE_LOOK.pulseSpeed);
    ctx.strokeStyle = ELITE_LOOK.ringColor;
    ctx.lineWidth = ELITE_LOOK.ringWidth;
    ctx.globalAlpha = 0.5 + 0.5 * pulse;
    ctx.beginPath();
    for (const e of this.world.enemies.items) {
      if (!e.active || !e.type.elite) continue;
      const x = e.renderX(alpha);
      const y = e.renderY(alpha);
      const r = e.type.radius + ELITE_LOOK.ringGap + pulse * ELITE_LOOK.ringPulse;
      if (!this.isOnScreen(x, y, r)) continue;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /**
   * Annonces des capacités de boss : chevrons pixel sur la trajectoire de la charge, anneau de
   * braises violettes pour l'invocation. Lisibles même en pleine horde : c'est ce qui permet
   * d'esquiver.
   */
  private renderBossTelegraphs(ctx: CanvasRenderingContext2D, alpha: number): void {
    const summon = BOSS_ABILITIES.summon;
    const now = this.world.runTime;
    for (const e of this.world.enemies.items) {
      // Boss et Chargeurs (même annonce de charge)
      if (!e.active || (!e.type.boss && !e.type.charges)) continue;
      const x = e.renderX(alpha);
      const y = e.renderY(alpha);
      if (e.chargeState === 'windup') {
        const windup = chargeWindup(e);
        const progress = clamp(1 - (e.chargeUntil - now) / windup, 0, 1);
        this.renderChargeTelegraph(ctx, e, x, y, progress);
      }
      if (e.slamState === 'windup') this.renderSlamTelegraph(ctx, e, x, y, now);
      if (e.summonAt > 0) {
        const progress = clamp(1 - (e.summonAt - now) / summon.cast, 0, 1);
        const t = SUMMON_TELEGRAPH;
        const r = summon.radius * lerp(t.startScale, 1, progress) + e.type.radius;
        drawEmberRing(ctx, x, y, r, t.look, this.world.runTime, lerp(t.startAlpha, 1, progress));
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Écrasement de l'Œil : disque léger, anneau fixe au bord du cercle, et un 2e anneau qui grandit
   * jusqu'au bord au moment du coup.
   */
  private renderSlamTelegraph(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    x: number,
    y: number,
    now: number,
  ): void {
    const t = SLAM_TELEGRAPH;
    const r = e.slamRadius;
    const progress = clamp((now - e.slamStart) / Math.max(1e-3, e.slamUntil - e.slamStart), 0, 1);
    drawDangerCircle(ctx, x, y, r, t, now, progress);
  }

  /** Regards des boss à l'œil en cours. */
  private renderGazes(ctx: CanvasRenderingContext2D, alpha: number): void {
    for (const e of this.world.enemies.items) {
      const gaze = e.active && e.gazeState !== 'none' ? e.type.gaze : undefined;
      if (gaze) this.renderGaze(ctx, e, e.renderX(alpha), e.renderY(alpha), gaze);
    }
  }

  /**
   * Regard : pointillés rouges qui suivent le joueur (visée), puis figés qui clignotent (verrou),
   * puis rayon épais qui scintille (tir). Pixels calés sur une grille de 2 px.
   */
  private renderGaze(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    x: number,
    y: number,
    g: GazeDef,
  ): void {
    const ox = x + g.origin.x;
    const oy = y + g.origin.y;
    for (let i = 0; i < e.gazeBeams; i++) {
      const a = gazeBeamOffset(e, g, i);
      const c = Math.cos(a);
      const s = Math.sin(a);
      this.renderGazeBeam(
        ctx,
        e,
        ox,
        oy,
        e.gazeDirX * c - e.gazeDirY * s,
        e.gazeDirX * s + e.gazeDirY * c,
        g,
      );
    }
  }

  /** Un rayon du regard (plusieurs en rage), dans la direction (dx, dy). */
  private renderGazeBeam(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    g: GazeDef,
  ): void {
    const t = GAZE_LOOK;
    const now = this.world.runTime;
    if (e.gazeState === 'fire') {
      const flicker = 0.85 + 0.15 * Math.sin(now * t.flickerSpeed);
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(Math.atan2(dy, dx));
      for (let k = 0; k < t.beam.length; k++) {
        const layer = t.beam[k];
        if (!layer) continue;
        const w = g.width * layer.width;
        ctx.globalAlpha = layer.alpha * flicker;
        ctx.fillStyle = layer.color;
        ctx.fillRect(0, -w / 2, g.length, w);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }
    // Verrou : clignote ; visée : allumé, plus discret
    const locked = e.gazeState === 'lock';
    // La vraie largeur du rayon, sans clignoter : on sait de combien s'écarter
    const w = g.width / 2;
    ctx.globalAlpha = t.bandAlpha[locked ? 1 : 0];
    ctx.fillStyle = t.colors[1];
    ctx.beginPath();
    ctx.moveTo(ox - dy * w, oy + dx * w);
    ctx.lineTo(ox + dx * g.length - dy * w, oy + dy * g.length + dx * w);
    ctx.lineTo(ox + dx * g.length + dy * w, oy + dy * g.length - dx * w);
    ctx.lineTo(ox + dy * w, oy - dx * w);
    ctx.fill();
    if (locked && Math.floor(now * t.lockBlink * 2) % 2 === 1) return;
    ctx.globalAlpha = locked ? 1 : t.aimAlpha;
    ctx.fillStyle = locked ? t.colors[0] : t.colors[1];
    const p = t.pixel;
    for (let d = t.dotSpacing; d < g.length; d += t.dotSpacing) {
      const px = Math.round((ox + dx * d - p / 2) / 2) * 2;
      const py = Math.round((oy + dy * d - p / 2) / 2) * 2;
      ctx.fillRect(px, py, p, p);
      pixelAt(ctx, ox + dx * d - dy * w, oy + dy * d + dx * w, t.edgePixel);
      pixelAt(ctx, ox + dx * d + dy * w, oy + dy * d - dx * w, t.edgePixel);
    }
    ctx.globalAlpha = 1;
  }

  /** Sorts annoncés : la boule grossit au bout du bâton jusqu'à sa taille de tir. */
  private renderCasts(ctx: CanvasRenderingContext2D, alpha: number): void {
    const now = this.world.runTime;
    const px = this.world.player.renderX(alpha);
    for (const e of this.world.enemies.items) {
      const caster = e.active && e.castAt > 0 ? e.type.caster : undefined;
      if (!caster) continue;
      const x = e.renderX(alpha);
      const y = e.renderY(alpha) + caster.orb.y;
      const ox = x + (px < x ? -caster.orb.x : caster.orb.x);
      if (!this.isOnScreen(ox, y, caster.shot.radius * 2)) continue;
      const progress = clamp(1 - (e.castAt - now) / caster.windup, 0, 1);
      const r = lerp(2, caster.shot.radius, progress);
      const [ink, body, core] = caster.shot.colors;
      square(ctx, ox, y, r + 2, ink);
      square(ctx, ox, y, r, body);
      square(ctx, ox, y, r * 0.45, core);
    }
  }

  /** Mèches des Kamikazes : zone de l'explosion, et anneau qui grandit jusqu'à son bord. */
  private renderFuseTelegraphs(ctx: CanvasRenderingContext2D, alpha: number): void {
    const t = FUSE_TELEGRAPH;
    const now = this.world.runTime;
    for (const e of this.world.enemies.items) {
      const blast = e.active && e.fuseAt > 0 ? e.type.explodes : undefined;
      if (!blast) continue;
      const x = e.renderX(alpha);
      const y = e.renderY(alpha);
      if (!this.isOnScreen(x, y, blast.radius)) continue;
      const progress = clamp(1 - (e.fuseAt - now) / blast.fuse, 0, 1);
      ctx.globalAlpha = t.fillAlpha;
      ctx.fillStyle = t.fillColor;
      ctx.beginPath();
      ctx.arc(x, y, blast.radius, 0, Math.PI * 2);
      ctx.fill();
      drawEmberRing(ctx, x, y, blast.radius, t.look, now, lerp(t.startAlpha, 1, progress));
      drawEmberRing(ctx, x, y, Math.max(e.type.radius, blast.radius * progress), t.look, now);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Charge annoncée : bande légère, bords en pointillés, chevrons qui s'allument du boss vers le
   * bout (`progress` de 0 à 1) et clignotent de plus en plus vite, fissure au point d'arrivée.
   * Pixels calés sur une grille de 2 px, jamais tournés : même rendu que les sprites ×2.
   */
  private renderChargeTelegraph(
    ctx: CanvasRenderingContext2D,
    e: Enemy,
    x: number,
    y: number,
    progress: number,
  ): void {
    const t = CHARGE_TELEGRAPH;
    const length = chargeDistance(e);
    const dx = e.chargeDirX;
    const dy = e.chargeDirY;
    // Perpendiculaire à la trajectoire (vers la gauche de la charge)
    const nx = -dy;
    const ny = dx;
    const half = e.type.radius;
    const p = t.pixel;

    // Bande : la zone touchée, de plus en plus pleine, cernée d'un trait sombre
    ctx.globalAlpha = dangerFill(progress);
    ctx.fillStyle = t.colors[1];
    ctx.beginPath();
    ctx.moveTo(x + nx * half, y + ny * half);
    ctx.lineTo(x + nx * half + dx * length, y + ny * half + dy * length);
    ctx.lineTo(x - nx * half + dx * length, y - ny * half + dy * length);
    ctx.lineTo(x - nx * half, y - ny * half);
    ctx.closePath();
    ctx.fill();
    strokeOutline(ctx);

    // Bords en pointillés
    ctx.globalAlpha = t.edgeAlpha;
    const edges = Math.floor(length / t.edgeSpacing);
    for (let k = 0; k <= edges; k++) {
      const along = k * t.edgeSpacing;
      const cx = x + dx * along;
      const cy = y + dy * along;
      pixelAt(ctx, cx + nx * half, cy + ny * half, t.edgePixel);
      pixelAt(ctx, cx - nx * half, cy - ny * half, t.edgePixel);
    }

    // Chevrons : allumés jusqu'à `progress`, ils clignotent ; les autres restent sombres.
    const blinkHz = lerp(t.blinkStart, t.blinkEnd, progress);
    const blinkOn = Math.sin(this.world.runTime * blinkHz * Math.PI * 2) > -0.3;
    const arm = Math.max(2, Math.round((half * t.chevronArm) / p));
    const count = Math.max(1, Math.floor((length - half) / t.chevronSpacing));
    for (let pass = 0; pass < 2; pass++) {
      const lit = pass === 1;
      if (lit && !blinkOn) continue;
      ctx.globalAlpha = lit ? 1 : 0.6;
      ctx.fillStyle = lit ? t.colors[0] : t.colors[2];
      for (let k = 1; k <= count; k++) {
        if (k / count <= progress !== lit) continue;
        const along = half + k * t.chevronSpacing;
        // Pointe du chevron, puis les deux branches qui reculent en s'écartant
        for (let j = 0; j <= arm; j++) {
          const back = along - j * p;
          const side = j * p * 1.2;
          pixelAt(ctx, x + dx * back + nx * side, y + dy * back + ny * side, p);
          if (j > 0) pixelAt(ctx, x + dx * back - nx * side, y + dy * back - ny * side, p);
        }
      }
    }

    // Fissure au point d'arrivée, de plus en plus visible
    const endX = x + dx * length;
    const endY = y + dy * length;
    ctx.globalAlpha = 0.4 + 0.6 * progress;
    ctx.fillStyle = t.colors[2];
    for (let k = 0; k + 1 < t.crack.length; k += 2) {
      pixelAt(ctx, endX + (t.crack[k] ?? 0) * p, endY + (t.crack[k + 1] ?? 0) * p, p);
    }
    ctx.globalAlpha = 1;
  }

  /** Armes dessinées au sol (aura), sous les ennemis, ou par-dessus le joueur (orbes, projectiles). */
  private renderWeapons(ctx: CanvasRenderingContext2D, alpha: number, layer: WeaponLayer): void {
    const rc = this.weaponContext;
    rc.alpha = alpha;
    rc.playerX = this.world.player.renderX(alpha);
    rc.playerY = this.world.player.renderY(alpha);
    rc.time = this.world.runTime;
    for (const w of this.world.weapons) this.renderWeapon(ctx, w, layer, rc);
    for (const w of this.world.ultiWeapons ?? []) this.renderWeapon(ctx, w, layer, rc);
  }

  private renderWeapon(
    ctx: CanvasRenderingContext2D,
    w: Weapon,
    layer: WeaponLayer,
    rc: WeaponRenderContext,
  ): void {
    const behavior = behaviorOf(w.def);
    if (layer === 'floor') behavior.renderFloor?.(ctx, w, w.def, rc);
    else if (layer === 'ground') behavior.renderGround?.(ctx, w, w.def, rc);
    else behavior.renderAbove?.(ctx, w, w.def, rc);
  }

  private isOnScreen(x: number, y: number, r: number): boolean {
    const cam = this.world.camera;
    return x + r >= cam.left && x - r <= cam.right && y + r >= cam.top && y - r <= cam.bottom;
  }

  /** Debug (F3) : contour des hitboxes, pour vérifier visuellement les collisions. */
  private renderHitboxes(ctx: CanvasRenderingContext2D, alpha: number): void {
    const items = this.world.enemies.items;
    ctx.beginPath();
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e?.active) continue;
      const x = e.renderX(alpha);
      const y = e.renderY(alpha);
      const r = e.type.radius;
      if (!this.isOnScreen(x, y, r)) continue;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    const px = this.world.player.renderX(alpha);
    const py = this.world.player.renderY(alpha);
    ctx.moveTo(px + this.world.player.radius, py);
    ctx.arc(px, py, this.world.player.radius, 0, Math.PI * 2);
    ctx.strokeStyle = HITBOX_COLOR;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /**
   * Dessin groupé par type : un seul chemin + un seul `fill()` par couleur,
   * au lieu d'un `fill()` par ennemi. Les ennemis hors écran sont ignorés.
   * Les ennemis qui viennent d'être touchés sont dessinés à part, en blanc.
   */
  private renderEnemies(ctx: CanvasRenderingContext2D, alpha: number): void {
    this.renderEnemySprites(ctx, alpha);
    for (const type of ENEMY_TYPE_LIST) {
      ctx.beginPath();
      this.addEnemyCircles(ctx, alpha, type, false);
      ctx.fillStyle = type.color;
      ctx.fill();
    }
    ctx.beginPath();
    this.addEnemyCircles(ctx, alpha, null, true);
    ctx.fillStyle = ENEMY_FLASH_COLOR;
    ctx.fill();
  }

  /**
   * Ajoute au chemin en cours les cercles des ennemis visibles qui correspondent au filtre :
   * `type` (null = tous) et `flashing` (vient d'être touché ou non).
   */
  private addEnemyCircles(
    ctx: CanvasRenderingContext2D,
    alpha: number,
    type: Enemy['type'] | null,
    flashing: boolean,
  ): void {
    const items = this.world.enemies.items;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e?.active || e.hidden || (type && e.type !== type)) continue;
      if (this.deps.sprites && this.enemyLook(e.type.id, this.deps.sprites)) continue; // déjà dessiné en sprite
      if (e.flashUntil > this.world.runTime !== flashing) continue;
      const r = e.type.radius;
      const x = e.renderX(alpha);
      const y = e.renderY(alpha);
      if (!this.isOnScreen(x, y, r)) continue;
      // moveTo évite qu'un trait relie chaque cercle au précédent.
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
  }

  /**
   * Ennemis qui ont un sprite (voir data/sprites.ts) : pieds sur le bas de la hitbox, tournés
   * vers le joueur, silhouette blanche quand ils viennent d'être touchés. Sans atlas : rien ici,
   * les cercles prennent le relais.
   */
  private renderEnemySprites(ctx: CanvasRenderingContext2D, alpha: number): void {
    const sprites = this.deps.sprites;
    if (!sprites) return;
    const px = this.world.player.renderX(alpha);
    const items = this.world.enemies.items;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e?.active || e.hidden) continue;
      const look = this.enemyLook(e.type.id, sprites);
      if (!look) continue;
      const x = e.renderX(alpha);
      const y = e.renderY(alpha);
      const r = e.type.radius;
      // Figé (Sablier, Zéro absolu) : animation arrêtée sur l'image et la pose où il s'est figé
      const frozen = e.isFrozen(this.world.runTime);
      const speedSq = frozen ? e.frozenSpeedSq : e.vx * e.vx + e.vy * e.vy;
      const moving = speedSq > ENEMY_IDLE_SPEED * ENEMY_IDLE_SPEED;
      // Pose enragée pendant une charge, annonce comprise, et un écrasement (boss à l'œil) ; Bête
      // de feu cabrée ; Champion épée levée pendant ses annonces (éventail, pluie de lames)
      const pose = poseOf(
        look,
        e.held ||
          e.chargeState !== 'none' ||
          e.slamState !== 'none' ||
          isRearing(e) ||
          e.castAt > 0 ||
          e.rainLeft > 0,
        e.enraged,
      );
      const anim = sprites.animation(moving ? pose.run : pose.idle);
      // Décalage par ennemi : sinon toute la horde pose le pied au même moment.
      const animTime = frozen ? e.frozenAt : this.world.runTime;
      const frame =
        anim?.[e.attackFrame] ?? frameAt(anim, animTime + e.id * ENEMY_ANIM_OFFSET, look.frameTime);
      if (!frame) continue;
      // Le sprite dépasse la hitbox vers le haut : marge de sa hauteur pour ne pas le couper au bord.
      if (!this.isOnScreen(x, y, r + frame.h * look.scale)) continue;
      // Tournés vers le joueur (et non selon leur vitesse, qui change de signe dans la mêlée).
      const mirrored = frozen && e.frozenFacing !== 0 ? e.frozenFacing > 0 : x > px;
      const feet = y + r - this.leapLift(ctx, e, x, y + r);
      if (e.slideUntil !== -Infinity) this.drawIceTrail(ctx, e, x, y);
      sprites.draw(ctx, frame, x, feet, look.scale, mirrored, look.tint);
      // Zéro absolu : gelé par l'aura (pas par le Sablier, qui a son voile sur tout le monde)
      if (e.shatterBy && frozen) {
        ctx.globalAlpha = FROZEN_ALPHA;
        sprites.draw(ctx, frame, x, feet, look.scale, mirrored, FROZEN_TINT);
        ctx.globalAlpha = 1;
        drawIceBlock(ctx, x, feet, r);
      }
      if (this.world.runTime < e.litUntil) {
        ctx.globalAlpha = LIT_ALPHA;
        sprites.draw(ctx, frame, x, feet, look.scale, mirrored, LIT_TINT);
        ctx.globalAlpha = 1;
      }
      // Forêt vivante : enraciné, des lianes lui tiennent les pieds
      if (this.world.runTime < e.rootUntil) this.drawRoots(ctx, x, y + r, r);
      if (e.flashUntil > this.world.runTime || this.fuseBlink(e)) {
        // Flash par-dessus, à demi transparent : on voit encore le monstre sous le blanc.
        ctx.globalAlpha = ENEMY_FLASH_ALPHA;
        sprites.draw(ctx, frame, x, feet, look.scale, mirrored, HIT_FLASH_TINT);
        ctx.globalAlpha = 1;
      }
    }
  }

  /** Bowling de glace : sillage de carrés, de plus en plus petits, derrière un ennemi lancé. */
  private drawIceTrail(ctx: CanvasRenderingContext2D, e: Enemy, x: number, y: number): void {
    const { steps, gap, colors, alpha } = ICE_SLIDE_LOOK;
    for (let k = steps; k >= 1; k--) {
      const left = 1 - k / (steps + 1);
      const size = Math.max(4, Math.round(e.type.radius * 2 * ICE_SLIDE_LOOK.size * left));
      ctx.globalAlpha = alpha * left;
      ctx.fillStyle = colors[k % colors.length] ?? '';
      ctx.fillRect(
        Math.round(x - e.slideVx * gap * k - size / 2),
        Math.round(y - e.slideVy * gap * k - size / 2),
        size,
        size,
      );
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Lianes d'un ennemi enraciné : deux tiges en carrés pixel qui montent de chaque côté de ses
   * pieds et se courbent vers lui (formule fixe : elles ne tremblent pas).
   */
  private drawRoots(ctx: CanvasRenderingContext2D, x: number, feet: number, r: number): void {
    const look = ROOT_LOOK;
    const p = look.pixel;
    const spread = Math.max(look.minSpread, r * look.spread);
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 0; k < look.height; k++) {
        // Chaque carré monte et se rapproche du centre : une tige courbe.
        const t = k / (look.height - 1);
        const px = x + side * spread * (1 - t * t * 0.7);
        const py = feet - k * p;
        ctx.fillStyle = k === look.height - 1 ? look.tip : k % 2 === 0 ? look.dark : look.light;
        ctx.fillRect(Math.round(px - p / 2), Math.round(py - p), p, p);
      }
    }
  }

  /**
   * Bête de feu en plein bond : hauteur du sprite au-dessus du sol (arc de 0 au sommet puis 0),
   * avec son ombre au sol dessinée ici. 0 au sol.
   */
  private leapLift(ctx: CanvasRenderingContext2D, e: Enemy, x: number, groundY: number): number {
    const leap = e.airborne ? e.type.leap : undefined;
    if (!leap) return 0;
    const air = leap.windup - leap.crouch;
    const p = clamp(1 - (e.leapUntil - this.world.runTime) / air, 0, 1);
    const t = LEAP_TELEGRAPH;
    const r = e.type.radius;
    // Ombre qui pâlit au sommet du saut
    ctx.globalAlpha = t.shadowAlpha * (1 - 0.5 * Math.sin(Math.PI * p));
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x, groundY, r * t.shadowWidth, r * t.shadowHeight, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    return Math.sin(Math.PI * p) * leap.height;
  }

  /** Kamikaze mèche allumée : blanc une demi-période sur deux, de plus en plus vite. */
  private fuseBlink(e: Enemy): boolean {
    const blast = e.fuseAt > 0 ? e.type.explodes : undefined;
    if (!blast) return false;
    const t = FUSE_TELEGRAPH;
    const left = Math.max(0, e.fuseAt - this.world.runTime);
    const progress = clamp(1 - left / blast.fuse, 0, 1);
    // Phase = intégrale de la fréquence (qui monte de blinkStart à blinkEnd) : pas de saut.
    const elapsed = blast.fuse - left;
    const phase = elapsed * (t.blinkStart + ((t.blinkEnd - t.blinkStart) * progress) / 2);
    return phase % 1 < 0.5;
  }

  /** Apparence d'un type d'ennemi, ou celle de secours si son animation manque à l'atlas. */
  private enemyLook(typeId: string, sprites: SpriteAtlas): SpriteDef | undefined {
    const look = enemySprite(typeId);
    return look && sprites.animation(look.run).length === 0 ? look.fallback : look;
  }

  /** Haut de l'ennemi à l'écran : haut de son sprite s'il en a un, sinon haut de sa hitbox. */
  private enemyTop(e: Enemy, y: number): number {
    const look = this.deps.sprites ? this.enemyLook(e.type.id, this.deps.sprites) : undefined;
    const frame = look && this.deps.sprites?.animation(look.run)[0];
    return look && frame ? y + e.type.radius - frame.h * look.scale : y - e.type.radius;
  }

  /** Ne dessine que les lignes visibles : la grille paraît infinie sans rien coûter. */
  private renderGrid(ctx: CanvasRenderingContext2D): void {
    const cam = this.world.camera;
    if (this.floorTiles) {
      // Sol en dalles : un motif répété, un seul fillRect. Le motif suit le repère monde
      // (translation de la caméra), donc le sol défile avec le joueur.
      this.floorPattern ??= ctx.createPattern(this.floorTiles, 'repeat');
      if (this.floorPattern) {
        ctx.fillStyle = this.floorPattern;
        ctx.fillRect(cam.left, cam.top, cam.right - cam.left, cam.bottom - cam.top);
        return;
      }
    }
    const startX = Math.floor(cam.left / GRID_SIZE) * GRID_SIZE;
    const startY = Math.floor(cam.top / GRID_SIZE) * GRID_SIZE;

    // Un seul chemin pour toutes les lignes = un seul appel de dessin (stroke).
    ctx.beginPath();
    for (let x = startX; x <= cam.right; x += GRID_SIZE) {
      ctx.moveTo(x, cam.top);
      ctx.lineTo(x, cam.bottom);
    }
    for (let y = startY; y <= cam.bottom; y += GRID_SIZE) {
      ctx.moveTo(cam.left, y);
      ctx.lineTo(cam.right, y);
    }
    ctx.strokeStyle = GRID_COLOR;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/** Un pixel d'annonce centré sur (x, y), calé sur la grille de 2 px. */
function pixelAt(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.fillRect(Math.round((x - size / 2) / 2) * 2, Math.round((y - size / 2) / 2) * 2, size, size);
}
