import { describe, expect, it } from 'vitest';
import list from '../public/assets/sprites/skins/skins_list?raw';
import { CHARACTERS } from '../src/data/characters';
import { newlyUnlocked } from '../src/data/feats';
import { emptyProfile, recordRun } from '../src/data/profile';
import { SKIN_NAMES, Wardrobe } from '../src/data/skins';
import { characterLook } from '../src/data/sprites';
import { parseProfile, serializeProfile } from '../src/save/profileSave';
import type { RunReport } from '../src/types/RunReport';

const report = (over: Partial<RunReport> = {}): RunReport => ({
  character: 'archer',
  victory: true,
  endless: false,
  time: 1200,
  kills: 0,
  enemyKills: {},
  gold: 0,
  level: 1,
  maxedAt: null,
  weapons: [],
  passives: [],
  ...over,
});

describe('apparences des persos', () => {
  it('une par perso, avec ses images dans l’atlas et le héros du pack en secours', () => {
    expect(Object.keys(SKIN_NAMES).sort()).toEqual(CHARACTERS.map((c) => c.id).sort());
    const rows = list.trim().split('\n');
    for (const id of Object.keys(SKIN_NAMES)) {
      const look = characterLook(id, true)!;
      expect(look.skinRow, id).toBeDefined();
      expect(look.heroRow, id).toBeUndefined();
      expect(look.fallback?.idle, id).not.toContain('hero');
      expect(characterLook(id, false)?.skinRow, id).toBeUndefined();
      for (const anim of [look.idle, look.run]) {
        // La rangée du portrait (CSS) est bien celle que lit le jeu
        expect(rows).toContain(
          `${anim}_f0 ${anim === look.idle ? 0 : 112} ${look.skinRow! * 36} 28 36`,
        );
      }
    }
  });

  it('gagner avec un perso débloque la sienne seulement, annoncée une fois', () => {
    const profile = emptyProfile();
    const wardrobe = new Wardrobe(profile);
    expect(wardrobe.toggle('archer')).toBe(false);
    expect(newlyUnlocked(profile, report({ victory: false })).some((u) => u.id === 'skin')).toBe(
      false,
    );
    expect(newlyUnlocked(profile, report()).find((u) => u.id === 'skin')?.character).toBe('archer');
    recordRun(profile, report());
    expect(newlyUnlocked(profile, report()).some((u) => u.id === 'skin')).toBe(false);
    expect(wardrobe.isUnlocked('archer')).toBe(true);
    expect(wardrobe.isUnlocked('arcanist')).toBe(false);
  });

  it('le choix est gardé dans la sauvegarde ; un id inventé est ignoré', () => {
    const profile = recordRun(emptyProfile(), report({ skin: true }));
    const wardrobe = new Wardrobe(profile);
    expect(wardrobe.isWorn('archer')).toBe(false);
    expect(wardrobe.toggle('archer')).toBe(true);
    const saved = JSON.parse(JSON.stringify(serializeProfile(profile))) as Record<string, unknown>;
    const read = parseProfile(saved);
    expect(new Wardrobe(read).isWorn('archer')).toBe(true);
    expect(read.history[0]?.skin).toBe(true);
    expect(parseProfile({ ...saved, wornSkins: ['triche', 3] }).wornSkins).toEqual([]);
    expect(wardrobe.toggle('archer')).toBe(true);
    expect(wardrobe.isWorn('archer')).toBe(false);
  });

  it('portée sans victoire (sauvegarde modifiée) : elle ne s’affiche pas', () => {
    const profile = { ...emptyProfile(), wornSkins: ['archer'] };
    expect(new Wardrobe(profile).isWorn('archer')).toBe(false);
  });

  it('?tout : toutes à l’essai, sans toucher au profil', () => {
    const profile = emptyProfile();
    const wardrobe = new Wardrobe(profile, true);
    expect(wardrobe.toggle('trapper')).toBe(false);
    expect(wardrobe.isWorn('trapper')).toBe(true);
    expect(profile).toEqual(emptyProfile());
  });
});
