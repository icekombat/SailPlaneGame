import { describe, expect, it } from 'vitest';
import type { Game } from '../src/core/game';
import { langsam, NOTICE, TIMES, triesOf } from '../src/school/langsam';
import { LessonRun, createStudent } from '../src/school/run';
import { checkLesson, idle, practise } from './school-help';

const alone = { ...langsam, steps: [] };
const up = () => ({ ...idle(), stick: 1 });
/** Zieht, bis es so stark schüttelt, und lässt dann nur los (0) oder drückt (-1), bis es wieder ruhig ist. */
const pilot = (limit: number, recover: 0 | -1) => {
  let easing = false;
  return (game: Game) => {
    const g = game.state.glider;
    if (g.slow >= limit) easing = true;
    else if (easing && g.slow === 0 && g.speed > 430) easing = false;
    return { ...idle(), stick: easing ? recover : 1 };
  };
};

describe('Lektion Zu langsam', () => {
  it('hält die Regeln ein und gelingt dem Musterschüler', () => checkLesson(langsam));

  it('gelingt nicht von allein: Wer nichts tut, zählt nichts', () => {
    const { outcome, run } = practise(alone, idle);
    expect(outcome).not.toBe('done');
    expect(triesOf(run.game).count).toBe(0);
  });

  it('wer immer weiter zieht, reißt ab, und kein Abriss zählt', () => {
    let stalls = 0;
    let before = 0;
    const { outcome, run } = practise(alone, up, ({ game }) => {
      if (game.state.glider.stall > before) stalls++;
      before = game.state.glider.stall;
    });
    expect(stalls).toBeGreaterThan(3);
    expect(outcome).not.toBe('done');
    expect(triesOf(run.game).count).toBe(0);
  });

  it('ein Abriss kostet nicht die Übung: Danach zählt es wieder', () => {
    let stalled = false;
    const careful = pilot(0.45, 0);
    const { outcome } = practise(alone, (game) => {
      stalled ||= game.state.glider.stall > 0;
      return stalled ? careful(game) : up();
    });
    expect(stalled).toBe(true);
    expect(outcome).toBe('done');
  });

  it('Loslassen genügt, auch spät, und auch Drücken geht', () => {
    for (const [limit, recover] of [[0.4, 0], [0.6, 0], [0.8, -1]] as const) {
      const { outcome, run } = practise(alone, pilot(limit, recover));
      expect(outcome, `${limit} ${recover}`).toBe('done');
      expect(triesOf(run.game).count).toBe(TIMES);
    }
  });

  it('wer sofort reagiert, sobald die Anzeige das Schütteln meldet, bekommt es gezählt', () => {
    for (const recover of [0, -1] as const) expect(practise(alone, pilot(NOTICE, recover)).outcome, `${recover}`).toBe('done');
  });

  it('wer nur antippt, ohne dass es schüttelt, bekommt nichts gezählt', () => {
    let t = 0;
    const { run } = practise(alone, () => (t++ % 240 < 40 ? up() : idle()));
    expect(triesOf(run.game).count).toBe(0);
  });

  it('der Abriss bei den Ansagen kostet wenig Höhe', () => {
    const run = new LessonRun(langsam);
    const student = createStudent(run);
    const from = run.game.state.glider.alt;
    let stalled = false;
    while (!run.guide!.finished && !run.outcome) {
      run.tick(student());
      stalled ||= run.game.state.glider.stall > 0;
    }
    expect(stalled).toBe(true);
    expect(from - run.game.state.glider.alt).toBeLessThan(600);
  });
});
