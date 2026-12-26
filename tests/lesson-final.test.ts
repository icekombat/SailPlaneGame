import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/config/tuning';
import type { Game } from '../src/core/game';
import { NO_CONTROLS } from '../src/core/state';
import { arrivalHeight } from '../src/flight/flight';
import { CLUB_PERFORMANCE } from '../src/flight/polar';
import { final, homeward, RESERVE, SAFE } from '../src/school/final';
import { judgeLesson, lessonGame, startLesson, verdict } from '../src/school/lessons';

interface Habits {
  /** Losfliegen, sobald die Karte so viel anzeigt */
  leaveAt?: number;
  /** Reaktionszeit in Sekunden */
  delay?: number;
  circles?: boolean;
  /** Knüppel auf dem Heimweg */
  stick?: number;
}

/** Fliegt wie ein Mensch: sieht Vario und Platzkarte, reagiert aber mit Verzögerung. */
function fly({ leaveAt = RESERVE, delay = 0.3, circles = true, stick = 0 }: Habits, watch?: (game: Game) => void) {
  const game = lessonGame(final);
  startLesson(final, game);
  const s = game.state;
  let pressAt = Infinity;
  let last = 0;
  let left = false;
  let outcome;
  while (!(outcome = judgeLesson(final, game))) {
    const c = { ...NO_CONTROLS, stick: left ? stick : 0 };
    const plan = () => (pressAt = Math.min(pressAt, s.time + delay));
    if (s.phase === 'flying') {
      if (circles && !left && s.glider.lift > 60 && s.glider.lift < last) plan();
      last = s.glider.lift;
    } else if (s.circle) {
      const known = s.circle.samples.filter((v) => v !== null);
      const [top, low] = [Math.max(...known), Math.min(...known)];
      if (s.circle.time > TUNING.circle.period && top - low > 25 && s.glider.reading > top - (top - low) * 0.08) plan();
      if (homeward(game).arrival > leaveAt) c.exit = left = true;
    }
    if (s.time >= pressAt) {
      c.action = !left;
      pressAt = Infinity;
    }
    game.step(c);
    watch?.(game);
  }
  return { game, outcome, seconds: s.time - final.time, height: s.glider.alt - game.world.heightAt(s.glider.x), text: verdict(final, outcome, game) };
}

describe('Lektion Endanflug', () => {
  it('auf dem Weg steht genau ein Bart, und ohne ihn reicht die Höhe nicht', () => {
    const game = lessonGame(final);
    startLesson(final, game);
    const { x } = game.state.glider;
    const near = game.air.thermalsBetween(x, final.end(game)).filter((t) => t.x > x - 900 && t.x < final.end(game) + 2600);
    expect(near).toHaveLength(1);
    expect(near[0].x - x).toBeCloseTo(1500, 0);
    expect(homeward(game).arrival).toBeLessThan(-100);
    // Dahinter nur noch das leichte Sinken überall, bis Sonnenuntergang
    for (let t = final.time; t < final.time + final.longest!; t += 5)
      for (let at = near[0].x + 900; at < final.end(game); at += 100) expect(Math.abs(game.air.liftAt(at, 400, t))).toBeLessThan(10);
  });

  it('mit 200 m Reserve klappt es auch bei langsamer Reaktion', () => {
    for (const delay of [0.1, 0.2, 0.3, 0.4]) {
      const flight = fly({ delay });
      expect(flight.outcome, `${delay} s`).toBe('done');
      expect(flight.text).toContain('genau richtig');
      expect(flight.seconds).toBeLessThan(45);
    }
  });

  it('auch mit unruhiger Hand am Knüppel reicht die Reserve', () => {
    for (const stick of [-0.2, 0.2, 0.5]) expect(fly({ stick }).outcome, `${stick}`).toBe('done');
  });

  it('jeder typische Fehler endet mit dem passenden Rat', () => {
    expect(fly({ circles: false })).toMatchObject({ outcome: 'past', text: final.failures!.past });
    expect(fly({ leaveAt: -30 })).toMatchObject({ outcome: 'ground', text: final.failures!.ground });
    expect(fly({ leaveAt: 90 })).toMatchObject({ outcome: 'low', text: final.failures!.low });
    expect(fly({ stick: -1 })).toMatchObject({ outcome: 'ground', text: final.failures!.ground });
    expect(fly({ leaveAt: Infinity })).toMatchObject({ outcome: 'late', text: final.failures!.late });
  });

  it('wer viel zu hoch steigt, kommt an, aber später und ohne Lob', () => {
    const [good, high] = [fly({}), fly({ leaveAt: 500 })];
    expect(high.outcome).toBe('done');
    expect(high.text).toContain('viel höher als nötig');
    expect(high.seconds).toBeGreaterThan(good.seconds + 3);
  });

  it('die Zeit endet mit dem Sonnenuntergang um 20 Uhr', () => {
    expect(TUNING.day.startHour + (final.time + final.longest!) / TUNING.day.secondsPerHour).toBeCloseTo(20);
  });

  it('die Faustregel passt zur Platzkarte, und die Karte behält recht', () => {
    expect(1000 / CLUB_PERFORMANCE.reach).toBeGreaterThan(67);
    expect(1000 / CLUB_PERFORMANCE.reach).toBeLessThanOrEqual(70);
    let promised = 0;
    const { height } = fly({}, (game) => {
      // Dieselbe Rechnung wie in Hud.updateAirfield
      const field = game.world.nextAirfield(game.state.glider.x);
      const start = field.x - field.halfLength;
      expect(field.index).toBe(1);
      expect(homeward(game).arrival).toBe(arrivalHeight(game.state.glider, Math.max(0, start - game.state.glider.x), game.world.heightAt(field.x)));
      if (game.state.glider.x < start - 5000) promised = homeward(game).arrival;
    });
    expect(Math.abs(height - promised)).toBeLessThan(20);
    expect(height).toBeGreaterThan(SAFE);
  });

  it('der Rat passt immer in zwei Zeilen am Handy', () => {
    for (const habits of [{}, { circles: false }, { leaveAt: -30 }, { leaveAt: 50 }, { leaveAt: Infinity }, { stick: -1 }, { stick: 1 }])
      fly(habits, (game) => {
        const { length } = final.coach(game, '„Zentrieren“');
        expect(length).toBeGreaterThan(10);
        expect(length).toBeLessThan(85);
      });
  });
});
