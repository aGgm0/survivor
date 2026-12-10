import { describe, expect, it } from 'vitest';
import { CHARACTERS, characterStats } from '../src/data/characters';
import { PLAYER_BASE, type PlayerBaseStats } from '../src/data/player';
import { applyShopBonuses } from '../src/data/shop';
import { PASSIVES } from '../src/data/upgrades';
import { WEAPONS } from '../src/data/weapons';
import { Player } from '../src/entities/Player';
import { Weapon } from '../src/entities/Weapon';
import { applyCharacterStats } from '../src/systems/playerStats';
import { rebuildPassiveStats } from '../src/systems/upgrades';

/** Un perso fictif, sans bonus. */
const TANKY: PlayerBaseStats = {
  maxHp: 140,
  speed: 180,
  pickupRadius: 60,
  regen: 0.2,
  physicalResist: 20,
  magicalResist: 10,
};

describe('stats du perso', () => {
  it('fiche du 2026-12-10 : PV, vitesse et résistances de chaque perso', () => {
    const table = Object.fromEntries(
      CHARACTERS.map((c) => {
        const s = characterStats(c);
        return [c.id, [s.maxHp, s.speed, s.physicalResist, s.magicalResist]];
      }),
    );
    expect(table).toEqual({
      arcanist: [100, 200, 0, 10],
      pyromancer: [115, 190, 0, 20],
      runist: [90, 210, 0, 15],
      bladeMage: [130, 195, 20, 10],
      archer: [85, 220, 0, 0],
      berserker: [140, 185, 20, 0],
      trapper: [100, 215, 10, 10],
      stormcaller: [90, 205, 0, 20],
    });
    for (const c of CHARACTERS) {
      expect(characterStats(c).regen).toBe(PLAYER_BASE.regen);
      expect(characterStats(c).pickupRadius).toBe(PLAYER_BASE.pickupRadius);
    }
  });

  it('début de partie : le joueur prend la base du perso, PV pleins', () => {
    const p = new Player();
    applyCharacterStats(p, TANKY);
    expect(p.maxHp).toBe(140);
    expect(p.hp).toBe(140);
    expect(p.speed).toBe(180);
    expect(p.regen).toBe(0.2);
    expect(p.physicalResist).toBe(20);
    expect(p.magicalResist).toBe(10);
  });

  it('passifs et Boutique ajoutent leur pourcentage à la base du perso', () => {
    const p = new Player();
    applyCharacterStats(p, TANKY);
    const swiftness = PASSIVES.find((x) => x.stat === 'speedPct');
    expect(swiftness).toBeDefined();
    rebuildPassiveStats(p, new Map([[swiftness?.id ?? '', 1]]));
    const afterPassive = p.speed;
    expect(afterPassive).toBeGreaterThan(180);
    // Un même % donne moins de vitesse à un perso plus lent : il porte sur SA base.
    const plain = new Player();
    rebuildPassiveStats(plain, new Map([[swiftness?.id ?? '', 1]]));
    expect(afterPassive - 180).toBeLessThan(plain.speed - PLAYER_BASE.speed);
    applyShopBonuses(p, { startSwiftness: 1 });
    expect(p.speed).toBeGreaterThan(afterPassive);
  });

  it('recalcul des passifs (menu F2) : repart de la base du perso, résistances comprises', () => {
    const p = new Player();
    applyCharacterStats(p, TANKY);
    p.physicalResist = 0;
    rebuildPassiveStats(p, new Map());
    expect(p.maxHp).toBe(140);
    expect(p.physicalResist).toBe(20);
  });

  it('pénétration par type : seulement pour les armes de ce type', () => {
    const p = new Player();
    p.typePenetration.physical = 10;
    const sword = new Weapon(WEAPONS.sword);
    const bolt = new Weapon(WEAPONS.arcaneBolt);
    sword.recompute(p);
    bolt.recompute(p);
    expect(sword.penetration).toBe(10);
    expect(bolt.penetration).toBe(0);
  });
});

/** Le joueur d'un perso, et une de ses armes recalculée avec ses bonus. */
function armed(characterId: string | null, weaponId: keyof typeof WEAPONS): Weapon {
  const p = new Player();
  const c = CHARACTERS.find((x) => x.id === characterId);
  if (c) applyCharacterStats(p, characterStats(c));
  const w = new Weapon(WEAPONS[weaponId]);
  w.recompute(p);
  return w;
}

describe('bonus des persos sur leurs armes', () => {
  it('bonus de type : dégâts des armes de ce type seulement', () => {
    expect(armed('arcanist', 'arcaneBolt').damage).toBeCloseTo(
      armed(null, 'arcaneBolt').damage * 1.1,
    );
    expect(armed('arcanist', 'sword').damage).toBeCloseTo(armed(null, 'sword').damage);
    expect(armed('berserker', 'sword').damage).toBeCloseTo(armed(null, 'sword').damage * 1.1);
  });

  it('pénétration de type du perso : Runiste magique, Archère physique', () => {
    expect(armed('runist', 'runicOrbs').penetration).toBe(10);
    expect(armed('runist', 'sword').penetration).toBe(0);
    expect(armed('archer', 'bow').penetration).toBe(armed(null, 'bow').penetration + 10);
  });

  it('bonus de famille : seulement sur les armes de la famille', () => {
    // Arcaniste : vitesse des projectiles +20 % (Trait, Arc, Hache), pas les orbes
    expect(armed('arcanist', 'bow').projectileSpeed).toBeCloseTo(
      armed(null, 'bow').projectileSpeed * 1.2,
    );
    expect(armed('arcanist', 'throwingAxe').projectileSpeed).toBeCloseTo(
      armed(null, 'throwingAxe').projectileSpeed * 1.2,
    );
    expect(armed('arcanist', 'runicOrbs').angularSpeed).toBeCloseTo(
      armed(null, 'runicOrbs').angularSpeed,
    );
    // Pyromancien : taille des zones +15 %
    expect(armed('pyromancer', 'burningAura').radius).toBeCloseTo(
      armed(null, 'burningAura').radius * 1.15,
    );
    // Runiste : orbes +10 % de dégâts (+ rien de magique en plus), rotation +15 %
    expect(armed('runist', 'runicOrbs').damage).toBeCloseTo(armed(null, 'runicOrbs').damage * 1.1);
    expect(armed('runist', 'runicOrbs').angularSpeed).toBeCloseTo(
      armed(null, 'runicOrbs').angularSpeed * 1.15,
    );
    // Lame-mage : portée de l'Épée +15 %
    expect(armed('bladeMage', 'sword').range).toBeCloseTo(armed(null, 'sword').range * 1.15);
    // Archère : délai des projectiles −10 %, pas celui des zones
    expect(armed('archer', 'bow').cooldown).toBeCloseTo(armed(null, 'bow').cooldown * 0.9);
    expect(armed('archer', 'caltrops').cooldown).toBeCloseTo(armed(null, 'caltrops').cooldown);
    // Berserker : recul des projectiles +25 %
    expect(armed('berserker', 'throwingAxe').knockback).toBeCloseTo(
      armed(null, 'throwingAxe').knockback * 1.25,
    );
    // Piégeuse : délai des zones −12 % (Aura comprise)
    expect(armed('trapper', 'caltrops').cooldown).toBeCloseTo(
      armed(null, 'caltrops').cooldown * 0.88,
    );
    expect(armed('trapper', 'burningAura').cooldown).toBeCloseTo(
      armed(null, 'burningAura').cooldown * 0.88,
    );
    // Tempêtiste : +1 saut
    expect(armed('stormcaller', 'chainLightning').jumps).toBe(
      armed(null, 'chainLightning').jumps + 1,
    );
    expect(armed('stormcaller', 'chainLightning').damage).toBeCloseTo(
      armed(null, 'chainLightning').damage * 1.1,
    );
  });

  it('chaque arme a une famille, et chaque perso un bonus sur la famille de son arme de départ', () => {
    for (const c of CHARACTERS) {
      expect(characterStats(c).bonus?.family?.family, c.id).toBe(c.weapon.family);
    }
  });
});
