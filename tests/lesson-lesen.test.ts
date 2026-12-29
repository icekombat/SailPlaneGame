import { describe, expect, it } from 'vitest';
import { cloudSize } from '../src/air/clouds';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { CLOUDS, GOOD, lesen, LIVES, WATCH } from '../src/school/lesen';
import { createStudent, LessonRun } from '../src/school/run';
import { checkLesson, idle, practise } from './school-help';

const [ragged, big, young] = CLOUDS;
const size = (t: (typeof CLOUDS)[number], time: number) => cloudSize(t.strength, t.life(time));
const alone = { ...lesen, steps: [] };

/** Fliegt allein: verlässt nach dem Zuschauen den Kreis und kreist ab der Stelle `from` wieder ein. */
const circleAt = (from: number) => {
  let again = false;
  return (game: LessonRun['game']): Controls => {
    const c = { ...NO_CONTROLS };
    const { phase, time, glider: g } = game.state;
    if (phase === 'circling' && !again) c.exit = time >= WATCH;
    else if (phase === 'flying' && !again && time >= WATCH && g.x >= from) c.action = again = true;
    return c;
  };
};

describe('Lektion Wolken lesen', () => {
  it('hält die Regeln ein und gelingt dem Musterschüler', () => checkLesson(lesen));

  it('lässt die große Wolke zerfallen und die kleine wachsen', () => {
    expect(size(young, WATCH).w).toBeGreaterThan(1.5 * size(young, 0).w);
    expect(size(young, WATCH).h).toBeGreaterThan(2 * size(young, 0).h);
    expect(LIVES.big(0).fray).toBeLessThan(0.2);
    expect(LIVES.big(WATCH).fray).toBeGreaterThan(0.6);
    expect(size(big, WATCH).h).toBeLessThan(0.8 * size(big, 0).h);
    // Unter den alten steigt beim Ankommen nichts, unter der jungen schon.
    expect(LIVES.ragged(WATCH).lift).toBeLessThan(0);
    expect(LIVES.big(WATCH).lift).toBeLessThan(0);
    expect(LIVES.young(WATCH).lift).toBe(1);
  });

  it('gelingt nicht von allein: Wer nur den Kreis verlässt, kommt nicht höher', () => {
    expect(practise(alone, (game) => ({ ...NO_CONTROLS, exit: game.state.phase === 'circling' && game.state.time >= WATCH })).outcome).toBe('past');
  });

  it('zählt die falschen Antworten und wartet auf die richtige', () => {
    const run = new LessonRun(lesen);
    while (run.guide!.step?.wait !== 'answer') {
      run.tick(run.guide!.step?.wait === 'ok' ? { ...NO_CONTROLS, action: true } : NO_CONTROLS);
    }
    expect(run.guide!.answer(0)).toBe(false);
    expect(run.guide!.answer(1)).toBe(false);
    expect(run.tick(NO_CONTROLS)).toBe(false);
    expect(run.guide!.answer(GOOD)).toBe(true);
  });

  it.each([['zerrupften', ragged], ['alten großen', big]])('unter der %s Wolke steigt nichts, weiterfliegen geht trotzdem', (_, cloud) => {
    const fly = circleAt(cloud.x);
    let first = 0;
    let best = -Infinity;
    let ticks = 0;
    let left = false;
    const flight = practise(alone, (game) => {
      const c = fly(game);
      const { phase, time, glider: g } = game.state;
      if (phase === 'circling' && time > WATCH + 1) {
        first ||= g.alt;
        best = Math.max(best, g.alt);
        if (++ticks > 3 * 120 && !left) c.exit = left = true;
      }
      return c;
    });
    expect(ticks).toBeGreaterThan(2 * 120);
    expect(flight.advice.join(' ')).toContain('die Wolke ist alt');
    expect(best - first).toBeLessThan(20);
    expect(flight.outcome).toBe('past');
  });

  it('wer an der jungen Wolke nur vorbeifliegt, darf noch einmal', () => {
    const run = new LessonRun(lesen);
    const student = createStudent(run);
    while (!run.outcome) run.tick(run.guide!.finished ? NO_CONTROLS : student());
    expect(run.outcome).toBe('past');
    expect(run.canRewind).toBe(true);
    // Zurückspulen ergibt wieder dieselbe Stelle und dieselben Wolken.
    const again = run.rewind();
    expect(again.outcome).toBeNull();
    expect(again.game.air.stage(young, again.game.state.time)).toEqual(young.life(again.game.state.time));
  });

  it('wer im Kreis bleibt, kommt nicht ans Ziel', () => {
    expect(practise(alone, idle).outcome).not.toBe('done');
  });
});
