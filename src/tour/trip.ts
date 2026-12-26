import { hourAt } from '../air/day';
import { LEVELS, type Level } from '../config/levels';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import { Game } from '../core/game';
import { hash } from '../core/random';
import type { LandingKind, RunResult } from '../core/state';
import { regionOn, weatherOn } from './forecast';
import { STAGES, type Stage } from './stages';

/**
 * Regeln des Deutschlandflugs. Eine Reise ist ein einfacher Wert, jede Funktion liefert einen neuen.
 *
 * - Eine Etappe je Tag. Am Ziel ist Feierabend, am nächsten Morgen beginnt die nächste Region.
 * - Von einem Platz unterwegs geht es am selben Tag weiter oder nach einer Übernachtung.
 * - Nach Außenlandung und Bruch holt der Anhänger das Flugzeug zum letzten überflogenen Platz.
 *   Das kostet einen Tag, nach einem Bruch zwei.
 * - Ein abgebrochener Flug zählt wie eine Außenlandung, auch wenn die Seite dabei neu geladen wurde.
 */
export interface Trip {
  seed: number;
  level: Level;
  /** Der erste Tag ist 1. */
  day: number;
  /** Nächster möglicher Start, in Sekunden seit Tagesbeginn */
  time: number;
  /** Nummer in STAGES, dahinter ist die Reise geschafft */
  stage: number;
  /** Schon erreichter Platz dieser Etappe, 0 = ihr Anfang */
  field: number;
  /** An diesem Tag hat die Etappe begonnen. */
  since: number;
  log: StageLog[];
  /** Läuft gerade ein Flug, dann die Zahl der überflogenen Plätze */
  flight: number | null;
}

export interface StageLog {
  days: number;
  points: number;
}

export interface TripScore {
  days: number;
  points: number;
}

export interface LandingReport {
  kind: LandingKind | 'aborted';
  stage: Stage;
  reached: boolean;
  /** Dort steht das Flugzeug jetzt. */
  field: number;
  /** Zusätzlich verlorene Tage */
  lost: number;
  hour: number;
  /** Nur am Ziel */
  points: { stage: number; early: number; soft: number } | null;
}

const { secondsPerHour, startHour } = TUNING.day;
const timeAt = (hour: number) => (hour - startHour) * secondsPerHour;

/** Umdrehen, ans Seil hängen, wieder starten */
export const TURNAROUND = 0.5;
export const LAST_START = 18;
/** So lange braucht man für einen Abschnitt, und bis dahin sollte man unten sein. Gemessen mit Testpiloten. */
const HOURS_PER_LEG = 1.5;
const DAY_END = 19.5;
/** Knapp jede vierte Reise eines geübten Testpiloten ist so schnell, das Minimum sind neun Tage. */
export const SWIFT_DAYS = 11;
export const POINTS = { stage: 1000, perDay: 150, least: 100, soft: TUNING.scoring.softLandingPoints } as const;
/** Bis dahin bringt jede Minute einen Punkt. */
const EVENING = 20;
const LOST = { airfield: 0, outlanding: 1, aborted: 1, crash: 2 } as const;

export const newTrip = (seed: number, level: Level): Trip => ({ seed, level, day: 1, time: 0, stage: 0, field: 0, since: 1, log: [], flight: null });

export const isDone = (trip: Trip) => trip.stage >= STAGES.length;
export const canFly = (trip: Trip) => !isDone(trip) && trip.flight === null && trip.time <= timeAt(LAST_START);
export const startsAt = (trip: Trip) => hourAt(trip.time);
export const legsLeft = (trip: Trip) => STAGES[trip.stage].legs - trip.field;

/** So viele Plätze weit reicht der Rest des Tages noch. */
export const legsToday = (trip: Trip) => Math.min(legsLeft(trip), Math.max(1, Math.floor((DAY_END - startsAt(trip)) / HOURS_PER_LEG + 1e-6)));

export const score = (trip: Trip): TripScore => ({
  days: trip.log.reduce((sum, s) => sum + s.days, 0),
  points: trip.log.reduce((sum, s) => sum + s.points, 0),
});
/** Weniger Tage zählen mehr als Punkte. */
export const isBetter = (a: TripScore, b: TripScore | undefined) => !b || a.days < b.days || (a.days === b.days && a.points > b.points);

/** Der nächste Flug, noch am Boden. Jeder Tag bringt neue Luft, dieselbe Reise aber immer dieselbe. */
export function tripGame(trip: Trip): Game {
  const today = weatherOn(trip.seed, trip.day);
  const seed = Math.floor(hash(trip.seed, trip.day * 16 + trip.field, 800) * 1e9);
  const game = new Game(seed, today.kind, LEVELS[trip.level].rules, regionOn(REGIONS[STAGES[trip.stage].region], today));
  // Schon vor dem Start soll das Licht zur Uhrzeit passen.
  Object.assign(game.state, { time: trip.time, hour: startsAt(trip) });
  return game;
}

/** Ab jetzt zählt der Flug. */
export const takeOff = (trip: Trip): Trip => ({ ...trip, flight: 0 });
export const passFields = (trip: Trip, count: number): Trip => ({ ...trip, flight: count });

/** Übernachten oder auf besseres Wetter warten */
export const nextMorning = (trip: Trip): Trip => ({ ...trip, day: trip.day + 1, time: 0 });

function settle(trip: Trip, kind: LandingReport['kind'], ahead: number, hour: number, soft: boolean): { trip: Trip; report: LandingReport } {
  const stage = STAGES[trip.stage];
  const field = Math.min(stage.legs, trip.field + ahead);
  const reached = field === stage.legs;
  const lost = LOST[kind];
  const report: LandingReport = { kind, stage, reached, field, lost, hour, points: null };
  if (!reached) {
    const moved = { ...trip, field, flight: null };
    if (lost) return { trip: { ...moved, day: trip.day + 1 + lost, time: 0 }, report };
    return { trip: { ...moved, time: timeAt(hour + TURNAROUND) }, report };
  }
  const days = trip.day + lost - trip.since + 1;
  const points = {
    stage: Math.max(POINTS.least, POINTS.stage - POINTS.perDay * (days - 1)),
    early: kind === 'airfield' ? Math.max(0, Math.round((EVENING - hour) * 60)) : 0,
    soft: kind === 'airfield' && soft ? POINTS.soft : 0,
  };
  const morning = trip.since + days;
  return {
    trip: {
      ...trip, day: morning, time: 0, stage: trip.stage + 1, field: 0, since: morning, flight: null,
      log: [...trip.log, { days, points: points.stage + points.early + points.soft }],
    },
    report: { ...report, points },
  };
}

/** Wertet eine Landung. Wer über das Ziel hinausfliegt, hat es trotzdem erreicht. */
export function land(trip: Trip, game: Game, result: RunResult) {
  const ahead = result.surface === 'airfield' ? game.world.nearestAirfield(game.state.glider.x).index : result.airfields;
  return settle(trip, result.kind, ahead, result.hour, result.soft);
}

/** Bricht den laufenden Flug ab. */
export const abort = (trip: Trip) => settle(trip, 'aborted', trip.flight ?? 0, startHour, false);
