import { expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels';
import { SKILLED } from './bot';
import { fleet } from './fleet';

it('Stufe „Nach Gehör“ ist schwerer, bleibt aber für Geübte gut fliegbar', () => {
  const { rules } = LEVELS.pro;
  const good = fleet('Nach Gehör, geübt', SKILLED, 'cumulus', rules);
  const plain = fleet('Nach Gehör, ohne Zentrieren', { ...SKILLED, centres: false }, 'cumulus', rules);
  expect(good.km).toBeGreaterThan(36);
  expect(good.km).toBeLessThan(56);
  expect(good.airfield).toBeGreaterThan(24);
  expect(good.earlyFail).toBeLessThan(6);
  // Können zahlt sich hier noch mehr aus als bei den Flugschülern.
  expect(good.km).toBeGreaterThan(plain.km * 1.12);
});
