import { describe, expect, it } from 'vitest';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { LessonRun } from '../src/school/run';
import { ENOUGH, RAIN, schauer } from '../src/school/schauer';
import { obey } from '../src/school/steps';
import { checkLesson, idle, plain, practise } from './school-help';

/** Tut beim stehenden Spiel das Verlangte, sonst `free` */
function fly(free: (run: LessonRun) => Controls, run = new LessonRun(schauer)) {
  const advice = new Set<string>();
  while (!run.outcome) {
    if (!run.guide?.step) advice.add(schauer.coach(run.game, '{action}'));
    run.tick(run.guide?.frozen ? obey(run.guide, run.game) : free(run));
  }
  for (const text of advice) plain(text, schauer);
  return run;
}
const agl = ({ game }: LessonRun) => game.state.glider.alt - game.world.heightAt(game.state.glider.x);
/** Kreist im Aufwind vor dem Regen */
const enter = ({ game }: LessonRun): Controls => {
  const { phase, glider: g } = game.state;
  return { ...NO_CONTROLS, action: phase === 'flying' && g.lift > 60 && g.x > RAIN - 1160 && g.x < RAIN - 850 };
};

describe('Lektion Regen voraus', () => {
  it('ist verständlich und gelingt dem Musterschüler', () => {
    checkLesson(schauer);
    const { run } = practise(schauer);
    expect(agl(run)).toBeGreaterThan(200);
  });

  it('gelingt nicht von allein: Wer ohne Höhe in den Regen fliegt, landet darin', () => {
    const { run, outcome } = practise({ ...schauer, steps: [] }, idle);
    expect(outcome).toBe('ground');
    expect(run.game.state.glider.x).toBeLessThan(RAIN + 850);
    expect(schauer.failures!.ground).toContain('Kreise');
  });

  it('wer den Aufwind nur durchfliegt, schafft es auch mit Ziehen oder Drücken nicht', () => {
    for (const stick of [1, 0, -1]) {
      expect(practise({ ...schauer, steps: [] }, () => ({ ...NO_CONTROLS, stick })).outcome, `${stick}`).toBe('ground');
    }
  });

  it('wer im Kreis zu früh aussteigt, dem reicht die Höhe nicht', () => {
    let left = false;
    const { outcome } = practise({ ...schauer, steps: [] }, (game) => {
      const c = enter({ game } as LessonRun);
      const exit = !left && game.state.phase === 'circling' && game.state.phaseTime > 0.5;
      left ||= exit;
      return { ...c, action: c.action && !left, exit };
    });
    expect(outcome).toBe('ground');
  });

  it('wer warten will, bis der Regen nachlässt, kommt auch ans Ziel', () => {
    let waited = false;
    const { run, outcome } = practise({ ...schauer, steps: [] }, (game) => {
      const circling = game.state.phase === 'circling';
      waited ||= circling && game.state.time > 52;
      return { ...enter({ game } as LessonRun), ...(waited ? { action: false, exit: circling } : {}) };
    });
    expect(outcome).toBe('done');
    expect(run.game.state.time).toBeGreaterThan(52);
  });

  it('Drücken im Regen kostet Höhe, ruhig geradeaus ist nicht schlechter', () => {
    const height = (stick: number) => {
      const run = fly(({ game }) => ({ ...NO_CONTROLS, stick: game.state.glider.x > RAIN - 850 ? stick : 0 }));
      expect(run.outcome).toBe('done');
      return agl(run);
    };
    expect(height(0)).toBeGreaterThan(height(-1) + 100);
    expect(height(0)).toBeGreaterThan(height(1) + 100);
  });

  it('genannte Höhe: Beim Aussteigen ist man hoch genug', () => {
    const run = new LessonRun(schauer);
    while (run.guide?.step?.key !== 'exit') run.tick(run.guide?.step ? obey(run.guide, run.game) : NO_CONTROLS);
    expect(agl(run)).toBeGreaterThanOrEqual(ENOUGH);
  });
});
