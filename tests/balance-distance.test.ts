import { expect, it } from 'vitest';
import { SKILLED } from './bot';
import { fleet } from './fleet';

it('Zentrieren bringt spürbar mehr Strecke', () => {
  const skilled = fleet('weit, zentriert  ', { ...SKILLED, lands: false });
  const casual = fleet('weit, nur kreisen', { ...SKILLED, lands: false, centres: false });
  expect(skilled.km).toBeGreaterThan(casual.km * 1.1);
});
