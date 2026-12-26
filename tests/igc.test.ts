import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WeatherKind } from '../src/air/weather';
import { LEVELS } from '../src/config/levels';
import { REGION_IDS, REGIONS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { analyseFlight, flightSamples } from '../src/igc/analyse';
import { condense, GLIDE, planSize, WAY_SCALE } from '../src/igc/condense';
import { distance } from '../src/igc/geo';
import { IgcError, parseIgc, type IgcProblem } from '../src/igc/parse';
import { nearestRegion } from '../src/igc/region';
import { replay } from '../src/igc/replay';
import { PER_SECOND, sampleGhost, saveGhost, loadGhost } from '../src/meta/ghost';
import { loadReal, realFlight, realGhost, removeReal, saveReal } from '../src/meta/real-flights';
import { distanceKm } from '../src/scoring/scoring';
import { World } from '../src/world/world';
import { fakeIgc, LEGS, type FakeFlight } from './igc-flight';

const read = (options?: FakeFlight) => parseIgc(fakeIgc(options));
const fly = (options?: FakeFlight) => analyseFlight(read(options));
const problem = (text: string): IgcProblem | 'short' | null => {
  try {
    analyseFlight(parseIgc(text));
    return null;
  } catch (e) {
    if (e instanceof IgcError) return e.problem;
    throw e;
  }
};
const HEAD = 'AXXX\r\nHFDTE310526\r\n';

describe('IGC-Format', () => {
  it('liest Ort, Zeit, Höhe und Kopfdaten', () => {
    const file = parseIgc(`${HEAD}HFGTYGLIDERTYPE: ASK 21 \r\nHFGIDGLIDERID:D-1234\r\nB1101355206343N00006198WA0058700558\r\nB1101365206343S17906198EA-001200558038\r\n`);
    expect(file).toMatchObject({ date: '2026-05-31', type: 'ASK 21', registration: 'D-1234' });
    expect(file.fixes[0].t).toBe(11 * 3600 + 95);
    expect(file.fixes[0].lat).toBeCloseTo(52 + 6.343 / 60, 9);
    expect(file.fixes[0].lon).toBeCloseTo(-6.198 / 60, 9);
    expect(file.fixes[1].lat).toBeLessThan(-52);
    expect(file.fixes[1].lon).toBeGreaterThan(179);
  });

  it('versteht die Schreibweisen des Datums und lehnt unmögliche ab', () => {
    for (const [line, date] of [
      ['HFDTE010709', '2009-07-01'], ['HFDTEDATE:310526,01', '2026-05-31'], ['HODTEDATE: 310599', '1999-05-31'], ['HFDTE310226', null], ['HFDTE', null],
    ] as const) expect(read({ header: ['AXXX', line] }).date, line).toBe(date);
  });

  it('gibt den Pilotennamen nirgends weiter', () => {
    const file = read();
    expect(JSON.stringify(file)).not.toContain('Mustermann');
    expect(file.type).toBe('LS 4');
  });

  it('kommt mit jedem Zeilenende, Leerzeilen und BOM zurecht', () => {
    const wanted = read().fixes;
    for (const eol of ['\n', '\r', '\r\n\r\n', '\r\r\n']) expect(read({ eol }).fixes).toEqual(wanted);
    expect(parseIgc(`\ufeff${fakeIgc()}`).fixes).toEqual(wanted);
    expect(read({ extra: '0030412035' }).fixes).toEqual(wanted);
  });

  it('zählt über Mitternacht (UTC) weiter', () => {
    const file = read({ start: 23 * 3600 });
    const late = file.fixes;
    expect(late[0].t).toBe(23 * 3600);
    expect(late[late.length - 1].t).toBeGreaterThan(86400);
    expect(late.every((f, i) => !i || f.t > late[i - 1].t)).toBe(true);
    expect(late.map((f) => f.t - late[0].t)).toEqual(read().fixes.map((f, _, all) => f.t - all[0].t));
    expect(analyseFlight(file).date).toBe('2026-05-31');
    expect(fly({ start: 86400 - 100 }).date).toBe('2026-06-01');
  });

  it('übergeht kaputte Zeilen, Punkte ohne Empfang und Irrläufer', () => {
    const clean = read();
    const file = read({
      edit: (line, i) => {
        if (i % 50 === 7) return line.slice(0, 20);
        if (i % 50 === 17) return line.replace(/A(?=[-\d]\d{4}[-\d]\d{4}$)/, 'V');
        if (i % 50 === 27) return `B${line.slice(1, 7)}1200000N01000000E${line.slice(24)}`;
        if (i % 50 === 37) return `B0300${line.slice(5)}`;
        if (i % 50 === 47) return [line, line, 'B99???', ''];
        return line;
      },
    });
    const times = new Set(clean.fixes.map((f) => f.t));
    expect(file.fixes.length).toBeGreaterThan(clean.fixes.length * 0.9);
    expect(file.dropped).toBeGreaterThan(clean.fixes.length * 0.08);
    file.fixes.forEach((f, i) => {
      expect(times.has(f.t)).toBe(true);
      if (i) expect(distance(file.fixes[i - 1], f)).toBeLessThan(60 * (f.t - file.fixes[i - 1].t));
    });
  });

  it('verkraftet einen falschen ersten Punkt', () => {
    const wanted = read().fixes.slice(1);
    for (const bad of ['B2330001200000N01000000EA0010000100', 'B0959581200000N01000000EA0010000100']) {
      expect(read({ edit: (line, i) => (i ? line : bad) }).fixes).toEqual(wanted.map((f) => expect.objectContaining({ t: f.t, lat: f.lat })));
    }
  });

  it('glättet Höhensprünge und nimmt ohne Drucksensor die GPS-Höhe', () => {
    const height = (line: string, change: (pressure: number) => number) => line.slice(0, 25) + String(Math.max(0, change(+line.slice(25, 30)))).padStart(5, '0') + line.slice(30);
    const wanted = read();
    const same = (file: typeof wanted, within: number) => file.fixes.forEach((f, i) => expect(Math.abs(f.alt - wanted.fixes[i].alt)).toBeLessThan(within));
    same(read({ edit: (line, i) => (i % 90 === 40 ? height(line, () => 9000) : line) }), 20);
    same(read({ edit: (line, i) => (i > 800 ? height(line, (p) => p + 700) : line) }), 30);
    same(read({ edit: (line, i) => (i > 500 && i < 530 ? height(line, () => 0) : line) }), 130);
    const gps = read({ edit: (line) => height(line, () => 0) });
    expect(gps.source).toBe('gps');
    same(gps, 10);
    // Aus der Druckhöhe wird mit dem GPS am Boden die Höhe über dem Meer.
    expect(wanted.source).toBe('pressure');
    expect(wanted.fixes[0].alt).toBe(505);
  });

  it('erklärt, was nicht stimmt', () => {
    expect(problem('')).toBe('empty');
    expect(problem(' \r\n ')).toBe('empty');
    expect(problem('<!doctype html><p>Bitte anmelden</p>')).toBe('format');
    expect(problem('B wie Berta\nBxx')).toBe('format');
    expect(problem(HEAD)).toBe('nofix');
    expect(problem(fakeIgc({ edit: (line) => line.replace(/A(?=[-\d]\d{4}[-\d]\d{4}$)/, 'V') }))).toBe('nofix');
    expect(problem(fakeIgc({ edit: (line) => `${line.slice(0, 25)}0000000000` }))).toBe('noalt');
    expect(problem(fakeIgc({ legs: [], home: 5 }))).toBe('short');
    expect(problem(fakeIgc({ edit: (line, i) => (i < 55 ? line : []) }))).toBe('short');
    for (let i = 0; i < 40; i++) {
      const text = fakeIgc();
      expect(() => problem(text.slice(i * 997, i * 1500) + String.fromCharCode(i * 31))).not.toThrow();
    }
  });

  it('liest eine sehr große Datei zügig', () => {
    // Zehn Stunden im Sekundentakt mit vielen Zusatzangaben, dazu eine Datei voller Unsinn
    const text = fakeIgc({ every: 1, legs: Array.from({ length: 28 }, (_, i) => LEGS[i % LEGS.length]), extra: '0'.repeat(80) });
    expect(text.length).toBeGreaterThan(3.5e6);
    const junk = HEAD + Array.from({ length: 40000 }, (_, i) => `B${String((i * 7919) % 24).padStart(2, '0')}0000${String((i * 31) % 90).padStart(2, '0')}00000N01000000EA0010000100`).join('\n');
    const start = performance.now();
    condense(analyseFlight(parseIgc(text)));
    problem(junk);
    // Auf einem freien Rechner sind es wenige Zehntelsekunden.
    expect(performance.now() - start).toBeLessThan(4000);
  });
});

describe('Auswertung', () => {
  it('rechnet auf der Erdkugel', () => {
    // Ein Grad auf dem Großkreis sind 111,195 km.
    expect(distance({ lat: 50, lon: 10 }, { lat: 51, lon: 10 })).toBeCloseTo(111195, -1);
    expect(distance({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 })).toBeCloseTo(111195, -1);
    expect(distance({ lat: 60, lon: 10 }, { lat: 60, lon: 11 }) / 111195).toBeCloseTo(0.5, 3);
  });

  it('erkennt Kreise bei jedem Aufzeichnungstakt und beiden Drehrichtungen', () => {
    for (const every of [1, 2, 4, 8, 12, 20]) {
      const flight = fly({ every });
      const climbs = flight.phases.filter((p) => p.kind === 'climb');
      expect(climbs.length, `Takt ${every}`).toBe(LEGS.length);
      climbs.forEach((p, i) => expect(Math.abs(p.gain - (LEGS[i].high - LEGS[i].low))).toBeLessThan(130));
      expect(flight.meanClimb!).toBeGreaterThan(1.6);
      expect(flight.meanClimb!).toBeLessThan(2.05);
      expect(Math.abs(flight.distance / 1000 - 187 - 15)).toBeLessThan(6);
    }
  });

  it('hält Geradeausflug und Schlangenlinien nicht für Kreise', () => {
    const flight = fly({ legs: Array.from({ length: 6 }, () => ({ km: 30, low: 500, high: 1000, straight: true })) });
    expect(flight.phases.map((p) => p.kind)).toEqual(['glide']);
    expect(flight.meanClimb).toBeNull();
    expect(flight.circlingShare).toBe(0);
  });

  it('schätzt Start, Ausklinken und Landung', () => {
    const flight = fly();
    const { track, release } = flight;
    expect(Math.abs(track[release].alt - flight.startAlt - 600)).toBeLessThan(60);
    expect(Math.abs(flight.maxAlt - 2205)).toBeLessThan(15);
    expect(Math.abs(track[track.length - 1].alt - flight.startAlt)).toBeLessThan(30);
    // 4 Minuten Warten am Start und 400 Sekunden am Ende gehören nicht zum Flug.
    expect(track[0].t).toBeGreaterThanOrEqual(10 * 3600 + 225);
    // Die Phasen sind lückenlos.
    flight.phases.forEach((p, i) => expect(p.from).toBe(i ? flight.phases[i - 1].to : release));
    expect(flight.phases[flight.phases.length - 1].to).toBe(track.length - 1);
  });

  it('kommt mit Aufzeichnungen zurecht, die erst in der Luft beginnen oder dort enden', () => {
    const flight = fly({ edit: (line, i) => (i > 400 && i < 2200 ? line : []) });
    expect(flight.release).toBe(0);
    expect(planSize(condense(flight)).seconds).toBeGreaterThan(100);
  });

  it('übersteht eine Lücke mitten im Flug', () => {
    const flight = fly({ edit: (line, i) => (i > 900 && i < 1200 ? [] : line) });
    expect(Math.abs(flight.seconds - fly().seconds)).toBeLessThan(10);
    expect(flight.distance / 1000).toBeGreaterThan(150);
  });

  it('gibt den Flug als einfache Liste ohne Koordinaten aus', () => {
    const flight = fly();
    const list = flightSamples(flight, 30);
    expect(Object.keys(list[0]).sort()).toEqual(['alt', 'circling', 'distance', 'time']);
    expect(list[0]).toMatchObject({ time: 0, distance: 0 });
    list.slice(1).forEach((s, i) => {
      expect(s.time).toBeGreaterThan(list[i].time);
      expect(s.distance).toBeGreaterThanOrEqual(list[i].distance);
    });
    expect(list[list.length - 1].time).toBe(flight.seconds);
    expect(list.some((s) => s.circling)).toBe(true);
  });

  it('schlägt die nächste Region vor, auch wenn sie weit weg ist', () => {
    for (const id of REGION_IDS) expect(nearestRegion(REGIONS[id])).toEqual({ id, km: 0 });
    expect(nearestRegion(fly({ lat: 47.8, lon: 11.5, legs: [{ km: 20, low: 400, high: 1500 }] }).centre).id).toBe('alpen');
    expect(nearestRegion({ lat: -33, lon: 20 }).km).toBeGreaterThan(5000);
  });
});

const FLIGHTS: Record<string, FakeFlight> = {
  mittel: {},
  schnell: { cruise: 48, climb: 4 },
  langsam: { cruise: 20, climb: 1 },
  kurz: { legs: [{ km: 6, low: 350, high: 900 }, { km: 5, low: 300, high: 800 }], home: 8 },
  hang: { legs: Array.from({ length: 8 }, () => ({ km: 40, low: 500, high: 1000, straight: true })) },
  hoch: { legs: [{ km: 20, low: 900, high: 4500 }, { km: 90, low: 600, high: 5200 }], climb: 4 },
  lang: { legs: Array.from({ length: 30 }, (_, i) => LEGS[i % LEGS.length]) },
  gleitflug: { legs: [], home: 40 },
};

describe('Umrechnung', () => {
  it('leitet den Maßstab aus dem Spiel ab', () => {
    // 100 km/h echt sind 100 km/h auf der Anzeige: acht Kilometer werden zu einem.
    expect(WAY_SCALE).toBeCloseTo(8, 1);
  });

  it('erhält Geschwindigkeit, Kreisanteil, höchste und tiefste Stelle', () => {
    const flight = fly();
    const plan = condense(flight);
    const { seconds, metres } = planSize(plan);
    const free = flight.track[flight.track.length - 1].t - flight.track[flight.release].t;
    expect((metres / seconds) * TUNING.display.speedToKmh / ((flight.distance / free) * 3.6)).toBeCloseTo(1, 1);
    expect(plan.legs.reduce((sum, l) => sum + l.circle, 0) / seconds).toBeCloseTo(flight.circlingShare, 1);
    expect(Math.max(...plan.legs.map((l) => l.high))).toBeCloseTo(plan.top, 0);
    expect(Math.abs(Math.min(...plan.legs.map((l) => l.low)) - 260)).toBeLessThan(20);
  });

  it('fasst viele Bärte zusammen und bremst nur sehr schnelle Flüge', () => {
    const long = condense(fly(FLIGHTS.lang));
    expect(long.legs.length).toBeGreaterThan(5);
    expect(long.legs.length).toBeLessThan(15);
    const speed = (o: FakeFlight) => { const s = planSize(condense(fly(o))); return s.metres / s.seconds; };
    expect(speed(FLIGHTS.schnell)).toBeGreaterThan(speed({}));
    expect(speed(FLIGHTS.schnell)).toBeLessThan(441);
    expect(speed({})).toBeGreaterThan(speed(FLIGHTS.langsam));
  });

  for (const [name, options] of Object.entries(FLIGHTS)) {
    it(`fliegt überall ruhig und über dem Boden: ${name}`, () => {
      const plan = condense(fly(options));
      const size = planSize(plan);
      const misses: number[] = [];
      for (const id of REGION_IDS) {
        for (let seed = 1; seed <= 8; seed++) {
          const weather = (['cumulus', 'blue', 'windy', 'showers'] as WeatherKind[])[seed % 4];
          const world = new World(seed, REGIONS[id]);
          const rules = LEVELS[seed % 2 ? 'easy' : 'pro'].rules;
          const { poses, seconds, x } = replay(plan, PER_SECOND, seed, weather, REGIONS[id], rules);
          const where = `${id} ${seed}`;
          expect(poses.length / PER_SECOND).toBe(seconds);
          // Er landet am selben Spieltag, auf einer Wiese oder einem Platz und ungefähr so weit wie geplant.
          expect(seconds, where).toBeLessThanOrEqual((20 - TUNING.day.startHour) * TUNING.day.secondsPerHour);
          expect(['field', 'airfield'], where).toContain(world.surfaceAt(x));
          const goal = size.metres * (REGIONS[id].ridge.peaks?.wave ? 0.8 : 1);
          misses.push(Math.abs(x - goal) / goal);
          const down = poses.length - 5 * PER_SECOND;
          poses.forEach((p, i) => {
            const agl = p.alt - world.heightAt(p.x);
            if (agl < (i > 40 && i < down - 8 ? 25 : -1e-6)) throw new Error(`${where}: ${agl.toFixed(1)} m über Grund bei ${i / PER_SECOND} s`);
            if (!i) return;
            const q = poses[i - 1];
            const [across, up] = [(p.x - q.x) * PER_SECOND, (p.alt - q.alt) * PER_SECOND];
            if (Math.abs(up) > 290 || across > GLIDE.max + 25 || across < -340) throw new Error(`${where}: Sprung um ${across.toFixed()}/${up.toFixed()} bei ${i / PER_SECOND} s`);
            if (i < 2) return;
            const o = poses[i - 2];
            const jerk = Math.abs(p.alt - 2 * q.alt + o.alt);
            if (jerk > 25) throw new Error(`${where}: Knick von ${jerk.toFixed(1)} m bei ${i / PER_SECOND} s`);
          });
        }
      }
      expect(Math.max(...misses)).toBeLessThan(0.3);
      expect(misses.reduce((a, b) => a + b) / misses.length).toBeLessThan(0.08);
    });
  }

  it('zeigt Kreise als Kreise', () => {
    const plan = condense(fly());
    const { poses } = replay(plan, PER_SECOND, 3, 'cumulus', REGIONS.rhoen);
    let turned = 0;
    let started = 0;
    poses.forEach((p, i) => {
      if (!i) return;
      const d = p.heading - poses[i - 1].heading;
      if (Math.abs(d) < Math.PI) turned += Math.abs(d);
      if (p.heading && !poses[i - 1].heading && poses[i - 1].bank < 0.3) started++;
    });
    expect(started).toBe(plan.legs.length);
    expect(turned / (2 * Math.PI)).toBeGreaterThan(2 * plan.legs.length);
    expect(Math.max(...poses.map((p) => p.bank))).toBeGreaterThan(0.6);
  });
});

describe('Geist und Speicher', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      get length() { return store.size; },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const make = (options?: FakeFlight) => {
    const flight = fly(options);
    return realFlight(flight, condense(flight));
  };

  it('wird zu einem Geist im gewohnten Format', () => {
    const flight = make();
    const track = realGhost(flight, 5, 'cumulus', REGIONS.rhoen, LEVELS.easy.rules);
    const { poses, x } = replay(flight.plan, PER_SECOND, 5, 'cumulus', REGIONS.rhoen);
    expect(track.name).toBe('Echter Flug');
    expect(track.points).toBeCloseTo(distanceKm(x) * 10);
    for (const i of [0, 20, 300, 700, poses.length - 2]) {
      const pose = sampleGhost(track, i / PER_SECOND)!;
      expect(Math.abs(pose.x - poses[i].x)).toBeLessThan(0.1);
      expect(Math.abs(pose.alt - poses[i].alt)).toBeLessThan(0.1);
    }
    expect(sampleGhost(track, poses.length / PER_SECOND + 1)).toBeNull();
    expect(sampleGhost(track, 0)!.x).toBeCloseTo(TUNING.world.startX);
  });

  it('merkt sich weder Orte noch Namen und lässt sich löschen', () => {
    saveGhost('1:cumulus', { points: 5, data: [1, 0, 0, 0, 0, 0, 0, 5, 5, 0, 0, 0] });
    const before = new Map(store);
    const flight = make({ lat: 47.123, lon: 11.456 });
    saveReal(flight);
    const text = store.get('sailplane.real')!;
    for (const secret of ['Mustermann', 'D-0000', '47.1', '11.4', 'lat', 'lon']) expect(text).not.toContain(secret);
    expect(text.length).toBeLessThan(3000);
    expect(loadReal()).toEqual([flight]);
    expect(realGhost(loadReal()[0], 1, 'blue', REGIONS.alb, LEVELS.pro.rules).data.length).toBeGreaterThan(1000);
    // Der gewohnte Geist bleibt, wie er war.
    for (const [key, value] of before) expect(store.get(key)).toBe(value);
    expect(loadGhost('1:cumulus')!.points).toBe(5);
    removeReal(flight.id);
    expect(loadReal()).toEqual([]);
  });

  it('behält wenige Flüge, jeden nur einmal', () => {
    const flight = make();
    for (let i = 0; i < 9; i++) saveReal({ ...flight, id: `f${i}` });
    saveReal({ ...flight, id: 'f7' });
    expect(loadReal().map((f) => f.id)).toEqual(['f7', 'f8', 'f6', 'f5', 'f4', 'f3']);
  });

  it('verkraftet Unsinn im Speicher', () => {
    const flight = make();
    const junk = [null, 5, {}, { ...flight, id: 'a:b' }, { ...flight, plan: null }, { ...flight, plan: { ...flight.plan, legs: [null] } }, { ...flight, km: 'x' }, { ...flight, date: '<b>' }];
    store.set('sailplane.real', JSON.stringify([...junk, flight]));
    expect(loadReal()).toEqual([flight]);
    for (const text of ['{kaputt', '7', '{}']) {
      store.set('sailplane.real', text);
      expect(loadReal()).toEqual([]);
    }
  });
});
