import { expect, it } from 'vitest';
import { SKILLED } from './bot';
import { fleet } from './fleet';

it('das Wetter „blue“ ist fliegbar und weder geschenkt noch unfair', () => {
  const row = fleet('blue       ', SKILLED, 'blue');
  expect(row.km).toBeGreaterThan(42);
  expect(row.km).toBeLessThan(90);
  expect(row.earlyFail).toBeLessThan(9);
});
