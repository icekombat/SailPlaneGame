import { describe, expect, it } from 'vitest';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { LessonRun } from '../src/school/run';
import { HIGH, NEAR, slope } from '../src/school/slope';
import { obey } from '../src/school/steps';
import { ridgeOnLeg, ridgeLift } from '../src/world/ridges';
import { checkLesson, idle, plain, practise } from './school-help';

/** Drückt nur, was das stehende Spiel verlangt, danach bleibt der Knüppel so */
function stubborn(stick: number) {
  const run = new LessonRun(slope);
  const advice = new Set<string>();
  while (!run.outcome) {
    if (!run.guide?.step) advice.add(slope.coach(run.game, '{action}'));
    const c: Controls = run.guide?.frozen ? obey(run.guide, run.game) : { ...NO_CONTROLS, stick };
    run.tick(c);
  }
  return { run, advice };
}

describe('Lektion Fliegen am Hang', () => {
  it('ist verständlich, und wer mitmacht, ist schnell fertig', () => {
    checkLesson(slope);
    expect(practise(slope).seconds / slope.pace!).toBeLessThan(60);
  });

  it('dicht am Berg trägt es viel stärker als weit oben', () => {
    const run = new LessonRun(slope);
    const { world } = run.game;
    const ridge = ridgeOnLeg(world, 0)!;
    for (let x = ridge.from + 800; x < ridge.to - 800; x += 200) {
      expect(ridgeLift(world, x, NEAR - 50, 1.4)).toBeGreaterThan(2.5 * ridgeLift(world, x, HIGH + 50, 1.4));
    }
  });

  it('wer oben bleibt, wird nicht belogen: kein Erfolg, sondern ein Rat und ein zweiter Versuch', () => {
    const { run } = stubborn(0);
    expect(run.outcome).toBe('past');
    expect(run.canRewind).toBe(true);
    expect(slope.failures!.past).toContain('{down}');
  });

  it('wer nach den Ansagen nichts mehr tut, kommt ans Ende', () => {
    expect(practise(slope, idle).outcome).toBe('done');
  });

  it('wer dauernd drückt oder zieht, bekommt passenden Rat', () => {
    expect(stubborn(-1).run.outcome).toBe('ground');
    expect(slope.failures!.ground).toContain('{up}');
    const { run, advice } = stubborn(1);
    expect(run.outcome).toBe('past');
    for (const text of advice) plain(text, slope);
  });

  it('wer spät reagiert, schafft es auch', () => {
    const run = new LessonRun(slope);
    let wait = 0;
    while (!run.outcome) {
      const { guide } = run;
      if (guide?.frozen) {
        if ((wait += 1 / 120) < 1.5) run.tick(NO_CONTROLS);
        else run.tick(obey(guide, run.game));
      } else {
        wait = 0;
        run.tick(guide && !guide.finished ? obey(guide, run.game) : NO_CONTROLS);
      }
    }
    expect(run.outcome).toBe('done');
  });

  it('Kreisen bleibt am Hang gesperrt', () => {
    practise(slope, () => ({ ...NO_CONTROLS, action: true }), ({ game }) => expect(game.state.phase).toBe('flying'));
  });
});
