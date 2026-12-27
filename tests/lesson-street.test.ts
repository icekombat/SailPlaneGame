import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '../src/core/state';
import { LessonRun } from '../src/school/run';
import { obey } from '../src/school/steps';
import { street } from '../src/school/street';
import { checkLesson, idle, plain, practise } from './school-help';

/** Fliegt geradeaus durch die Reihe, mit festem Knüppel */
function glide(stick: (lift: number) => number) {
  const run = new LessonRun(street, true);
  const g = run.game.state.glider;
  while (g.x < 11000 && run.game.state.phase === 'flying') run.game.step({ ...NO_CONTROLS, stick: stick(g.lift) });
  return g.alt;
}

describe('Lektion Straße am Himmel', () => {
  it('ist verständlich, und wer mitmacht, ist schnell fertig', () => {
    checkLesson(street);
    const flight = practise(street);
    expect(flight.seconds / street.pace!).toBeLessThan(60);
  });

  it('wer nichts tut, kommt trotzdem an und ist höher als beim Start', () => {
    const { outcome, run } = practise(street, idle);
    expect(outcome).toBe('done');
    expect(run.game.state.glider.alt).toBeGreaterThan(street.start(run.game).alt);
  });

  it('wer nur drückt, sinkt unter die Reihe und hört, was hilft', () => {
    const run = new LessonRun(street);
    while (!run.outcome) run.tick(run.guide?.frozen ? obey(run.guide, run.game) : { ...NO_CONTROLS, stick: -1 });
    expect(run.outcome).toBe('low');
    expect(street.failures!.low).toContain('{down}');
  });

  it('wer einkreist, kommt nicht voran und wird zum Losfliegen geschickt', () => {
    let pressed = false;
    const { outcome, advice } = practise(street, () => {
      const action = !pressed;
      pressed = true;
      return { ...NO_CONTROLS, action };
    });
    expect(outcome).toBe('late');
    expect(advice.some((a) => a.includes('{exit}'))).toBe(true);
    for (const text of advice) plain(text, street);
  });

  it('Ziehen im Steigen und Drücken dazwischen bringt hier nichts, darum sagt es niemand', () => {
    expect(glide((lift) => (lift > 50 ? 1 : -1))).toBeLessThan(glide(() => 0));
    expect(street.steps!.some((s) => /\{(up|down)\}/.test(s.say))).toBe(false);
  });
});
