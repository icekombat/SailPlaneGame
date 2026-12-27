import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLUB, PLANE_IDS, PLANES, waterFor, type Plane, type PlaneId } from '../src/config/planes';
import { LEVELS } from '../src/config/levels';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls, type Glider } from '../src/core/state';
import { DUMP_SECONDS, equip } from '../src/flight/ballast';
import { arrivalHeight, polarSink, stepFlight } from '../src/flight/flight';
import { CLIMB, GLIDE, polarOf, SPEED } from '../src/flight/polar';
import { bestFlight, loadAircraft, saveAircraft } from '../src/meta/hangar';
import { loadBest, planeKey, saveBest } from '../src/meta/storage';
import { flyBot, SKILLED } from './bot';

const all = PLANE_IDS.map((id) => PLANES[id]);
const wet = all.filter((p) => p.tank > 0);
/** Sinken in m/s bei dieser Fahrt in km/h, so wie es Fahrtmesser und Vario zeigen */
const sinkAt = (plane: Plane, kmh: number, water = 0) => polarSink(kmh * SPEED, 0, polarOf(plane, water)) / CLIMB;
const speeds = Array.from({ length: 2000 }, (_, i) => 40 + i * 0.1);
const best = (plane: Plane, water = 0) => {
  const by = (score: (v: number) => number) => speeds.reduce((a, b) => (score(b) > score(a) ? b : a));
  const glideSpeed = by((v) => v / 3.6 / sinkAt(plane, v, water));
  const sinkSpeed = by((v) => -sinkAt(plane, v, water));
  return { glideSpeed, glide: glideSpeed / 3.6 / sinkAt(plane, glideSpeed, water), sinkSpeed, sink: sinkAt(plane, sinkSpeed, water) };
};
const airborne = (plane: Plane, full = false, over: Partial<Glider> = {}): Glider => {
  const g: Glider = { x: 0, alt: 1000, speed: 0, pitch: 0, heading: 0, bank: 0, brakes: 0, lift: 0, vario: 0, reading: 0, slow: 0, stall: 0 };
  equip(g, plane, full);
  return Object.assign(g, { speed: g.plane!.bestSpeed, pitch: -1 / g.plane!.bestGlide }, over);
};
const fly = (g: Glider, c: Partial<Controls>, seconds: number, lift = 0) => {
  for (let t = 0; t < seconds; t += TUNING.step) stepFlight(g, { ...NO_CONTROLS, ...c }, lift, TUNING.step);
  return g;
};

describe('Echte Segelflugzeuge', () => {
  it('haben Kennzahlen, die zueinander passen', () => {
    expect(all.length).toBeGreaterThanOrEqual(12);
    for (const p of all) {
      const { mass, glide, glideSpeed, sink, sinkSpeed } = p.polar;
      expect(p.id in PLANES && PLANES[p.id] === p, p.name).toBe(true);
      expect(mass, p.name).toBeGreaterThanOrEqual(p.empty + 50);
      expect(mass + waterFor(p), p.name).toBeLessThanOrEqual(p.maxMass);
      expect(sinkSpeed, p.name).toBeLessThan(glideSpeed);
      // Sonst gäbe es beim geringsten Sinken eine noch bessere Gleitzahl als die beste.
      expect(sinkSpeed / 3.6 / sink, p.name).toBeLessThan(glide);
      expect(sink, p.name).toBeLessThan(glideSpeed / 3.6 / glide);
    }
  });

  it('zeigen an Fahrtmesser und Vario die echte Polare', () => {
    for (const p of all) {
      const b = best(p);
      expect(b.glide, p.name).toBeCloseTo(p.polar.glide, 1);
      expect(Math.abs(b.glideSpeed - p.polar.glideSpeed), p.name).toBeLessThan(1);
      expect(b.sink, p.name).toBeCloseTo(p.polar.sink, 3);
      expect(Math.abs(b.sinkSpeed - p.polar.sinkSpeed), p.name).toBeLessThan(1);
    }
  });

  it('haben Polaren ohne Knick und Beule', () => {
    for (const p of all) for (const water of [0, waterFor(p)]) {
      const lowest = best(p, water).sinkSpeed;
      for (let v = Math.ceil(lowest * 0.7); v < p.polar.glideSpeed * 2; v++) {
        const step = sinkAt(p, v + 1, water) - sinkAt(p, v, water);
        if (v + 1 < lowest) expect(step, `${p.name} ${v}`).toBeLessThan(0);
        if (v > lowest) expect(step, `${p.name} ${v}`).toBeGreaterThan(0);
        expect(Math.abs(step), `${p.name} ${v}`).toBeLessThan(0.1);
      }
    }
  });

  it('sinken auch im Schnellflug so wie auf den Kurven der Hersteller', () => {
    // Abgelesen aus den veröffentlichten Polaren: Muster, Wasser, km/h, m/s
    const points: Array<[PlaneId, number, number, number]> = [
      ['ka6', 0, 125, 1.68], ['ka6', 0, 150, 2.68], ['k8', 0, 100, 1.28], ['k8', 0, 125, 2.25],
      ['ask13', 0, 125, 1.66], ['ask13', 0, 150, 2.69], ['ask21', 0, 150, 2.07], ['asw20', 0, 125, 0.93], ['asw20', 0, 150, 1.38],
      ['ls4', 0, 150, 1.44], ['ls8', 0, 140, 1.08], ['ls8', 0, 160, 1.52],
      ['asw27', 0, 150, 1.11], ['asw27', 0, 200, 2.38], ['asw27', 176, 150, 0.9], ['asw27', 176, 200, 1.61],
      ['asg29', 0, 150, 1.24], ['asg29', 0, 175, 1.86], ['ash25', 0, 125, 0.84], ['ash25', 0, 175, 1.79],
      ['asw22', 0, 125, 0.76], ['asw22', 0, 150, 1.22], ['asw22', 212, 150, 0.94], ['asw22', 212, 200, 1.95],
    ];
    for (const [id, water, kmh, sink] of points) {
      const off = sinkAt(PLANES[id], kmh, water) / sink;
      expect(Math.abs(off - 1), `${id} ${kmh} km/h: ${off}`).toBeLessThan(0.13);
    }
  });

  it('gleiten im Spiel so weit, wie die Umrechnung verspricht', () => {
    for (const p of all) {
      const g = fly(airborne(p), {}, 10);
      expect(g.x / (1000 - g.alt) / GLIDE / p.polar.glide, p.name).toBeCloseTo(1, 1);
      const push = fly(airborne(p), { stick: -1 }, 12);
      expect(push.speed / SPEED, p.name).toBeLessThanOrEqual(p.vne);
    }
  });

  it('der Endanflugrechner verspricht mit keinem Muster zu viel', () => {
    for (const p of all) for (const full of [false, true]) {
      const g = airborne(p, full);
      const predicted = arrivalHeight(g, 9000, 0);
      while (g.x < 9000) fly(g, {}, 0.05, -TUNING.air.ambientSink);
      expect(g.alt, p.name).toBeGreaterThan(predicted - 60);
      expect(g.alt, p.name).toBeLessThan(predicted + 160);
    }
  });
});

describe('Vereinsflugzeug', () => {
  it('ist der Standard und fliegt genau wie bisher', () => {
    const g = new Game(1).state.glider;
    expect(g.plane ?? g.water).toBeUndefined();
    // Festgehalten, bevor es andere Flugzeuge gab. Geister und Bestwerte hängen daran.
    const F = TUNING.flight;
    for (let v = 220; v < 1000; v += 7) {
      const r = v / F.bestSpeed;
      expect(polarSink(v)).toBe(v * ((r * r + 1 / (r * r)) / (2 * F.bestGlide)));
    }
    expect(arrivalHeight({ ...g, alt: 700, speed: 600 }, 9000, 20)).toBe(700 + ((600 ** 2 - 460 ** 2) / 2000) * 0.8 - 9000 / (18 * 0.8) - 20);
  });

  it('kommt mit denselben Eingaben auf die Stelle genau so weit wie früher', () => {
    // Ohne Wolken, denn der Bart reicht inzwischen in sie hinein und nur dieser Flug ist mit früher vergleichbar.
    // Und in der Luft von früher: Verglichen wird das Flugzeug, nicht der Tag.
    const { result, time } = flyBot(1003, { ...SKILLED, plain: true }, 'blue');
    expect([result!.kind, result!.points, result!.km, time]).toEqual(['airfield', 1373, 66.1362286610475, 218.05000000006567]);
  });
});

describe('Wasserballast', () => {
  it('gibt es nur, wo es ihn in echt gibt', () => {
    expect(all.filter((p) => !p.tank).map((p) => p.id).sort()).toEqual(['ask13', 'ask21', 'eta', 'grunau', 'k8', 'ka6']);
    const g = new Game(1, 'cumulus', undefined, undefined, PLANES.k8, true).state.glider;
    expect(g.water).toBe(0);
  });

  it('verschiebt die Polare mit der Wurzel der Flächenbelastung', () => {
    for (const p of wet) {
      const k = Math.sqrt((p.polar.mass + waterFor(p)) / p.polar.mass);
      const b = best(p, waterFor(p));
      expect(b.glide, p.name).toBeCloseTo(p.polar.glide, 1);
      expect(b.glideSpeed / p.polar.glideSpeed, p.name).toBeCloseTo(k, 1);
      expect(b.sink / p.polar.sink, p.name).toBeCloseTo(k, 2);
      expect(sinkAt(p, 180, waterFor(p)), p.name).toBeLessThan(sinkAt(p, 180) * 0.97);
    }
  });

  it('kostet Steigen im Bart', () => {
    for (const p of wet) {
      const [dry, full] = [polarOf(p), polarOf(p, waterFor(p))];
      expect(full.circleSink, p.name).toBeGreaterThan(dry.circleSink * 1.15);
      expect(full.circleSpeed, p.name).toBeGreaterThan(dry.circleSpeed);
    }
  });

  it('läuft im Flug ab und lässt sich anhalten', () => {
    const game = new Game(5, 'cumulus', undefined, undefined, PLANES.asw27, true);
    const g = game.state.glider;
    expect(g.water).toBe(waterFor(PLANES.asw27));
    game.startInAir(2000, 1500, 30);
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += TUNING.step) game.step(NO_CONTROLS);
    };
    run(1);
    expect(g.water).toBe(waterFor(PLANES.asw27));
    game.step({ ...NO_CONTROLS, dump: true });
    run(DUMP_SECONDS / 2);
    game.step({ ...NO_CONTROLS, dump: true });
    const half = g.water!;
    expect(half / waterFor(PLANES.asw27)).toBeCloseTo(0.5, 1);
    run(1);
    expect(g.water).toBe(half);
    game.step({ ...NO_CONTROLS, dump: true });
    run(DUMP_SECONDS);
    expect([g.water, g.dumping]).toEqual([0, false]);
    expect(g.plane).toEqual(polarOf(PLANES.asw27));
    // Ein leerer Tank bleibt leer.
    game.step({ ...NO_CONTROLS, dump: true });
    expect(g.dumping).toBe(false);
  });
});

describe('Bestwerte und Auswahl', () => {
  const data = new Map<string, string>();
  beforeEach(() => {
    data.clear();
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('führt jedes Muster getrennt, das Vereinsflugzeug unter den alten Schlüsseln', () => {
    saveBest(500, 'easy', 'rhoen');
    saveBest(700, 'pilot', 'alpen');
    expect([...data.keys()]).toEqual(['sailplane.best2', 'sailplane.best2:pilot:alpen']);
    expect(saveBest(900, 'easy', 'rhoen', 'eta')).toBe(true);
    expect([loadBest('easy', 'rhoen'), loadBest('easy', 'rhoen', 'eta'), loadBest('easy', 'rhoen', 'ls4')]).toEqual([500, 900, 0]);
    expect(bestFlight('easy')).toEqual({ points: 900, plane: 'eta' });
    expect(bestFlight('pilot')).toEqual({ points: 700, plane: CLUB });
    expect([planeKey(CLUB), planeKey('ka6')]).toEqual(['', ':ka6']);
  });

  it('merkt sich das Flugzeug und verträgt kaputte Daten', () => {
    expect(loadAircraft()).toEqual({ plane: CLUB, wet: false });
    saveAircraft({ plane: 'asg29', wet: true });
    expect(loadAircraft()).toEqual({ plane: 'asg29', wet: true });
    for (const junk of ['{', '7', '[]', '{"plane":"toString","wet":1}', '{"plane":null}']) {
      data.set('sailplane.plane', junk);
      expect(loadAircraft(), junk).toEqual({ plane: CLUB, wet: false });
    }
  });
});

describe('Testpiloten', () => {
  const seeds = Array.from({ length: 8 }, (_, i) => 2000 + i);
  const mean = (plane?: Plane, full = false) => {
    const runs = seeds.map((seed) => flyBot(seed, SKILLED, 'cumulus', 1 / 60, LEVELS.easy.rules, undefined, plane, full).result!);
    const row = { km: runs.reduce((sum, r) => sum + r.km, 0) / runs.length, crashes: runs.filter((r) => r.kind === 'crash').length };
    console.log(plane?.name ?? 'Vereinsflugzeug', full ? 'voll' : '', Math.round(row.km * 10) / 10, 'km,', row.crashes, 'Brüche');
    return row;
  };

  it('kommen mit jedem Muster sinnvoll weit, und bessere Gleiter kommen weiter', () => {
    mean();
    const km = all.map((p) => mean(p));
    for (const [i, row] of km.entries()) {
      expect(row.km, all[i].name).toBeGreaterThan(15);
      expect(row.crashes, all[i].name).toBeLessThanOrEqual(3);
    }
    const third = Math.floor(all.length / 3);
    const sorted = [...all.keys()].sort((a, b) => all[a].polar.glide - all[b].polar.glide).map((i) => km[i].km);
    const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
    expect(average(sorted.slice(third, -third))).toBeGreaterThan(average(sorted.slice(0, third)) * 1.05);
    expect(average(sorted.slice(-third))).toBeGreaterThan(average(sorted.slice(third, -third)) * 1.05);
  }, 90000);

  it('müssen am Abend auch mit den besten Gleitern landen', () => {
    for (const weather of ['showers', 'windy'] as const) for (const id of ['asw22', 'eta'] as const) for (const seed of [3003, 3004, 3005]) {
      const { result, time } = flyBot(seed, SKILLED, weather, 1 / 60, LEVELS.easy.rules, undefined, PLANES[id], true);
      expect(result, `${id} ${weather} ${seed}`).not.toBeNull();
      expect(time, `${id} ${weather} ${seed}`).toBeLessThan(420);
    }
  }, 60000);

  it('kommen auch mit vollen Tanks zurecht', () => {
    for (const id of ['ls4', 'asw27', 'asg29'] as const) {
      const row = mean(PLANES[id], true);
      expect(row.km, id).toBeGreaterThan(15);
      expect(row.crashes, id).toBeLessThanOrEqual(4);
    }
  });
});
