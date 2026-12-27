import { describe, expect, it } from 'vitest';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { landing, landingPlan } from '../src/school/landing';
import { verdict } from '../src/school/lessons';
import { createStudent, LessonRun } from '../src/school/run';
import { checkLesson, plain } from './school-help';

type Keys = Partial<Controls>;
/** Was der Schüler tut, sobald er die Klappen ausprobiert hat. Null: genau das, was der Lehrer sagt. */
type Habit = (run: LessonRun, plan: ReturnType<typeof landingPlan>) => Keys | null;

const GREEN = 5;
const FLARE_STEP = 6;

/** Fliegt wie jemand, der bis dahin folgt und dann seine eigenen Fehler macht. */
function fly(habit: Habit, run = new LessonRun(landing)) {
  const student = createStudent(run);
  for (let ticks = 0; !run.outcome; ticks++) {
    expect(ticks, `Schritt ${run.guide?.position.index}`).toBeLessThan(120 * 120);
    const plan = landingPlan(run.game);
    const own = habit(run, plan);
    run.tick(own ? { ...NO_CONTROLS, ...own } : student());
    const advice = landing.coach(run.game, '{action}');
    plain(advice, landing);
    expect(advice.length, advice).toBeLessThan(85);
  }
  return { run, outcome: run.outcome, text: verdict(landing, run.outcome, run.game), soft: run.game.state.result?.soft };
}

/** Ab Schritt `from` auf eigene Faust, `keys` je nach Lage */
const from = (index: number, keys: (plan: ReturnType<typeof landingPlan>, run: LessonRun) => Keys): Habit => (run, plan) =>
  (run.guide!.position.index >= index && !(run.guide!.frozen && run.guide!.step!.wait === 'ok') ? keys(plan, run) : null);

/** Der Flug ab dem grünen Punkt: `wait` Sekunden später bremsen, im Anflug `height` die Nase heben */
function approach(wait: number, height = 90) {
  let seen: number | null = null;
  return from(GREEN, (plan, { game, guide }) => {
    if (guide!.step && guide!.position.index === FLARE_STEP && guide!.frozen) return { brakes: true, stick: 1 };
    if (seen === null && ['now', 'hurry'].includes(plan.cue)) seen = game.state.time;
    const brakes = seen !== null && game.state.time - seen >= wait;
    return { brakes, stick: brakes && plan.height < height ? 1 : 0 };
  });
}

describe('Lektion Landen', () => {
  it('ist verständlich, und wer mitmacht, landet weich', () => {
    checkLesson(landing);
    const flight = fly(() => null);
    expect(flight).toMatchObject({ outcome: 'done', soft: true });
    expect(flight.text).toContain('Butterweich');
  });

  it('erst wird nur ausprobiert, das Spiel wartet auf die Klappen', () => {
    const run = new LessonRun(landing);
    run.tick({ ...NO_CONTROLS, action: true });
    expect(run.guide!.step!.key).toBe('brakes');
    const x = run.game.state.glider.x;
    for (let i = 0; i < 600; i++) run.tick(NO_CONTROLS);
    expect(run.game.state.glider.x).toBe(x);
  });

  it('wer die Klappen gleich wieder loslässt, kommt trotzdem weiter', () => {
    const flight = fly((run) => {
      if (run.guide!.position.index !== 1) return null;
      return run.guide!.frozen ? { brakes: true } : {};
    });
    expect(flight.outcome).toBe('done');
  });

  it('wer die Klappen beim Ausprobieren lange hält, verliert nicht alles', () => {
    let since: number | null = null;
    const flight = fly((run) => {
      if (run.guide!.position.index !== 2) return null;
      since ??= run.game.state.time;
      return run.game.state.time - since < 3 ? { brakes: true } : {};
    });
    expect(flight.outcome).toBe('done');
  });

  it('ein bis zwei Sekunden zu spät bremsen geht noch', () => {
    for (const wait of [0, 0.5, 1.5]) expect(fly(approach(wait)).outcome, `${wait}`).toBe('done');
  });

  it('wer nie bremst oder viel zu spät, fliegt zu weit und hört, was zu tun ist', () => {
    for (const habit of [approach(99), approach(4)]) {
      const flight = fly(habit);
      expect(flight.outcome).toBe('past');
      expect(flight.text).toContain('{brakes}');
      expect(flight.run.canRewind).toBe(true);
    }
  });

  it('wer die Klappen viel zu früh zieht und hält, landet davor', () => {
    const flight = fly(from(3, () => ({ brakes: true })));
    expect(flight.outcome).toBe('ground');
    expect(flight.text).toContain('grün');
  });

  it('wer ständig ↓ hält, hört, dass er zu schnell war', () => {
    const flight = fly(from(3, () => ({ stick: -1 })));
    expect(flight.outcome).toBe('low');
    expect(flight.text).toContain('{down}');
  });

  it('auch wer ständig ↓ zusammen mit den Klappen hält, bekommt ein Ende', () => {
    expect(['low', 'ground']).toContain(fly(from(3, () => ({ stick: -1, brakes: true }))).outcome);
  });

  it('beim Abfangen steht das Spiel, bis {up} kommt', () => {
    let frozen = 0;
    const flight = fly((run) => {
      const { guide } = run;
      if (guide!.position.index !== FLARE_STEP || !guide!.step || !guide!.frozen) return null;
      // Erst hält man nur die Klappen, dann kommt die Nase dazu.
      return ++frozen < 100 ? { brakes: true } : { brakes: true, stick: 1 };
    });
    expect(frozen).toBeGreaterThanOrEqual(100);
    expect(flight).toMatchObject({ outcome: 'done', soft: true });
  });

  it('wer gleich nach {up} alles loslässt, kommt an ein Ende', () => {
    const flight = fly((run) => (run.guide!.position.index === FLARE_STEP && run.guide!.step && !run.guide!.frozen ? {} : null));
    expect(['done', 'past']).toContain(flight.outcome);
  });

  it('wer die ganze Zeit zieht, fliegt darüber hinaus', () => {
    expect(fly(from(3, () => ({ stick: 1 }))).outcome).toBe('past');
  });

  it('nach dem Fehler geht es vor dem Anflug weiter, und von dort ist es zu schaffen', () => {
    for (const habit of [approach(99), from(3, () => ({ brakes: true })), from(3, () => ({ stick: -1 }))]) {
      const again = fly(() => null, fly(habit).run.rewind());
      expect(again.outcome).toBe('done');
    }
  });
});
