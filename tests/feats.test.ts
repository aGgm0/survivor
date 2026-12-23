import { describe, expect, it } from 'vitest';
import { RULES, isRuleUnlocked, newlyUnlocked, type RuleId } from '../src/data/feats';
import { emptyProfile, superKey, type Profile } from '../src/data/profile';
import type { RunReport } from '../src/types/RunReport';
import { PROFILE_VERSION, parseProfile, serializeProfile } from '../src/save/profileSave';

const unlocked = (id: RuleId, profile: Profile): boolean => {
  const rule = RULES.find((r) => r.id === id);
  if (!rule) throw new Error(id);
  return isRuleUnlocked(rule, profile);
};

const run = (character: string, victory: boolean) => ({
  character,
  skin: false,
  victory,
  endless: false,
  time: 1200,
  kills: 1,
  gold: 0,
  level: 1,
  maxedAt: null,
  at: 0,
  weapons: [],
  passives: [],
});

describe('exploits', () => {
  it('rien de débloqué sur un profil neuf', () => {
    for (const rule of RULES) expect(isRuleUnlocked(rule, emptyProfile())).toBe(false);
  });

  it('Bannir : la Bête de feu doit être tuée, pas seulement croisée', () => {
    const profile = emptyProfile();
    profile.enemyKills.fireBeast = 0;
    expect(unlocked('banish', profile)).toBe(false);
    profile.enemyKills.fireBeast = 4;
    expect(unlocked('banish', profile)).toBe(true);
  });

  it('Relance bonus : un duel gagné en 0.4 compte (super mutation déjà portée)', () => {
    const now = emptyProfile();
    now.enemyKills.champion = 1;
    expect(unlocked('bonusReroll', now)).toBe(true);
    const before = emptyProfile();
    before.weapons.bow = {
      runs: 1,
      damage: 0,
      kills: 0,
      variants: { [superKey('volley')]: { runs: 1, damage: 0, kills: 0 } },
      enchantments: {},
    };
    expect(unlocked('bonusReroll', before)).toBe(true);
  });

  it('4e carte : 3 persos différents, pas 3 victoires avec le même', () => {
    const profile = emptyProfile();
    profile.characterVictories = { arcanist: 9 };
    expect(RULES.find((r) => r.id === 'fourthCard')?.progress(profile)).toEqual({
      done: 1,
      goal: 3,
    });
    profile.characterVictories = { arcanist: 1, archer: 1, berserker: 2 };
    expect(unlocked('fourthCard', profile)).toBe(true);
  });
});

describe('victoires par perso — sauvegarde', () => {
  it('sauvegarde d’avant : victoires retrouvées dans l’historique', () => {
    const history = [run('arcanist', true), run('archer', false), run('arcanist', true)];
    const profile = parseProfile({ version: PROFILE_VERSION, history });
    expect(profile.characterVictories).toEqual({ arcanist: 2 });
  });

  it('ensuite, le compteur fait foi : l’historique n’est pas recompté', () => {
    const profile = emptyProfile();
    profile.characterVictories = { arcanist: 5 };
    profile.history = [run('arcanist', true)];
    const raw: unknown = JSON.parse(JSON.stringify(serializeProfile(profile)));
    expect(parseProfile(raw).characterVictories).toEqual({ arcanist: 5 });
    expect(
      parseProfile({ version: PROFILE_VERSION, characterVictories: { triche: 3, archer: -1 } })
        .characterVictories,
    ).toEqual({});
  });
});

describe('annonce sur l’écran de fin', () => {
  const report = (over: Partial<RunReport>): RunReport => ({
    character: 'archer',
    victory: false,
    endless: false,
    time: 900,
    kills: 0,
    enemyKills: {},
    gold: 0,
    level: 1,
    maxedAt: null,
    weapons: [],
    passives: [],
    ...over,
  });
  const names = (profile: Profile, r: RunReport) => newlyUnlocked(profile, r).map((x) => x.id);

  it('seulement ce que cette partie débloque, sans toucher au profil', () => {
    const profile = emptyProfile();
    const beast = report({ enemyKills: { fireBeast: 1 } });
    expect(names(profile, report({}))).toEqual([]);
    expect(names(profile, beast)).toEqual(['banish']);
    expect(profile).toEqual(emptyProfile());
    profile.enemyKills.fireBeast = 1;
    expect(names(profile, beast)).toEqual([]);
  });

  it('3e perso victorieux : la 4e carte ; pas avec un perso qui avait déjà gagné', () => {
    const profile = emptyProfile();
    profile.characterVictories = { arcanist: 2, runist: 1 };
    profile.victories = 3; // la malédiction I est déjà là
    expect(names(profile, report({ victory: true }))).toEqual(['fourthCard', 'skin']);
    expect(names(profile, report({ victory: true, character: 'runist' }))).toEqual([]);
    expect(names(profile, report({ victory: false }))).toEqual([]);
  });
});
