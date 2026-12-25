import { expect, it } from 'vitest';
import { SKILLED } from './bot';
import { fleet } from './fleet';

it('eine gute Runde dauert ein paar Minuten und kommt weit', () => {
  const row = fleet('zentriert  ', SKILLED);
  expect(row.km).toBeGreaterThan(50);
  expect(row.seconds).toBeGreaterThan(150);
  expect(row.maxSeconds).toBeLessThan(330);
});
