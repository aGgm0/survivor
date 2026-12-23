import { describe, expect, it } from 'vitest';
import { SOLAR_NOVA_LOOK } from '../src/data/feel';
import { ULTIS } from '../src/data/ultis';
import { WEAPONS } from '../src/data/weapons';
import { prepareSolarNova, solarFront } from '../src/weapons/solarNova';

const frame = (age: number) => ({
  playerX: 0,
  playerY: 0,
  age,
  reach: 700,
  travel: 0.6,
  back: 0.5,
});

describe('Nova solaire (visuel)', () => {
  it('dessine le front là où l’onde touche, dès le lancement : la charge ne le retarde pas', () => {
    expect(solarFront(frame(0))).toBe(0);
    expect(solarFront(frame(SOLAR_NOVA_LOOK.core.chargeTime))).toBeCloseTo((700 * 0.08) / 0.6);
    expect(solarFront(frame(0.6))).toBeCloseTo(700);
    expect(solarFront(frame(0.85))).toBeCloseTo(350);
    expect(solarFront(frame(1.2))).toBe(-1);
  });

  it('ne change que l’ulti : le Cœur de soleil garde le visuel de la Fournaise', () => {
    expect(ULTIS.solarNova.effect.superMutation.sunCore.look).toBe('eclipse');
    const looks = WEAPONS.burningAura.mutations.map((m) =>
      'sunCore' in m.superMutation ? m.superMutation.sunCore : null,
    );
    for (const sun of looks) if (sun) expect(sun).not.toHaveProperty('look');
  });

  it('sans navigateur, laisse l’ancien dessin', () => {
    expect(prepareSolarNova()).toBeNull();
  });
});
