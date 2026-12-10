// Une partie jouée par le bot, du début à la mort ou à la victoire, sans navigateur.

import { Rng } from '../src/core/math';
import { characterStats, type CharacterDef } from '../src/data/characters';
import { GameScene } from '../src/scenes/GameScene';
import type { RunReport } from '../src/types/RunReport';
import { BotInput } from './BotInput';
import { BOT, decideMove, pickUpgrade } from './botBrain';
import { makeHeadlessDeps } from './headlessDeps';

const DT = 1 / 60;
/** s : on arrête une partie qui traîne (boss jamais tué en prolongations) */
const MAX_RUN_TIME = 15 * 60;
/** Pour dériver la seed du bot (ses choix de cartes) de celle de la partie */
const BOT_SEED_SALT = 0x5bd1e995;

/**
 * Arme imposée dès le début : au niveau max, avec la mutation n° `mutation` (-1 : sans). Le bot
 * plafonne vers le niveau 13 et n'atteint presque jamais une mutation : c'est le moyen de
 * comparer des mutations entre elles, à armes égales.
 */
export interface ForcedWeapon {
  readonly weaponId: string;
  readonly mutation: number;
}

export interface SimResult {
  readonly seed: number;
  /** null si la partie a été arrêtée par MAX_RUN_TIME (prolongations sans fin) */
  readonly report: RunReport | null;
  /** Niveau atteint à 3:00 et à 6:00 (null : mort avant) */
  readonly levelAt3: number | null;
  readonly levelAt6: number | null;
  /** s de jeu de la première mutation prise (null : jamais) */
  readonly firstMutationAt: number | null;
  /** Vrai si le joueur est encore en vie à l'arrêt (limite atteinte, ou victoire) */
  readonly alive: boolean;
  readonly level: number;
  /** s de jeu au moment de l'arrêt */
  readonly time: number;
  /** PV les plus bas de la partie, en part des PV max (0 à 1) */
  readonly minHpShare: number;
  /** s réelles pour simuler la partie */
  readonly wallSeconds: number;
  /** La partie à l'arrêt (test d'empreinte : état complet à comparer) */
  readonly scene: GameScene;
}

/** `limit` : s de jeu après lesquelles on arrête (test rapide) ; par défaut toute la partie. */
export function runSim(
  seed: number,
  character?: CharacterDef,
  limit: number = MAX_RUN_TIME,
  forced?: ForcedWeapon,
): SimResult {
  const input = new BotInput();
  const { deps, ui } = makeHeadlessDeps(input.isDown);
  // Arme et stats de base du perso, comme dans le jeu (main.ts)
  const scene = new GameScene(
    deps,
    seed,
    character
      ? {
          startWeapon: character.weapon,
          baseStats: characterStats(character),
          ulti: character.ulti,
          autoUlti: true,
        }
      : {},
  );
  scene.enter();
  if (forced) {
    // Mêmes outils que le menu de test (F2) ; une partie simulée n'est jamais enregistrée.
    const { weaponId: id, mutation } = forced;
    if (!scene.weapons.some((w) => w.def.id === id))
      scene.applyDevAction({ kind: 'weaponToggle', id });
    scene.applyDevAction({ kind: 'weaponLevel', id, delta: 10 });
    if (mutation >= 0) scene.applyDevAction({ kind: 'mutation', id, index: mutation });
  }
  const rng = new Rng(seed ^ BOT_SEED_SALT);
  const thinkSteps = Math.round(BOT.thinkEvery / DT);
  let minHpShare = 1;
  let levelAt3: number | null = null;
  let levelAt6: number | null = null;
  let firstMutationAt: number | null = null;
  const t0 = performance.now();

  for (let step = 0; !scene.isOver && scene.runTime < limit; step++) {
    if (scene.isChoosingUpgrade) scene.chooseUpgrade(pickUpgrade(scene, rng));
    if (step % thinkSteps === 0) {
      const dir = decideMove(scene);
      input.setDirection(dir.x, dir.y);
    }
    scene.update(DT);
    if (levelAt3 === null && scene.runTime >= 180) levelAt3 = scene.progression.level;
    if (levelAt6 === null && scene.runTime >= 360) levelAt6 = scene.progression.level;
    if (firstMutationAt === null && !forced && scene.weapons.some((w) => w.mutation)) {
      firstMutationAt = scene.runTime;
    }
    minHpShare = Math.min(minHpShare, scene.player.hp / scene.player.maxHp);
  }

  return {
    seed,
    levelAt3,
    levelAt6,
    firstMutationAt,
    alive: !scene.isOver || (scene.result?.victory ?? false),
    level: scene.progression.level,
    report: ui.end ?? scene.result,
    time: scene.runTime,
    minHpShare,
    wallSeconds: (performance.now() - t0) / 1000,
    scene,
  };
}
