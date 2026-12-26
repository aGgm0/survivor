import { describe, expect, it } from 'vitest';
import { SaveStore, type KeyValueStorage } from '../src/core/SaveStore';
import { emptyProfile } from '../src/data/profile';
import { DEFAULT_SETTINGS } from '../src/data/settings';
import {
  GameSave,
  PREVIOUS_SUFFIX,
  UNREADABLE_SUFFIX,
  beforeMigrationKey,
} from '../src/save/GameSave';
import { PROFILE_MIGRATIONS, migrate } from '../src/save/migrations';
import {
  PROFILE_KEY,
  PROFILE_VERSION,
  parseProfile,
  serializeProfile,
} from '../src/save/profileSave';
import { EXPORT_PREFIX, exportProfile, importProfile } from '../src/save/transfer';
import { ENEMY_TYPE_LIST } from '../src/data/enemies';
import save040 from './fixtures/profile-0.4.0.json';

/** Faux localStorage en mémoire : les tests ne touchent jamais la vraie sauvegarde. */
class MemoryStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

function setup(profileText?: string): { storage: MemoryStorage; save: GameSave } {
  const storage = new MemoryStorage();
  if (profileText !== undefined) storage.setItem(PROFILE_KEY, profileText);
  return { storage, save: new GameSave(new SaveStore(storage)) };
}

/** Le profil attendu d'une sauvegarde : ce qu'elle contient, sans version ni savedWith. */
function contentOf(raw: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...raw };
  delete rest.version;
  delete rest.savedWith;
  return rest;
}

describe('sauvegarde de la 0.4.0', () => {
  it('se relit sans perte (seuls les champs absents sont complétés à vide)', () => {
    const profile = parseProfile(save040);
    const expected = structuredClone(contentOf(save040)) as Record<string, unknown>;
    // Une arme jouée avant la 0.3.7 n'a pas de détail : il est complété à vide, rien d'autre.
    const weapons = expected.weapons as Record<string, Record<string, unknown>>;
    weapons.chainLightning = { ...weapons.chainLightning, variants: {}, enchantments: {} };
    const history = expected.history as Record<string, unknown>[];
    const sword = (history[1]?.weapons as Record<string, unknown>[])[0] as Record<string, unknown>;
    Object.assign(sword, { enchantment: null, superMutation: false });
    // v1 → v2 (0.5) : les défis deviennent des déblocages. Pyromancien et Lame-mage par leurs
    // kills, Runiste et Berserker par leurs défis de boss ; l'Éclair a été joué, la Hache vient
    // du Berserker.
    delete expected.challenges;
    // Bestiaire (v3) : tout ce qui arrive avant 23:36 est révélé, sauf le Champion
    expected.enemyKills = Object.fromEntries(
      ENEMY_TYPE_LIST.filter(
        (t) =>
          !t.prop && t.id !== 'champion' && t.id !== 'demonPrince' && !t.id.startsWith('mimic'),
      ).map((t) => [t.id, 0]),
    );
    // Victoires par perso (0.5, bloc E) : retrouvées dans l'historique
    expected.characterVictories = { arcanist: 1 };
    expected.wornSkins = []; // apparences (0.5.1)
    for (const run of history) run.skin = false;
    expected.bestCurse = 0; // malédictions (0.5.1) : aucun cran gagné
    expected.curseRun = 0; // run de malédiction (0.6.3)
    expected.curseRunsWon = 0;
    expected.unlockedCharacters = ['arcanist', 'pyromancer', 'bladeMage', 'runist', 'berserker'];
    expected.unlockedWeapons = [
      'arcaneBolt',
      'burningAura',
      'runicOrbs',
      'sword',
      'chainLightning',
      'throwingAxe',
    ];
    expect(profile).toEqual(expected);
  });

  it('se recharge par le jeu à l’identique et repart telle quelle à l’écriture', () => {
    const { storage, save } = setup(JSON.stringify(save040));
    const profile = save.loadProfile();
    expect(save.profileStatus).toBe('migrated'); // v1 → v3
    save.saveProfile(profile);
    const again = new GameSave(new SaveStore(storage)).loadProfile();
    expect(again).toEqual(profile);
  });
});

describe('copies de secours', () => {
  it('chaque écriture garde la version d’avant', () => {
    const { storage, save } = setup();
    const profile = save.loadProfile();
    expect(save.profileStatus).toBe('empty');
    profile.gold = 10;
    save.saveProfile(profile);
    expect(storage.getItem(PROFILE_KEY + PREVIOUS_SUFFIX)).toBeNull();
    profile.gold = 20;
    save.saveProfile(profile);
    expect(save.previousProfile()?.gold).toBe(10);
  });

  it('restaurer la précédente l’échange avec l’actuelle (on peut revenir en arrière)', () => {
    const { save } = setup();
    const profile = save.loadProfile();
    profile.runs = 1;
    save.saveProfile(profile);
    profile.runs = 2;
    save.saveProfile(profile);
    const previous = save.previousProfile();
    expect(previous?.runs).toBe(1);
    save.replaceProfile(profile, previous ?? emptyProfile());
    expect(profile.runs).toBe(1);
    expect(save.previousProfile()?.runs).toBe(2);
  });

  it('une sauvegarde illisible est mise de côté avant d’être écrasée', () => {
    const { storage, save } = setup('{"runs": 12, oups');
    const profile = save.loadProfile();
    expect(save.profileStatus).toBe('unreadable');
    expect(profile).toEqual(emptyProfile());
    expect(storage.getItem(PROFILE_KEY + UNREADABLE_SUFFIX)).toBe('{"runs": 12, oups');
  });

  it('une sauvegarde d’une version plus récente du jeu est mise de côté, pas devinée', () => {
    const newer = JSON.stringify({ version: PROFILE_VERSION + 1, runs: 99 });
    const { storage, save } = setup(newer);
    expect(save.loadProfile()).toEqual(emptyProfile());
    expect(save.profileStatus).toBe('unreadable');
    expect(storage.getItem(PROFILE_KEY + UNREADABLE_SUFFIX)).toBe(newer);
  });

  it('les réglages se relisent comme avant', () => {
    const { save } = setup();
    expect(save.loadSettings()).toEqual(DEFAULT_SETTINGS);
    save.saveSettings({ ...DEFAULT_SETTINGS, screenShake: false });
    expect(save.loadSettings().screenShake).toBe(false);
  });
});

describe('migrations', () => {
  // Étape fictive v0 → v1 (renomme un champ), suivie des vraies étapes du profil
  const steps = {
    ...PROFILE_MIGRATIONS,
    0: (raw: Readonly<Record<string, unknown>>) => ({ ...raw, gold: raw.coins }),
  };

  it('passent chaque étape dans l’ordre et portent le nouveau numéro', () => {
    expect(migrate({ version: 0, coins: 5 }, 0, 1, steps)).toEqual({
      version: 1,
      coins: 5,
      gold: 5,
    });
  });

  it('une étape manquante : null (on ne devine pas)', () => {
    expect(migrate({ version: 0 }, 0, 2, { 0: steps[0] })).toBeNull();
  });

  it('le profil passe par ses migrations avant d’être relu', () => {
    expect(parseProfile({ version: 0, coins: 42 }, steps).gold).toBe(42);
    expect(parseProfile({ version: 0, coins: 42 }, {})).toEqual(emptyProfile());
  });

  it('la sauvegarde d’avant une migration est gardée une fois, jamais écrasée', () => {
    const old = JSON.stringify({ version: 0, runs: 3 });
    const { storage, save } = setup(old);
    save.loadProfile();
    expect(save.profileStatus).toBe('migrated');
    const key = beforeMigrationKey(PROFILE_KEY, 0);
    expect(storage.getItem(key)).toBe(old);
    storage.setItem(PROFILE_KEY, JSON.stringify({ version: 0, runs: 4 }));
    save.loadProfile();
    expect(storage.getItem(key)).toBe(old);
  });
});

describe('export / import en texte', () => {
  it('aller-retour : le profil importé est celui exporté', () => {
    const profile = parseProfile(save040);
    const text = exportProfile(profile);
    expect(text.startsWith(EXPORT_PREFIX)).toBe(true);
    expect(text).not.toMatch(/\s/);
    expect(importProfile(text)).toEqual(profile);
  });

  it('accepte le texte coupé par des retours à la ligne, ou le JSON tel quel', () => {
    const profile = parseProfile(save040);
    const text = exportProfile(profile);
    const wrapped = `  ${text.slice(0, 40)}\n${text.slice(40)}  `;
    expect(importProfile(wrapped)).toEqual(profile);
    expect(importProfile(JSON.stringify(serializeProfile(profile)))).toEqual(profile);
  });

  it('refuse ce qui ne ressemble pas à un profil (il ne doit jamais remplacer par un vide)', () => {
    expect(importProfile('   ')).toBe('empty');
    expect(importProfile('bonjour')).toBe('invalid');
    expect(importProfile(`${EXPORT_PREFIX}@@@`)).toBe('invalid');
    expect(importProfile('{"runs": 3}')).toBe('invalid');
    expect(importProfile('[1, 2]')).toBe('invalid');
    expect(importProfile(JSON.stringify({ version: PROFILE_VERSION + 1 }))).toBe('newer');
  });
});
