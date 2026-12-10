// Arme de départ au choix (0.5, bloc B) : au lancement d'une partie, 4 cartes d'armes tirées
// parmi les armes débloquées. Logique pure (testée), l'aléatoire est passé par l'appelant.
import { characterStats, type CharacterDef } from '../data/characters';
import type { Rng } from '../core/math';
import type { WeaponDef } from '../data/weapons';
import { Player } from '../entities/Player';
import type { ChoiceView } from '../ui/LevelUpOverlay';
import { describeChoice } from './choiceDetails';
import { applyCharacterStats } from './playerStats';

/** Nombre de cartes proposées */
export const START_WEAPON_CHOICES = 4;

/**
 * Les armes proposées au départ : toujours l'arme de prédilection du perso (en premier), au moins
 * une arme de l'autre type de dégâts s'il en existe une débloquée, puis des armes au hasard parmi
 * les autres armes débloquées. Moins de 4 armes débloquées : toutes.
 */
export function startWeaponChoices(
  character: CharacterDef,
  unlocked: readonly WeaponDef[],
  rng: Rng,
): WeaponDef[] {
  const favorite = character.weapon;
  const pool = unlocked.filter((w) => w !== favorite);
  shuffle(pool, rng);
  const picks: WeaponDef[] = [favorite];
  // L'autre type d'abord, pour qu'il soit toujours là
  const other = pool.find((w) => w.damageType !== favorite.damageType);
  if (other) picks.push(other);
  for (const w of pool) {
    if (picks.length >= START_WEAPON_CHOICES) break;
    if (!picks.includes(w)) picks.push(w);
  }
  // L'arme de prédilection reste en premier ; les autres sont dans le désordre du tirage
  const rest = picks.slice(1);
  shuffle(rest, rng);
  return [favorite, ...rest];
}

/** Mélange de Fisher-Yates, sur place */
function shuffle<T>(items: T[], rng: Rng): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const a = items[i] as T;
    items[i] = items[j] as T;
    items[j] = a;
  }
}

/**
 * Les cartes des armes proposées : celles du level up, avec les stats de l'arme bonus du perso
 * compris ; sans crans ni emplacement (c'est la 1re arme, niveau 1). L'arme de prédilection a son
 * badge doré (variante A de tools/ui/start-weapon-preview.html).
 */
export function startWeaponViews(
  character: CharacterDef,
  weapons: readonly WeaponDef[],
): ChoiceView[] {
  const player = new Player();
  applyCharacterStats(player, characterStats(character));
  const build = { player, weapons: [], passiveLevels: new Map<string, number>() };
  return weapons.map((def) => {
    const choice = {
      kind: 'newWeapon',
      def,
      title: def.name,
      description: '',
      levelText: '',
    } as const;
    const details = describeChoice(choice, build);
    return {
      title: def.name,
      description: '',
      levelText: '',
      kind: def === character.weapon ? 'startFavorite' : 'startWeapon',
      iconId: def.id,
      changes: details.changes,
      scope: details.scope?.split(' · emplacement')[0],
    };
  });
}
