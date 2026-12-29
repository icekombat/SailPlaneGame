import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/config/planes';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { createInstructor } from '../src/school/instructor';
import { judgeLesson, lessonGame, startLesson } from '../src/school/lessons';
import { createStudent, LessonRun } from '../src/school/run';
import { CATCH, kilometres, RANGES, RING_AHEAD, runOf, sinkAt, speed as lesson } from '../src/school/speed';
import { checkLesson } from './school-help';

type Hands = (run: LessonRun, tick: number) => Controls;
const press = (c: Partial<Controls>): Controls => ({ ...NO_CONTROLS, ...c });

function fly(hands: Hands, run = new LessonRun(lesson), choose = 2) {
  for (let t = 0; !run.outcome && t < 120 * 300; t++) {
    if (run.guide?.frozen && run.guide.step!.wait === 'answer') run.guide.answer(choose);
    run.tick(hands(run, t));
  }
  return run;
}
/** Tut, was der Lehrer sagt, aber erst nach `seconds`. Knöpfe wirken je Druck nur einmal, wie im Spiel. */
const slow = (seconds: number): Hands => {
  let student: (() => Controls) | null = null;
  const delay = Math.round(seconds * 120);
  const seen: Controls[] = [];
  let waited = 0;
  let last = NO_CONTROLS;
  return (run) => {
    student ??= createStudent(run);
    const now = student();
    // Steht das Spiel, schaut man erst und drückt dann, und hält, bis es weiterläuft.
    if (run.guide?.frozen) {
      if (waited++ < delay) return NO_CONTROLS;
      return now;
    }
    waited = 0;
    seen.push(now);
    const late = seen[seen.length - 1 - delay] ?? NO_CONTROLS;
    const c = { ...late, action: late.action && !last.action, exit: late.exit && !last.exit };
    last = late;
    return c;
  };
};
const then = (alone: (run: LessonRun) => Controls): Hands => {
  let student: (() => Controls) | null = null;
  return (run) => {
    student ??= createStudent(run);
    return run.guide && !run.guide.finished ? student() : alone(run);
  };
};
function recover(run: LessonRun): number {
  for (let tries = 1; tries <= 3; tries++) {
    run = run.canRewind ? run.rewind() : new LessonRun(lesson);
    fly(slow(0.5), run);
    if (run.outcome === 'done') return tries;
  }
  return Infinity;
}

describe('Lektion Das richtige Tempo', () => {
  it('ist verständlich, und wer mitmacht, schafft sie', () => checkLesson(lesson));

  it('die drei Fähnchen stehen deutlich auseinander, dazwischen reicht am weitesten', () => {
    const run = fly(slow(0));
    const [langsam, schnell, mitte] = runOf(run.game).points.map(kilometres);
    expect(mitte).toBeCloseTo(PLANES.ls4.polar.glide, 0);
    expect(mitte - langsam).toBeGreaterThan(7);
    expect(langsam - schnell).toBeGreaterThan(7);
    const game = lessonGame(lesson);
    for (const { from, to } of [RANGES[0], RANGES[1]]) {
      for (const v of [from, to]) expect(kilometres({ speed: v, sink: sinkAt(game, v) })).toBeLessThan(mitte - 4);
    }
  });

  it('auch wer spät reagiert, schafft es in unter zwei Minuten', () => {
    for (const delay of [0.3, 1.5, 3]) {
      const run = fly(slow(delay));
      expect(run.outcome, `${delay} s`).toBe('done');
      expect(run.game.state.time).toBeLessThan(60);
    }
  });

  it('nur mit dem richtigen Tempo kommt man durch den Ring', () => {
    expect(fly(then(() => NO_CONTROLS)).outcome).toBe('done');
    for (const stick of [1, -1]) {
      const run = fly(then(() => press({ stick })));
      expect(['low', 'ground'], `${stick}`).toContain(run.outcome);
      expect(recover(run), `${stick}`).toBe(1);
    }
    // Schnell hin und kurz vorher hochziehen hilft nicht.
    const trick = fly(then((r) => {
      const { ring } = runOf(r.game);
      const left = ring ? ring.x - r.game.state.glider.x : RING_AHEAD;
      return press({ stick: left > 1500 ? -1 : 1 });
    }));
    expect(trick.outcome).toBe('low');
  });

  it('wer nach dem Schnellflug nicht loslässt, bekommt trotzdem die Frage', () => {
    let student: (() => Controls) | null = null;
    let held = false;
    const run = new LessonRun(lesson);
    for (let t = 0; t < 120 * 60 && run.guide!.step?.wait !== 'answer'; t++) {
      student ??= createStudent(run);
      held ||= runOf(run.game).points.length === 2;
      run.tick(held ? press({ stick: -1 }) : student());
    }
    expect(run.guide!.step?.wait).toBe('answer');
    expect(runOf(run.game).points).toHaveLength(3);
    expect(run.guide!.answer(1)).toBe(false);
    expect(fly(slow(0.5), run).outcome).toBe('done');
  });

  it('wer die Taste nur antippt, wird vor dem Höhenverlust an das Halten erinnert', () => {
    let tapped = false;
    let student: (() => Controls) | null = null;
    const run = fly((r) => {
      student ??= createStudent(r);
      if (r.guide?.step?.key !== 'up') return student();
      const c = press({ stick: tapped ? 0 : 1 });
      tapped = true;
      return c;
    });
    expect(run.outcome).toBeNull();
    expect(run.game.state.time).toBeLessThan(1);
    expect(run.guide!.frozen).toBe(true);
    expect(run.guide!.mistakes).toBe(1);
    expect(fly(slow(0.5), run).outcome).toBe('done');
  });

  it('wildes Drücken endet nie in einer Sackgasse', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let n = seed;
      let c = NO_CONTROLS;
      const run = fly((_, t) => {
        if (t % 40 === 0) {
          n = (n * 48271) % 2147483647;
          c = press({ stick: (n % 3) - 1, action: n % 5 === 0 });
        }
        return t % 40 ? { ...c, action: false, exit: false } : c;
      });
      expect(run.outcome, `${seed}`).not.toBeNull();
      if (run.outcome !== 'done') expect(recover(run), `${seed}`).toBeLessThanOrEqual(3);
    }
  });

  it('der Lehrer macht es vor', () => {
    const game = lessonGame(lesson);
    startLesson(lesson, game);
    const teacher = createInstructor(lesson, game);
    let outcome = null;
    while (!(outcome = judgeLesson(lesson, game))) game.step(teacher());
    expect(outcome).toBe('done');
    const { ring } = runOf(game);
    expect(game.state.glider.alt).toBeGreaterThan(ring!.alt - CATCH);
  });
});
