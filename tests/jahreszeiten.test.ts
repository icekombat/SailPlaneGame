import { afterEach, describe, expect, it } from 'vitest';
import { REGION_IDS, REGIONS } from '../src/config/regions';
import { segmentOf } from '../src/render/landscape';
import { isSeason, LOOKS, NO_RAPE, seasonHex, seasonRGB, SEASONS, setSeason } from '../src/render/season';
import { World } from '../src/world/world';

const land = (region: (typeof REGION_IDS)[number]) => {
  const world = new World(5, REGIONS[region]);
  return { world, segments: Array.from({ length: 30 }, (_, i) => segmentOf(world, 5, i)) };
};

describe('Jahreszeiten', () => {
  afterEach(() => setSeason('summer'));

  it('lässt im Sommer jede Farbe, wie sie ist', () => {
    for (const hex of ['#44703a', '#a6c568', '#9a86a0', '#ffffff']) expect(seasonHex(hex)).toBe(hex);
    expect(seasonRGB(130, 170, 80)).toEqual([130, 170, 80]);
  });

  it('tauscht nur gültige Farben aus und rührt Dächer und Himmel nicht an', () => {
    for (const s of SEASONS) {
      for (const [from, to] of Object.entries(LOOKS[s].swap)) {
        expect(from).toMatch(/^#[0-9a-f]{6}$/);
        expect(to).toMatch(/^#[0-9a-f]{6}$/);
      }
      setSeason(s);
      expect(seasonHex('#b05a46')).toBe('#b05a46');
      expect(seasonHex('#2a74c8')).toBe('#2a74c8');
    }
    setSeason('autumn');
    expect(seasonHex('#88b450')).not.toBe('#88b450');
  });

  it('erkennt nur die vier Namen', () => {
    expect(SEASONS.every(isSeason)).toBe(true);
    expect(isSeason('winter')).toBe(false);
    expect(isSeason(null)).toBe(false);
  });

  it('ändert nie die Luft und nie das Gelände', () => {
    for (const region of REGION_IDS) {
      const air = () => {
        const { world } = land(region);
        return Array.from({ length: 80 }, (_, i) => [world.heightAt(i * 400), world.surfaceAt(i * 400)]);
      };
      setSeason('summer');
      const summer = air();
      setSeason('autumn');
      expect(air()).toEqual(summer);
    }
  });

  it('baut in jeder Region und Jahreszeit jeden Abschnitt, bei gleichem Seed immer gleich', () => {
    for (const s of SEASONS) {
      setSeason(s);
      for (const region of REGION_IDS) {
        const first = land(region).segments.map((g) => [g.kind, g.items.length, g.fields.map((f) => f.crop).join()]);
        expect(land(region).segments.map((g) => [g.kind, g.items.length, g.fields.map((f) => f.crop).join()])).toEqual(first);
        for (const g of land(region).segments) expect(g.items.length).toBeLessThan(900);
      }
    }
  }, 120_000);

  it('lässt Raps nur dort blühen, wo er wächst', () => {
    setSeason('spring');
    for (const region of NO_RAPE) {
      for (const g of land(region).segments) expect(g.fields.some((f) => f.crop === 'bloom')).toBe(false);
    }
  });
});
