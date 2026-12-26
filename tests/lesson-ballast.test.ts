import { describe, expect, it } from 'vitest';
import { PLANES } from '../src/config/planes';
import type { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { CLIMB, polarOf } from '../src/flight/polar';
import { ballast, climb, DRY, height, kmh, NEAR, rivalHeightAt, rivalNow, THERMAL, TOP, WET } from '../src/school/ballast';
import { judgeLesson, lessonGame, startLesson, verdict } from '../src/school/lesson';

type Pilot = (game: Game) => () => Controls;

function fly(pilot: Pilot, watch?: (game: Game) => void) {
  const game = lessonGame(ballast);
  startLesson(ballast, game);
  const steer = pilot(game);
  let outcome = judgeLesson(ballast, game);
  while (!outcome) {
    game.step(steer());
    watch?.(game);
    outcome = judgeLesson(ballast, game);
  }
  return { outcome, game, seconds: game.state.time - ballast.time };
}

/** Lässt das Wasser einmal ab, sobald `when` gilt, und fliegt sonst wie `pilot`. */
const dumping = (when: (game: Game) => boolean, pilot: Pilot = climb): Pilot => (game) => {
  const steer = pilot(game);
  let done = false;
  return () => {
    const dump = !done && when(game);
    done ||= dump;
    return { ...steer(), dump };
  };
};
const circlingFor = (seconds: number) => ({ state: s }: Game) => s.phase === 'circling' && s.phaseTime > seconds;
const before = (metres: number) => ({ state: s }: Game) => s.glider.x > THERMAL - metres;

describe('Lektion Wasserballast', () => {
  it('gelingt, wenn man das Wasser am Bart ablässt, auch schon kurz davor oder ein paar Sekunden später', () => {
    for (const when of [before(4000), before(2000), before(500), circlingFor(1), circlingFor(4), circlingFor(8)]) expect(fly(dumping(when)).outcome).toBe('done');
  });

  it('gelingt nicht, wenn man es nie oder zu früh ablässt, selbst bei perfektem Zentrieren', () => {
    expect(fly(climb).outcome).toBe('late');
    for (const when of [() => true, before(8000), before(6000)]) expect(fly(dumping(when)).outcome).toBe('low');
  });

  it('ein ungenauer Pilot schafft es auch', () => {
    for (const reaction of [0.2, 0.3, 0.4]) for (const wait of [2, 4]) {
      expect(fly(dumping(circlingFor(wait), (game) => climb(game, reaction))).outcome, `${reaction} s, Wasser nach ${wait} s`).toBe('done');
    }
  });

  it('kurzes Drücken oder Ziehen unterwegs verdirbt nichts', () => {
    for (const stick of [-1, 1]) {
      const pilot: Pilot = (game) => {
        const steer = ballast.pilot!(game);
        return () => ({ ...steer(), stick: game.state.time < 2 ? stick : 0 });
      };
      expect(fly(pilot).outcome).toBe('done');
    }
  });

  it('jeder Fehler endet bald und mit dem passenden Text', () => {
    const cases: Array<[Pilot, string, RegExp]> = [
      [() => () => NO_CONTROLS, 'past', /vorbeigeflogen/],
      [() => () => ({ ...NO_CONTROLS, brakes: true }), 'ground', /Boden/],
      [() => () => ({ ...NO_CONTROLS, stick: -1 }), 'ground', /Boden/],
      [() => () => ({ ...NO_CONTROLS, action: true }), 'ground', /bis unter die Wolke/],
      [climb, 'late', /vor dir oben/],
      [dumping(() => true), 'low', /zu früh/],
    ];
    for (const [pilot, outcome, text] of cases) {
      const flight = fly(pilot);
      expect(flight.outcome).toBe(outcome);
      expect(verdict(ballast, flight.outcome, flight.game)).toMatch(text);
      expect(flight.seconds).toBeLessThanOrEqual(ballast.longest! + 1);
    }
  });

  it('beide sind an derselben Stelle fast gleich hoch, aber das schwere ist gut einen Kilometer voraus', () => {
    const { game } = fly(climb, (g) => {
      const { x } = g.state.glider;
      if (x < NEAR) expect(Math.abs(height(g) - rivalHeightAt(x))).toBeLessThan(15);
      if (Math.abs(x - NEAR) < 10) expect(x - rivalNow(g).x).toBeGreaterThan(1200);
    });
    expect(rivalNow(game).height).toBeGreaterThanOrEqual(TOP);
  });

  it('der Bart ist so schwach, dass er nur das leichte Flugzeug deutlich trägt', () => {
    const plane = PLANES.discus;
    const [dry, wet] = [polarOf(plane).circleSink, polarOf(plane, 184).circleSink];
    const lifts: number[] = [];
    fly(climb, ({ state: s }) => s.phase === 'circling' && s.phaseTime > 5 && lifts.push(s.glider.lift));
    const lift = lifts.reduce((a, b) => a + b) / lifts.length;
    expect((lift - wet) / CLIMB).toBeLessThan(0.35);
    expect((lift - dry) / CLIMB).toBeGreaterThan(0.7);
  });

  it('die genannten Fahrten passen zum Muster und zum Fahrtmesser', () => {
    expect([WET, DRY]).toEqual([125, 100]);
    let shown: number[] = [];
    fly(climb, (g) => {
      if (g.state.time > 4 && !shown.length) shown = [kmh(g.state.glider.speed), kmh(rivalNow(g).speed)];
    });
    expect(Math.abs(shown[0] - WET)).toBeLessThanOrEqual(2);
    expect(Math.abs(shown[1] - DRY)).toBeLessThanOrEqual(2);
    expect(ballast.success).toContain('125 km/h');
  });

  it('der Rat bleibt kurz und nennt den richtigen Augenblick', () => {
    const said = new Set<string>();
    const listen = (g: Game) => said.add(ballast.coach(g, '„Zentrieren“'));
    fly(ballast.pilot!, listen);
    fly(dumping(before(8000)), listen);
    fly(() => () => ({ ...NO_CONTROLS, stick: -1 }), listen);
    fly(() => () => ({ ...NO_CONTROLS, brakes: true }), listen);
    fly(() => () => ({ ...NO_CONTROLS, action: true }), listen);
    for (const text of said) expect(text.length, text).toBeLessThan(85);
    for (const part of ['Jetzt Wasser ablassen', 'Zu früh', 'Es steigt', 'Steuer los', 'Bremsklappen', 'Hier steigt nichts']) expect([...said].some((t) => t.includes(part)), part).toBe(true);
  });
});
