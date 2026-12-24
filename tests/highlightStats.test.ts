import { describe, expect, it } from 'vitest';
import { ENCHANTMENTS } from '../src/data/enchantments';
import { PASSIVES, passiveDescriptionAt } from '../src/data/upgrades';
import { WEAPONS, type WeaponDef } from '../src/data/weapons';
import { capitalize, splitStats } from '../src/ui/highlightStats';

/** Chiffres colorés d'un texte : [chiffre, ton] */
const stats = (text: string) =>
  splitStats(text)
    .filter((p) => p.tone)
    .map((p) => [p.text, p.tone]);

describe('splitStats', () => {
  it('gains en vert, pertes en rouge, avec leur unité', () => {
    expect(splitStats('Rayon +20 px max')).toEqual([
      { text: 'Rayon ' },
      { text: '+20 px', tone: 'up' },
      { text: ' max' },
    ]);
    expect(stats('Dégâts ×1,6 · recul ×0,3')).toEqual([
      ['×1,6', 'up'],
      ['×0,3', 'down'],
    ]);
  });

  it('un délai plus court ou un ennemi moins résistant est un gain', () => {
    expect(stats('Délai -20 %')).toEqual([['-20 %', 'up']]);
    expect(stats('Délai ×0,85 · délai ×1,3')).toEqual([
      ['×0,85', 'up'],
      ['×1,3', 'down'],
    ]);
    expect(stats('Résistances de l’ennemi −10 par coup')).toEqual([['−10', 'up']]);
    expect(stats('+6 de résistance magique')).toEqual([['+6', 'up']]);
  });

  it('une perte reste une perte, quel que soit son signe', () => {
    expect(stats('Perd 6 % de dégâts par saut')).toEqual([['6 %', 'down']]);
    expect(stats('+1 % de perte tous les 20 px')[0]).toEqual(['+1 %', 'down']);
  });

  it('une simple quantité a la couleur de la carte ; un ordinal n’est pas un chiffre', () => {
    expect(stats('Crevasse 2 s · 3 orbes')).toEqual([
      ['2 s', 'plain'],
      ['3', 'plain'],
    ]);
    expect(stats('Explose sur 160 px au 40e saut')).toEqual([['160 px', 'plain']]);
    expect(stats('2e coup : 60 % des dégâts')).toEqual([['60 %', 'plain']]);
  });

  it('ne perd aucun caractère', () => {
    const desc = '+1 orbe · +3 dégâts, recul ×0,3 · 2e onde';
    expect(
      splitStats(desc)
        .map((p) => p.text)
        .join(''),
    ).toBe(desc);
  });

  it('met la première lettre en majuscule', () => {
    expect(capitalize('dégâts ×2')).toBe('Dégâts ×2');
    expect(capitalize('+2 sauts')).toBe('+2 sauts');
  });
});

describe('textes des cartes', () => {
  it('Célérité et Hâte annoncent la moitié à partir du niveau 6', () => {
    const passive = (id: string) => PASSIVES.find((p) => p.id === id)!;
    expect(passiveDescriptionAt(passive('haste'), 5)).toBe('Délai −8 %');
    expect(passiveDescriptionAt(passive('haste'), 6)).toBe('Délai −4 %');
    expect(passiveDescriptionAt(passive('power'), 6)).toBe('+10 % de dégâts');
  });

  // Retour de jeu (2026-12-24) : « y'a des 25 % avec rien derrière »
  it('aucune ligne n’est un chiffre seul', () => {
    const texts = Object.values<WeaponDef>(WEAPONS)
      .flatMap((w) => w.mutations ?? [])
      .flatMap((m) => [
        m.description,
        m.superMutation.description,
        m.superMutation.awakening?.description ?? '',
      ])
      .concat(Object.values(ENCHANTMENTS).map((e) => e.description));
    for (const line of texts.filter(Boolean).flatMap((t) => t.split(' · '))) {
      const words = splitStats(line)
        .filter((p) => !p.tone)
        .map((p) => p.text)
        .join(' ')
        .replace(/toutes les|tous les|au maximum|pendant/g, '');
      expect(words, line).toMatch(/[a-zà-ÿ]{3}/i);
    }
  });
});
