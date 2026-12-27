import { TUNING } from '../config/tuning';
import { polarSink } from './flight';
import { CLIMB, SPEED, type Performance } from './polar';

/**
 * Die Kurve „Tempo gegen Sinken“ zum Zeichnen, in echten Einheiten: km/h und m/s.
 * Jeder Punkt kommt aus derselben Rechnung, mit der auch geflogen wird.
 */

export interface CurvePoint {
  speed: number;
  sink: number;
}

export interface Curve {
  /** Von langsam nach schnell, so weit, wie man im Spiel ziehen und drücken kann */
  points: CurvePoint[];
  /** Hier kommt man am weitesten */
  far: CurvePoint;
  /** Hier sinkt man am wenigsten und bleibt am längsten oben */
  long: CurvePoint;
}

export const pointAt = (p: Performance, kmh: number): CurvePoint => ({ speed: kmh, sink: polarSink(kmh * SPEED, 0, p) / CLIMB });

/** Kilometer, die man aus 1.000 m Höhe in ruhiger Luft weit kommt */
export const kilometres = (p: CurvePoint) => p.speed / 3.6 / p.sink;

const STEPS = 240;

export function curveOf(p: Performance): Curve {
  const best = p.bestSpeed / SPEED;
  const from = best * TUNING.flight.pullRatio;
  const to = best * p.pushRatio;
  const points = Array.from({ length: STEPS + 1 }, (_, i) => pointAt(p, from + ((to - from) * i) / STEPS));
  let far = points[0];
  let long = points[0];
  for (const point of points) {
    if (kilometres(point) > kilometres(far)) far = point;
    if (point.sink < long.sink) long = point;
  }
  return { points, far, long };
}

/** So viel zeigt eine Zeichnung: Tempo bis `speed` km/h, Sinken bis `sink` m/s */
export interface Range {
  speed: number;
  sink: number;
}
/** Tiefer als so wird nicht gezeichnet. Darunter sinkt jedes Flugzeug ohnehin viel zu steil. */
export const DEEPEST = 3.5;

/** Ein Bereich, in den alle diese Kurven passen. Die schnelle Seite steht in 20er-Schritten. */
export function rangeFor(curves: readonly Curve[]): Range {
  const fastest = Math.max(0, ...curves.map((c) => clip(c.points, DEEPEST).at(-1)!.speed));
  return { speed: Math.ceil((fastest * 1.03) / 20) * 20, sink: DEEPEST };
}

/** Die Kurve endet dort, wo sie unten aus dem Bild läuft. */
export function clip(points: readonly CurvePoint[], sink: number): CurvePoint[] {
  const out: CurvePoint[] = [];
  for (const point of points) {
    const last = out.at(-1);
    if (point.sink > sink && last) {
      const k = (sink - last.sink) / (point.sink - last.sink);
      out.push({ speed: last.speed + (point.speed - last.speed) * k, sink });
      break;
    }
    out.push(point);
  }
  return out;
}
