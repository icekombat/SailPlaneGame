import { expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels';
import { REGIONS } from '../src/config/regions';
import { SKILLED } from './bot';
import { fleet } from './fleet';

it('Alpen: für Geübte gut fliegbar, und Können zahlt sich aus', () => {
  const good = fleet('Alpen, geübt', SKILLED, 'cumulus', LEVELS.easy.rules, REGIONS.alpen);
  const hard = fleet('Alpen, Nach Gehör', SKILLED, 'cumulus', LEVELS.pro.rules, REGIONS.alpen);
  const plain = fleet('Alpen, ohne Zentrieren', { ...SKILLED, centres: false }, 'cumulus', LEVELS.pro.rules, REGIONS.alpen);
  expect(good.km).toBeGreaterThan(42);
  expect(good.km).toBeLessThan(72);
  expect(good.earlyFail).toBeLessThan(6);
  expect(good.km).toBeGreaterThan(hard.km);
  expect(hard.km).toBeGreaterThan(plain.km);
});
