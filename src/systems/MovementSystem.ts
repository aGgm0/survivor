import type { Pool } from '../core/Pool';
import { CROWD } from '../data/physics';
import type { Enemy } from '../entities/Enemy';
import { MAX_ENEMY_RADIUS, type CollisionSystem } from './CollisionSystem';
import { chargeSpeed } from './BossAbilitySystem';
import { slowFactor } from './status';

/**
 * Mouvement de la horde par "steering" : on ne déplace pas les ennemis directement, on
 * ajuste leur VITESSE, qui ne peut changer que progressivement (accélération limitée).
 * C'est ce qui rend le mouvement fluide, même quand ils se bousculent.
 *
 * Chaque update, pour chaque ennemi :
 * 1. Envie : une vitesse vers le joueur (sa vitesse de base).
 * 2. Répulsion : chaque voisin qui le chevauche le pousse, d'autant plus fort que le voisin est
 *    lourd par rapport à lui. Un tank écarte les petits ; les petits ne font presque rien au tank.
 * 3. Écart latéral : si un plus gros, derrière lui, le pousse vers le joueur, le petit est poussé
 *    sur le CÔTÉ plutôt que vers l'avant, et insiste moins pour avancer (selon la force de la
 *    poussée). Ça ouvre un passage au gros au lieu de bloquer.
 * 4. La vitesse se rapproche de (envie + répulsion), sans dépasser l'accélération max.
 */
export class MovementSystem {
  private readonly neighbors: Enemy[];
  // Les nouvelles vitesses sont toutes calculées AVANT d'être appliquées : chaque ennemi voit
  // les positions de la même update, donc le résultat ne dépend pas de l'ordre de la liste.
  private readonly nextVx: Float64Array;
  private readonly nextVy: Float64Array;

  constructor(
    capacity: number,
    private readonly collisions: CollisionSystem,
  ) {
    this.neighbors = new Array<Enemy>(capacity);
    this.nextVx = new Float64Array(capacity);
    this.nextVy = new Float64Array(capacity);
  }

  /** `collisions.rebuild()` doit avoir été appelé juste avant (grille à jour). */
  /** `now` = temps de partie (s), pour savoir si un ralentissement est encore actif. */
  update(enemies: Pool<Enemy>, targetX: number, targetY: number, dt: number, now = 0): void {
    const items = enemies.items;
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e?.active) continue;
      // Figé par le Sablier, ou enraciné (Forêt vivante) : immobile, même sous les coups
      if (e.isFrozen(now) || now < e.rootUntil) {
        this.nextVx[i] = 0;
        this.nextVy[i] = 0;
        continue;
      }
      this.steer(e, i, targetX, targetY, dt, now);
    }
    for (let i = 0; i < items.length; i++) {
      const e = items[i];
      if (!e?.active) continue;
      e.syncPrevious();
      e.vx = this.nextVx[i] ?? 0;
      e.vy = this.nextVy[i] ?? 0;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
  }

  private steer(
    e: Enemy,
    index: number,
    targetX: number,
    targetY: number,
    dt: number,
    now: number,
  ): void {
    // Mobilier : ne bouge jamais. On écrit bien 0 dans nextVx/nextVy : sinon la case gardait la
    // vitesse de l'ennemi qui occupait cette place du pool avant, et la caisse glissait.
    // Mobilier, ou Kamikaze mèche allumée : ne bouge plus (le cercle annoncé reste juste). Le
    // recul s'ajoute à la vitesse, remise à 0 ici : il ne le déplace pas non plus.
    // Lanceur de sorts pendant son annonce, boss pendant son regard ou son écrasement : immobiles
    // aussi. Bête de feu ramassée avant un bond ou pendant son souffle : sur place.
    if (
      e.type.prop ||
      e.fuseAt > 0 ||
      e.castAt > 0 ||
      e.gazeState !== 'none' ||
      e.slamState !== 'none' ||
      e.leapState === 'crouch' ||
      e.breathState !== 'none' ||
      e.held
    ) {
      this.nextVx[index] = 0;
      this.nextVy[index] = 0;
      return;
    }
    // Bête de feu en plein bond : droit vers le cercle marqué, au-dessus de la horde
    if (e.leapState === 'air') {
      this.nextVx[index] = e.leapVx;
      this.nextVy[index] = e.leapVy;
      return;
    }
    // Boss en charge : arrêt pendant l'annonce, puis ligne droite à grande vitesse (pas de foule).
    if (e.chargeState !== 'none') {
      const dash = e.chargeState === 'dash';
      const speed = dash ? chargeSpeed(e) : 0;
      this.nextVx[index] = e.chargeDirX * speed;
      this.nextVy[index] = e.chargeDirY * speed;
      return;
    }
    // 1. Envie : direction unitaire (px, py) vers le joueur.
    const toTargetX = targetX - e.x;
    const toTargetY = targetY - e.y;
    const distToTarget = Math.hypot(toTargetX, toTargetY);
    const toX = distToTarget === 0 ? 0 : toTargetX / distToTarget;
    const toY = distToTarget === 0 ? 0 : toTargetY / distToTarget;
    // Vitesse de base × palier de la vague (fin de partie) × ralentissement éventuel.
    let speed = e.type.speed * e.speedMult * slowFactor(e, now);
    let px = toX;
    let py = toY;
    // Lanceur de sorts : garde ses distances (avance, reste sur place, ou recule moins vite)
    const caster = e.type.caster;
    if (caster) {
      if (distToTarget < caster.keepMin) {
        px = -px;
        py = -py;
        speed = caster.retreatSpeed * e.speedMult * slowFactor(e, now);
      } else if (distToTarget <= caster.keepMax) {
        speed = 0;
      }
    }

    // Fuyard : à l'opposé du joueur, par à-coups
    const flees = e.type.flees;
    if (flees) {
      const cycle = (now - e.fleeStart) / (flees.run + flees.rest);
      const phase = (cycle - Math.floor(cycle)) * (flees.run + flees.rest);
      if (phase >= flees.run) speed = 0;
      // Un peu de biais, d'un côté puis de l'autre : il zigzague
      const side = (Math.floor(cycle) % 2 === 0 ? 1 : -1) * 0.35;
      // Loin de chez lui, il oblique pour revenir : la poursuite tourne au lieu de filer tout droit
      const homeX = e.homeX - e.x;
      const homeY = e.homeY - e.y;
      const homeDist = Math.hypot(homeX, homeY) || 1;
      const pull = Math.min(1.5, Math.max(0, homeDist / flees.leash - 0.6) * 2);
      px = -toX - toY * side + (homeX / homeDist) * pull;
      py = -toY + toX * side + (homeY / homeDist) * pull;
      const len = Math.hypot(px, py) || 1;
      px /= len;
      py /= len;
    }

    // 2 et 3. Répulsion des voisins qui chevauchent.
    let sepX = 0;
    let sepY = 0;
    /** 0 = rien ne me pousse par derrière ; plus c'est haut, plus je laisse passer. */
    let yieldAmount = 0;
    /** 0 = voie libre devant ; plus c'est haut, plus je suis bloqué par un voisin devant. */
    let blockAmount = 0;
    const myMass = e.mass;
    const count = this.collisions.queryNeighbors(
      e.x,
      e.y,
      e.type.radius + MAX_ENEMY_RADIUS,
      this.neighbors,
    );
    for (let j = 0; j < count; j++) {
      const other = this.neighbors[j];
      if (!other || other === e) continue;
      const minDist = e.type.radius + other.type.radius;
      let nx = e.x - other.x;
      let ny = e.y - other.y;
      const dist = Math.hypot(nx, ny);
      if (dist >= minDist) continue;
      if (dist === 0) {
        // Exactement superposés : direction arbitraire mais fixe (partie reproductible).
        nx = Math.cos(e.id);
        ny = Math.sin(e.id);
      } else {
        nx /= dist;
        ny /= dist;
      }

      // Essaim (`shoves`) : il traverse la horde. Lui ne subit rien des ennemis ordinaires (ni
      // poussée, ni file d'attente) ; eux sont écartés de son chemin comme par un plus gros.
      // Les élites et les boss ne se laissent pas bousculer : entre eux, la règle normale.
      const iShove = e.type.shoves === true && !other.type.shoves && !isSolid(other);
      if (iShove) continue;
      const shovedBy = other.type.shoves === true && !e.type.shoves && !isSolid(e);

      const otherMass = other.mass;
      const overlapRatio = (minDist - dist) / minDist; // 0 = effleure, 1 = superposés
      // File d'attente : un voisin aussi gros ou plus gros que moi, DEVANT moi (entre moi et
      // le joueur), me bloque. Je cesse de pousser au lieu d'écraser la foule contre lui.
      // (Un gros derrière des petits, lui, continue de pousser : c'est voulu.)
      // Mais seulement s'il n'avance pas lui-même : un voisin qui avance vers le joueur à ma
      // vitesse ne me bloque pas. Sans ça, toute la horde se figeait de proche en proche (chacun
      // attendait celui de devant, même quand il repartait) et avançait à ~40 % de sa vitesse.
      if (!shovedBy && otherMass >= myMass && nx * px + ny * py < -CROWD.queueConeCos) {
        const otherForward = other.vx * px + other.vy * py;
        const stalled = speed > 0 ? Math.max(0, 1 - otherForward / speed) : 0;
        const block = overlapRatio * Math.min(1, stalled);
        if (block > blockAmount) blockAmount = block;
      }
      if ((shovedBy || otherMass > myMass) && pushesTowardTarget(nx, ny, px, py)) {
        const otherToTarget = Math.hypot(targetX - other.x, targetY - other.y);
        if (otherToTarget > distToTarget) {
          // Un plus gros derrière moi me rentre dedans : plus il pousse fort, moins j'insiste
          // pour avancer (je me laisse déborder). N'arrive que dans la mêlée : en terrain
          // dégagé, un gros (plus lent) ne rattrape jamais un petit.
          // (L'Essaim, plus petit, pousse comme s'il était bien plus gros.)
          const pressure = shovedBy
            ? overlapRatio
            : (overlapRatio * (otherMass - myMass)) / (otherMass + myMass);
          if (pressure > yieldAmount) yieldAmount = pressure;
          // Et sa poussée m'écarte sur le côté au lieu de m'écraser vers le joueur.
          const along = nx * px + ny * py;
          nx -= along * px;
          ny -= along * py;
          const len = Math.hypot(nx, ny);
          if (len < 1e-6) {
            // Pile dans l'axe : on choisit un côté selon l'id (déterministe).
            const side = e.id % 2 === 0 ? 1 : -1;
            nx = -py * side;
            ny = px * side;
          } else {
            nx /= len;
            ny /= len;
          }
        }
      }

      // Part de la poussée que je subis : 1 entre égaux, proche de 2 pour un petit contre un
      // tank, proche de 0 pour un tank contre un petit. L'exposant `massContrast` accentue
      // l'écart (avec 2 : un rapide ne freine un tank qu'à 0,06 au lieu de 0,3).
      const myM = myMass ** CROWD.massContrast;
      const otherM = otherMass ** CROWD.massContrast;
      // Bousculé par l'Essaim : la poussée la plus forte (comme par un ennemi bien plus gros).
      const weight = shovedBy ? 2 : (2 * otherM) / (myM + otherM);
      // Répulsion qui se raidit : r / (1 - r) vaut ~r quand ils se frôlent, mais grimpe vite
      // quand ils s'enfoncent (×3 à 75 %). Sans ça, la pression de la foule écrase les
      // ennemis les uns dans les autres (les tanks finissaient fondus en une seule masse).
      const stiffOverlap = overlapRatio / (1 - Math.min(overlapRatio, CROWD.maxStiffOverlap));
      const push = stiffOverlap * weight * CROWD.separationSpeed;
      sepX += nx * push;
      sepY += ny * push;
    }

    const sepLen = Math.hypot(sepX, sepY);
    if (sepLen > CROWD.maxSeparationSpeed) {
      const k = CROWD.maxSeparationSpeed / sepLen;
      sepX *= k;
      sepY *= k;
    }

    // 4. Accélération limitée vers la vitesse voulue.
    let maxAcceleration: number = CROWD.maxAcceleration;
    if (speed > CROWD.fastSpeed) {
      maxAcceleration *= (speed / CROWD.fastSpeed) ** 2;
      // Et il s'arrête sur le joueur au lieu de sauter par-dessus en une seule update
      speed = Math.min(speed, distToTarget / dt);
    }
    const desire =
      speed *
      (1 - Math.min(1, yieldAmount * CROWD.yieldStrength)) *
      (1 - Math.min(1, blockAmount * CROWD.queueStrength));
    let dvx = px * desire + sepX - e.vx;
    let dvy = py * desire + sepY - e.vy;
    const dvLen = Math.hypot(dvx, dvy);
    const maxDv = maxAcceleration * dt;
    if (dvLen > maxDv) {
      dvx *= maxDv / dvLen;
      dvy *= maxDv / dvLen;
    }
    this.nextVx[index] = e.vx + dvx;
    this.nextVy[index] = e.vy + dvy;
  }
}

/** Élites et boss : l'Essaim ne les bouscule pas. */
function isSolid(e: Enemy): boolean {
  return e.type.elite === true || e.type.boss === true;
}

/** Vrai si la poussée (nx, ny) a une composante vers la cible (px, py). */
function pushesTowardTarget(nx: number, ny: number, px: number, py: number): boolean {
  return nx * px + ny * py > 0;
}
