import { describe, expect, it } from 'vitest';
import { adviceFor } from '../src/analysis/advice';
import { analyse } from '../src/analysis/analyse';
import { REAL_SCALE, type FlightLog, type FlightPoint } from '../src/analysis/flight-log';
import { FlightRecorder } from '../src/analysis/recorder';
import type { WeatherKind } from '../src/air/weather';
import { REGIONS, type RegionId } from '../src/config/regions';
import { CALM } from '../src/config/rules';
import { LEVELS } from '../src/config/levels';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { NO_CONTROLS, type Controls } from '../src/core/state';
import { createPilot, SKILLED, type BotOptions } from './bot';

function fly(seed: number, weather: WeatherKind, region: RegionId, control: (game: Game) => () => Controls) {
  const game = new Game(seed, weather, CALM, REGIONS[region]);
  const recorder = new FlightRecorder(game);
  const next = control(game);
  game.start();
  for (let i = 0; i < 600 * 120 && game.state.phase !== 'finished'; i++) {
    game.step(next());
    recorder.record();
  }
  const log = recorder.finish();
  return { game, log, analysis: analyse(log) };
}
const bot = (opts: Partial<BotOptions> = {}) => (game: Game) => createPilot(game, { ...SKILLED, ...opts });

/** Baut einen Flug aus Stücken: Sekunden, Vortrieb und Steigen je Sekunde. */
function build(parts: Array<{ s: number; v?: number; up: number } & Partial<FlightPoint>>, ground?: number): FlightPoint[] {
  const points: FlightPoint[] = [{ time: 0, x: 0, alt: 1000, circling: false, ground, speed: parts[0]?.speed }];
  for (const { s, v = 0, up, ...rest } of parts)
    for (let i = 0; i < s; i++) {
      const last = points[points.length - 1];
      points.push({ circling: false, ground, ...rest, time: last.time + 1, x: last.x + v, alt: last.alt + up });
    }
  return points;
}
const real = (points: FlightPoint[]): FlightLog => ({ points, scale: REAL_SCALE });

describe('Aufzeichnung', () => {
  const { game, log } = fly(5, 'cumulus', 'rhoen', bot());

  it('misst beim engen Kreis das mögliche Steigen mit dem tatsächlich geflogenen Radius', () => {
    const game = new Game(5, 'cumulus', LEVELS.pro.rules, REGIONS.rhoen);
    game.startInAir(TUNING.air.cellSize, 750, 8);
    game.step({ ...NO_CONTROLS, action: true });
    game.step({ ...NO_CONTROLS, nudge: -1 });
    for (let i = 0; i < 120; i++) game.step(NO_CONTROLS);
    const recorder = new FlightRecorder(game);
    recorder.record();
    const log = recorder.finish();
    const { circle, glider, time } = game.state;
    const thermal = game.air.nearest(circle!.cx, glider.alt, time)!;
    const core = game.air.core(thermal, time, glider.alt);
    const at = (dx: number) => game.air.liftAt(core.x + dx, glider.alt, time, core.z);
    const radius = circle!.radius!;
    expect(radius).toBeLessThan(TUNING.circle.radius);
    expect(log.lag).toBe(true);
    expect(log.points[0].period).toBeLessThan(TUNING.circle.period);
    expect(log.points[0].possible).toBeGreaterThan(0);
    expect(log.points[0].possible).toBeCloseTo((at(-radius) + at(radius)) / 2);
  });

  it('reicht vom Ausklinken bis zum Aufsetzen', () => {
    const last = log.points[log.points.length - 1];
    expect(log.points[0].alt).toBeGreaterThan(400);
    expect(last.alt).toBeLessThanOrEqual(last.ground! + 1);
    expect(analyse(log).km).toBeCloseTo(game.state.result!.km, 1);
    expect(log.points.every((p, i) => !i || p.time > log.points[i - 1].time)).toBe(true);
  });

  it('kennt Plätze und Wahrzeichen unterwegs', () => {
    const fields = log.marks!.filter((m) => m.kind === 'airfield').map((m) => m.name);
    expect(fields.slice(0, 2)).toEqual(['Start', 'Platz 1']);
    expect(log.marks!.some((m) => m.kind === 'sight')).toBe(true);
  });

  it('bleibt auch bei einem endlosen Flug klein', () => {
    const endless = new Game(5, 'cumulus');
    const recorder = new FlightRecorder(endless);
    endless.start();
    endless.halt();
    Object.assign(endless.state, { phase: 'flying' });
    Object.assign(endless.state.glider, { alt: 900, speed: 460 });
    for (let i = 0; i < 9000; i++) {
      endless.state.time += 0.25;
      endless.state.glider.x += 115;
      recorder.record();
    }
    const { points } = recorder.finish();
    expect(points.length).toBeLessThanOrEqual(4000);
    expect(points.length).toBeGreaterThan(1500);
    expect(points[points.length - 1].time - points[0].time).toBeGreaterThan(2200);
    expect(analyse(recorder.finish()).segments.length).toBeGreaterThan(0);
  });

  it('ändert nichts am Flug', () => {
    const alone = new Game(5, 'cumulus', CALM, REGIONS.rhoen);
    const pilot = createPilot(alone);
    alone.start();
    for (let i = 0; i < 600 * 120 && alone.state.phase !== 'finished'; i++) alone.step(pilot());
    expect(alone.state.result).toEqual(game.state.result);
  });
});

describe('Auswertung im Spiel', () => {
  const { analysis: skilled, log } = fly(5, 'cumulus', 'rhoen', bot());

  it('teilt den Flug lückenlos auf', () => {
    const { segments, seconds } = skilled;
    expect(segments[0].from).toBe(0);
    expect(segments[segments.length - 1].to).toBe(log.points.length - 1);
    segments.forEach((s, i) => i && expect(s.from).toBe(segments[i - 1].to));
    expect(segments.reduce((sum, s) => sum + s.seconds, 0)).toBeCloseTo(seconds, 6);
  });

  it('erkennt, wer zentriert', () => {
    const lazy = fly(5, 'cumulus', 'rhoen', bot({ centres: false })).analysis;
    expect(skilled.centring!.basis).toBe('possible');
    expect(skilled.centring!.share).toBeGreaterThan(0.75);
    expect(lazy.centring!.share).toBeLessThan(skilled.centring!.share - 0.1);
  });

  it.each([
    ['Hang', 7, 'cumulus', 'teuto', 'ridge'],
    ['Wolkenstraße', 5, 'cumulus', 'rhoen', 'street'],
    ['Leewelle', 4, 'windy', 'alpen', 'wave'],
  ] as const)('ordnet die Aufwindart zu: %s', (_, seed, weather, region, air) => {
    expect(fly(seed, weather, region, bot()).analysis.gains.map((g) => g.air)).toContain(air);
  });

  it('kommt mit einem Flug ohne Kreise zurecht', () => {
    const { analysis } = fly(3, 'cumulus', 'rhoen', bot({ minLift: Infinity }));
    expect(analysis).toMatchObject({ best: null, meanClimb: null, circling: 0, centring: null, climbs: [] });
    expect(analysis.crossed!.rate).toBeGreaterThan(2);
    expect(adviceFor(analysis).next).toMatch(/^Du bist nie gekreist\./);
  });

  it('kommt mit einer sofortigen Landung zurecht', () => {
    const { analysis } = fly(3, 'cumulus', 'rhoen', () => () => ({ ...NO_CONTROLS, stick: -1, brakes: true }));
    expect(analysis.seconds).toBeLessThan(15);
    expect(analysis).toMatchObject({ best: null, loss: null, glide: null, centring: null });
    expect(adviceFor(analysis).good).toBeNull();
  });
});

describe('Auswertung echter Flüge', () => {
  it('verträgt leere und winzige Aufzeichnungen', () => {
    for (const points of [[], build([]), build([{ s: 1, v: 30, up: -1 }])]) {
      const a = analyse(real(points));
      expect(a).toMatchObject({ best: null, meanClimb: null, loss: null, glide: null, centring: null, crossed: null });
      expect(Object.values(a).some(Number.isNaN)).toBe(false);
      expect(adviceFor(a)).toEqual({ good: null, next: null });
    }
  });

  it('rechnet allein aus Zeit, Ort und Höhe', () => {
    const a = analyse(real(build([{ s: 200, v: 30, up: -1 }, { s: 300, up: 2, circling: true }, { s: 400, v: 30, up: -1 }], 100)));
    expect(a.segments.map((s) => s.kind)).toEqual(['glide', 'circle', 'glide']);
    expect(a.best).toMatchObject({ rate: 2, gain: 600, turns: 12, km: 6, startAgl: 700 });
    expect(a.circling).toBeCloseTo(1 / 3);
    expect(a.glide!.ratio).toBeCloseTo(30);
    expect(a.gains).toEqual([{ air: 'thermal', gain: 600, metres: 0 }]);
    expect(a.centring).toEqual({ share: 1, basis: 'own' });
  });

  it('findet tragende Linien ohne Angaben zur Luft und den größten Verlust', () => {
    const a = analyse(real(build([{ s: 200, v: 30, up: -1 }, { s: 200, v: 30, up: 0.2 }, { s: 40, v: 30, up: -4 }, { s: 200, v: 30, up: -1 }])));
    expect(a.segments.map((s) => s.kind)).toEqual(['glide', 'line', 'glide']);
    expect(a.gains[0]).toMatchObject({ air: null });
    expect(a.gains[0].metres).toBeGreaterThan(5000);
    expect(a.loss!.fromKm).toBeCloseTo(12, 1);
    expect(a.loss!.cause).toBeNull();
  });

  it('hält Hochziehen nicht für Steigen, wenn die Fahrt bekannt ist', () => {
    const points = build([{ s: 100, v: 50, up: 0 }]).map((p, i) => ({ ...p, speed: i < 50 ? 50 : 30, alt: p.alt + (i < 50 ? 0 : (50 ** 2 - 30 ** 2) / (2 * 9.81)) }));
    expect(analyse(real(points)).segments.reduce((sum, s) => sum + s.gain, 0)).toBeCloseTo(0, 6);
  });

  it('rechnet Klappen und Landeanflug nicht der Gleitzahl an', () => {
    const cruise = { s: 300, v: 30, up: -1 };
    const known = analyse(real(build([{ ...cruise, brakes: false }, { s: 60, v: 30, up: -6, brakes: true }])));
    const guessed = analyse(real(build([cruise, { s: 100, v: 30, up: -6 }], 500)));
    expect(known.glide!.ratio).toBeCloseTo(30);
    expect(guessed.glide!.ratio).toBeCloseTo(30);
  });

  it('bleibt bei einem langen Flug schnell', () => {
    const day = Array.from({ length: 60 }, () => [{ s: 400, v: 30, up: -1 }, { s: 200, up: 2, circling: true }]).flat();
    const points = build(day);
    const before = performance.now();
    const a = analyse(real(points));
    expect(performance.now() - before).toBeLessThan(1000);
    expect(points.length).toBe(36001);
    expect(a.climbs).toHaveLength(60);
  });
});

describe('Rat', () => {
  it('trennt eine erfolglose Runde vom Verlust geradeaus und nennt den Ausweg', () => {
    const points = build([
      { s: 20, v: 50, up: -4, air: null },
      { s: 31, up: -10, circling: true, air: null },
      { s: 20, v: 50, up: -1, air: null },
    ]);
    const flight = analyse(real(points));
    expect(flight.loss?.height).toBe(80);
    expect(flight.circleLoss).toEqual({ km: 1, height: 310 });
    expect(flight.gains).toEqual([{ air: null, gain: -310, metres: 0 }]);
    expect(adviceFor({ ...flight, tipping: { km: 0, height: 1000, left: 2, passed: null } }).next).toMatch(/Kreisen bei km 1,0.*310 m.*verlasse den Kreis/);
  });

  it('zählt wechselnde Kreisweiten und berücksichtigt das verzögerte Vario', () => {
    const circle = { circling: true, up: 1, lift: 2, possible: 10 };
    const a = analyse(real(build([{ ...circle, s: 4, period: 2 }, { ...circle, s: 4, period: 4 }])));
    expect(a.best?.turns).toBe(3);
    expect(a.centring?.share).toBeCloseTo(0.2);
    expect(adviceFor(a).next).toContain('wenn der Ton am höchsten ist');
    expect(adviceFor(a, true).next).toContain('kurz vor dem höchsten Ton');
  });

  it('nennt sinkende Luft nur, wenn sie gemessen wurde', () => {
    const flight = (lift?: number) => analyse(real(build([{ s: 200, v: 30, up: -1, lift: lift && 0 }, { s: 60, v: 30, up: -6, lift }, { s: 200, v: 30, up: -1, lift: lift && 0 }])));
    expect(adviceFor(flight(-5)).next).toMatch(/Luft kräftig sank/);
    expect(adviceFor(flight()).next).toBeNull();
  });

  it('nennt zu hohe Fahrt', () => {
    const a = analyse(real(build([{ s: 400, v: 30, up: -1, speed: 30 }, { s: 60, v: 50, up: -8, speed: 50 }, { s: 400, v: 30, up: -1, speed: 30 }])));
    expect(adviceFor(a).next).toMatch(/so schnell wie sonst/);
  });

  it('lobt die Rettung aus geringer Höhe', () => {
    const a = analyse(real(build([{ s: 400, v: 30, up: -1 }, { s: 300, up: 2, circling: true }, { s: 50, v: 30, up: -1 }], 500)));
    expect(adviceFor(a).good).toMatch(/nur noch 100 m über dem Boden und bist wieder 600 m gestiegen/);
  });
});
