import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/school/lessons';
import { afterLesson, covers, ENOUGH, examOffered, missingBefore, needs, newKeys, nextLesson, stateOf, type Learned } from '../src/school/progress';

const learned = (done: string[] = [], tries: Record<string, number> = {}): Learned => ({ done: new Set(done), tries });
const open = (l: Learned) => LESSONS.filter(({ id }) => stateOf(id, l) === 'open').map(({ id }) => id);

describe('Lernweg', () => {
  it('bleibt nach dem Reihenwechsel bei den freiwilligen Übungen und springt bei Fehlern nicht zu Lektion 1', () => {
    expect(afterLesson('weg', learned([...covers('solo'), 'weg']), true)).toBe('weite');
    expect(afterLesson('weg', learned(), false)).toBeNull();
    expect(afterLesson('weg', learned(['weg']), true)).toBe('steer');
  });
  it('am Anfang ist nur die erste Lektion offen, danach öffnet jede die nächste', () => {
    const done: string[] = [];
    for (const { id } of LESSONS) {
      expect(open(learned(done))).toEqual([id]);
      expect(nextLesson(learned(done))).toBe(id);
      done.push(id);
    }
    expect(nextLesson(learned(done))).toBeNull();
  });

  it('nach einigen Fehlversuchen geht es trotzdem weiter', () => {
    expect(open(learned(['steer'], { sink: ENOUGH - 1 }))).toEqual(['sink']);
    expect(open(learned(['steer'], { sink: ENOUGH }))).toEqual(['sink', 'circle']);
    expect(nextLesson(learned(['steer'], { sink: ENOUGH }))).toBe('circle');
    // Am Schluss bleibt übrig, was noch fehlt.
    expect(nextLesson(learned(LESSONS.map((l) => l.id).filter((id) => id !== 'sink'), { sink: ENOUGH }))).toBe('sink');
  });

  it('was früher schon geschafft war, bleibt offen', () => {
    const old = learned(['cloud', 'glide']);
    expect(stateOf('cloud', old)).toBe('done');
    expect(stateOf('glide', old)).toBe('done');
    expect(open(old)).toEqual(['steer']);
    expect(missingBefore('blue', old)).toBe('steer');
  });

  it('der Prüfungsflug überspringt den Einstieg', () => {
    expect(examOffered(learned())).toBe(true);
    expect(covers('solo')).toEqual(['steer', 'sink', 'circle', 'landing', 'solo']);
    expect(open(learned([...covers('solo')]))).toEqual(['cloud']);
    expect(examOffered(learned([...covers('solo')]))).toBe(false);
    expect(covers('cloud')).toEqual(['cloud']);
  });

  it('die Zugabe öffnet sich mit ihrer Lektion', () => {
    expect(stateOf('numbers', learned())).toBe('locked');
    expect(stateOf('numbers', learned(['loading']))).toBe('open');
  });

  it('nennt, was zuerst dran ist, auch bei der Zugabe', () => {
    expect(needs('circle', learned())).toBe('steer');
    expect(needs('numbers', learned())).toBe('loading');
  });

  it('kennt die Tasten, die neu dazukommen', () => {
    expect(newKeys('steer')).toEqual(['up', 'down']);
    expect(newKeys('sink')).toEqual([]);
    expect(newKeys('circle')).toEqual(['action', 'exit']);
    expect(newKeys('landing')).toEqual(['brakes']);
    expect(newKeys('loading')).toEqual([]);
  });
});
