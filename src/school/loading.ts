import { PLANES, waterFor } from '../config/planes';
import { REGIONS } from '../config/regions';
import { polarSink } from '../flight/flight';
import { CLIMB, polarOf } from '../flight/polar';
import { told, type WorkshopLesson } from './lesson';

export const loading: WorkshopLesson = {
  ...told('loading'),
  kind: 'workshop',
  success: 'Du weißt jetzt, wie du für jeden Tag packst.',
  weather: 'cumulus',
  seed: 7,
  region: REGIONS.heide,
};

/** Zweimal dasselbe Flugzeug, einmal ohne und einmal mit vollen Tanks */
export const PLANE = PLANES.discus;
export type Load = 'light' | 'heavy';
export const LOADS: readonly Load[] = ['light', 'heavy'];
export const performance = (load: Load) => polarOf(PLANE, load === 'heavy' ? waterFor(PLANE) : 0);

/** Ein Stück Flug: Strecke und Höhe in Metern, Dauer in Spielsekunden */
export interface Leg {
  kind: 'glide' | 'climb';
  seconds: number;
  x0: number;
  x1: number;
  h0: number;
  h1: number;
}

/** So hoch starten die Rennen und so hoch dreht man die Aufwinde aus */
export const HEIGHT = 420;

/** Steigen im Kreis in Metern je Spielsekunde. `lift` ist das Steigen der Luft in m/s. */
export const climbRate = (load: Load, lift: number) => lift * CLIMB - performance(load).circleSink;

/** Die beste Fahrt zwischen zwei Aufwinden (MacCready), höchstens so schnell, wie man im Spiel drücken kann */
export function cruise(load: Load, lift: number) {
  const p = performance(load);
  const climb = climbRate(load, lift);
  let best = { speed: p.bestSpeed, sink: polarSink(p.bestSpeed, 0, p), average: 0 };
  for (let speed = p.bestSpeed; speed <= p.bestSpeed * p.pushRatio; speed += p.bestSpeed / 200) {
    const sink = polarSink(speed, 0, p);
    const average = (speed * Math.max(0, climb)) / (Math.max(0, climb) + sink);
    if (average > best.average) best = { speed, sink, average };
  }
  return best;
}

const glideLeg = (x0: number, x1: number, h0: number, speed: number, sink: number): Leg =>
  ({ kind: 'glide', seconds: (x1 - x0) / speed, x0, x1, h0, h1: h0 - ((x1 - x0) * sink) / speed });

/** Rennen 1: beide gleiten von derselben Höhe, so weit wie die Höhe reicht */
export const GLIDE_DISTANCE = 7000;
export function glideRace(load: Load): Leg[] {
  const p = performance(load);
  return [glideLeg(0, GLIDE_DISTANCE, HEIGHT, p.bestSpeed, polarSink(p.bestSpeed, 0, p))];
}

/** Rennen 2 und der schwache Tag: Aufwinde dieser Stärke in m/s */
export const WEAK_LIFT = 2;

/** Rennen 2: beide kreisen im selben Aufwind von unten nach oben */
export function climbRace(load: Load): Leg[] {
  return [{ kind: 'climb', seconds: HEIGHT / climbRate(load, WEAK_LIFT), x0: 0, x1: 0, h0: 0, h1: HEIGHT }];
}

export interface Day {
  id: 'weak' | 'strong';
  /** Steigen der Luft im Aufwind in m/s */
  lift: number;
  thermals: number;
  /** Womit man zuerst an der Fahne ist */
  best: Load;
}

export const DAYS: readonly [Day, Day] = [
  { id: 'weak', lift: WEAK_LIFT, thermals: 2, best: 'light' },
  { id: 'strong', lift: 6, thermals: 5, best: 'heavy' },
];

export const COURSE = 12_000;

/** Bis zur Fahne: gleiten, im Aufwind wieder ganz nach oben kreisen, und so weiter */
export function dayRace(load: Load, day: Day): Leg[] {
  const { speed, sink } = cruise(load, day.lift);
  const part = COURSE / (day.thermals + 1);
  const legs: Leg[] = [];
  for (let i = 0; i <= day.thermals; i++) {
    const glide = glideLeg(i * part, (i + 1) * part, HEIGHT, speed, sink);
    legs.push(glide);
    if (i === day.thermals) break;
    legs.push({ kind: 'climb', seconds: (HEIGHT - glide.h1) / climbRate(load, day.lift), x0: glide.x1, x1: glide.x1, h0: glide.h1, h1: HEIGHT });
  }
  return legs;
}

export const duration = (legs: readonly Leg[]) => legs.reduce((sum, leg) => sum + leg.seconds, 0);

/** Wo ein Flugzeug nach so vielen Spielsekunden ist. `spent` zählt die Zeit im laufenden Stück. */
export function positionAt(legs: readonly Leg[], seconds: number) {
  let spent = Math.max(0, seconds);
  let i = 0;
  while (i < legs.length - 1 && spent > legs[i].seconds) spent -= legs[i++].seconds;
  const leg = legs[i];
  const done = i === legs.length - 1 && spent >= leg.seconds;
  const k = Math.min(1, spent / leg.seconds);
  return { x: leg.x0 + (leg.x1 - leg.x0) * k, h: leg.h0 + (leg.h1 - leg.h0) * k, leg, spent, done };
}
