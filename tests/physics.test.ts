import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/config/tuning';
import { NO_CONTROLS, type Controls, type Glider } from '../src/core/state';
import { arrivalHeight, polarSink, stepFlight } from '../src/flight/flight';

const F = TUNING.flight;
const glider = (over: Partial<Glider> = {}): Glider => ({
  x: 0, alt: 1000, speed: F.bestSpeed, pitch: -1 / F.bestGlide, heading: 0, bank: 0, brakes: 0, lift: 0, vario: 0, reading: 0, slow: 0, stall: 0, ...over,
});
const fly = (g: Glider, c: Partial<Controls>, seconds: number, lift = 0) => {
  for (let t = 0; t < seconds; t += TUNING.step) stepFlight(g, { ...NO_CONTROLS, ...c }, lift, TUNING.step);
  return g;
};
const energy = (g: Glider) => g.alt + g.speed ** 2 / (2 * F.gravity);

describe('Flugphysik', () => {
  it('erreicht ohne Eingabe die beste Gleitzahl', () => {
    const g = fly(glider(), {}, 10);
    expect(g.x / (1000 - g.alt)).toBeGreaterThan(F.bestGlide * 0.95);
    expect(g.x / (1000 - g.alt)).toBeLessThan(F.bestGlide * 1.05);
  });

  it('gewinnt durch Drücken und Ziehen nie Energie', () => {
    const g = glider();
    for (let i = 0; i < 12; i++) {
      const before = energy(g);
      fly(g, { stick: i % 2 ? 1 : -1 }, 0.8);
      expect(energy(g)).toBeLessThan(before);
    }
  });

  it('tauscht Fahrt spürbar gegen Höhe', () => {
    const g = fly(glider(), { stick: -1 }, 3);
    const low = g.alt;
    let top = low;
    for (let i = 0; i < 20; i++) top = Math.max(top, fly(g, { stick: 1 }, 0.1).alt);
    expect(top - low).toBeGreaterThan(180);
  });

  it('bleibt bei jeder Dauereingabe stabil', () => {
    for (const stick of [-1, 0, 1]) {
      const g = fly(glider(), { stick }, 20);
      const speed = g.speed;
      fly(g, { stick }, 1);
      expect(Math.abs(g.speed - speed)).toBeLessThan(3);
    }
  });

  it('Bremsklappen machen den Gleitweg steil', () => {
    const g = fly(glider(), { brakes: true }, 4);
    expect(g.x / (1000 - g.alt)).toBeLessThan(4.5);
  });

  it('schneller fliegen kostet Sinken', () => {
    expect(polarSink(F.bestSpeed * 1.9)).toBeGreaterThan(3 * polarSink(F.bestSpeed));
  });

  it('der Endanflugrechner verspricht nicht zu viel', () => {
    const g = glider({ alt: 900 });
    const predicted = arrivalHeight(g, 9000, 0);
    while (g.x < 9000) fly(g, {}, 0.05, -TUNING.air.ambientSink);
    expect(g.alt).toBeGreaterThan(predicted - 100);
  });
});
