import { describe, expect, it } from 'vitest';
import { weg } from '../src/school/weg';
import { checkLesson, idle, practise } from './school-help';

describe('Lektion Weg wählen', () => {
  it('hält die Regeln ein und gelingt dem Musterschüler', () => checkLesson(weg));

  it('gelingt nicht von allein: Wer nur geradeaus fliegt, kommt nicht höher', () => {
    expect(practise({ ...weg, steps: [] }, idle).outcome).not.toBe('done');
  });
});
