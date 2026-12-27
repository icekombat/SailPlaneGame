import { describe, expect, it } from 'vitest';
import { REGION_IDS, REGIONS } from '../src/config/regions';
import { CELLS, segmentOf } from '../src/render/landscape';
import { dip, noise2, sway } from '../src/render/organic';
import { SCENERY } from '../src/render/scenery';
import { World } from '../src/world/world';

describe('Landschaft', () => {
  it('lässt die Geländelinie genau, egal wie geschwungen die Grenzen sind', () => {
    for (let id = -200; id < 400; id += 7) {
      expect(Math.abs(sway(id, 0))).toBe(0);
      expect(dip(id, 0)).toBe(0);
    }
  });

  it('hält Grenzen so dicht, dass sie ihre Felder nicht kreuzen', () => {
    for (let id = 0; id < 3000; id++) {
      for (const d of [20, 60, 118, 235]) {
        expect(Math.abs(sway(id, d))).toBeLessThanOrEqual(44);
        expect(Math.abs(dip(id, d))).toBeLessThan(13);
      }
    }
    expect(dip(5, Infinity)).toBe(0);
  });

  it('rauscht weich und zwischen 0 und 1', () => {
    let last = noise2(1, 0, 0.5, 3);
    for (let x = 0.05; x < 20; x += 0.05) {
      const now = noise2(1, x, 0.5, 3);
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThanOrEqual(1);
      expect(Math.abs(now - last)).toBeLessThan(0.1);
      last = now;
    }
  });

  it('baut in jeder Region jeden Abschnitt, bei gleichem Seed immer gleich', () => {
    for (const region of REGION_IDS) {
      const build = () => {
        const world = new World(5, REGIONS[region]);
        return Array.from({ length: 30 }, (_, i) => segmentOf(world, 5, i)).map((s) => ({
          kind: s.kind,
          items: s.items.map((it) => `${it.sprite ?? it.house?.form ?? 'haus'}:${it.x.toFixed(1)}:${it.d.toFixed(1)}`),
          fields: s.fields.length,
          paths: s.paths.length,
        }));
      };
      const first = build();
      expect(build()).toEqual(first);
      for (const s of first) expect(s.items.length).toBeLessThan(900);
    }
  });

  it('nimmt Heidetypisches nur aus der Tabelle', () => {
    expect(SCENERY.heide.heathland.hives).toBeGreaterThan(0);
    expect(SCENERY.rhoen.heathland.hives).toBe(0);
    expect(CELLS).toBeGreaterThan(0);
  });
});
