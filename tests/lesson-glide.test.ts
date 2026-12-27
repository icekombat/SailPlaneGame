import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/config/planes';
import { TUNING } from '../src/config/tuning';
import type { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { glide, glideOf, GOAL, HEIGHT, rivalFlight } from '../src/school/glide';
import { lessonGame, startLesson } from '../src/school/lesson';
import { createStudent, LessonRun } from '../src/school/run';
import { checkLesson } from './school-help';

type Hands = (run: LessonRun, tick: number) => Controls;
const press = (c: Partial<Controls>): Controls => ({ ...NO_CONTROLS, ...c });

/** Fliegt mit eigenen Händen. Fragen beantwortet `choose`. */
function fly(hands: Hands, run = new LessonRun(glide), choose = 1) {
  for (let t = 0; !run.outcome && t < 120 * 200; t++) {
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
    // Steht das Spiel, schaut man erst und drückt dann.
    if (run.guide?.frozen) {
      if (waited++ < delay) return NO_CONTROLS;
      waited = 0;
      return now;
    }
    seen.push(now);
    const late = seen[seen.length - 1 - delay] ?? NO_CONTROLS;
    const c = { ...late, action: late.action && !last.action, exit: late.exit && !last.exit };
    last = late;
    return c;
  };
};
/** Sagt ja zu jeder Frage des Lehrers und macht allein, was `alone` vorgibt */
const then = (alone: Controls): Hands => {
  let student: (() => Controls) | null = null;
  return (run) => {
    student ??= createStudent(run);
    return run.guide && !run.guide.finished ? student() : alone;
  };
};
/** Nach einem Fehler geht es am letzten Schritt weiter, spätestens beim dritten Mal klappt es. */
function recover(run: LessonRun): number {
  for (let tries = 1; tries <= 4; tries++) {
    run = run.canRewind ? run.rewind() : new LessonRun(glide);
    fly(slow(0.5), run);
    if (run.outcome === 'done') return tries;
  }
  return Infinity;
}

describe('Lektion Wie weit kommst du?', () => {
  it('ist verständlich, und wer mitmacht, schafft sie', () => checkLesson(glide));

  it('auch wer spät reagiert oder zuerst falsch tippt, kommt an, in unter zwei Minuten', () => {
    for (const delay of [0, 1.5, 3]) {
      const run = fly(slow(delay));
      expect(run.outcome, `${delay} s`).toBe('done');
      expect(run.game.state.time - glide.time).toBeLessThan(60);
    }
    const run = new LessonRun(glide);
    expect(run.guide!.answer(0)).toBe(false);
    expect(run.guide!.mistakes).toBe(1);
    expect(fly(slow(1), run).outcome).toBe('done');
  });

  it('wer nur kurz tippt, bleibt nicht hängen', () => {
    let student: (() => Controls) | null = null;
    let tapped = false;
    const run = fly((r) => {
      student ??= createStudent(r);
      if (r.guide?.step?.key !== 'up') return r.guide && !r.guide.finished ? student() : NO_CONTROLS;
      const c = press({ stick: tapped ? 0 : 1 });
      tapped = true;
      return c;
    });
    expect(run.outcome).toBe('done');
    expect(run.guide!.finished).toBe(true);
  });

  it('wer allein dauernd zieht oder drückt, kommt nicht an und darf gleich weiterüben', () => {
    for (const stick of [1, -1]) {
      const run = fly(then(press({ stick })));
      expect(run.outcome, `${stick}`).toBe('ground');
      expect(glide.failures!.ground).toContain('Lass diesmal los');
      expect(recover(run), `${stick}`).toBeLessThanOrEqual(2);
    }
  });

  it('wildes Drücken endet nie in einer Sackgasse', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let n = seed;
      let c = NO_CONTROLS;
      const run = fly((_, t) => {
        if (t % 40 === 0) {
          n = (n * 48271) % 2147483647;
          c = press({ stick: (n % 3) - 1, action: n % 5 === 0, exit: n % 7 === 0 });
        }
        return t % 40 ? { ...c, action: false, exit: false } : c;
      });
      expect(run.outcome, `${seed}`).not.toBeNull();
      if (run.outcome !== 'done') expect(recover(run), `${seed}`).toBeLessThanOrEqual(4);
    }
  });

  it('der Rat passt zur Lage', () => {
    const run = new LessonRun(glide);
    const student = createStudent(run);
    const heard = new Set<string>();
    while (!run.outcome) {
      const alone = run.guide!.finished;
      run.tick(alone ? press({ stick: 1 }) : student());
      if (alone) heard.add(glide.coach(run.game, '{action}'));
    }
    const all = [...heard].join(' ');
    expect(all).toContain('Zu langsam');
    expect(all).toContain('reicht es nicht mehr');
  });

  it('gerechnet wird mit den echten Werten', () => {
    const start = lessonGame(glide);
    startLesson(glide, start);
    start.step(NO_CONTROLS);
    const { ratio, reach } = glideOf(start);
    expect(Math.round(ratio)).toBe(40);
    expect(reach).toBeCloseTo((HEIGHT * PLANES.ls4.polar.glide) / 1000, 1);
    const landed = rivalFlight().at(-1)!;
    expect(landed.km).toBeCloseTo((HEIGHT * PLANES.k8.polar.glide) / 1000, 1);
    expect(landed.km).toBeLessThan(GOAL);
    const run = fly(then(NO_CONTROLS));
    const game: Game = run.game;
    expect(game.state.glider.x).toBeCloseTo(game.world.airfield(1).x - TUNING.world.airfieldHalfLength, -1);
  });

  it('der Lehrer macht es vor', () => {
    const run = new LessonRun(glide, true);
    while (!run.outcome) run.tick(NO_CONTROLS);
    expect(run.outcome).toBe('done');
  });
});
