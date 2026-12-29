import { describe, expect, it } from 'vitest';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { acker, CHOICES, FIELD, fieldPlan, GOOD } from '../src/school/acker';
import { lessonGame, startLesson, verdict } from '../src/school/lessons';
import { createStudent, LessonRun } from '../src/school/run';
import { landingFields } from '../src/render/landing';
import { checkLesson, idle, plain, practise } from './school-help';

type Keys = Partial<Controls>;
type Habit = (plan: ReturnType<typeof fieldPlan>, seconds: number) => Keys;

/** Folgt dem Lehrer bis zum Ende seiner Sätze und fliegt dann auf eigene Faust. */
function fly(habit: Habit, run = new LessonRun(acker)) {
  const student = createStudent(run);
  let own = 0;
  for (let ticks = 0; !run.outcome; ticks++) {
    expect(ticks).toBeLessThan(120 * 120);
    if (run.guide && !run.guide.finished) {
      run.tick(student());
      continue;
    }
    run.tick({ ...NO_CONTROLS, ...habit(fieldPlan(run.game), own++ / 120) });
    const advice = acker.coach(run.game, '{action}');
    plain(advice, acker);
    expect(advice.length, advice).toBeLessThan(85);
  }
  const { result } = run.game.state;
  return { run, outcome: run.outcome, result, text: verdict(acker, run.outcome, run.game) };
}

/** Ab hier wieder so, wie es der Lehrer sagt und vormacht */
function practiseFrom(run: LessonRun) {
  const student = createStudent(run);
  for (let i = 0; i < 120 * 60 && !run.outcome; i++) run.tick(student());
  return run.outcome;
}

/** Bremst nach `wait` Sekunden und hebt unter `height` die Nase. */
const approach = (wait: number, height = 90): Habit => (plan, t) => ({ brakes: t >= wait, stick: t >= wait && plan.height < height ? 1 : 0 });

describe('Lektion Außenlandung', () => {
  it('ist verständlich, und wer mitmacht, landet weich auf dem Feld', () => {
    checkLesson(acker);
    const flight = practise(acker);
    expect(flight.run.game.state.result).toMatchObject({ kind: 'outlanding', surface: 'field', soft: true });
  });

  it('die Pfeile zeigen wirklich auf Wald, Wasser und freies Feld', () => {
    const { world } = lessonGame(acker);
    expect(CHOICES.map((x) => world.surfaceAt(x))).toEqual(['forest', 'water', 'field']);
    expect(GOOD).toBe(2);
    for (let x = FIELD.from; x < FIELD.to; x += 50) expect(world.surfaceAt(x), `${x}`).toBe('field');
    for (const x of CHOICES) expect(world.heightAt(x)).toBeLessThan(20);
  });

  it('der Flugplatz ist wirklich zu weit, und das Spiel verrät die Antwort nicht', () => {
    const game = lessonGame(acker);
    startLesson(acker, game);
    const plan = fieldPlan(game);
    expect(plan.glide).toBeLessThan(game.world.airfield(1).x - game.world.airfield(1).halfLength);
    expect(landingFields(game)).toEqual([]);
  });

  it('bei der Frage wartet das Spiel, falsche Antworten kosten nichts', () => {
    const run = new LessonRun(acker);
    run.tick({ ...NO_CONTROLS, action: true });
    expect(run.guide!.step!.wait).toBe('answer');
    const x = run.game.state.glider.x;
    for (const wrong of [0, 1]) expect(run.guide!.answer(wrong)).toBe(false);
    for (let i = 0; i < 600; i++) run.tick(NO_CONTROLS);
    expect(run.game.state.glider.x).toBe(x);
    expect(run.guide!.answer(GOOD)).toBe(true);
    expect(acker.marks!(run.game).map((m) => m.kind)).toEqual(['arrow', 'arrow', 'arrow']);
  });

  it('gelingt nicht von allein', () => {
    expect(practise(acker, idle).outcome).toBe('past');
  });

  it('auch wer sich ein paar Sekunden Zeit lässt, landet weich', () => {
    for (const wait of [0, 1, 3, 5]) expect(fly(approach(wait)).outcome, `${wait}`).toBe('done');
  });

  it('wer viel zu spät bremst, fliegt am Feld vorbei', () => {
    const flight = fly(approach(8));
    expect(flight.outcome).toBe('past');
    expect(flight.text).toContain('{brakes}');
  });

  it('ohne Abfangen ist es zu hart, und der Rat nennt {up}', () => {
    const flight = fly((_plan, t) => ({ brakes: t >= 1 }));
    expect(flight.result).toMatchObject({ surface: 'field', soft: false });
    expect(flight.outcome).toBe('low');
    expect(flight.text).toContain('{up}');
  });

  it('wer gleich nach der Antwort bremst und hält, kommt zu kurz', () => {
    const run = new LessonRun(acker);
    run.tick({ ...NO_CONTROLS, action: true });
    run.guide!.answer(GOOD);
    for (let i = 0; i < 120 * 30 && !run.outcome; i++) run.tick({ ...NO_CONTROLS, brakes: true });
    expect(run.game.state.result).toMatchObject({ kind: 'crash', surface: 'water' });
    expect(run.outcome).toBe('ground');
    expect(verdict(acker, run.outcome!, run.game)).toContain('grün');
    expect(practiseFrom(run.rewind())).toBe('done');
  });

  it('wer ↓ hält, setzt hart auf oder kommt nicht hin', () => {
    for (const habit of [() => ({ stick: -1 }), () => ({ stick: -1, brakes: true })]) expect(['low', 'ground']).toContain(fly(habit).outcome);
  });

  it('wer die ganze Zeit zieht, fliegt darüber hinaus', () => {
    expect(fly(() => ({ stick: 1 })).outcome).toBe('past');
  });

  it('nach dem Fehler geht es kurz vor dem Anflug weiter, ohne neue Fragen', () => {
    for (const habit of [approach(8), () => ({ stick: -1 }), (_p: unknown, t: number) => ({ brakes: t >= 1 })] as Habit[]) {
      const failed = fly(habit);
      expect(failed.run.canRewind).toBe(true);
      const again = failed.run.rewind();
      expect(again.guide!.finished).toBe(true);
      expect(fly(approach(1), again).outcome).toBe('done');
    }
  });
});
