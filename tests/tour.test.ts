import { describe, expect, it } from 'vitest';
import { LEVEL_IDS } from '../src/config/levels';
import { REGION_IDS } from '../src/config/regions';
import { TUNING } from '../src/config/tuning';
import type { Game } from '../src/core/game';
import type { LandingKind, RunResult } from '../src/core/state';
import { weatherOn } from '../src/tour/forecast';
import { keepTrip, parseSave } from '../src/tour/save';
import { STAGES } from '../src/tour/stages';
import { abort, canFly, isBetter, isDone, land, LAST_START, legsLeft, legsToday, newTrip, nextMorning, passFields, POINTS, score, startsAt, takeOff, tripGame, type Trip } from '../src/tour/trip';
import { SKILLED } from './bot';
import { travel } from './tour-bot';

/** Eine Landung an einem Platz oder, bei anderem Untergrund, kurz hinter `passed` Plätzen */
function touch(trip: Trip, kind: LandingKind, at: number, hour = 16, soft = false) {
  const game = { world: tripGame(trip).world, state: { glider: { x: at * TUNING.world.airfieldSpacing } } } as Game;
  const result = { kind, surface: kind === 'airfield' ? 'airfield' : 'field', airfields: at, hour, soft } as RunResult;
  return land(takeOff(trip), game, result);
}
const start = newTrip(5, 'easy');
const legs = STAGES[0].legs;

describe('Deutschlandflug', () => {
  it('führt durch neun verschiedene Regionen, immer weiter nach Süden', () => {
    const route = STAGES.map((s) => s.region);
    expect(new Set(route).size).toBe(9);
    expect(route).toEqual(REGION_IDS.filter((id) => route.includes(id)));
  });

  it('am Ziel ist Feierabend, und früh ankommen lohnt sich', () => {
    const { trip, report } = touch(start, 'airfield', legs, 16, true);
    expect(report.reached).toBe(true);
    expect(trip).toMatchObject({ stage: 1, field: 0, day: 2, time: 0, since: 2, flight: null, log: [{ days: 1, points: POINTS.stage + 240 + POINTS.soft }] });
    expect(touch(start, 'airfield', legs, 15).trip.log[0].points).toBeGreaterThan(touch(start, 'airfield', legs, 17).trip.log[0].points);
  });

  it('wer über das Ziel hinausfliegt, hat es trotzdem erreicht', () => {
    expect(touch(start, 'airfield', legs + 1).trip.stage).toBe(1);
    expect(touch(start, 'outlanding', legs).trip).toMatchObject({ stage: 1, day: 3, log: [{ days: 2 }] });
  });

  it('auf einem Platz endet der Tag, am nächsten Morgen geht es dort weiter', () => {
    const { trip } = touch(start, 'airfield', 1, 13);
    expect(trip).toMatchObject({ stage: 0, field: 1, day: 2, time: 0 });
    expect(legsLeft(trip)).toBe(legs - 1);
    expect(canFly(trip)).toBe(true);
  });

  it('wer gleich wieder am Startplatz aufsetzt, darf es am selben Tag noch einmal versuchen', () => {
    const { trip } = touch(start, 'airfield', 0, 13);
    expect(trip).toMatchObject({ field: 0, day: 1 });
    expect(startsAt(trip)).toBeCloseTo(13.5);
    const late = touch(start, 'airfield', 0, LAST_START).trip;
    expect(canFly(late)).toBe(false);
    expect(canFly(nextMorning(late))).toBe(true);
  });

  it('Außenlandung kostet einen Tag extra, Bruch zwei, erreichte Plätze bleiben', () => {
    expect(touch(start, 'outlanding', 2).trip).toMatchObject({ field: 2, day: 3, time: 0, stage: 0 });
    expect(touch(start, 'crash', 1).trip).toMatchObject({ field: 1, day: 4, time: 0, stage: 0 });
  });

  it('ein abgebrochener Flug ist nie besser als eine Außenlandung', () => {
    const flying = passFields(takeOff(start), 1);
    expect(abort(flying).trip).toEqual(touch(start, 'outlanding', 1).trip);
    // Auch nach dem Neuladen, denn der begonnene Flug steht im Spielstand.
    const { trip } = parseSave(JSON.parse(JSON.stringify({ trip: flying, best: {} })));
    expect(trip).toEqual(flying);
    expect(canFly(trip!)).toBe(false);
  });

  it('nennt nur Tagesziele, die noch zu schaffen sind', () => {
    const at = (hour: number) => legsToday({ ...start, time: (hour - TUNING.day.startHour) * TUNING.day.secondsPerHour });
    expect([11, 15, 15.5, 16.5, 17, 18].map(at)).toEqual([3, 3, 2, 2, 1, 1]);
  });

  it('jeder Tag länger kostet Punkte, aber nie alle', () => {
    let trip = start;
    const slow = (days: number) => {
      trip = { ...start, day: days };
      return touch(trip, 'airfield', legs, 20).trip.log[0].points;
    };
    expect(slow(2)).toBe(POINTS.stage - POINTS.perDay);
    expect(slow(50)).toBe(POINTS.least);
    expect(isBetter({ days: 10, points: 5 }, { days: 11, points: 9 })).toBe(true);
    expect(isBetter({ days: 10, points: 5 }, { days: 10, points: 9 })).toBe(false);
  });
});

describe('Vorhersage', () => {
  it('ist wiederholbar, hängt vom Seed ab und kennt keine zwei schwachen Tage in Folge', () => {
    let weak = 0;
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      expect(weatherOn(seed, 1).strength).not.toBe('weak');
      for (let day = 1; day <= 20; day++) {
        const today = weatherOn(seed, day);
        expect(weatherOn(seed, day)).toEqual(today);
        kinds.add(today.kind);
        if (today.strength !== 'weak') continue;
        weak++;
        expect(weatherOn(seed, day + 1).strength).not.toBe('weak');
      }
    }
    expect(kinds.size).toBe(4);
    expect(weak / 800).toBeGreaterThan(0.15);
    expect(weak / 800).toBeLessThan(0.4);
    expect(weatherOn(1, 5)).not.toEqual(weatherOn(2, 5));
  });

  it('auch bei einem späten Start steht der erste Bart frisch bereit', () => {
    const time = 5 * TUNING.day.secondsPerHour;
    const game = tripGame({ ...start, field: 1, time });
    game.start(time);
    expect(game.state.hour).toBeCloseTo(16);
    const [first] = game.air.thermalsBetween(TUNING.air.cellSize - 10, TUNING.air.cellSize + 10);
    expect(game.air.stage(first, time + 8).lift).toBeGreaterThan(0.8);
  });

  it('bringt an jedem Tag und nach jeder Landung neue Luft', () => {
    const seeds = [start, nextMorning(start), { ...start, field: 1 }].map((t) => tripGame(t).state.seed);
    expect(new Set(seeds).size).toBe(3);
    expect(tripGame(start).state.seed).toBe(seeds[0]);
  });
});

describe('Spielstand', () => {
  // Wer eine Bestleistung hat, ist alle Etappen angekommen.
  const ALL = STAGES.map((stage) => stage.id);
  const trip: Trip = { ...touch(start, 'airfield', legs).trip, field: 1, time: 100 };

  it('übersteht Speichern und Laden', () => {
    const saved = { trip, best: { pilot: { days: 12, points: 9000 } }, earned: ALL };
    expect(parseSave(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it('verträgt kaputte Daten', () => {
    for (const junk of [null, 7, 'x', [], {}, { trip: 3, best: 4, earned: 5 }, { trip: { ...trip, log: null } }]) expect(parseSave(junk)).toEqual({ trip: null, best: {}, earned: [] });
    const broken: Array<Partial<Record<keyof Trip, unknown>>> = [
      { seed: 1.5 }, { level: 'gott' }, { day: 1 }, { day: 'morgen' }, { time: -1 }, { time: null }, { time: 1e9 }, { stage: 10 }, { stage: 3 },
      { field: legs }, { field: -1 }, { since: 1 }, { log: [] }, { log: [{ days: 0, points: 1 }] }, { flight: 'hoch' }, { flight: undefined },
    ];
    for (const part of broken) expect(parseSave({ trip: { ...trip, ...part } }).trip, JSON.stringify(part)).toBeNull();
    expect(parseSave({ trip, best: { easy: { days: 'x', points: 1 }, pro: { days: 9, points: 1 } } })).toEqual({ trip, best: { pro: { days: 9, points: 1 } }, earned: ALL });
  });
});

describe('Aufkleber', () => {
  const won = touch(start, 'airfield', legs).trip;

  it('bleiben, wenn die Reise neu beginnt', () => {
    const store = keepTrip({ trip: won, best: {}, earned: [] }, newTrip(9, 'easy'));
    expect(store).toEqual({ trip: newTrip(9, 'easy'), best: {}, earned: ['nordholz'] });
  });

  it('übernimmt ein alter Spielstand ohne das Feld aus laufender Reise und Bestwerten', () => {
    expect(parseSave({ trip: won }).earned).toEqual(['nordholz']);
    expect(parseSave({ best: { easy: { days: 9, points: 5000 } } }).earned).toEqual(STAGES.map((stage) => stage.id));
    expect(parseSave({ trip: newTrip(9, 'easy') }).earned).toEqual([]);
  });

  it('bleiben über die Reihenfolge der Etappen hinweg an ihrer Kennung', () => {
    expect(parseSave({ earned: ['waren', 'nordholz'] }).earned).toEqual(['nordholz', 'waren']);
  });

  it('verträgt kaputte Werte, ohne die übrigen zu verlieren', () => {
    expect(parseSave({ earned: ['nordholz', 'atlantis', 7, null, { id: 'waren' }] }).earned).toEqual(['nordholz']);
    expect(parseSave({ earned: 'alle' }).earned).toEqual([]);
    expect(parseSave({ earned: ['waren'], trip: 'kaputt' }).earned).toEqual(['waren']);
  });

  it('kennt keine Doppelten', () => {
    expect(parseSave({ earned: ['waren', 'waren'], trip: won }).earned).toEqual(['nordholz', 'waren']);
    expect(keepTrip({ trip: won, best: {}, earned: ['nordholz'] }, won).earned).toEqual(['nordholz']);
  });
});

describe('Testpilot auf Reisen', () => {
  it('schafft die ganze Reise, und zweimal genau gleich', () => {
    const run = travel(321);
    expect(isDone(run.trip)).toBe(true);
    const { days } = score(run.trip);
    expect(days).toBeGreaterThanOrEqual(STAGES.length);
    expect(days).toBeLessThan(25);
    expect(run.trip.since).toBe(days + 1);
    expect(travel(321).trip).toEqual(run.trip);
  });

  it('kommt auch ohne Zentrieren und nach Gehör an', () => {
    expect(isDone(travel(77, 'easy', { ...SKILLED, centres: false }).trip)).toBe(true);
    expect(isDone(travel(78, LEVEL_IDS[2]).trip)).toBe(true);
  });
});
