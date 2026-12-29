import { describe, expect, it } from 'vitest';
import { Air, REAR } from '../src/air/air';
import { cloudsBetween } from '../src/air/clouds';
import { LEVELS } from '../src/config/levels';
import { REGIONS, type RegionId } from '../src/config/regions';
import { CALM } from '../src/config/rules';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { World } from '../src/world/world';

const airOf = (seed: number, region: RegionId, level: 'pilot' | 'pro') => // Ohne Drehrichtung: Die verschiebt in „Nach Gehör“ mit Absicht einen Teil der Kerne, siehe turns.test.ts.
  new Air(seed, new World(seed, REGIONS[region]), 'cumulus', { ...LEVELS[level].rules, turns: false });
const run = (game: Game, seconds: number, controls: Partial<Controls> = {}) => {
  for (let i = 0; i < seconds / TUNING.step; i++) game.step({ ...NO_CONTROLS, ...controls });
};
const flying = (alt: number, lanes = true) => {
  const game = new Game(5, 'blue', { ...CALM, lanes }, { ...REGIONS.heide, thermals: 0, streets: 0, ridges: 0 });
  game.startInAir(5000, game.world.heightAt(5000) + alt, 20);
  return game;
};

describe('die vordere Reihe', () => {
  // Gemessen am Stand vor der zweiten Reihe. Ändert sich hier etwas, fliegt sich jeder alte Tag anders.
  it.each([
    [5, 'heide', 'pilot', 14457.864750091363, 34, 1794970.3437584583],
    [17, 'rhoen', 'pro', 11150.37346315709, 32, 1753266.4584742286],
    [3, 'alpen', 'pro', -809.3803210449043, 28, 1401884.5190025216],
  ] as const)('ist unverändert (%i, %s, %s)', (seed, region, level, lift, count, places) => {
    const air = airOf(seed, region, level);
    let sum = 0;
    for (let x = 0; x < 60000; x += 130) for (const alt of [150, 600, 1200]) sum += air.liftAt(x, alt, 20 + x / 900) + air.liftAt(x, alt, 33, 110);
    // Zuerst die hintere Reihe befragen: Sie darf an der vorderen nichts ändern.
    air.thermalsBetween(0, 100000, 1);
    const thermals = air.thermalsBetween(0, 100000);
    expect(sum).toBeCloseTo(lift, 6);
    expect(thermals).toHaveLength(count);
    expect(thermals.reduce((a, b) => a + b.x + b.z + b.strength, 0)).toBeCloseTo(places, 6);
  });
});

describe('die hintere Reihe', () => {
  const air = airOf(5, 'heide', 'pilot');
  const rear = air.thermalsBetween(0, 100000, 1);

  it('hat eigene Bärte mit eigenen Kennungen, versetzt zu den vorderen', () => {
    expect(rear.length).toBeGreaterThan(20);
    for (const t of rear) expect(t.id).toBeGreaterThan(REAR);
    const front = air.thermalsBetween(0, 100000);
    expect(rear.map((t) => Math.round(t.x))).not.toEqual(front.map((t) => Math.round(t.x)));
  });

  it('gilt nur für den, der dort fliegt', () => {
    const t = rear[3];
    const time = (((0.4 - t.offset) % 1) + 1) * t.period;
    const x = air.core(t, time, 600).x;
    expect(air.liftAt(x, 600, time, undefined, 1)).toBeGreaterThan(air.liftAt(x, 600, time) + 30);
    expect(air.nearest(x, 600, time, 420, 1)).toBe(t);
    // Halb drüben zählt von jeder Reihe die Hälfte.
    expect(air.liftAt(x, 600, time, undefined, 0.5)).toBeCloseTo((air.liftAt(x, 600, time) + air.liftAt(x, 600, time, undefined, 1)) / 2);
  });

  it('hat eigene Wolken, die Straßen werden nur einmal gezählt', () => {
    const ids = cloudsBetween(air, 5, 20, 12, 0, 60000, 1, false).map((c) => c.id);
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) expect(id).toBeGreaterThan(REAR);
  });
});

describe('der Wechsel', () => {
  it('dauert rund zweieinhalb Sekunden und kostet Höhe und Strecke', () => {
    const [mover, stayer] = [flying(900), flying(900)];
    mover.step({ ...NO_CONTROLS, side: true });
    stayer.step(NO_CONTROLS);
    run(mover, 2.3);
    run(stayer, 2.3);
    expect(mover.state.glider.lane).toBeLessThan(1);
    run(mover, 0.4);
    run(stayer, 0.4);
    expect(mover.state.glider.lane).toBe(1);
    const lost = stayer.state.glider.alt - mover.state.glider.alt;
    const behind = stayer.state.glider.x - mover.state.glider.x;
    expect(lost).toBeGreaterThan(30);
    expect(lost).toBeLessThan(90);
    expect(behind).toBeGreaterThan(60);
    expect(behind).toBeLessThan(250);
  });

  it('geht nicht dicht über dem Boden, nicht beim Kreisen und nicht in den höheren Stufen ohne zweite Reihe', () => {
    for (const game of [flying(TUNING.lane.minHeight - 20), flying(900, false)]) {
      game.step({ ...NO_CONTROLS, side: true });
      run(game, 1);
      expect(game.state.glider.lane ?? 0).toBe(0);
    }
    const circling = flying(900);
    circling.step({ ...NO_CONTROLS, action: true });
    circling.step({ ...NO_CONTROLS, side: true });
    expect(circling.state.glider.laneTarget ?? 0).toBe(0);
    expect(LEVELS.easy.rules.lanes).toBe(false);
  });

  it('lässt erst drüben einkreisen', () => {
    const game = flying(900);
    game.step({ ...NO_CONTROLS, side: true });
    game.step({ ...NO_CONTROLS, action: true });
    expect(game.state.phase).toBe('flying');
    run(game, 3);
    game.step({ ...NO_CONTROLS, action: true });
    expect(game.state.phase).toBe('circling');
  });

  it('lässt sich auf halbem Weg wieder zurücknehmen', () => {
    const game = flying(900);
    game.step({ ...NO_CONTROLS, side: true });
    run(game, 1);
    game.step({ ...NO_CONTROLS, side: true });
    run(game, 2);
    expect(game.state.glider.lane).toBe(0);
  });
});
