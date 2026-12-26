import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/config/planes';
import { TUNING } from '../src/config/tuning';
import type { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { glide, glideOf, GOAL, HEIGHT, rivalFlight } from '../src/school/glide';
import { createInstructor } from '../src/school/instructor';
import { judgeLesson, lessonGame, startLesson, verdict, type Outcome } from '../src/school/lesson';

type Hands = (t: number, game: Game) => Partial<Controls>;

function fly(hands: Hands, watch?: (game: Game, t: number) => void) {
  const game = lessonGame(glide);
  startLesson(glide, game);
  let outcome: Outcome | null = null;
  while (!(outcome = judgeLesson(glide, game))) {
    const t = game.state.time - glide.time;
    game.step({ ...NO_CONTROLS, ...hands(t, game) });
    const advice = glide.coach(game, 'Leertaste');
    expect(advice.length).toBeGreaterThan(10);
    expect(advice.length, advice).toBeLessThan(85);
    watch?.(game, t);
  }
  return { outcome, game, seconds: game.state.time - glide.time, text: verdict(glide, outcome, game) };
}

/** Zieht oder drückt nur in dieser Zeit. */
const held = (stick: number, from: number, to: number): Hands => (t) => ({ stick: t >= from && t < to ? stick : 0 });

describe('Lektion Gleitzahl', () => {
  it('die Luft ist völlig ruhig und der Boden eben', () => {
    fly(() => ({}), (game) => {
      expect(game.state.glider.lift).toBeCloseTo(0, 6);
      expect(game.world.heightAt(game.state.glider.x)).toBe(0);
    });
  });

  it('loslassen reicht, der Fluglehrer kommt trotz seines Versuchs an', () => {
    const calm = fly(() => ({}));
    expect(calm.outcome).toBe('done');
    expect(calm.seconds).toBeGreaterThan(25);
    expect(calm.seconds).toBeLessThan(45);
    const game = lessonGame(glide);
    startLesson(glide, game);
    const teacher = createInstructor(glide, game);
    let outcome: Outcome | null = null;
    let slowest = Infinity;
    while (!(outcome = judgeLesson(glide, game))) {
      game.step(teacher());
      slowest = Math.min(slowest, game.state.glider.speed / game.state.glider.plane!.bestSpeed);
    }
    expect(outcome).toBe('done');
    expect(slowest).toBeLessThan(0.9);
  });

  it('wer dauernd eingreift, kommt nicht an und erfährt, warum', () => {
    const mistakes: Record<string, Hands> = {
      ziehen: () => ({ stick: 1 }),
      druecken: () => ({ stick: -1 }),
      klappen: () => ({ brakes: true }),
      'kurz Klappen': (t) => ({ brakes: t > 5 && t < 7 }),
      kreisen: (_, game) => ({ action: game.state.phase === 'flying' }),
      wild: (t) => ({ stick: t % 4 < 1 ? 1 : t % 4 > 2 && t % 4 < 3 ? -1 : 0 }),
    };
    for (const [name, hands] of Object.entries(mistakes)) {
      const { outcome, text } = fly(hands);
      expect(outcome, name).toBe('ground');
      expect(text, name).toContain('einfach gleiten');
    }
  });

  it('ein kurzer Versuch und eine träge Hand werden verziehen', () => {
    expect(fly(held(1, 6.5, 9.5)).outcome).toBe('done');
    expect(fly(held(1, 0, 10)).outcome).toBe('done');
    expect(fly(held(-1, 7, 8)).outcome).toBe('done');
    // Folgt dem Rat zum Versuch und lässt erst 0,3 Sekunden nach dem nächsten Rat wieder los.
    let slowSince = 0;
    const learner: Hands = (t, game) => {
      if (!slowSince && glide.coach(game, '').startsWith('Zu langsam')) slowSince = t;
      return { stick: t > 6.3 && (!slowSince || t < slowSince + 0.3) ? 1 : 0 };
    };
    expect(fly(learner).outcome).toBe('done');
    expect(slowSince).toBeGreaterThan(0);
  });

  it('die gezeigten Zahlen sind die echten', () => {
    const start = lessonGame(glide);
    startLesson(glide, start);
    start.step(NO_CONTROLS);
    const { ratio, reach } = glideOf(start);
    expect(Math.round(ratio)).toBe(40);
    expect(reach).toBeCloseTo((HEIGHT * PLANES.ls4.polar.glide) / 1000, 1);
    const landed = rivalFlight().at(-1)!;
    expect(landed.km).toBeCloseTo((HEIGHT * PLANES.k8.polar.glide) / 1000, 1);
    expect(landed.height).toBeLessThan(1);
    expect(landed.km).toBeLessThan(GOAL);
    // Was der Höhenmesser am Ziel zeigt, passt zur versprochenen Gleitzahl.
    const { game, text } = fly(() => ({}));
    expect((GOAL * 1000) / (HEIGHT - glideOf(game).height)).toBeCloseTo(PLANES.ls4.polar.glide, 0);
    expect(text).toContain('60 m Höhe');
    expect(text).toContain('13,5 km');
  });

  it('die Vorhersage stimmt und schrumpft bei jedem Eingriff', () => {
    const best = (HEIGHT * PLANES.ls4.polar.glide) / 1000;
    for (const stick of [1, -1]) {
      let reach = 0;
      const { game } = fly(held(stick, 3, 99), (g, t) => {
        if (t > 5 && !reach) reach = glideOf(g).reach;
        // Auch das Hochziehen selbst darf nicht wie ein Gewinn aussehen.
        if (t < 10) expect(glideOf(g).reach).toBeLessThan(best * 1.03);
      });
      expect(reach).toBeLessThan(GOAL);
      expect(Math.abs(glideOf(game).km - reach)).toBeLessThan(0.6);
    }
  });

  it('das Ziel ist der Anfang des nächsten Platzes', () => {
    const { game } = fly(() => ({}));
    expect(game.state.glider.x).toBeCloseTo(game.world.airfield(1).x - TUNING.world.airfieldHalfLength, -1);
    expect(game.state.airfieldsPassed).toBe(0);
  });
});
