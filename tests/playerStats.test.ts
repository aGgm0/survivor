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

/** Un perso fictif (le bloc B donnera les vraies stats). */
const TANKY: PlayerBaseStats = {
  maxHp: 140,
  speed: 180,
  pickupRadius: 60,
  regen: 0.2,
  physicalResist: 20,
  magicalResist: 10,
};

describe('stats du perso', () => {
  it('aujourd’hui, tous les persos ont les stats de PLAYER_BASE (rien ne change en jeu)', () => {
    for (const c of CHARACTERS) expect(characterStats(c)).toBe(PLAYER_BASE);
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
