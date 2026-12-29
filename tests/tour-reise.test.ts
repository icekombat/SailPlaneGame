import { describe, expect, it } from 'vitest';
import { REGIONS, REGION_IDS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import { Game } from '../src/core/game';
import { keepTrip, parseSave } from '../src/tour/save';
import { ALL_STAGES, FORKS, legsBefore, routeOf, STAGES } from '../src/tour/stages';
import { abort, choose, isDone, newTrip, openForks, pass, score, takeOff, tripGame, type Trip } from '../src/tour/trip';
import { ridgeOnLeg, regionOnLeg } from '../src/world/ridges';
import { World } from '../src/world/world';
import { travel } from './tour-bot';

const SPACING = TUNING.world.airfieldSpacing;
const two = (a: keyof typeof REGIONS, b: keyof typeof REGIONS) => new World(7, [{ region: REGIONS[a], from: -3 }, { region: REGIONS[b], from: 3 }]);

/** Vor dem Umbau auf Strecken gemessen: Geländehöhen und Bodenarten jeder Region mit Seed 7 */
const BEFORE: Record<string, [number, number]> = {
  kueste: [289344.1317596808, 732524234], seen: [62728.32007099688, 322087041], heide: [985128.8651653919, 111326419],
  brandenburg: [435991.10462031513, 528403423], teuto: [131329.02364964783, 652181737], harz: [775545.3949098266, 135638496],
  sachsen: [783957.6391238216, 406221526], thueringen: [205408.18429059442, 491747820], rhoen: [679373.4054547951, 750553381],
  eifel: [717582.954346519, 916154464], bayerwald: [819822.4708039465, 414475545], alb: [373827.621587527, 153529682],
  schwarzwald: [795578.0311898179, 707990465], alpen: [767524.5911244452, 259058309],
};

function print(world: World): [number, number] {
  let h = 0;
  let k = 0;
  for (let x = -900; x < 140000; x += 37) h = (h * 31 + world.heightAt(x)) % 1000003;
  for (let i = 0; i < 120; i++) k = (k * 33 + world.segmentSurface(i).charCodeAt(0)) % 1000000007;
  return [h, k];
}

describe('Strecke durch mehrere Gegenden', () => {
  it.each(REGION_IDS)('mit nur einer Region bleibt %s bitgenau wie vorher', (id) => {
    expect(print(new World(7, REGIONS[id]))).toEqual(BEFORE[id]);
    expect(print(new World(7, [{ region: REGIONS[id], from: 0 }]))).toEqual(BEFORE[id]);
  });

  it('mischt rund um die Grenze weich und ist davor und dahinter ganz die jeweilige Gegend', () => {
    const world = two('heide', 'alpen');
    const border = 3 * SPACING;
    expect(world.regionAt(border - 3200)).toBe(REGIONS.heide);
    expect(world.regionAt(border + 3200)).toBe(REGIONS.alpen);
    let last = world.regionAt(border - 3200).base;
    for (let x = border - 3200; x <= border + 3200; x += 100) {
      const region = world.regionAt(x);
      expect(region.base).toBeGreaterThanOrEqual(last);
      expect(region.base - last).toBeLessThan(0.02);
      const { field, forest, heath, water, village } = region.ground;
      expect(field + forest + heath + water + village).toBeCloseTo(1);
      last = region.base;
    }
    // Wird oft gefragt und legt deshalb nichts neu an.
    expect(world.regionAt(border)).toBe(world.regionAt(border + 1));
  });

  it('hat im Gelände keine Kante, und jeder Platz ist eben', () => {
    const world = two('schwarzwald', 'kueste');
    const border = 3 * SPACING;
    for (let x = border - 4000; x < border + 4000; x += 10) expect(Math.abs(world.heightAt(x + 10) - world.heightAt(x))).toBeLessThan(8);
    for (let i = 1; i <= 5; i++) {
      const { x, halfLength } = world.airfield(i);
      expect(world.heightAt(x - halfLength)).toBeCloseTo(world.heightAt(x + halfLength), 6);
    }
  });

  it('gibt jeden Abschnitt ganz einer Gegend und schneidet keinen Berg', () => {
    const world = two('alpen', 'kueste');
    for (let leg = 0; leg < 6; leg++) {
      expect(regionOnLeg(world, leg)).toBe(leg < 3 ? REGIONS.alpen : REGIONS.kueste);
      const ridge = ridgeOnLeg(world, leg);
      if (!ridge) continue;
      expect(ridge.from).toBeGreaterThan(leg * SPACING + 2600);
      expect(ridge.to).toBeLessThan((leg + 1) * SPACING);
    }
  });

  it('nimmt das eigene Wetter auf der ganzen Strecke mit', () => {
    const custom = { lift: 1, base: 2, wind: 1, gap: 1, rain: 0, clouds: true } as const;
    const route = [{ region: REGIONS.heide, from: 0 }, { region: REGIONS.alb, from: 3 }];
    const game = new Game(7, 'cumulus', undefined, route, null, false, custom);
    expect(game.world.regionAt(0).base).toBeCloseTo(REGIONS.heide.base * 1.3);
    expect(game.world.regionAt(5 * SPACING).base).toBeCloseTo(REGIONS.alb.base * 1.3);
  });
});

describe('Weiterfliegen über das Etappenziel', () => {
  const start = newTrip(5, 'easy');

  it('zählt jedes Ziel beim Überfliegen, auch zwei an einem Tag', () => {
    const first = pass(takeOff(start), 3, 13);
    expect(first.arrivals.map((a) => a.stage.id)).toEqual(['nordholz']);
    expect(first.trip).toMatchObject({ stage: 1, field: 0, day: 1, since: 2, flight: 3 });
    const second = pass(first.trip, 7, 16);
    expect(second.arrivals.map((a) => [a.stage.id, a.days])).toEqual([['waren', 0]]);
    expect(second.trip).toMatchObject({ stage: 2, field: 1 });
    expect(score(second.trip).days).toBe(1);
    for (const trip of [second.trip, abort(second.trip).trip]) {
      const saved = parseSave(JSON.parse(JSON.stringify({ trip })));
      expect(saved.trip).toEqual(trip);
      expect(saved.earned).toEqual(['nordholz', 'waren']);
    }
  });

  it('akzeptiert null Tage weder für das erste Ziel noch für eine Bestleistung', () => {
    const impossible = { days: 0, points: 999 };
    const trip = { ...start, stage: 1, log: [impossible] };
    expect(parseSave({ trip, best: { easy: impossible } })).toEqual({ trip: null, best: {}, earned: [] });
  });

  it('behält das Ziel auch, wenn der Flug danach abbricht oder die Seite neu lädt', () => {
    const flying = pass(takeOff(start), 4, 14).trip;
    const loaded = parseSave(JSON.parse(JSON.stringify({ trip: flying, best: {} }))).trip!;
    expect(loaded).toEqual(flying);
    const { trip } = abort(loaded);
    expect(trip).toMatchObject({ stage: 1, field: 1, day: 3, since: 2 });
    expect(parseSave(JSON.parse(JSON.stringify({ trip, best: {} }))).trip).toEqual(trip);
  });

  it('die Welt des nächsten Fluges zeigt, was hinter dem Ziel kommt', () => {
    const { world } = tripGame(start);
    expect(world.regionAt(SPACING).id).toBe('kueste');
    expect(world.regionAt(4.5 * SPACING).id).toBe('seen');
  });
});

describe('Alte Spielstände', () => {
  it('gehen an derselben Stelle weiter', () => {
    const old = { seed: 9, level: 'pilot', day: 4, time: 0, stage: 2, field: 1, since: 3, log: [{ days: 1, points: 1200 }, { days: 1, points: 1100 }], flight: null };
    const { trip, earned } = parseSave({ trip: old, best: {} });
    expect(trip).toEqual(old);
    expect(earned).toEqual(['nordholz', 'waren']);
    expect(tripGame(trip!).world.regionAt(SPACING).id).toBe('heide');
  });

  it('die mitten im Flug geschlossen wurden, zählen die überflogenen Plätze noch', () => {
    const old = { seed: 9, level: 'easy', day: 1, time: 0, stage: 0, field: 1, since: 1, log: [], flight: 1 };
    const { trip } = abort(parseSave({ trip: old }).trip!);
    expect(trip).toMatchObject({ stage: 0, field: 2, day: 3 });
  });

  it('behalten Bestwerte und alle Aufkleber der gewohnten Reise', () => {
    const { best, earned } = parseSave({ best: { easy: { days: 12, points: 9000 } } });
    expect(best.easy).toEqual({ days: 12, points: 9000 });
    expect(earned).toEqual(STAGES.map((s) => s.id));
  });
});

describe('Abzweigungen', () => {
  const start = newTrip(5, 'easy');

  it('sind drei, mit gleich langen Wegen durch andere Regionen und eigenen Kennungen', () => {
    expect(FORKS).toHaveLength(3);
    for (const { slot, other, notes } of FORKS) {
      expect(other.legs).toBe(STAGES[slot].legs);
      expect(other.region).not.toBe(STAGES[slot].region);
      expect(notes.every((n) => n.length > 20)).toBe(true);
    }
    expect(new Set(ALL_STAGES.map((s) => s.id)).size).toBe(12);
    expect(legsBefore(STAGES.length)).toBe(27);
  });

  it('lassen sich nur wählen, solange man noch davor steht', () => {
    expect(openForks(start).map((f) => f.slot)).toEqual([2]);
    const chosen = choose(start, 'luesse');
    expect(chosen.way).toEqual(['luesse']);
    expect(choose(chosen, 'uelzen')).toEqual(start);
    expect(routeOf(chosen.way)[2].region).toBe('brandenburg');
    // Zu weit voraus, mitten in der Etappe und im Flug geht es nicht.
    expect(choose(start, 'daun')).toBe(start);
    const inside: Trip = { ...start, stage: 2, field: 1, since: 3, day: 3, log: [{ days: 1, points: 1 }, { days: 1, points: 1 }] };
    expect(choose(inside, 'luesse')).toBe(inside);
    expect(openForks(inside).map((f) => f.slot)).toEqual([3, 4]);
    const flying = takeOff(start);
    expect(choose(flying, 'luesse')).toBe(flying);
  });

  it('kommen in den Spielstand und auf die Aufkleber', () => {
    const trip: Trip = { ...start, stage: 3, day: 4, since: 4, log: [{ days: 1, points: 1 }, { days: 1, points: 1 }, { days: 1, points: 1 }], way: ['luesse'] };
    const store = keepTrip({ trip: null, best: {}, earned: ['uelzen'] }, trip);
    expect(store.earned).toEqual(['nordholz', 'waren', 'uelzen', 'luesse']);
    expect(parseSave(JSON.parse(JSON.stringify(store)))).toEqual(store);
    expect(parseSave({ trip: { ...trip, way: ['atlantis'] } }).trip).toBeNull();
  });
});

describe('Testpilot auf allen Wegen', () => {
  const ways = Array.from({ length: 2 ** FORKS.length }, (_, mask) =>
    FORKS.filter((_, i) => mask & (1 << i)).map((fork) => fork.other.id));

  it.each(ways.map((way) => ({ way })))('kommt an und kann den Abschluss wieder laden ($way)', ({ way }) => {
    // Die drei zusätzlich geprüften Kombinationen genügen einmal.
    for (const seed of way.length === 2 ? [321] : [321, 77, 5]) {
      const { trip } = travel(seed, 'easy', undefined, undefined, undefined, way);
      expect(isDone(trip), `Seed ${seed}`).toBe(true);
      expect(score(trip).days).toBeLessThan(25);
      const saved = parseSave(JSON.parse(JSON.stringify({ trip })));
      expect(saved.trip?.log).toEqual(trip.log);
      expect(saved.earned).toEqual(routeOf(way).map((stage) => stage.id));
    }
  }, 120000);
});
