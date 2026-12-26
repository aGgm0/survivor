import { CURSES } from '../data/curses';
import { isCurseRunUnlocked } from '../data/curseRun';
import { RULES, type RuleDef, type Unlock } from '../data/feats';
import type { Profile } from '../data/profile';
import { characterLook, ruleIconId } from '../data/sprites';
import { element } from './dom';
import { iconElement } from './icons';
import { setPortrait } from './portrait';

type FeatRow = Unlock & Pick<RuleDef, 'condition' | 'progress'>;

/** Onglet Déblocages du Profil : une ligne par règle, sa condition et où on en est. */
export function featRows(profile: Readonly<Profile>): HTMLElement[] {
  // Avancement = meilleur cran gagné, pas la run en cours (elle retombe à chaque mort)
  const curses: FeatRow = {
    id: 'curse',
    name: 'Run de malédiction',
    description: 'Les 4 crans d’affilée, sans les bonus de la Boutique',
    condition: isCurseRunUnlocked(profile)
      ? `Meilleur cran gagné : ${CURSES[profile.bestCurse - 1]?.name ?? 'aucun'} · runs gagnées : ${profile.curseRunsWon}`
      : 'Gagner une partie normale',
    progress: () => ({ done: profile.bestCurse, goal: CURSES.length }),
  };
  return [...RULES, curses].map((rule) => {
    const { done, goal } = rule.progress(profile);
    const unlocked = done >= goal;
    const row = element('div', unlocked ? 'feat-row is-unlocked' : 'feat-row');
    const body = element(
      'div',
      'feat-body',
      element('span', 'feat-name', rule.name),
      element('span', 'feat-text', rule.description),
      element('span', 'feat-condition', rule.condition),
    );
    const status = element('div', 'feat-status');
    status.append(
      element('span', 'feat-state', unlocked ? 'Débloqué' : done > 0 ? 'En cours' : 'Verrouillé'),
    );
    // Un seul pas à faire : la condition suffit, « 0 / 1 » n'apprend rien
    if (!unlocked && goal > 1) {
      const pips = element('span', 'choice-pips');
      for (let i = 0; i < goal; i++) pips.append(element('span', i < done ? 'pip pip-on' : 'pip'));
      status.append(pips, element('span', 'feat-text', `${done} / ${goal}`));
    }
    row.append(iconElement(ruleIconId(rule.id), rule.name.slice(0, 2)), body, status);
    return row;
  });
}

/** Icône de la règle, ou portrait du perso dans l'apparence débloquée */
function unlockIcon(unlock: Unlock): HTMLElement {
  const look = unlock.character ? characterLook(unlock.character, true) : undefined;
  if (!look) return iconElement(ruleIconId(unlock.id), unlock.name.slice(0, 2));
  const portrait = element('span', 'history-portrait');
  setPortrait(portrait, look);
  return portrait;
}

/** Écran de fin, 1er temps : une carte par chose que cette partie vient de débloquer. */
export function unlockCards(rules: readonly Unlock[]): HTMLElement[] {
  return rules.map((rule) =>
    element(
      'div',
      'end-unlock',
      element('span', 'end-unlock-icon', unlockIcon(rule)),
      element('span', 'end-unlock-name', rule.name),
      element('span', 'end-unlock-text', rule.description),
    ),
  );
}
