/** Die Bausteine von „Fair statt Pech“. Die Messung selbst steht in den `fair-*.test.ts`. */
import { describe, expect, it } from 'vitest';
import { Air } from '../src/air/air';
import { arrivals, USABLE } from '../src/air/fair';
import { warningAhead } from '../src/air/outlook';
import { RESCUE, rescueLift, rescuesBetween } from '../src/air/rescue';
import { adviceFor } from '../src/analysis/advice';
import { analyse } from '../src/analysis/analyse';
import { REAL_SCALE, type FlightLog, type FlightPoint } from '../src/analysis/flight-log';
import { REGIONS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { followFields, resume, type Checkpoint } from '../src/meta/practice';
import { landingFields } from '../src/render/landing';
import { World } from '../src/world/world';

const CELLS = 24;

/** Je Zelle und Tempo: Trägt sie, wenn man ankommt? Fehlende Zellen tragen nicht. */
function cellsOf(air: Air): boolean[][] {
  const found = new Map(air.thermalsBetween(0, CELLS * TUNING.air.cellSize).map((t) => [t.id, t]));
  return Array.from({ length: CELLS }, (_, i) => {
    const t = found.get(i + 1);
    return arrivals(t?.x ?? 0, 0).map((_, n) => !!t && air.stage(t, arrivals(t.x, 0)[n]).lift >= USABLE);
  });
}

describe('weniger Sackgassen', () => {
  // Ohne Wasser findet sich für jede Ersatzzelle ein Platz.
  for (const region of [REGIONS.heide, REGIONS.brandenburg, REGIONS.rhoen]) {
    it(`${region.name}: nie tragen drei Zellen hintereinander nicht`, () => {
      let dead = 0;
      let all = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const cells = cellsOf(new Air(seed, new World(seed, region), 'blue'));
        for (let n = 0; n < 4; n++) {
          let run = 0;
          for (const cell of cells) {
            run = cell[n] ? 0 : run + 1;
            expect(run, `Seed ${seed}`).toBeLessThanOrEqual(2);
            dead += cell[n] ? 0 : 1;
            all++;
          }
        }
      }
      // Zerfallende Wolken gibt es weiter, leicht wird es nicht.
      expect(dead / all).toBeGreaterThan(0.15);
    });
  }

  it('gleicher Seed, gleicher Tag, egal in welcher Reihenfolge gefragt wird', () => {
    const near = new Air(7, new World(7, REGIONS.heide));
    const far = new Air(7, new World(7, REGIONS.heide));
    far.thermalsBetween(50000, 60000);
    near.thermalsBetween(0, 20000);
    expect(far.thermalsBetween(0, 60000)).toEqual(near.thermalsBetween(0, 60000));
  });

  it('warnt manchmal vor einer Flaute, aber nicht dauernd', () => {
    let warned = 0;
    let all = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const air = new Air(seed, new World(seed, REGIONS.heide));
      for (let x = 3000; x < 40000; x += 2000, all++) if (warningAhead(air, x, x / 300)) warned++;
    }
    console.log(`Warnung an ${warned} von ${all} Stellen`);
    expect(warned).toBeGreaterThan(all * 0.03);
    expect(warned).toBeLessThan(all * 0.35);
  });
});

describe('letzte Rettung', () => {
  const world = new World(5, REGIONS.heide);
  const spot = rescuesBetween(world, 3000, 60000)[0];

  it('liegt über Feld oder Dorf und trägt nur dicht über dem Boden', () => {
    expect(['field', 'village']).toContain(world.surfaceAt(spot.x));
    expect(rescueLift(world, spot.x, 200, 1, 0)).toBeCloseTo(RESCUE.lift);
    expect(rescueLift(world, spot.x, 700, 1, 0)).toBe(0);
    expect(rescueLift(world, spot.x, 200, 0.1, 0)).toBe(0);
  });

  it('lässt sich einkreisen und bringt Höhe', () => {
    const game = new Game(5, 'cumulus', undefined, REGIONS.heide);
    game.startInAir(spot.x, world.heightAt(spot.x) + 150, 52);
    const from = game.state.glider.alt;
    game.step({ stick: 0, brakes: false, action: true, exit: false });
    for (let i = 0; i < 8 / TUNING.step; i++) game.step({ stick: 0, brakes: false, action: false, exit: false });
    expect(game.state.glider.alt).toBeGreaterThan(from + 80);
    expect(game.air.nearest(spot.x, game.state.glider.alt, game.state.time)).not.toBeNull();
  });
});

describe('Landefelder', () => {
  it('erscheinen nur, wenn man tief ist und keinen Platz erreicht', () => {
    const game = new Game(5, 'cumulus', undefined, REGIONS.heide);
    game.startInAir(5000, 900, 40);
    expect(landingFields(game)).toEqual([]);
    game.state.glider.alt = 250;
    const strips = landingFields(game);
    expect(strips.length).toBeGreaterThan(0);
    for (const { from, to } of strips) expect(game.world.surfaceAt((from + to) / 2)).toBe('field');
  });
});

describe('Weiterüben', () => {
  it('beginnt hinter dem zuletzt überflogenen Platz zur selben Tageszeit', () => {
    let at: Checkpoint | null = null;
    const first = new Game(5);
    followFields(first, (p) => (at = p));
    first.startInAir(first.world.airfield(1).x, 900, 60);
    for (let i = 0; i < 6 / TUNING.step && !at; i++) first.step({ stick: 0, brakes: false, action: false, exit: false });
    expect(at).toEqual({ airfield: 1, time: first.state.time });
    const again = new Game(5);
    resume(again, at!);
    expect(again.state.phase).toBe('flying');
    expect(again.world.nextAirfield(again.state.glider.x).index).toBe(2);
    expect(again.state.airfieldsPassed).toBe(1);
  });
});

describe('ehrliche Auswertung', () => {
  /** Steigen auf 800 m bei km 10, dann gleiten bis zum Boden */
  const log = (fieldAtEnd: boolean, lift: number): FlightLog => {
    const points: FlightPoint[] = [];
    for (let i = 0; i <= 40; i++) points.push({ time: i * 2, x: 9000 + i * 25, alt: 200 + i * 15, circling: true, ground: 0, lift: 30 });
    for (let i = 1; i <= 80; i++) points.push({ time: 80 + i, x: 10000 + i * 100, alt: 800 - i * 10, circling: false, ground: 0, lift: i === 20 ? lift : -7 });
    return { points, scale: { ...REAL_SCALE, climbToMs: 1 / 20 }, origin: 0, marks: [{ kind: 'airfield', x: fieldAtEnd ? 18000 : 32000, name: 'Platz 1' }] };
  };

  it('nennt, wo es kippte', () => {
    expect(adviceFor(analyse(log(false, -7))).next).toBe('Bei km 10,0 bist du mit 800 m über dem Boden weitergeflogen. Auf den 8,0 km bis zur Landung brachte kein Aufwind mehr Höhe.');
    expect(adviceFor(analyse(log(false, 40))).next).toContain('Bei km 12,0 stieg es noch mit 2,0 m/s');
  });

  it('schweigt nach einer Landung am Platz', () => {
    expect(analyse(log(true, -7)).tipping).toBeNull();
  });
});
