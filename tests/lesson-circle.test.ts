import { describe, expect, it } from 'vitest';
import type { TapQuality } from '../src/core/events';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { TUNING } from '../src/config/tuning';
import { circle } from '../src/school/circle';
import { LessonRun } from '../src/school/run';
import type { Key } from '../src/school/steps';
import { checkLesson } from './school-help';

interface Pupil {
  /** Sekunden echter Zeit, die bei laufendem Spiel vergehen, bevor gedrückt wird */
  late?: number;
  /** Was außerhalb der Halte gedrückt wird, je Rechenschritt */
  idle?: (tick: number) => Partial<Controls>;
  stick?: number;
}

const press = (key: Key): Controls => ({ ...NO_CONTROLS, action: key === 'action', exit: key === 'exit' });

/** Drückt an jedem Halt richtig. Danach tippt er nur, wenn `idle` es sagt. */
function fly({ idle, stick = 0 }: Pupil = {}) {
  const run = new LessonRun(circle);
  const taps: TapQuality[] = [];
  const at: { reading: number; height: number }[] = [];
  run.game.events.on('tap', ({ quality }) => taps.push(quality));
  for (let ticks = 0; !run.outcome && ticks < 120 * 300; ticks++) {
    const { guide, game } = run;
    const step = guide?.step;
    if (step && guide!.frozen) {
      const g = game.state.glider;
      at.push({ reading: g.reading, height: g.alt - game.world.heightAt(g.x) });
      run.tick({ ...press(step.key ?? 'action'), stick });
    } else run.tick({ ...NO_CONTROLS, stick, ...idle?.(ticks) });
  }
  return { run, taps, at, seconds: run.game.state.time / circle.pace! };
}

/** Pseudozufall, immer gleich */
const random = (seed: number) => (tick: number) => {
  const r = Math.sin(seed * 999 + tick * 12.9898) * 43758.5453;
  const v = r - Math.floor(r);
  return { action: v < 0.008, exit: v > 0.9993, stick: v > 0.5 ? 1 : -1 };
};

describe('Lektion Kreisen', () => {
  it('ist verständlich, und wer mitmacht, schafft sie', () => checkLesson(circle));

  it.each([['tut sonst nichts', 0], ['hält dauernd ↓', -1], ['hält dauernd ↑', 1]] as const)('wer %s, hört, was der Lehrer sagt', (_, stick) => {
    const { run, taps, at, seconds } = fly({ stick });
    expect(run.outcome).toBe('done');
    expect(taps).toEqual(['perfect']);
    // „Es steigt!“ wirklich im Steigen, der zweite Halt mit Taste beim höheren Ton
    // Es piept hörbar, auch wenn ↓ das Sinken vergrößert.
    expect(at[1].reading).toBeGreaterThan(5);
    expect(at[2].reading).toBeGreaterThan(at[1].reading);
    expect(at.at(-1)!.height).toBeGreaterThanOrEqual(1000);
    expect(seconds).toBeGreaterThan(12);
    expect(seconds).toBeLessThan(70);
  });

  it('„jetzt steigst du schneller“ stimmt: Die Runde nach dem Tippen ist besser als die davor', () => {
    const run = new LessonRun(circle);
    const rounds: number[][] = [[], []];
    let tapped = 0;
    run.game.events.on('tap', () => (tapped = run.game.state.time));
    while (!run.outcome) {
      const { guide, game } = run;
      if (guide!.frozen) run.tick(press(guide!.step!.key ?? 'action'));
      else run.tick(NO_CONTROLS);
      if (game.state.phase !== 'circling') continue;
      const after = tapped ? game.state.time - tapped : -1;
      if (!tapped && game.state.circle!.time > TUNING.circle.period) rounds[0].push(game.state.glider.reading);
      else if (after > 1 && after < 1 + TUNING.circle.period) rounds[1].push(game.state.glider.reading);
    }
    const [before, later] = rounds.map((r) => r.reduce((a, b) => a + b) / r.length);
    expect(later).toBeGreaterThan(before + 10);
  });

  it('wer wahllos drückt, kommt trotzdem an oder scheitert freundlich und darf weiter', () => {
    let done = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { run } = fly({ idle: random(seed) });
      expect(['done', 'ground', 'past', 'late']).toContain(run.outcome);
      if (run.outcome === 'done') done++;
    }
    expect(done).toBeGreaterThanOrEqual(15);
  });

  it('wer immer 1,5 Sekunden zu spät tippt, steigt trotzdem bis oben', () => {
    const delay = Math.round((1.5 * circle.pace!) / TUNING.step);
    let due = -1;
    const run = new LessonRun(circle);
    let last = 0;
    for (let ticks = 0; !run.outcome && ticks < 120 * 300; ticks++) {
      const { guide, game } = run;
      const { circle: round, glider: g } = game.state;
      if (guide!.frozen) {
        run.tick(press(guide!.step!.key ?? 'action'));
        continue;
      }
      const top = round && round.time > 2.1 && g.reading < last && last >= Math.max(...round.samples.map((v) => v ?? -999)) - 3;
      if (top && due < 0) due = ticks + delay;
      last = g.reading;
      run.tick(ticks === due ? press('action') : NO_CONTROLS);
      if (ticks >= due) due = -1;
    }
    expect(run.outcome).toBe('done');
  });

  it('zu früh gedrückt: Vor der Säule passiert noch nichts', () => {
    const run = new LessonRun(circle);
    run.tick(press('action'));
    while (!run.guide!.frozen) {
      run.tick(press('action'));
      expect(run.game.state.phase).toBe('flying');
    }
    expect(run.guide!.position.index).toBe(1);
  });

  it('wer beim Zuhören weiterfliegt, bekommt an der nächsten Säule eine neue Gelegenheit', () => {
    const run = new LessonRun(circle);
    let left = false;
    for (let ticks = 0; !run.outcome && ticks < 120 * 200; ticks++) {
      const { guide, game } = run;
      if (guide!.frozen) run.tick(press(guide!.step!.key ?? 'action'));
      else if (!left && guide!.position.index === 2) {
        left = true;
        run.tick(press('exit'));
      } else run.tick(left && game.state.phase === 'flying' && game.state.glider.lift > 90 ? press('action') : NO_CONTROLS);
    }
    expect(run.outcome).toBe('done');
  });

  it('nach einem Fehlversuch geht es am letzten Halt weiter', () => {
    let run = new LessonRun(circle);
    while (!run.outcome) run.tick(run.guide!.frozen ? press(run.guide!.step!.key ?? 'action') : run.guide!.position.index === 2 ? press('exit') : NO_CONTROLS);
    expect(run.outcome).toBe('past');
    expect(run.canRewind).toBe(true);
    run = run.rewind();
    while (!run.outcome) run.tick(run.guide!.frozen ? press(run.guide!.step!.key ?? 'action') : NO_CONTROLS);
    expect(run.outcome).toBe('done');
  });
});
