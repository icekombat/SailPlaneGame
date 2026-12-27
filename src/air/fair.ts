/**
 * „Fair statt Pech“: Ein Tag darf schwer sein, aber nicht ausweglos.
 *
 * Höchstens zwei Aufwindzellen hintereinander dürfen tot sein oder fehlen, wenn man dort ankommt.
 * Wann man ankommt, hängt vom Piloten ab. Geprüft wird deshalb ein Zeitfenster, von schnell bis
 * gemächlich. Alles hängt nur von Seed, Ort und Startzeit ab.
 */
import { TUNING } from '../config/tuning';

/** Weg je Sekunde ab dem Start, Kreisen eingerechnet, vom schnellen zum gemächlichen Flug */
const PACES = [430, 350, 290, 240] as const;
/** So lange dauern Windenstart und Ausklinken */
const LAUNCH = 4;

/** Wann die verschieden schnellen Piloten bei `x` sind, in Sekunden seit Tagesbeginn */
export const arrivals = (x: number, started: number): number[] =>
  PACES.map((pace) => started + LAUNCH + Math.max(0, x - TUNING.world.startX) / pace);

/** Ab diesem Anteil der vollen Stärke lohnt sich der Bart */
export const USABLE = 0.5;

/** Abschnitt des Lebenslaufs, in dem ein Bart sicher trägt, siehe `LIFE` in air.ts */
const ALIVE = { from: 0.1, to: 0.6 };
/** Spielraum vor und nach dem Zeitfenster, in Sekunden */
const MARGIN = 3;

/**
 * Lebenslauf, mit dem ein Bart während des ganzen Ankunftsfensters steht: so lang wie nötig,
 * aber nie kürzer als ausgewürfelt.
 */
export function freshFor(times: readonly number[], period: number): { period: number; offset: number } {
  const from = times[0] - MARGIN;
  const to = times[times.length - 1] + MARGIN;
  const long = Math.max(period, (to - from) / (ALIVE.to - ALIVE.from));
  return { period: long, offset: ALIVE.from - from / long };
}

/** Ist nach zwei schlechten Zellen auch diese für dasselbe Tempo schlecht? */
export const deadEnd = (bad: readonly boolean[], before: readonly boolean[] | undefined, earlier: readonly boolean[] | undefined) =>
  bad.some((b, i) => b && !!before?.[i] && !!earlier?.[i]);
