import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels';
import { REGIONS, type RegionId } from '../src/config/regions';
import { SKILLED } from './bot';
import { fleet } from './fleet';

/**
 * Prüft eine Region mit drei Flugserien: `from` bis `to` km sind für Geübte der Zielbereich.
 * Jede Serie ist ein eigener Test, zusammen sprengen sie auf vollen Rechnern das Zeitlimit.
 */
export function testRegion(id: RegionId, from: number, to: number): void {
  const region = REGIONS[id];
  describe(region.name, () => {
    let good: ReturnType<typeof fleet>;
    let hard: ReturnType<typeof fleet>;

    it('für Geübte gut fliegbar', () => {
      good = fleet(`${region.name}, geübt`, SKILLED, 'cumulus', LEVELS.easy.rules, region);
      expect(good.km).toBeGreaterThan(from);
      expect(good.km).toBeLessThan(to);
      expect(good.earlyFail).toBeLessThan(6);
    });

    it('„Nach Gehör“ ist schwerer', () => {
      hard = fleet(`${region.name}, Nach Gehör`, SKILLED, 'cumulus', LEVELS.pro.rules, region);
      expect(good.km).toBeGreaterThan(hard.km);
    });

    it('Können zahlt sich aus', () => {
      const plain = fleet(`${region.name}, ohne Zentrieren`, { ...SKILLED, centres: false }, 'cumulus', LEVELS.pro.rules, region);
      expect(hard.km).toBeGreaterThan(plain.km);
    });
  });
}
