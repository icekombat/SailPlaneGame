import { describe, expect, it } from 'vitest';
import { klappen } from '../src/school/klappen';
import { checkLesson, idle, practise } from './school-help';

describe('Lektion Wölbklappen', () => {
  it('hält die Regeln ein und gelingt dem Musterschüler', () => checkLesson(klappen));

  it('gelingt nicht von allein: Wer nur geradeaus fliegt, kommt nicht höher', () => {
    expect(practise({ ...klappen, steps: [] }, idle).outcome).not.toBe('done');
  });
});
