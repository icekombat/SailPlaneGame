import { describe, expect, it } from 'vitest';
import { cloudBase } from '../src/air/day';
import { REGIONS } from '../src/config/regions';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { LessonRun } from '../src/school/run';
import { obey } from '../src/school/steps';
import { wave } from '../src/school/wave';
import { checkLesson, idle, plain, practise } from './school-help';

/** Tut beim stehenden Spiel das Verlangte, sonst `free` */
function fly(free: (run: LessonRun) => Controls) {
  const run = new LessonRun(wave);
  const advice = new Set<string>();
  while (!run.outcome) {
    if (!run.guide?.step) advice.add(wave.coach(run.game, '{action}'));
    run.tick(run.guide?.frozen ? obey(run.guide, run.game) : free(run));
  }
  for (const text of advice) plain(text, wave);
  return run;
}

describe('Lektion Die große Welle', () => {
  it('ist verständlich, und wer mitmacht, steigt über die Wolken', () => {
    checkLesson(wave);
    const { run, seconds } = practise(wave);
    expect(seconds / wave.pace!).toBeLessThan(60);
    expect(run.game.state.glider.alt).toBeGreaterThan(cloudBase(run.game.state.hour, REGIONS.alpen) + 150);
  });

  it('erst hinab, dann hinauf', () => {
    const run = new LessonRun(wave);
    const lifts: number[] = [];
    while (!run.outcome) {
      run.tick(run.guide?.frozen ? obey(run.guide, run.game) : NO_CONTROLS);
      lifts.push(run.game.state.glider.lift);
    }
    const sinks = lifts.findIndex((l) => l < -40);
    const climbs = lifts.findIndex((l) => l > 60);
    expect(sinks).toBeGreaterThan(-1);
    expect(climbs).toBeGreaterThan(sinks);
  });

  it('ein dauerndes Ziehen schadet nicht', () => {
    expect(fly(() => ({ ...NO_CONTROLS, stick: 1 })).outcome).toBe('done');
    expect(practise(wave, idle).outcome).toBe('done');
  });

  it('wer dauernd drückt, kommt zu tief und erfährt das auch', () => {
    const run = fly(() => ({ ...NO_CONTROLS, stick: -1 }));
    expect(run.outcome).toBe('low');
    expect(wave.failures!.low).toContain('{down}');
  });

  it('drücken spart im Sinken nichts, darum rät niemand dazu', () => {
    const height = (stick: number) => {
      const run = new LessonRun(wave, true);
      const g = run.game.state.glider;
      while (g.x < 14000) run.game.step({ ...NO_CONTROLS, stick: g.lift < -20 ? stick : 0 });
      return g.alt + (g.speed ** 2 - 460 ** 2) / 2000;
    };
    expect(height(-1)).toBeLessThan(height(0));
  });

  it('wer im Sinken einkreist, hört danach, dass er geradeaus soll', () => {
    const run = fly(({ game }) => ({ ...NO_CONTROLS, action: game.state.phase === 'flying' && game.state.glider.lift < -40 }));
    expect(run.outcome).toBe('ground');
    expect(run.canRewind).toBe(true);
    expect(wave.failures!.ground).toContain('geradeaus');
  });

  it('wer die Welle wieder verlässt, fliegt an ihr vorbei', () => {
    let left = false;
    const run = fly(({ game }) => {
      const exit = !left && game.state.phase === 'circling';
      left ||= exit;
      return { ...NO_CONTROLS, exit };
    });
    expect(run.outcome).toBe('past');
  });
});
