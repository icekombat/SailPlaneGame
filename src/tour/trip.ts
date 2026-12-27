import { hourAt } from '../air/day';
import { LEVELS, type Level } from '../config/levels';
import { REGIONS } from '../config/regions';
import { TUNING } from '../config/tuning';
import { Game } from '../core/game';
import { hash } from '../core/random';
import type { LandingKind, RunResult } from '../core/state';
import type { Route } from '../world/route';
import { regionOn, weatherOn, type DayWeather } from './forecast';
import { FORKS, legsBefore, stageAt, STAGES, type Fork, type Stage, type StageId } from './stages';

/**
 * Regeln des Deutschlandflugs. Eine Reise ist ein einfacher Wert, jede Funktion liefert einen neuen.
 *
 * - Die Etappen gehen ohne Schnitt ineinander über. Ein Etappenziel ist erreicht, sobald man es überfliegt
 *   oder dort landet, und man darf gleich weiterfliegen.
 * - Wer auf einem Platz landet, macht Feierabend und startet am nächsten Morgen dort.
 *   Nur wer gleich wieder am Startplatz aufsetzt, darf es am selben Tag noch einmal versuchen.
 * - Nach Außenlandung und Bruch holt der Anhänger das Flugzeug zum letzten überflogenen Platz.
 *   Das kostet einen Tag extra, nach einem Bruch zwei.
 * - Ein abgebrochener Flug zählt wie eine Außenlandung, auch wenn die Seite dabei neu geladen wurde.
 * - Das Wetter gehört zum Tag, nicht zur Gegend.
 */
export interface Trip {
  seed: number;
  level: Level;
  /** Der erste Tag ist 1. */
  day: number;
  /** Nächster möglicher Start, in Sekunden seit Tagesbeginn */
  time: number;
  /** Nummer der Etappe, hinter der letzten ist die Reise geschafft */
  stage: number;
  /** Schon erreichter Platz dieser Etappe, 0 = ihr Anfang */
  field: number;
  /** Erster Tag, der noch keiner Etappe zugerechnet ist */
  since: number;
  log: StageLog[];
  /** Läuft gerade ein Flug, dann die Zahl der überflogenen Plätze */
  flight: number | null;
  /** So viele davon stecken schon in `stage` und `field`. Ältere Spielstände kennen das nicht. */
  counted?: number;
  /** Gewählte andere Wege an den Abzweigungen */
  way?: StageId[];
}

export interface StageLog {
  days: number;
  points: number;
}

export interface TripScore {
  days: number;
  points: number;
}

/** Ein erreichtes Etappenziel und seine Wertung */
export interface Arrival {
  stage: Stage;
  /** 0, wenn schon am selben Tag ein Ziel erreicht wurde */
  days: number;
  points: { stage: number; early: number; soft: number };
}

export interface LandingReport {
  kind: LandingKind | 'aborted';
  /** Die zuletzt erreichte Etappe, sonst die laufende */
  stage: Stage;
  reached: boolean;
  /** Dort steht das Flugzeug jetzt. */
  field: number;
  /** Zusätzlich verlorene Tage */
  lost: number;
  hour: number;
  /** Ziele, die erst mit dieser Landung zählen */
  arrivals: Arrival[];
  points: Arrival['points'] | null;
}

const { secondsPerHour, startHour } = TUNING.day;
const timeAt = (hour: number) => (hour - startHour) * secondsPerHour;

/** Umdrehen, ans Seil hängen, wieder starten */
export const TURNAROUND = 0.5;
export const LAST_START = 18;
/** So lange braucht man für einen Abschnitt, und bis dahin sollte man unten sein. Gemessen mit Testpiloten. */
const HOURS_PER_LEG = 1.5;
const DAY_END = 19.5;
/** Knapp jede dritte Reise eines geübten Testpiloten ist so schnell: gemessen an 16 Reisen, die schnellste brauchte acht Tage. */
export const SWIFT_DAYS = 10;
export const POINTS = { stage: 1000, perDay: 150, least: 100, soft: TUNING.scoring.softLandingPoints } as const;
/** Bis dahin bringt jede Minute einen Punkt. */
const EVENING = 20;
const LOST = { airfield: 0, outlanding: 1, aborted: 1, crash: 2 } as const;

export const newTrip = (seed: number, level: Level): Trip => ({ seed, level, day: 1, time: 0, stage: 0, field: 0, since: 1, log: [], flight: null });

export const isDone = (trip: Trip) => trip.stage >= STAGES.length;
/** Die laufende Etappe, nach dem Ende die letzte */
export const stageOf = (trip: Trip) => stageAt(trip.way, Math.min(trip.stage, STAGES.length - 1));
export const canFly = (trip: Trip) => !isDone(trip) && trip.flight === null && trip.time <= timeAt(LAST_START);
export const startsAt = (trip: Trip) => hourAt(trip.time);
export const legsLeft = (trip: Trip) => stageOf(trip).legs - trip.field;
/** So viele Plätze liegen schon hinter einem. */
export const position = (trip: Trip) => legsBefore(trip.stage) + trip.field;

/** So viele Plätze dieser Etappe reicht der Rest des Tages noch. */
export const legsToday = (trip: Trip) => Math.min(legsLeft(trip), Math.max(1, Math.floor((DAY_END - startsAt(trip)) / HOURS_PER_LEG + 1e-6)));

/** Die nächsten Abzweigungen, über die man noch entscheiden kann */
export const openForks = (trip: Trip): Fork[] =>
  FORKS.filter((f) => (f.slot > trip.stage || (f.slot === trip.stage && trip.field === 0)) && f.slot <= trip.stage + 2).slice(0, 2);

/** Wählt an einer noch offenen Abzweigung den Weg zu dieser Etappe. */
export function choose(trip: Trip, id: StageId): Trip {
  const fork = openForks(trip).find((f) => f.other.id === id || STAGES[f.slot].id === id);
  if (!fork || trip.flight !== null) return trip;
  const way = (trip.way ?? []).filter((other) => other !== fork.other.id);
  if (id === fork.other.id) way.push(id);
  const next = { ...trip };
  if (way.length) next.way = way;
  else delete next.way;
  return next;
}

export const score = (trip: Trip): TripScore => ({
  days: trip.log.reduce((sum, s) => sum + s.days, 0),
  points: trip.log.reduce((sum, s) => sum + s.points, 0),
});
/** Weniger Tage zählen mehr als Punkte. */
export const isBetter = (a: TripScore, b: TripScore | undefined) => !b || a.days < b.days || (a.days === b.days && a.points > b.points);

/** Alle Gegenden vom Standort bis zum Ende der Reise. Die hinter einem gehört dazu, damit der Übergang stimmt. */
function routeAhead(trip: Trip, today: DayWeather): Route {
  const at = position(trip);
  const first = Math.max(0, Math.min(trip.stage, STAGES.length - 1) - 1);
  return STAGES.slice(first).map((_, i) => ({ region: regionOn(REGIONS[stageAt(trip.way, first + i).region], today), from: legsBefore(first + i) - at }));
}

/** Der nächste Flug, noch am Boden. Jeder Tag bringt neue Luft, dieselbe Reise aber immer dieselbe. */
export function tripGame(trip: Trip): Game {
  const today = weatherOn(trip.seed, trip.day);
  const seed = Math.floor(hash(trip.seed, trip.day * 64 + position(trip), 800) * 1e9);
  const game = new Game(seed, today.kind, LEVELS[trip.level].rules, routeAhead(trip, today));
  // Schon vor dem Start soll das Licht zur Uhrzeit passen.
  Object.assign(game.state, { time: trip.time, hour: startsAt(trip) });
  return game;
}

/** Ab jetzt zählt der Flug. */
export const takeOff = (trip: Trip): Trip => ({ ...trip, flight: 0, counted: 0 });

/** Wertet ein erreichtes Ziel. `day` ist der Tag, der dafür zählt. */
function arrive(trip: Trip, day: number, hour: number, early: boolean, soft: boolean): { trip: Trip; arrival: Arrival } {
  const stage = stageOf(trip);
  const days = Math.max(0, day - trip.since + 1);
  const points = {
    stage: Math.max(POINTS.least, POINTS.stage - POINTS.perDay * (Math.max(1, days) - 1)),
    early: early ? Math.max(0, Math.round((EVENING - hour) * 60)) : 0,
    soft: soft ? POINTS.soft : 0,
  };
  return {
    trip: { ...trip, stage: trip.stage + 1, field: 0, since: trip.since + days, log: [...trip.log, { days, points: points.stage + points.early + points.soft }] },
    arrival: { stage, days, points },
  };
}

/** Im Flug an Plätzen vorbei. `count` zählt alle seit dem Start. */
export function pass(trip: Trip, count: number, hour: number = startHour): { trip: Trip; arrivals: Arrival[] } {
  const arrivals: Arrival[] = [];
  let next: Trip = { ...trip, flight: count, counted: count };
  for (let n = trip.counted ?? 0; n < count && !isDone(next); n++) {
    next = { ...next, field: next.field + 1 };
    if (next.field < stageOf(next).legs) continue;
    const made = arrive(next, next.day, hour, true, false);
    next = made.trip;
    arrivals.push(made.arrival);
  }
  return { trip: next, arrivals };
}
export const passFields = (trip: Trip, count: number, hour?: number): Trip => pass(trip, count, hour).trip;

/** Übernachten oder auf besseres Wetter warten */
export const nextMorning = (trip: Trip): Trip => ({ ...trip, day: trip.day + 1, time: 0 });

/** `airfields`: alle Plätze, die dieser Flug hinter sich gebracht hat */
function settle(trip: Trip, kind: LandingReport['kind'], airfields: number, hour: number, soft: boolean): { trip: Trip; report: LandingReport } {
  const lost = LOST[kind];
  const arrivals: Arrival[] = [];
  let next: Trip = { ...trip };
  const more = airfields - (trip.counted ?? 0);
  for (let n = 0; n < more && !isDone(next); n++) {
    next = { ...next, field: next.field + 1 };
    if (next.field < stageOf(next).legs) continue;
    // Am Ziel selbst gehen die verlorenen Tage noch auf diese Etappe, darüber hinaus auf die nächste.
    const here = n === more - 1;
    const made = arrive(next, next.day + (here ? lost : 0), hour, !here || kind === 'airfield', here && kind === 'airfield' && soft);
    next = made.trip;
    arrivals.push(made.arrival);
  }
  next.flight = null;
  delete next.counted;
  if (kind === 'airfield' && airfields === 0) next.time = timeAt(hour + TURNAROUND);
  else Object.assign(next, { day: trip.day + 1 + lost, time: 0 });
  const last = arrivals[arrivals.length - 1];
  return { trip: next, report: { kind, stage: last?.stage ?? stageOf(next), reached: !!last, field: next.field, lost, hour, arrivals, points: last?.points ?? null } };
}

/** Wertet eine Landung. */
export function land(trip: Trip, game: Game, result: RunResult) {
  const ahead = result.surface === 'airfield' ? game.world.nearestAirfield(game.state.glider.x).index : result.airfields;
  return settle(trip, result.kind, ahead, result.hour, result.soft);
}

/** Bricht den laufenden Flug ab. */
export const abort = (trip: Trip) => settle(trip, 'aborted', trip.flight ?? 0, startHour, false);
