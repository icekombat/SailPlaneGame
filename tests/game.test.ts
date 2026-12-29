import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Air } from '../src/air/air';
import { streetLift, streetOnLeg } from '../src/air/streets';
import { cloudBase } from '../src/air/day';
import { REGIONS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { showerLift, showerOnLeg, weatherFor } from '../src/air/weather';
import { NO_CONTROLS } from '../src/core/state';
import { landingWindow } from '../src/flight/approach';
import { judgeLanding } from '../src/scoring/scoring';
import { ridgeLift, ridgeOnLeg } from '../src/world/ridges';
import { World } from '../src/world/world';
import { polarSink } from '../src/flight/flight';
import { flyBot } from './bot';

const bot = { centres: true, minLift: 45, lands: true };

describe('Spielkern', () => {
  it('derselbe Seed ergibt dieselbe Runde', () => {
    expect(flyBot(7, bot).result).toEqual(flyBot(7, bot).result);
    expect(flyBot(7, bot).result).not.toEqual(flyBot(8, bot).result);
  });

  it('kennt weder Browser noch Grafik, Ton oder Oberfläche', () => {
    for (const dir of ['core', 'flight', 'air', 'circling', 'world', 'scoring', 'config', 'school', 'tour', 'race', 'net', 'analysis', 'igc']) {
      for (const file of readdirSync(`src/${dir}`)) {
        const code = readFileSync(`src/${dir}/${file}`, 'utf8');
        expect(code, file).not.toMatch(/from '\.\.\/(render|audio|ui|input)\//);
        expect(code, file).not.toMatch(/\b(window|document|performance|localStorage|Math\.random)\b/);
      }
    }
  });

  it('klinkt am Ende von selbst aus und landet ohne Eingaben irgendwann', () => {
    const game = new Game(3);
    let released = 0;
    game.events.on('released', () => released++);
    game.start();
    for (let i = 0; i < 120 * 300 && game.state.phase !== 'finished'; i++) game.step(NO_CONTROLS);
    expect(released).toBe(1);
    expect(game.state.phase).toBe('finished');
  });
});

describe('Thermik', () => {
  it('endet ohne Wolken an der Höhe, in der sonst die Wolken stehen', () => {
    const air = new Air(1, new World(1), 'blue');
    const t = air.thermalsBetween(2000, 4000)[0];
    const core = air.core(t, 20, 700);
    expect(air.liftAt(core.x, 700, 20)).toBeGreaterThan(80);
    expect(air.liftAt(core.x, cloudBase(12, REGIONS.rhoen) + 50, 20)).toBeLessThan(0);
  });

  it('ist abends vorbei', () => {
    const air = new Air(1, new World(1));
    const late = 9.2 * TUNING.day.secondsPerHour;
    for (let x = 0; x < 60000; x += 200) expect(air.liftAt(x, 1200, late)).toBeLessThanOrEqual(0);
  });
});

describe('Hangaufwind', () => {
  const seed = Array.from({ length: 50 }, (_, i) => i).find((i) => ridgeOnLeg(new World(i), 0))!;
  const ridge = ridgeOnLeg(new World(seed), 0)!;
  const world = new World(seed);
  const middle = (ridge.from + ridge.to) / 2;

  it('trägt dicht am Hang und verschwindet weiter oben', () => {
    const near = ridgeLift(new World(seed), middle, 100, 1);
    expect(near).toBeGreaterThan(polarSink(TUNING.flight.bestSpeed));
    expect(ridgeLift(new World(seed), middle, 450, 1)).toBe(0);
    expect(ridgeLift(new World(seed), ridge.from - 10, 100, 1)).toBe(0);
  });

  it('lässt die Flugplätze frei', () => {
    for (let s = 0; s < 60; s++)
      for (let leg = 0; leg < 6; leg++) {
        const r = ridgeOnLeg(new World(s), leg);
        const w = new World(s);
        if (!r) continue;
        expect(r.from).toBeGreaterThan(w.airfield(leg).x + 1700);
        expect(r.to).toBeLessThan(w.airfield(leg + 1).x - 1700);
      }
  });

  it('ist gefährlich, wenn man zu tief kommt', () => {
    expect(world.surfaceAt(middle)).toBe('ridge');
  });
});

describe('Wertung', () => {
  const at = (x: number) => {
    const game = new Game(5);
    game.state.glider.x = x;
    return game.state;
  };
  it('belohnt weiter entfernte Plätze und bestraft Bruch', () => {
    const s = at(20000);
    const first = judgeLanding(s, 'airfield', 1, 100);
    const second = judgeLanding(s, 'airfield', 2, 100);
    const field = judgeLanding(s, 'field', 1, 100);
    const forest = judgeLanding(s, 'forest', 1, 100);
    expect(second.points).toBeGreaterThan(first.points);
    expect(first.points).toBeGreaterThan(field.points);
    expect(field.points).toBeGreaterThan(forest.points);
    expect(judgeLanding(s, 'airfield', 1, 400).kind).toBe('crash');
  });
});

describe('Landeanflug', () => {
  // Fliegt an, zieht beim ersten oder letzten Augenblick im Fenster die Klappen und fängt ab.
  const land = (seed: number, alt: number, last: boolean) => {
    const game = new Game(seed, 'blue');
    const s = game.state;
    const field = game.world.airfield(2);
    s.phase = 'flying';
    Object.assign(s.glider, { x: field.x - 5200, alt, speed: 460 });
    let braking = false;
    while (s.phase === 'flying') {
      const window = landingWindow(s.glider, game.world);
      const next = landingWindow({ ...s.glider, x: s.glider.x + 60 }, game.world);
      if (window === 'now' && (!last || next === 'late')) braking = true;
      game.step({ stick: braking && s.glider.alt < 100 ? 1 : 0, brakes: braking, action: false, exit: false });
      if (s.glider.x > field.x + 9000) break;
    }
    return s.result;
  };
  const share = (last: boolean) => {
    const runs = Array.from({ length: 240 }, (_, i) => land(i + 1, [500, 800, 1200][i % 3], last));
    return runs.filter((r) => r?.kind === 'airfield' && r.airfields === 1).length / runs.length;
  };
  it('gelingt immer, wenn man zieht, sobald die Anzeige es sagt', () => {
    expect(share(false)).toBe(1);
  });
  it('gelingt auch im letzten Augenblick, außer ein Bart über dem Platz hebt einen darüber hinaus', () => {
    expect(share(true)).toBeGreaterThan(0.95);
  });
});

describe('Welt', () => {
  it('Plätze sind eben und werden der Reihe nach gefunden', () => {
    const world = new World(9);
    for (let i = 1; i < 6; i++) {
      const f = world.airfield(i);
      expect(world.nextAirfield(f.x - f.halfLength - 10).index).toBe(i);
      expect(world.nextAirfield(f.x + f.halfLength + 1).index).toBe(i + 1);
      expect(world.surfaceAt(f.x)).toBe('airfield');
      expect(world.heightAt(f.x - 800)).toBeCloseTo(world.heightAt(f.x + 800));
    }
  });
});

describe('Wolkenstraße', () => {
  const seed = Array.from({ length: 50 }, (_, i) => i).find((i) => streetOnLeg(new World(i), 0))!;
  const street = streetOnLeg(new World(seed), 0)!;

  const cross = (share: number) => {
    const game = new Game(seed, 'cumulus');
    const g = game.state.glider;
    game.state.phase = 'flying';
    game.state.time = 40;
    const alt = cloudBase(12.5, REGIONS.rhoen) * share;
    Object.assign(g, { x: street.from + 500, speed: 460, alt });
    while (g.x < street.to - 500 && game.state.phase === 'flying') game.step(NO_CONTROLS);
    return g.alt - alt;
  };

  it('hält einen oben im Geradeausflug, unten aber nicht', () => {
    expect(cross(0.8)).toBeGreaterThan(0);
    expect(cross(0.4)).toBeLessThan(-100);
  });

  it('trägt abends nicht mehr', () => {
    expect(streetLift(new World(seed), (street.from + street.to) / 2, 1200, 1600, 0)).toBe(0);
  });

  it('jede Strecke beginnt mit einem Hang und einer Wolkenstraße', () => {
    for (let s = 0; s < 30; s++) {
      const kinds = [0, 1].map((leg) => (ridgeOnLeg(new World(s), leg) ? 'ridge' : streetOnLeg(new World(s), leg) ? 'street' : 'none')).sort();
      expect(kinds).toEqual(['ridge', 'street']);
    }
  });
});

describe('Hangflug', () => {
  it('hält mit Geländefolge über den ganzen Rücken die Höhe', () => {
    let kept = 0;
    let runs = 0;
    for (let seed = 0; seed < 30; seed++) {
      const ridge = ridgeOnLeg(new World(seed), 0);
      if (!ridge) continue;
      runs++;
      const game = new Game(seed, 'cumulus');
      const g = game.state.glider;
      game.state.phase = 'flying';
      Object.assign(g, { x: ridge.from + 1700, speed: 460 });
      g.alt = game.world.heightAt(g.x) + 140;
      let lowest = Infinity;
      while (g.x < ridge.to - 1700 && game.state.phase === 'flying') {
        const clear = g.alt - game.world.heightAt(g.x + 450);
        game.step({ ...NO_CONTROLS, stick: clear < 110 ? 1 : clear > 220 ? -1 : 0 });
        lowest = Math.min(lowest, g.alt - game.world.heightAt(g.x));
      }
      if (game.state.phase === 'flying' && g.alt - game.world.heightAt(g.x) > 70) kept++;
    }
    expect(runs).toBeGreaterThan(5);
    expect(kept / runs).toBeGreaterThan(0.9);
  });
});

describe('Wetter', () => {
  it('hängt vom Seed ab und bringt jede Lage', () => {
    const kinds = new Set(Array.from({ length: 60 }, (_, i) => weatherFor(i)));
    expect(kinds.size).toBe(4);
  });

  it('Schauer: davor Steigen, darin starkes Sinken', () => {
    let time = 0;
    while (showerOnLeg(4, 0, time)!.strength < 0.99) time++;
    const { x } = showerOnLeg(4, 0, time)!;
    expect(showerLift(4, x, 700, 1400, time)).toBeLessThan(-100);
    expect(showerLift(4, x - 1050, 700, 1400, time)).toBeGreaterThan(60);
    expect(showerLift(4, x + 2000, 700, 1400, time)).toBe(0);
  });
});
