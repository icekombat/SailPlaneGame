import { expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels';
import { REGIONS } from '../src/config/regions';
import { SKILLED } from './bot';
import { fleet } from './fleet';

const region = REGIONS.schwarzwald;

it(`${region.name}: für Geübte gut fliegbar, und Können zahlt sich aus`, () => {
  const good = fleet(`${region.name}, geübt`, SKILLED, 'cumulus', LEVELS.easy.rules, region);
  const hard = fleet(`${region.name}, Nach Gehör`, SKILLED, 'cumulus', LEVELS.pro.rules, region);
  const plain = fleet(`${region.name}, ohne Zentrieren`, { ...SKILLED, centres: false }, 'cumulus', LEVELS.pro.rules, region);
  expect(good.km).toBeGreaterThan(50);
  expect(good.km).toBeLessThan(90);
  expect(good.earlyFail).toBeLessThan(6);
  expect(good.km).toBeGreaterThan(hard.km);
  expect(hard.km).toBeGreaterThan(plain.km);
});
