import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/config/tuning';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { arrivalHeight } from '../src/flight/flight';
import { final, homeward, RESERVE, SAFE } from '../src/school/final';
import { lessonGame, startLesson } from '../src/school/lessons';
import { createStudent, LessonRun } from '../src/school/run';
import { checkLesson } from './school-help';

type Hands = (run: LessonRun, tick: number) => Controls;
const press = (c: Partial<Controls>): Controls => ({ ...NO_CONTROLS, ...c });

function fly(hands: Hands, run = new LessonRun(final)) {
  for (let t = 0; !run.outcome && t < 120 * 500; t++) run.tick(hands(run, t));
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
function recover(run: LessonRun): number {
  for (let tries = 1; tries <= 4; tries++) {
    run = run.canRewind ? run.rewind() : new LessonRun(final);
    fly(slow(0.3), run);
    if (run.outcome === 'done') return tries;
  }
  return Infinity;
}
const seconds = (run: LessonRun) => run.game.state.time - final.time;

describe('Lektion Nach Hause', () => {
  it('ist verständlich, und wer mitmacht, schafft sie', () => checkLesson(final));

  it('anfangs zeigt das Schild „Es fehlen“, und ohne Aufwind bleibt es dabei', () => {
    const game = lessonGame(final);
    startLesson(final, game);
    expect(homeward(game).arrival).toBeLessThan(-100);
  });

  it('die Karte behält recht', () => {
    let promised = 0;
    const run = new LessonRun(final);
    const student = createStudent(run);
    fly(() => {
      const { game } = run;
      const field = game.world.nextAirfield(game.state.glider.x);
      const start = field.x - field.halfLength;
      expect(homeward(game).arrival).toBe(arrivalHeight(game.state.glider, Math.max(0, start - game.state.glider.x), game.world.heightAt(field.x)));
      if (game.state.phase === 'flying' && game.state.glider.x < start - 4000) promised = homeward(game).arrival;
      return student();
    }, run);
    const { alt, x } = run.game.state.glider;
    expect(run.outcome).toBe('done');
    expect(promised).toBeGreaterThan(SAFE);
    expect(Math.abs(alt - run.game.world.heightAt(x) - promised)).toBeLessThan(25);
  });

  it('auch wer spät reagiert, schafft es in unter zwei Minuten', () => {
    for (const delay of [0.3, 1.5]) {
      const run = fly(slow(delay));
      expect(run.outcome, `${delay} s`).toBe('done');
      expect(seconds(run), `${delay} s`).toBeLessThan(100);
    }
  });

  it('wer nie zentriert, bekommt das Zeichen trotzdem und kommt heim', () => {
    let student: (() => Controls) | null = null;
    let pressed = false;
    const run = fly((r) => {
      student ??= createStudent(r);
      if (!r.guide!.finished && r.guide!.step) {
        const c = student();
        if (r.guide!.step.key === 'action') pressed = true;
        return c;
      }
      return pressed ? NO_CONTROLS : student();
    });
    expect(run.outcome).toBe('done');
    expect(seconds(run)).toBeLessThan(150);
  });

  it('wer zu früh losfliegt und es trotzdem schafft, hat es geschafft', () => {
    let student: (() => Controls) | null = null;
    const run = fly((r) => {
      student ??= createStudent(r);
      if (r.game.state.phase === 'circling') return press({ exit: homeward(r.game).arrival > RESERVE - 50 });
      return r.guide!.step ? student() : NO_CONTROLS;
    });
    expect(run.guide!.finished).toBe(false);
    expect(run.outcome).toBe('done');
    expect(final.coach(run.game, '{action}')).toContain('am Platz');
  });

  it('wer viel zu früh losfliegt, erfährt es und darf von vorn an der Wolke üben', () => {
    let student: (() => Controls) | null = null;
    const heard = new Set<string>();
    const run = fly((r) => {
      student ??= createStudent(r);
      if (!r.guide!.step) heard.add(final.coach(r.game, '{action}'));
      if (r.game.state.phase === 'circling') return press({ exit: homeward(r.game).arrival > -150 });
      return r.guide!.step ? student() : NO_CONTROLS;
    });
    expect(run.outcome).toBe('ground');
    expect([...heard].join(' ')).toContain('Zu früh');
    expect(recover(run)).toBeLessThanOrEqual(3);
  });

  it('wer die Nase nach unten drückt, kommt nicht an und darf weiterüben', () => {
    const run = fly((() => {
      let student: (() => Controls) | null = null;
      return (r: LessonRun) => {
        student ??= createStudent(r);
        return r.guide!.finished ? press({ stick: -1 }) : student();
      };
    })());
    expect(run.outcome).toBe('ground');
    expect(recover(run)).toBeLessThanOrEqual(2);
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
      if (run.outcome && run.outcome !== 'done') expect(recover(run), `${seed}`).toBeLessThanOrEqual(3);
      // Bleibt der Flug offen, wartet der Lehrer nur auf einen Knopf, und wer ihn dann drückt, kommt weiter.
      if (!run.outcome) expect(fly(slow(0.3), run).outcome, `${seed}`).not.toBeNull();
    }
  });

  it('die Zeit endet mit dem Sonnenuntergang um 20 Uhr', () => {
    expect(TUNING.day.startHour + (final.time + final.longest!) / TUNING.day.secondsPerHour).toBeCloseTo(20);
  });

  it('der Lehrer macht es vor', () => {
    const run = new LessonRun(final, true);
    while (!run.outcome) run.tick(NO_CONTROLS);
    expect(run.outcome).toBe('done');
  });
});
