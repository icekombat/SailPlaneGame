import { describe, expect, it } from 'vitest';
import { REGION_IDS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { planOf, PLOT } from '../src/render/airfield-art';
import { LOOKS, lookFor, STANDARD, variantOf } from '../src/render/airfield-looks';
import { fieldName, nameFields, WINCH } from '../src/render/airfields';
import { World } from '../src/world/world';

describe('Aussehen der Flugplätze', () => {
  it('jede Region hat ihren eigenen Eintrag, Unbekannte den Standard', () => {
    for (const id of REGION_IDS) expect(LOOKS[id], id).toBeDefined();
    expect(lookFor('gibtsnicht')).toBe(STANDARD);
    expect(lookFor('alpen').house).toBe('holz');
    expect(lookFor('harz').house).toBe('fachwerk');
    expect(lookFor('heide').house).toBe('klinker');
  });

  it('gleicher Seed, gleicher Platz, und die Plätze unterscheiden sich', () => {
    expect(variantOf(5, 3)).toEqual(variantOf(5, 3));
    const all = Array.from({ length: 12 }, (_, i) => JSON.stringify(variantOf(5, i + 1)));
    expect(new Set(all).size).toBeGreaterThan(10);
  });

  it('der Startplatz ist bei jedem Seed wie auf dem gemalten Bild', () => {
    expect(variantOf(1, 0)).toEqual(variantOf(999, 0));
    const plan = planOf(variantOf(1, 0));
    // Vereinsheim links, Halle rechts davon
    expect(plan.house).toBeLessThan(plan.hangar - 11.5);
  });

  it('alles steht auf dem gemalten Ausschnitt', () => {
    for (let i = 0; i < 40; i++) {
      const plan = planOf(variantOf(8, i));
      for (const x of [plan.house, plan.house + 13, plan.hangar - 12, plan.hangar + 12, plan.cars + 5, ...plan.gliders, plan.mast]) {
        expect(Math.abs(x)).toBeLessThan(PLOT.half);
      }
      // Halle und Vereinsheim überdecken sich nicht.
      expect(plan.house + 11.5 < plan.hangar - 11.5 || plan.house > plan.hangar + 11.5).toBe(true);
    }
  });

  it('die Winde steht auf der Bahn des Startplatzes', () => {
    expect(WINCH).toBeGreaterThan(TUNING.world.startX);
    expect(WINCH).toBeLessThan(TUNING.world.airfieldHalfLength);
  });

  it('Schilder sagen „Platz 3“ oder den Namen der Reise', () => {
    const world = new World(1);
    expect(fieldName(world, 0)).toBe('Start');
    expect(fieldName(world, 3)).toBe('Platz 3');
    nameFields(world, (i) => (i === 3 ? 'Uelzen' : `Platz ${i}`));
    expect(fieldName(world, 3)).toBe('Uelzen');
  });
});
