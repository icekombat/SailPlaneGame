import { describe, expect, it } from 'vitest';
import { seite } from '../src/school/seite';
import { checkLesson, idle, practise } from './school-help';

describe('Lektion Drehrichtung', () => {
  it('hält die Regeln ein und gelingt dem Musterschüler', () => checkLesson(seite));

  it('gelingt nicht von allein: Wer nur geradeaus fliegt, kommt nicht höher', () => {
    expect(practise({ ...seite, steps: [] }, idle).outcome).not.toBe('done');
  });
});
