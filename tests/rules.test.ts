import { describe, expect, it } from 'vitest';
import { Air } from '../src/air/air';
import { cloudBase, hourAt } from '../src/air/day';
import { coverAt } from '../src/air/veil';
import { REGIONS } from '../src/config/regions';
import { CALM, type Rules } from '../src/config/rules';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { buffet } from '../src/flight/stall';
import { World } from '../src/world/world';

const airWith = (rules: Partial<Rules>, seed = 1) => new Air(seed, new World(seed), 'cumulus', { ...CALM, ...rules });

/** Fliegt frei in ruhiger Höhe und zählt Strömungsabrisse. */
function pull(controls: Partial<Controls>, seconds: number, alt = 1500, rules: Partial<Rules> = { stall: true }) {
  const game = new Game(3, 'blue', { ...CALM, ...rules });
  const s = game.state;
  s.phase = 'flying';
  Object.assign(s.glider, { x: 20000, alt, speed: TUNING.flight.bestSpeed });
  const stalls: number[] = [];
  let warned = Infinity;
  game.events.on('stall', () => stalls.push(s.time));
  for (let t = 0; t < seconds && s.phase === 'flying'; t += TUNING.step) {
    game.step({ ...NO_CONTROLS, ...controls });
    if (buffet(s.glider) > 0.05) warned = Math.min(warned, s.time);
  }
  return { game, stalls, warned };
}

describe('Strömungsabriss', () => {
  it('kommt nur bei langem Ziehen und kündigt sich deutlich an', () => {
    const { stalls, warned } = pull({ stick: 1 }, 4);
    expect(stalls.length).toBeGreaterThan(0);
    expect(stalls[0] - warned).toBeGreaterThan(0.7);
    expect(pull({ stick: 1 }, 1.2).stalls).toEqual([]);
    expect(pull({}, 10).stalls).toEqual([]);
    expect(pull({ stick: 1 }, 10, 1500, {}).stalls).toEqual([]);
  });

  it('kostet Höhe, die man nicht zurückbekommt', () => {
    const energy = (game: Game) => game.state.glider.alt + game.state.glider.speed ** 2 / (2 * TUNING.flight.gravity);
    const calm = pull({ stick: 1 }, 4, 1500, {}).game;
    expect(energy(calm) - energy(pull({ stick: 1 }, 4).game)).toBeGreaterThan(60);
  });

  it('stört beim Abfangen vor der Landung nicht', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = new Game(seed, 'blue', { ...CALM, stall: true });
      const s = game.state;
      const field = game.world.airfield(2);
      s.phase = 'flying';
      Object.assign(s.glider, { x: field.x - 700, alt: 130, speed: 440 });
      let stalls = 0;
      game.events.on('stall', () => stalls++);
      while (s.phase === 'flying') game.step({ ...NO_CONTROLS, brakes: true, stick: s.glider.alt < 100 ? 1 : 0 });
      expect(stalls).toBe(0);
      expect(s.result!.kind).toBe('airfield');
    }
  });
});

describe('Seitenwind', () => {
  it('lässt den Bart unten vor der Wolke stehen und oben unter ihr', () => {
    const air = airWith({ drift: true });
    const base = cloudBase(hourAt(20), REGIONS.rhoen);
    expect(air.lean(0, base, 20)).toBeCloseTo(0);
    expect(air.lean(0, 200, 20)).toBeLessThan(-200);
    expect(airWith({}).lean(0, 200, 20)).toBe(0);
  });

  it('trägt dort, wo der Kern gerade steht, und findet ihn beim Zentrieren', () => {
    const air = airWith({ drift: true });
    const t = air.thermalsBetween(2000, 4000)[0];
    for (const alt of [300, 600, 900]) {
      const core = air.core(t, 20, alt);
      expect(air.liftAt(core.x, alt, 20, core.z)).toBeGreaterThan(60);
      expect(air.nearest(core.x, alt, 20)).toBe(t);
    }
  });
});

describe('Träges Vario', () => {
  it('hinkt nach, zeigt aber am Ende richtig an', () => {
    const game = new Game(3, 'blue', { ...CALM, lag: true });
    const s = game.state;
    s.phase = 'flying';
    Object.assign(s.glider, { x: 20000, alt: 1500, speed: 460, reading: 100 });
    game.step(NO_CONTROLS);
    expect(s.glider.reading).toBeGreaterThan(80);
    let largest = 0;
    for (let i = 0; i < 240; i++) {
      game.step(NO_CONTROLS);
      if (i > 180) largest = Math.max(largest, Math.abs(s.glider.reading - s.glider.vario));
    }
    expect(largest).toBeLessThan(25);
  });

  it('ohne Trägheit gilt immer das wahre Steigen', () => {
    const { game } = pull({}, 3, 1500, {});
    expect(game.state.glider.reading).toBe(game.state.glider.vario);
  });
});

describe('Hohe Wolken', () => {
  it('verschonen den Start, kommen in den meisten Flügen und gehen wieder', () => {
    let visited = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let covered = 0;
      for (let t = 0; t < 230; t++) {
        const c = coverAt(seed, t);
        if (t < TUNING.veil.every) expect(c).toBe(0);
        if (c > 0.5) covered++;
      }
      if (covered) visited++;
      expect(covered).toBeLessThan(90);
    }
    expect(visited).toBeGreaterThan(45);
  });

  it('schwächen die Thermik und werden angekündigt', () => {
    const seed = Array.from({ length: 50 }, (_, i) => i).find((i) => coverAt(i, 100) === 1)!;
    expect(airWith({ veil: true }, seed).sunlight(100)).toBeCloseTo(TUNING.veil.left);
    expect(airWith({}, seed).sunlight(100)).toBe(1);

    const game = new Game(seed, 'cumulus', { ...CALM, veil: true });
    const news: boolean[] = [];
    game.events.on('veil', ({ covered }) => news.push(covered));
    game.state.phase = 'flying';
    while (game.state.time < 140) {
      Object.assign(game.state.glider, { alt: 1000, speed: 460, pitch: 0 });
      game.step(NO_CONTROLS);
    }
    expect(news.slice(0, 2)).toEqual([true, false]);
  });
});
