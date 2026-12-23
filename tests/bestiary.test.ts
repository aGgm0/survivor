import { describe, expect, it } from 'vitest';
import { BESTIARY, arrivalOf, isDiscovered, statsOf, traitsOf } from '../src/data/bestiary';
import { ENEMY_TYPES, ENEMY_TYPE_LIST } from '../src/data/enemies';
import { enemySprite } from '../src/data/sprites';
import { killsText } from '../src/ui/BestiaryOverlay';
import { DUNGEON } from '../src/data/stages';

describe('bestiaire', () => {
  it('chaque ennemi a une fiche et une seule (les petits du Diviseur sont sur la sienne)', () => {
    const shown = BESTIARY.flatMap((e) => (e.child ? [e.type.id, e.child.id] : [e.type.id]));
    const all = ENEMY_TYPE_LIST.filter((t) => !t.prop).map((t) => t.id);
    expect([...shown].sort()).toEqual([...all].sort());
    expect(BESTIARY).toHaveLength(21);
  });

  it('le groupe suit les données, et chaque fiche a un sprite et une heure d’arrivée', () => {
    for (const { type, group } of BESTIARY) {
      expect(group).toBe(type.boss ? 'boss' : type.elite ? 'elite' : 'ordinary');
      expect(enemySprite(type.id)).toBeDefined();
      expect(arrivalOf(DUNGEON, type)).not.toBeNull();
    }
  });

  it('heures d’arrivée lues dans le niveau', () => {
    expect(arrivalOf(DUNGEON, ENEMY_TYPES.basic)).toBe(0);
    expect(arrivalOf(DUNGEON, ENEMY_TYPES.kamikaze)).toBe(480);
    expect(arrivalOf(DUNGEON, ENEMY_TYPES.champion)).toBe(900);
  });

  it('un boss montre ses vrais PV, une ligne par apparition', () => {
    const lines = statsOf(DUNGEON, ENEMY_TYPES.boss);
    expect(lines.map((l) => [l.time, l.hp, l.speed])).toEqual([
      [300, 3000, 70],
      [540, 9000, 140],
    ]);
    expect(lines[1]?.resistances).toEqual({ physical: 60, magical: 60 });
    expect(statsOf(DUNGEON, ENEMY_TYPES.basic)).toHaveLength(1);
  });

  it('kills : 0 vient d’une ancienne sauvegarde (jamais comptés)', () => {
    expect([0, 1, 2].map(killsText)).toEqual(['Déjà croisé', '1 tué', '2 tués']);
  });

  it('traits et fiches révélées', () => {
    expect(traitsOf(ENEMY_TYPES.eyeBoss)).toEqual(['Aucun recul', 'Insensible au ralentissement']);
    expect(traitsOf(ENEMY_TYPES.basic)).toEqual([]);
    expect(isDiscovered({ tank: 0 }, ENEMY_TYPES.tank)).toBe(true);
    expect(isDiscovered({ tank: 0 }, ENEMY_TYPES.basic)).toBe(false);
  });
});
