import { describe, expect, it } from 'vitest';
import { Air } from '../src/air/air';
import { cloudAt, cloudSize } from '../src/air/clouds';
import { cloudBase, hourAt } from '../src/air/day';
import { REGIONS } from '../src/config/regions';
import { Game } from '../src/core/game';
import { World } from '../src/world/world';
import { createPilot, SKILLED } from './bot';

const TIME = 20;
const base = cloudBase(hourAt(TIME), REGIONS.rhoen);
const air = new Air(1, new World(1), 'cumulus');
/** Der erste Bart ist auf jeder Strecke frisch und kräftig. */
const first = air.thermalsBetween(2000, 4000)[0];
const { h, w } = cloudSize(first.strength, air.stage(first, TIME));
const lift = (alt: number) => air.liftAt(air.core(first, TIME, alt).x, alt, TIME);
const fog = (x: number, alt: number) => cloudAt(air, 1, x, alt, TIME).fog;

describe('Wolke', () => {
  it('trägt innen weiter und lässt oben nach', () => {
    expect(lift(base)).toBeGreaterThan(80);
    expect(lift(base + 0.2 * h)).toBeGreaterThan(80);
    expect(lift(base + 0.6 * h)).toBeLessThan(lift(base + 0.2 * h));
    expect(lift(base + 0.85 * h)).toBeLessThan(0);
  });

  it('nimmt die Sicht umso mehr, je tiefer man darin steckt', () => {
    expect(fog(first.x, base - 1)).toBe(0);
    let last = 0;
    for (const up of [30, 60, 90, 120]) {
      const now = fog(first.x, base + up);
      expect(now).toBeGreaterThan(last);
      last = now;
    }
    expect(last).toBeGreaterThan(0.8);
  });

  it('ist neben und über sich zu Ende', () => {
    expect(fog(first.x + w * 1.05, base + 100)).toBe(0);
    expect(fog(first.x, base + 1.15 * h)).toBe(0);
  });

  it('gibt es bei Blauthermik nicht', () => {
    const blue = new Air(1, new World(1), 'blue');
    for (let x = 0; x < 20000; x += 100) expect(cloudAt(blue, 1, x, base + 100, TIME).fog).toBe(0);
  });

  it('meldet Eintauchen und Auftauchen im Wechsel', () => {
    const game = new Game(1001, 'cumulus');
    const seen: boolean[] = [];
    game.events.on('cloud', ({ inside }) => seen.push(inside));
    const pilot = createPilot(game, { ...SKILLED, clouds: true });
    game.start();
    for (let i = 0; i < 60 * 400 && game.state.phase !== 'finished'; i++) game.step(pilot(), 1 / 60);
    expect(seen.length).toBeGreaterThan(1);
    seen.forEach((inside, i) => expect(inside).toBe(i % 2 === 0));
  });
});
