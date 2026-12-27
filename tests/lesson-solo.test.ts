import { describe, expect, it } from 'vitest';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { landingPlan } from '../src/school/landing';
import { verdict } from '../src/school/lessons';
import { createStudent, LessonRun } from '../src/school/run';
import { solo, thermalOf } from '../src/school/solo';
import { checkLesson, plain } from './school-help';

interface Habit {
  /** So weit hinter der Mitte des Aufwinds wird gekreist, null = gar nicht */
  circle?: number | null;
  /** Bei dieser Höhe weiter */
  top?: number;
  brakes?: 'right' | 'early' | 'never';
}

function fly({ circle = 0, top = 850, brakes = 'right' }: Habit, run = new LessonRun(solo)) {
  run.tick({ ...NO_CONTROLS, action: true });
  let circled = false;
  const advice = new Set<string>();
  for (let ticks = 0; !run.outcome; ticks++) {
    expect(ticks).toBeLessThan(120 * 400);
    const { state } = run.game;
    const { cue, height } = landingPlan(run.game);
    const c: Controls = { ...NO_CONTROLS };
    if (state.phase === 'circling') c.exit = state.glider.alt > top;
    else if (circle !== null && !circled && state.glider.x >= thermalOf(run.game).x + circle) c.action = circled = true;
    else {
      c.brakes = brakes === 'early' ? circled : brakes === 'right' && (cue === 'now' || cue === 'hurry' || (state.glider.brakes > 0.3 && cue !== 'short'));
      c.stick = height < 80 ? 1 : 0;
    }
    run.tick(c);
    const line = solo.coach(run.game, '{action}');
    plain(line, solo);
    expect(line.length, line).toBeGreaterThan(10);
    advice.add(line);
  }
  return { run, outcome: run.outcome, text: verdict(solo, run.outcome, run.game), advice: [...advice] };
}

describe('Lektion Alleinflug', () => {
  it('ist verständlich, und wer alles kann, schafft sie', () => checkLesson(solo));

  it('mit dem Aufwind reicht es bequem, der Satz danach lobt', () => {
    const flight = fly({ top: 1100 });
    expect(flight.outcome).toBe('done');
    expect(flight.text).toMatch(/Höhe geholt.*gelandet/);
    expect(flight.advice).toContain('Das reicht! Mit {exit} fliegst du zum Platz.');
  });

  it('das Fenster zum Einkreisen ist breit', () => {
    for (const circle of [-250, -100, 0, 100, 200]) expect(fly({ circle }).outcome, `${circle}`).toBe('done');
  });

  it('die Höhe zählt nicht: Auch mit wenig Polster oder viel zu viel geht es', () => {
    for (const top of [800, 1100, 1600]) expect(fly({ top }).outcome, `${top}`).toBe('done');
  });

  it('wer nichts tut oder nicht kreist, kommt nicht an', () => {
    const flight = fly({ circle: null });
    expect(flight.outcome).toBe('ground');
    expect(flight.text).toContain('Höhe');
  });

  it('wer viel zu spät kreist oder zu früh weiterfliegt, ebenso', () => {
    expect(fly({ circle: 700 }).outcome).toBe('ground');
    expect(fly({ top: 500 }).outcome).toBe('ground');
  });

  it('wer genug Höhe hat und zu früh bremst, hört genau das', () => {
    const flight = fly({ brakes: 'early' });
    expect(flight.outcome).toBe('late');
    expect(flight.text).toContain('gebremst');
  });

  it('wer nie bremst, fliegt darüber hinaus', () => {
    const flight = fly({ brakes: 'never' });
    expect(flight.outcome).toBe('past');
    expect(flight.text).toContain('{brakes}');
  });

  it('wer die ganze Zeit drückt, hört vom harten Aufsetzen', () => {
    const run = new LessonRun(solo);
    run.tick({ ...NO_CONTROLS, action: true });
    while (!run.outcome) run.tick({ ...NO_CONTROLS, stick: -1 });
    expect(run.outcome).toBe('low');
  });

  it('wer erst beim Anflug scheitert, übt nur den Anflug, so oft nötig', () => {
    let run = fly({ brakes: 'never' }).run;
    for (let i = 0; i < 2; i++) {
      expect(run.canRewind).toBe(true);
      run = run.rewind();
      expect(run.game.state.phase).toBe('flying');
      if (i === 0) while (!run.outcome) run.tick(NO_CONTROLS);
    }
    const student = createStudent(run);
    while (!run.outcome) run.tick(student());
    expect(run.outcome).toBe('done');
  });

  it('nach dem Fehlversuch ohne Höhe beginnt der Flug von vorn, ohne Sackgasse', () => {
    const lost = fly({ circle: null }).run;
    expect(lost.canRewind).toBe(false);
    const again = new LessonRun(solo);
    const student = createStudent(again);
    while (!again.outcome) again.tick(student());
    expect(again.outcome).toBe('done');
  });
});
