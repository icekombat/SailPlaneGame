import type { Plane } from '../config/planes';
import { TUNING } from '../config/tuning';
import type { Glider } from '../core/state';

/**
 * Macht aus den echten Kennzahlen eines Musters die Flugleistung im Spiel.
 *
 * Umgerechnet wird genau mit den Maßstäben der Anzeige: 1 km/h sind 4,8 Einheiten Fahrt, 1 m/s Steigen
 * oder Sinken sind 20 Einheiten. Fahrtmesser und Vario zeigen deshalb exakt die echte Polare.
 * Weil Senkrechtes im Spiel stärker vergrößert ist als Waagerechtes (20 zu 17,28 je m/s), kommt man
 * je Höhenmeter aber nur 0,864-mal so weit, wie die Gleitzahl sagt. Das gilt für alle gleich.
 *
 * Das Vereinsflugzeug (CLUB) bleibt bei den Werten aus TUNING.flight, darauf ist das Spiel abgestimmt.
 * An den Instrumenten entspricht das Gleitzahl 21 bei 96 km/h, etwas besser als ein Grunau Baby.
 */

const F = TUNING.flight;
const C = TUNING.circle;
export const SPEED = 1 / TUNING.display.speedToKmh;
export const CLIMB = 1 / TUNING.display.climbToMs;
/** Strecke je Höhe im Spiel, geteilt durch die echte Gleitzahl */
export const GLIDE = SPEED * 3.6 / CLIMB;

export interface Performance {
  bestSpeed: number;
  /** Gleitzahl im Maßstab des Spiels */
  bestGlide: number;
  /** Unterhalb von bestSpeed gemessene Polare. null = Formel des Vereinsflugzeugs */
  slow: { speed: number; sink: number; bend: number } | null;
  /** Sollfahrt bei voll gedrücktem Knüppel als Vielfaches von bestSpeed */
  pushRatio: number;
  /** So weit kommt man je Höhe beim Endanflug, mit Reserve für Sinken unterwegs */
  reach: number;
  /** Fahrt und Eigensinken im Kreis */
  circleSpeed: number;
  circleSink: number;
  exitSpeed: number;
  flaps?: true;
}

export const CLUB_PERFORMANCE: Performance = {
  bestSpeed: F.bestSpeed,
  bestGlide: F.bestGlide,
  slow: null,
  pushRatio: F.pushRatio,
  reach: F.bestGlide * 0.8,
  circleSpeed: C.speed,
  circleSink: C.sink,
  exitSpeed: C.exitSpeed,
};

export const performanceOf = (g: Glider) => g.plane ?? CLUB_PERFORMANCE;

/** Reserve des Vereinsflugzeugs beim Endanflug, ausgedrückt als Sinken der Luft */
const RESERVE = F.bestSpeed / (F.bestGlide * 0.8) - F.bestSpeed / F.bestGlide;
/** So steil kreist man ohne Wasser. */
const BANK_SIN = 0.5;
const MAX_BANK_SIN = 0.9;

/** Lastvielfaches im Kreis bei diesem Sinus der Schräglage */
const loadFactor = (sin: number) => 1 / Math.sqrt(1 - sin * sin);

/**
 * Flugleistung mit so viel Litern Wasser an Bord.
 *
 * Mehr Gewicht verschiebt die ganze Polare mit der Wurzel der Flächenbelastung: Jede Fahrt und das
 * Sinken dazu wachsen um denselben Faktor, die beste Gleitzahl bleibt gleich.
 */
export function polarOf(plane: Plane, water = 0): Performance {
  const { mass, glide, glideSpeed, sink, sinkSpeed } = plane.polar;
  const load = (mass + water) / mass;
  const k = Math.sqrt(load);
  const bestSpeed = glideSpeed * SPEED * k;
  const slowSpeed = sinkSpeed * SPEED * k;
  const slowSink = sink * CLIMB * k;
  const bestGlide = glide * GLIDE;
  const bestSink = bestSpeed / bestGlide;
  // Der Kreis im Spiel ist immer gleich groß. Wer schwerer ist, muss darin steiler liegen.
  const n = loadFactor(Math.min(MAX_BANK_SIN, BANK_SIN * load));
  return {
    bestSpeed,
    bestGlide,
    // Der Exponent sorgt dafür, dass die Kurve bei bestSpeed ohne Knick in die obere übergeht.
    slow: { speed: slowSpeed, sink: slowSink, bend: (bestSpeed - slowSpeed) / (bestGlide * (bestSink - slowSink)) },
    pushRatio: Math.min(F.pushRatio, plane.vne / (glideSpeed * k)),
    reach: bestSpeed / (bestSink + RESERVE),
    circleSpeed: slowSpeed * Math.sqrt(n),
    circleSink: slowSink * n ** 1.5,
    exitSpeed: (C.exitSpeed / F.bestSpeed) * bestSpeed,
    ...(plane.flaps ? { flaps: true as const } : {}),
  };
}

/**
 * Widerstand geteilt durch Gewicht ohne Klappen, also Eigensinken je Fahrt.
 * Ab bestSpeed gilt die übliche Näherung mit quadratischem Widerstand. Darunter liegt die Kurve genau
 * auf dem geringsten Sinken aus dem Datenblatt, noch langsamer steigt der induzierte Widerstand.
 */
export function glideDrag(p: Performance, speed: number): number {
  const r = speed / p.bestSpeed;
  if (!p.slow || r >= 1) return (r * r + 1 / (r * r)) / (2 * p.bestGlide);
  const { speed: v, sink, bend } = p.slow;
  if (speed >= v) return (sink + (p.bestSpeed / p.bestGlide - sink) * ((speed - v) / (p.bestSpeed - v)) ** bend) / speed;
  const q = speed / v;
  return (sink * (q ** 3 + 3 / q)) / 4 / speed;
}
