import { describe, expect, it } from 'vitest';
import type { Controls } from '../src/core/state';
import { sink } from '../src/school/sink';
import { LessonRun } from '../src/school/run';
import { checkLesson } from './school-help';

/** Ein Schüler, der die Halte erst nach `late` Sekunden beantwortet und sonst `hold` drückt. */
function fly(hold: Partial<Controls> = {}, wrongFirst = false) {
  const run = new LessonRun(sink);
  const readings: number[] = [];
  let seen = -1;
  for (let ticks = 0; !run.outcome && ticks < 120 * 200; ticks++) {
    const { guide, game } = run;
    const step = guide?.step;
    if (step && guide!.frozen) {
      if (seen !== guide!.position.index) {
        seen = guide!.position.index;
        readings.push(game.state.glider.reading);
      }
      if (step.wait === 'answer') {
        if (wrongFirst) expect(guide!.answer(1 - step.right!)).toBe(false);
        expect(guide!.answer(step.right!)).toBe(true);
      }
    }
    run.tick({ stick: 0, brakes: false, exit: false, ...hold, action: !!step && guide!.frozen && step.wait === 'ok' });
  }
  return { run, readings, seconds: run.game.state.time / sink.pace! };
}

describe('Lektion Sinken und Steigen', () => {
  it('ist verständlich, und wer mitmacht, schafft sie', () => checkLesson(sink));

  it.each([
    ['tut nichts', {}, false],
    ['antwortet erst falsch', {}, true],
    ['hält dauernd ↓', { stick: -1 }, false],
    ['hält dauernd ↑', { stick: 1 }, false],
  ] as const)('wer %s, hört bei jeder Frage das Richtige und kommt ans Ziel', (_, hold, wrong) => {
    const { run, readings, seconds } = fly(hold, wrong);
    expect(run.outcome).toBe('done');
    expect(seconds).toBeLessThan(60);
    const [sinking, high, quiet, q1, q2, q3] = readings;
    for (const v of [sinking, quiet, q2]) expect(v).toBeLessThan(-10);
    // „Heller Ton“ heißt: Es piept wirklich.
    for (const v of [high, q1, q3]) expect(v).toBeGreaterThan(20);
  });

  it('die Säule steht dort, wo die Luft steigt', () => {
    const { game } = new LessonRun(sink);
    const [mark] = sink.marks!(game);
    if (mark.kind !== 'column') throw new Error('keine Säule');
    const lift = (x: number) => game.air.liftAt(x, game.world.heightAt(x) + 700, game.state.time);
    expect(lift(mark.x)).toBeGreaterThan(100);
    expect(lift(mark.x - mark.half * 0.8)).toBeGreaterThan(10);
    expect(lift(mark.x - mark.half * 1.3)).toBeLessThan(0);
  });
});
