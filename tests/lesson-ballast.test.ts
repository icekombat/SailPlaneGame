import { describe, expect, it } from 'vitest';
import type { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { verdict } from '../src/school/lesson';
import { ballast, height, NEAR, rivalNow, TANK, THERMAL, TOP } from '../src/school/ballast';
import { createStudent, LessonRun } from '../src/school/run';
import { checkLesson, idle, plain, practise } from './school-help';

/** Spielt die Lektion: `play` darf statt des Musterschülers drücken. Null überlässt es ihm. */
function fly(play: (run: LessonRun) => Partial<Controls> | null) {
  const run = new LessonRun(ballast);
  const student = createStudent(run);
  const advice = new Set<string>();
  for (let i = 0; !run.outcome && i < 120 * 200; i++) {
    const obedient = student();
    const own = play(run);
    run.tick(own === null ? obedient : { ...NO_CONTROLS, ...own });
    if (!run.guide?.step) advice.add(ballast.coach(run.game, '{action}'));
  }
  return { run, outcome: run.outcome, advice };
}

const free = (run: LessonRun) => !run.guide || run.guide.finished;
/** Geführt tut der Schüler, was der Lehrer sagt, danach das Gegebene. */
const later = (alone: (game: Game) => Partial<Controls>) => (run: LessonRun) => (free(run) ? alone(run.game) : null);
const inStep = (run: LessonRun, key: string) => run.guide?.step?.key === key;

describe('Lektion Wasser im Flügel', () => {
  it('ist verständlich, und wer mitmacht, schafft sie in weniger als einer Minute', () => {
    checkLesson(ballast);
    plain(ballast.success as string, ballast);
    expect(practise(ballast).seconds).toBeLessThan(45);
  });

  it('wer nach den Ansagen nichts mehr tut, gewinnt trotzdem', () => {
    expect(practise(ballast, idle).outcome).toBe('done');
    expect(fly(later(() => ({}))).outcome).toBe('done');
  });

  it('hält beim Ablassen an, wenn das Gewicht das Steigen verhindert', () => {
    const run = new LessonRun(ballast);
    const student = createStudent(run);
    while (!inStep(run, 'dump')) run.tick(student());
    const { glider: g } = run.game.state;
    expect(run.guide!.frozen).toBe(true);
    expect(g.water).toBe(TANK);
    expect(run.game.state.phase).toBe('circling');
    expect(g.vario / 20).toBeLessThan(0.6);
  });

  it('wer spät drückt oder lange überlegt, verpasst nichts, denn das Spiel wartet', () => {
    const run = new LessonRun(ballast);
    const student = createStudent(run);
    while (!inStep(run, 'action')) run.tick(student());
    const x = run.game.state.glider.x;
    for (let i = 0; i < 1200; i++) run.tick(NO_CONTROLS);
    expect(run.game.state.glider.x).toBe(x);
    while (!run.outcome) run.tick(student());
    expect(run.outcome).toBe('done');
  });

  it('wer schon selbst kreist, bekommt keine Aufforderung dazu', () => {
    let pressed = false;
    const { outcome, run } = fly((r) => {
      const { glider: g, phase } = r.game.state;
      if (pressed || phase !== 'flying' || g.x < THERMAL - 90 || r.guide!.position.index !== 2) return null;
      pressed = true;
      return { action: true };
    });
    expect(pressed).toBe(true);
    expect(run.guide!.finished).toBe(true);
    expect(outcome).toBe('done');
  });

  it('zu früh abgelassen: klarer Grund, und von dort geht es weiter', () => {
    const early = fly((r) => (r.guide!.position.index === 1 && !r.game.state.glider.dumping && r.game.state.glider.water === TANK ? { dump: true } : null));
    expect(early.outcome).toBe('low');
    expect(verdict(ballast, 'low', early.run.game)).toMatch(/zu früh/);
    const again = early.run.rewind();
    const student = createStudent(again);
    while (!again.outcome) again.tick(student());
    expect(again.outcome).toBe('done');
  });

  it('Ventil gleich wieder zu: Mit Wasser kommt man nicht hinauf, der Rat sagt warum', () => {
    let presses = 0;
    const { outcome, run, advice } = fly((r) => {
      const { glider: g } = r.game.state;
      // Zweimal gedrückt heißt auf und wieder zu.
      if (r.guide!.position.index >= 3 && g.dumping && presses === 0 && g.water! > TANK * 0.9) return (presses++, { dump: true });
      return free(r) ? {} : null;
    });
    expect(outcome).toBe('late');
    expect(verdict(ballast, 'late', run.game)).toMatch(/vollen Flügeln/);
    expect([...advice].some((t) => t.includes('Zu schwer'))).toBe(true);
    // Zurückgespult und dieses Mal richtig
    const again = run.rewind().rewind();
    const student = createStudent(again);
    while (!again.outcome) again.tick(student());
    expect(again.outcome).toBe('done');
  });

  it('wer zu früh kreist, hört, dass dort nichts steigt', () => {
    let pressed = false;
    const { outcome, run } = fly((r) => {
      if (pressed || r.guide!.position.index !== 1) return null;
      pressed = true;
      return { action: true };
    });
    expect(outcome).not.toBe('done');
    expect(verdict(ballast, outcome!, run.game)).toMatch(/steigt/);
    const again = run.rewind();
    const student = createStudent(again);
    while (!again.outcome) again.tick(student());
    expect(again.outcome).toBe('done');
  });

  it('wahllos drücken führt nie in eine Sackgasse', () => {
    for (let seed = 1; seed <= 40; seed++) {
      let state = seed;
      const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
      let stick = 0;
      const { outcome, run } = fly((r) => {
        const chance = random();
        if (chance < 0.004) stick = Math.floor(random() * 3) - 1;
        const press = random() < 0.006;
        const which = random();
        // Meistens folgt man trotzdem, sonst käme man nie am Lehrer vorbei.
        if (!free(r) && !press && chance > 0.02) return null;
        return { stick, action: press && which < 0.5, exit: press && which >= 0.5 && which < 0.75, dump: press && which >= 0.75 };
      });
      expect(outcome, `Seed ${seed}`).not.toBeNull();
      if (outcome !== 'done') expect(verdict(ballast, outcome!, run.game).length, `Seed ${seed}`).toBeGreaterThan(20);
    }
  });

  it('wer nur zieht, drückt oder kreist, landet bei einem passenden Text', () => {
    for (const controls of [{ stick: -1 }, { stick: 1 }, { action: true }, { exit: true }]) {
      const { outcome, run } = fly(later(() => controls));
      expect(outcome).not.toBeNull();
      if (outcome !== 'done') expect(verdict(ballast, outcome!, run.game)).toBeTruthy();
    }
  });

  it('alle Fehlertexte sind verständlich', () => {
    const texts = new Set<string>();
    for (const state of [{ water: TANK, phase: 'circling' }, { water: 0, phase: 'circling' }, { water: 0, phase: 'flying' }] as const) {
      const run = new LessonRun(ballast);
      Object.assign(run.game.state.glider, { water: state.water, x: THERMAL, alt: run.game.world.heightAt(THERMAL) + 500 });
      Object.assign(run.game.state, { phase: state.phase, time: 100 });
      expect(ballast.judge!(run.game)).toBe('late');
      texts.add(ballast.failures!.late!);
    }
    expect(texts.size).toBe(3);
    for (const text of [...texts, ...Object.values(ballast.failures!)]) plain(text, ballast);
  });

  it('der Rat bleibt kurz und passt zur Lage', () => {
    const said = new Set<string>();
    const listen = (controls: (game: Game) => Partial<Controls>) => {
      for (const text of fly(later(controls)).advice) said.add(text);
    };
    listen(() => ({}));
    listen(() => ({ stick: -1 }));
    listen(() => ({ exit: true }));
    for (const text of said) {
      expect(text.length, text).toBeLessThan(85);
      plain(text, ballast);
    }
  });

  it('das Gewicht macht schneller: Der Leichte bleibt zurück und steigt danach besser', () => {
    let lead = 0;
    fly((r) => {
      const { x } = r.game.state.glider;
      if (Math.abs(x - NEAR) < 10) lead = x - rivalNow(r.game).x;
      return null;
    });
    expect(lead).toBeGreaterThan(1200);
    const run = new LessonRun(ballast);
    const student = createStudent(run);
    while (!run.outcome) run.tick(student());
    expect(height(run.game)).toBeGreaterThanOrEqual(TOP);
    expect(rivalNow(run.game).height).toBeLessThan(TOP - 50);
  });

  it('der Musterflug schafft es auch ohne Lehrer', () => {
    const run = new LessonRun(ballast, true);
    while (!run.outcome) run.tick(NO_CONTROLS);
    expect(run.outcome).toBe('done');
  });

});
