import { expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels';
import { REGIONS } from '../src/config/regions';
import { SKILLED } from './bot';
import { fleet } from './fleet';

it('Heide: für Geübte gut fliegbar, und Können zahlt sich aus', () => {
  const good = fleet('Heide, geübt', SKILLED, 'cumulus', LEVELS.easy.rules, REGIONS.heide);
  const hard = fleet('Heide, Nach Gehör', SKILLED, 'cumulus', LEVELS.pro.rules, REGIONS.heide);
  const plain = fleet('Heide, ohne Zentrieren', { ...SKILLED, centres: false }, 'cumulus', LEVELS.pro.rules, REGIONS.heide);
  expect(good.km).toBeGreaterThan(60);
  expect(good.km).toBeLessThan(90);
  expect(good.earlyFail).toBeLessThan(6);
  expect(good.km).toBeGreaterThan(hard.km);
  expect(hard.km).toBeGreaterThan(plain.km);
});
