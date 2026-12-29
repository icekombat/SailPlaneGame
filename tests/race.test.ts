import { describe, expect, it } from 'vitest';
import { LEVELS, type Level } from '../src/config/levels';
import { PLANES } from '../src/config/planes';
import { REGION_IDS, REGIONS } from '../src/config/regions';
import { Game } from '../src/core/game';
import { createPilot, SKILLED } from '../src/race/pilot';
import { landed, raceAgainstPilots, type Race } from '../src/race/race';
import { idle } from './school-help';

const raceOn = (seed: number, level: Level = 'pilot', region = REGIONS.rhoen) => {
  const create = () => new Game(seed, 'cumulus', LEVELS[level].rules, region, null);
  return raceAgainstPilots(create(), create);
};
const fly = (race: Race, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) race.step(idle(), 1 / 60);
};

describe('Gegen Testpiloten', () => {
  it('alle starten gleichzeitig, und die Uhren bleiben gleich', () => {
    const race = raceOn(3);
    race.start();
    fly(race, 20);
    expect(race.racers).toHaveLength(4);
    const times = race.racers.map((r) => r.game.state.time);
    expect(Math.max(...times) - Math.min(...times)).toBeLessThan(1e-9);
    expect(new Set(race.racers.map((r) => r.game.state.phase)).has('ready')).toBe(false);
  });

  it('die Gegner stören den eigenen Flug nicht', () => {
    const race = raceOn(5);
    const alone = new Game(5, 'cumulus', LEVELS.pilot.rules, REGIONS.rhoen, null);
    const mine = createPilot(race.racers[0].game, SKILLED);
    const same = createPilot(alone, SKILLED);
    race.start();
    alone.start();
    for (let i = 0; i < 60 * 60; i++) {
      race.step(mine(), 1 / 60);
      alone.step(same(), 1 / 60);
    }
    expect(race.racers[0].game.state.glider).toEqual(alone.state.glider);
  });

  it('„Ergebnis sofort“ bringt alle herunter und ergibt eine Rangliste', () => {
    for (const level of ['easy', 'pilot', 'pro'] as const) {
      const race = raceOn(8, level);
      race.start();
      while (!landed(race.racers[0])) race.step(idle(), 1 / 60);
      race.finish();
      expect(race.over).toBe(true);
      expect(race.airborne).toEqual([]);
      expect(race.standing.map((r) => race.place(r))[0]).toBe(1);
      const points = race.standing.map((r) => r.game.state.result!.points);
      expect(points).toEqual([...points].sort((a, b) => b - a));
    }
  });

  it('fliegt auch mit Wölbklappen und im Gebirge zu Ende', () => {
    const create = () => new Game(4, 'cumulus', LEVELS.pro.rules, REGIONS.alpen, PLANES.asg29, true);
    const race = raceAgainstPilots(create(), create);
    race.start();
    race.finish();
    expect(race.airborne).toEqual([]);
    for (const r of race.racers.slice(1)) expect(r.game.state.result, r.name).not.toBeNull();
  });

  it('verschieden stark, aber keiner gewinnt immer', () => {
    const wins: Record<string, number> = {};
    let crashes = 0;
    const flights = 30;
    for (let i = 0; i < flights; i++) {
      const race = raceOn(900 + i, 'pilot', REGIONS[REGION_IDS[i % REGION_IDS.length]]);
      race.start();
      race.finish();
      const rivals = race.racers.slice(1);
      const best = rivals.reduce((a, b) => (b.game.state.result!.points > a.game.state.result!.points ? b : a));
      wins[best.name] = (wins[best.name] ?? 0) + 1;
      crashes += rivals.filter((r) => r.game.state.result!.kind === 'crash').length;
    }
    expect(Object.keys(wins).length).toBeGreaterThan(1);
    expect(Math.max(...Object.values(wins))).toBeLessThan(flights * 0.9);
    expect(crashes).toBeLessThan(flights * 3 * 0.25);
  }, 180000);
});
