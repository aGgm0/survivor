import { describe, expect, it } from 'vitest';
import { ABYSS, PRINCE } from '../src/data/abyss';
import { SFX } from '../src/data/audio';

/** Fichiers WAV en base64 : 44 octets d'en-tête, puis 16 bits mono à 44 100 Hz */
const FILES = import.meta.glob<string>('../public/assets/audio/sfx/*.wav', {
  query: '?inline',
  import: 'default',
  eager: true,
});

function samplesOf(name: string): Int16Array {
  const url = FILES[`../public/assets/audio/sfx/${name}.wav`] ?? '';
  const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  return new Int16Array(bytes.buffer, 44);
}

const duration = (name: string) => samplesOf(name).length / 44100;

describe('sons du Prince des démons', () => {
  it('chaque bruitage du jeu a son fichier', () => {
    for (const name of Object.keys(SFX)) {
      expect(FILES, name).toHaveProperty([`../public/assets/audio/sfx/${name}.wav`]);
    }
  });

  it('chaque annonce dure jusqu’au coup', () => {
    expect(duration('prince-claws')).toBeCloseTo(PRINCE.claws.windup, 2);
    expect(duration('prince-orbs')).toBeCloseTo(PRINCE.orbs.windup, 2);
    expect(duration('prince-rifts')).toBeCloseTo(PRINCE.rifts.windup, 2);
    expect(duration('prince-harpoon')).toBeCloseTo(PRINCE.harpoon.windup, 2);
    expect(duration('prince-wall')).toBeCloseTo(PRINCE.wall.windup, 2);
    expect(duration('prince-scythes')).toBeCloseTo(PRINCE.scythes.windup, 2);
    expect(duration('prince-spin')).toBeCloseTo(PRINCE.scythes.duration, 2);
    expect(duration('prince-mirrors')).toBeCloseTo(PRINCE.mirrors.windup, 2);
    const { windup, duration: pull } = PRINCE.blackHole;
    expect(duration('prince-hole')).toBeCloseTo(windup + pull, 2);
    expect(duration('prince-rebirth')).toBeCloseTo(PRINCE.rebirth.duration, 2);
    expect(duration('prince-judgment')).toBeCloseTo(PRINCE.judgment.windup, 2);
    expect(duration('prince-eclipse')).toBeCloseTo(PRINCE.eclipse.windup, 2);
  });

  it('le choc de l’effondrement tombe quand le bord de l’île tombe', () => {
    const samples = samplesOf('abyss-collapse');
    let loudest = 0;
    samples.forEach((v, i) => {
      if (Math.abs(v) > Math.abs(samples[loudest] ?? 0)) loudest = i;
    });
    const at = loudest / 44100;
    expect(at).toBeGreaterThanOrEqual(ABYSS.collapse);
    expect(at).toBeLessThan(ABYSS.collapse + 0.15);
  });
});
