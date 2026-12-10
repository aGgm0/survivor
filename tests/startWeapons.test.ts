import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/math';
import { CHARACTERS } from '../src/data/characters';
import { WEAPONS, WEAPON_LIST } from '../src/data/weapons';
import { startWeaponChoices, startWeaponViews } from '../src/systems/startWeapons';

const byId = (id: string) => CHARACTERS.find((c) => c.id === id)!;

describe('arme de départ au choix', () => {
  it('4 armes différentes, celle de prédilection en premier, au moins une de l’autre type', () => {
    for (const c of CHARACTERS) {
      for (let seed = 1; seed <= 30; seed++) {
        const picks = startWeaponChoices(c, WEAPON_LIST, new Rng(seed));
        expect(picks).toHaveLength(4);
        expect(new Set(picks).size).toBe(4);
        expect(picks[0]).toBe(c.weapon);
        expect(
          picks.some((w) => w.damageType !== c.weapon.damageType),
          c.id,
        ).toBe(true);
      }
    }
  });

  it('seulement parmi les armes données (débloquées) ; moins de 4 : toutes', () => {
    const unlocked = [WEAPONS.arcaneBolt, WEAPONS.burningAura, WEAPONS.runicOrbs, WEAPONS.sword];
    const picks = startWeaponChoices(byId('arcanist'), unlocked, new Rng(3));
    expect(new Set(picks)).toEqual(new Set(unlocked));
    const few = startWeaponChoices(
      byId('arcanist'),
      [WEAPONS.arcaneBolt, WEAPONS.sword],
      new Rng(3),
    );
    expect(few).toEqual([WEAPONS.arcaneBolt, WEAPONS.sword]);
  });

  it('même seed, même tirage ; le tirage change d’une seed à l’autre', () => {
    const c = byId('stormcaller');
    const a = startWeaponChoices(c, WEAPON_LIST, new Rng(5));
    expect(startWeaponChoices(c, WEAPON_LIST, new Rng(5))).toEqual(a);
    const draws = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8].map((s) =>
        startWeaponChoices(c, WEAPON_LIST, new Rng(s))
          .map((w) => w.id)
          .join(),
      ),
    );
    expect(draws.size).toBeGreaterThan(1);
  });

  it('cartes : badge doré sur l’arme de prédilection, stats avec les bonus du perso, sans crans', () => {
    const runist = byId('runist');
    const [orbs, sword] = startWeaponViews(runist, [WEAPONS.runicOrbs, WEAPONS.sword]);
    expect(orbs?.kind).toBe('startFavorite');
    expect(sword?.kind).toBe('startWeapon');
    expect(orbs?.level).toBeUndefined();
    expect(orbs?.scope).not.toContain('emplacement');
    // Orbes : 17,5 × 1,15 × (1 + 10 % de la famille) ≈ 22,1 → 23 affiché (arrondi au-dessus)
    const damage = orbs?.changes?.find((c) => c.label === 'dégâts');
    const plain = startWeaponViews(byId('archer'), [WEAPONS.runicOrbs])[0]?.changes?.find(
      (c) => c.label === 'dégâts',
    );
    expect(damage?.after).not.toBe(plain?.after);
  });
});
