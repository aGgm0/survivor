import { describe, expect, it } from 'vitest';
import { ULTI_GAUGE, ULTIS } from '../src/data/ultis';
import { UltiState } from '../src/systems/UltiState';

const RAGE = ULTIS.rage;

describe('UltiState (jauge de l’ulti)', () => {
  it('commence à moitié pleine et se remplit en 90 s sans kill', () => {
    const u = new UltiState(RAGE);
    expect(u.fill).toBe(ULTI_GAUGE.startFill);
    for (let t = 0; t < 45 * 60 - 1; t++) u.charge(1 / 60, 0, t / 60);
    expect(u.ready(45)).toBe(false);
    u.charge(1 / 60, 0, 45);
    expect(u.ready(45)).toBe(true);
  });

  it('les kills accélèrent la jauge, au plus 1 s gagnée par seconde', () => {
    const few = new UltiState(RAGE, 0);
    few.charge(1, 3, 0); // 1 s + 0,3 s
    expect(few.fill).toBeCloseTo(1.3 / 90);
    const many = new UltiState(RAGE, 0);
    many.charge(1, 500, 0); // plafonné : 1 s + 1 s
    expect(many.fill).toBeCloseTo(2 / 90);
  });

  it('Ferveur : 15 % plus vite, temps et kills compris', () => {
    const u = new UltiState(RAGE, 0, 1.15);
    u.charge(1, 3, 0);
    expect(u.fill).toBeCloseTo((1.3 * 1.15) / 90);
  });

  it('lancer vide la jauge, dure 8 s, et la jauge ne remonte pas pendant ce temps', () => {
    const u = new UltiState(RAGE, 1);
    expect(u.cast(10)).toBe(true);
    expect(u.fill).toBe(0);
    expect(u.isActive(17.9)).toBe(true);
    expect(u.cast(11)).toBe(false);
    u.charge(1, 100, 12);
    expect(u.fill).toBe(0);
    expect(u.isActive(18)).toBe(false);
    u.charge(1, 0, 18);
    expect(u.fill).toBeGreaterThan(0);
  });

  it('un ulti pas encore codé ne se lance jamais', () => {
    const u = new UltiState({ ...ULTIS.rage, effect: undefined }, 1);
    expect(u.available).toBe(false);
    expect(u.cast(0)).toBe(false);
    expect(new UltiState(null, 1).cast(0)).toBe(false);
  });

  it('Rage : +1 PV par kill, 10 PV par seconde au plus, seulement pendant la Rage', () => {
    const u = new UltiState(RAGE, 1);
    expect(u.healForKill(0)).toBe(0);
    u.cast(0);
    let healed = 0;
    for (let i = 0; i < 30; i++) healed += u.healForKill(0.5);
    expect(healed).toBe(10);
    expect(u.healForKill(1.2)).toBe(1); // nouvelle seconde
    expect(u.healForKill(9)).toBe(0); // fini
  });
});
