import { expect, it } from 'vitest';
import { SKILLED } from './bot';
import { fleet } from './fleet';

it('wer nicht zentriert, kommt weniger weit, hat aber trotzdem eine richtige Runde', () => {
  const row = fleet('nur kreisen', { ...SKILLED, centres: false });
  expect(row.km).toBeGreaterThan(25);
  expect(row.km).toBeLessThan(63);
});
