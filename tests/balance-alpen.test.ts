import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels';
import { REGIONS } from '../src/config/regions';
import { SKILLED } from './bot';
import { fleet } from './fleet';

// Jede Flugserie ist ein eigener Test, zusammen sprengen sie auf vollen Rechnern das Zeitlimit.
describe('Alpen', () => {
  let good: ReturnType<typeof fleet>;
  let hard: ReturnType<typeof fleet>;

  it('für Geübte gut fliegbar', () => {
    good = fleet('Alpen, geübt', SKILLED, 'cumulus', LEVELS.easy.rules, REGIONS.alpen);
    expect(good.km).toBeGreaterThan(42);
    expect(good.km).toBeLessThan(72);
    expect(good.earlyFail).toBeLessThan(6);
  });

  it('„Nach Gehör“ ist schwerer', () => {
    hard = fleet('Alpen, Nach Gehör', SKILLED, 'cumulus', LEVELS.pro.rules, REGIONS.alpen);
    expect(good.km).toBeGreaterThan(hard.km);
  });

  it('Können zahlt sich aus', () => {
    const plain = fleet('Alpen, ohne Zentrieren', { ...SKILLED, centres: false }, 'cumulus', LEVELS.pro.rules, REGIONS.alpen);
    expect(hard.km).toBeGreaterThan(plain.km);
  });
});
