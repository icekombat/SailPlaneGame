import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/config/planes';
import type { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { CLIMB, SPEED } from '../src/flight/polar';
import { createInstructor } from '../src/school/instructor';
import { judgeLesson, lessonGame, startLesson, verdict, type Outcome } from '../src/school/lessons';
import { kilometres, minutes, RANGES, runOf, sinkAt, speed as lesson, type Point } from '../src/school/speed';

type Pilot = (game: Game) => () => Partial<Controls>;

function fly(pilot: Pilot, each?: (game: Game) => void) {
  const game = lessonGame(lesson);
  startLesson(lesson, game);
  const steer = pilot(game);
  let outcome: Outcome | null = null;
  const coach = new Set<string>();
  while (!(outcome = judgeLesson(lesson, game))) {
    game.step({ ...NO_CONTROLS, ...steer() });
    coach.add(lesson.coach(game, 'Leertaste'));
    each?.(game);
  }
  return { outcome, game, coach, seconds: game.state.time - lesson.time };
}
const instructor: Pilot = (game) => createInstructor(lesson, game);
const height = ({ state: { glider: g }, world }: Game) => g.alt - world.heightAt(g.x);
const kmh = (game: Game) => game.state.glider.speed / SPEED;
/** Folgt dem Tipp mit Verzögerung und kennt nur ganz oder gar nicht. */
const beginner = (delay: number): Pilot => (game) => {
  const late: number[] = [];
  return () => {
    late.push([1, 0, -1, 0][Math.min(3, runOf(game).step)]);
    return { stick: late.length > delay * 120 ? late[late.length - 1 - Math.round(delay * 120)] : 0 };
  };
};

describe('Lektion „Die richtige Fahrt“', () => {
  it('der Fluglehrer fliegt alle drei Fahrten und endet hoch genug', () => {
    const { outcome, game, seconds } = fly(instructor);
    expect(outcome).toBe('done');
    expect(seconds).toBeGreaterThan(12);
    expect(seconds).toBeLessThan(25);
    expect(height(game)).toBeGreaterThan(400);
    expect(runOf(game).points.map((p) => Math.round(p.speed))).toEqual([68, 100, 195]);
  });

  it('gelingt auch mit langsamer Reaktion', () => {
    for (const delay of [0.3, 0.8, 1.5]) expect(fly(beginner(delay)).outcome, `${delay} s`).toBe('done');
  });

  it('gelingt auch, wer nur tippt statt zu halten', () => {
    const tapping: Pilot = (game) => () => {
      const { step } = runOf(game);
      const speed = kmh(game);
      const [low, high] = [[66, 80], [97, 108], [160, 185], [97, 108]][Math.min(3, step)];
      // Entscheidet nur alle 0,3 Sekunden neu.
      if (Math.floor(game.state.time / 0.3) % 2) return {};
      return { stick: speed > high ? 1 : speed < low ? -1 : 0 };
    };
    expect(fly(tapping).outcome).toBe('done');
  });

  it('wer nichts tut, schafft es nicht', () => {
    const { outcome, game } = fly(() => () => ({}));
    expect(outcome).toBe('late');
    expect(lesson.progress(game)).toBe(0);
  });

  it('wer nach dem Schnellflug nicht loslässt, hat nicht verstanden, worum es geht', () => {
    const { outcome, coach } = fly((game) => () => ({ stick: [1, 0, -1, -1][Math.min(3, runOf(game).step)] }));
    expect(outcome).toBe('low');
    expect([...coach].join()).toContain('Lass los');
  });

  it('typische Fehler enden immer mit einem passenden Text', () => {
    const cases: Array<[string, Pilot, Outcome]> = [
      ['nur gedrückt', () => () => ({ stick: -1 }), 'low'],
      ['nur gezogen', () => () => ({ stick: 1 }), 'late'],
      ['Klappen draußen', () => () => ({ brakes: true }), 'low'],
      ['kreist', (game) => () => ({ action: game.state.phase === 'flying' }), 'late'],
    ];
    for (const [name, pilot, expected] of cases) {
      const { outcome, game, coach } = fly(pilot);
      expect(outcome, name).toBe(expected);
      expect(verdict(lesson, outcome, game), name).not.toMatch(/Aufwind|Straße/);
      if (name === 'Klappen draußen') expect([...coach].join()).toContain('Bremsklappen');
      if (name === 'kreist') expect([...coach].join()).toContain('Kreisen hilft hier nicht');
    }
    expect(fly((game) => () => ({ stick: [1, 0, -1, 0][Math.min(3, runOf(game).step)], brakes: true })).outcome).not.toBe('done');
  });

  it('der Punkt auf der Kurve passt in jedem Augenblick zu Fahrtmesser und Vario', () => {
    let worst = 0;
    fly(instructor, (game) => {
      const { glider: g } = game.state;
      expect(g.lift).toBe(0);
      worst = Math.max(worst, Math.abs(sinkAt(game, kmh(game)) + g.reading / CLIMB));
    });
    // Das Vario rechnet mit dem Widerstand eines Schritts vorher.
    expect(worst).toBeLessThan(0.05);
  });

  it('langsam bleibt man immer am längsten oben, bei mittlerer Fahrt kommt man immer am weitesten', () => {
    const game = lessonGame(lesson);
    const points = RANGES.map(({ from, to }) => Array.from({ length: 11 }, (_, i): Point => {
      const speed = from + ((to - from) * i) / 10;
      return { speed, sink: sinkAt(game, speed) };
    }));
    const [slow, middle, fast] = points;
    for (const other of [...middle, ...fast]) for (const p of slow) expect(minutes(p)).toBeGreaterThan(minutes(other));
    for (const other of [...slow, ...fast]) for (const p of middle) expect(kilometres(p)).toBeGreaterThan(kilometres(other));
  });

  it('die gezeigten Zahlen sind die des Datenblatts', () => {
    const game = lessonGame(lesson);
    const { glide, glideSpeed, sink, sinkSpeed } = PLANES.ls4.polar;
    const at = (speed: number): Point => ({ speed, sink: sinkAt(game, speed) });
    expect(kilometres(at(glideSpeed))).toBeCloseTo(glide, 5);
    expect(sinkAt(game, sinkSpeed)).toBeCloseTo(sink, 5);
    expect(minutes(at(glideSpeed))).toBeCloseTo((glide / glideSpeed) * 60, 5);
    expect(verdict(lesson, 'done', game)).toBe(
      'In ruhiger Luft sinkt die LS 4 mit 75 km/h am wenigsten: 0,61 m/s. Mit 100 km/h kommt sie am weitesten, bei 0,69 m/s. '
      + 'Mit 195 km/h sind es schon 2,7 m/s. Deine Kurve heißt Polare, jedes Muster hat seine eigene.',
    );
  });

  it('Luft und Land sind überall ruhig, wohin man in der Übung kommt', () => {
    const { world, air } = lessonGame(lesson);
    let [low, high] = [Infinity, -Infinity];
    for (let x = 0; x < 24000; x += 50) {
      const ground = world.heightAt(x);
      [low, high] = [Math.min(low, ground), Math.max(high, ground)];
      for (const h of [50, 200, 500, 1200]) expect(air.liftAt(x, ground + h, 20)).toBeCloseTo(0, 9);
    }
    expect(high - low).toBeLessThan(20);
  });

  it('öfter nach dem Stand zu fragen ändert nichts', () => {
    const once = fly(instructor).seconds;
    expect(fly(instructor, (game) => [1, 2, 3].forEach(() => lesson.progress(game))).seconds).toBeCloseTo(once, 6);
  });

  it('jeder Rat passt am Handy in zwei Zeilen', () => {
    const texts = [instructor, beginner(1), (() => () => ({ stick: -1 })) as Pilot].flatMap((p) => [...fly(p).coach]);
    for (const text of texts) expect(text.length, text).toBeLessThan(85);
  });
});
