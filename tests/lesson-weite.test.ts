import { describe, expect, it } from 'vitest';
import { enterCircle, setWidth } from '../src/circling/circling';
import { NO_CONTROLS } from '../src/core/state';
import { LessonRun } from '../src/school/run';
import { BROAD, weite } from '../src/school/weite';
import { checkLesson, idle, practise } from './school-help';

describe('Lektion Kreis verstellen', () => {
  it('lohnt sich: Im weiten Kreis steigt es im breiten Bart doppelt so gut wie normal', () => {
    const vario = (width: 0 | 1) => {
      const run = new LessonRun({ ...weite, steps: [] });
      const { game } = run;
      Object.assign(game.state.glider, { x: BROAD.x, alt: game.world.heightAt(BROAD.x) + 700 });
      game.state.phase = 'circling';
      enterCircle(game.state);
      if (width) setWidth(game.state, width);
      let sum = 0;
      for (let i = 0; i < 480; i++) {
        game.step({ ...NO_CONTROLS });
        if (i >= 180) sum += game.state.glider.vario;
      }
      return sum / 300;
    };
    expect(vario(1)).toBeGreaterThan(vario(0) * 1.6);
    expect(vario(0)).toBeGreaterThan(0);
  });

  it('hält die Regeln ein und gelingt dem Musterschüler', () => checkLesson(weite));

  it('gelingt nicht von allein: Wer nur geradeaus fliegt, kommt nicht höher', () => {
    expect(practise({ ...weite, steps: [] }, idle).outcome).not.toBe('done');
  });
});
