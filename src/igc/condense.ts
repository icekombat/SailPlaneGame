import { TUNING } from '../config/tuning';
import { clamp } from '../core/math';
import type { FlightAnalysis } from './analyse';

/**
 * Verdichtet einen echten Flug auf das Maß des Spiels.
 *
 * Die Maßstäbe stammen aus dem Spiel selbst: Eine Flugstunde dauert `secondsPerHour` Sekunden, und die
 * angezeigten km/h entsprechen echten, wenn acht echte Kilometer auf einen Spielkilometer kommen.
 * Reisegeschwindigkeit und Anteil des Kreisens bleiben so erhalten. Höhen bleiben Meter, darum passt
 * in dieselbe Zeit nur etwa jeder achte Bart: Kleine Wechsel zwischen Steigen und Gleiten werden
 * zusammengelegt, die tiefsten und höchsten Stellen bleiben zu ihrer Tageszeit stehen.
 *
 * Das Ergebnis kennt weder Koordinaten noch Gelände. Auf eine Strecke bringt es erst `replay`.
 */
export interface Leg {
  /** Geradeausflug: Spielsekunden und Meter auf der Spielstrecke */
  glide: number;
  way: number;
  /** Höhen über dem Startplatz am Ende des Gleitens und nach dem Steigen */
  low: number;
  high: number;
  /** Spielsekunden im Kreis, 0 = im Geradeausflug gestiegen (Hang, Welle, Wolkenstraße) */
  circle: number;
}

export interface FlightPlan {
  legs: Leg[];
  /** Vom letzten Steigen bis zur Landung */
  final: { glide: number; way: number };
  /** Größte Höhe über dem Startplatz */
  top: number;
}

/** Echte Meter je Spielmeter, damit die angezeigten km/h stimmen: 8 */
export const WAY_SCALE = 3600 / TUNING.day.secondsPerHour * TUNING.display.speedToKmh / 3.6;

/** Kurze Flüge werden gestreckt, sehr lange gestaucht, damit es ein Rennen über einen Spieltag wird. */
const SHORTEST = 150;
const LONGEST = 200;
/** Mittlere Geschwindigkeit im Spiel: Bis `EASY` gilt die echte, darüber nähert sie sich `TOP`. */
const EASY = 370;
const TOP = 440;
const SLOWEST = 230;
/** So schnell gleitet der Geist höchstens und mindestens. */
export const GLIDE = { min: 330, max: 740 } as const;
/** So lange dauert ein Steigen ungefähr, das man im Spiel gut erkennt */
const CLIMB_SECONDS = 7;
/** Länger am selben Fleck zu kreisen wäre im Spiel nur noch langweilig. */
const LONGEST_CLIMB = 14;
/** Kleineres Auf und Ab ist nur Unruhe in der Luft. */
const RIPPLE = 60;

const fair = (speed: number) => (speed <= EASY ? Math.max(SLOWEST, speed) : EASY + (TOP - EASY) * (1 - Math.exp(-(speed - EASY) / (TOP - EASY))));

/** Abwechselnd tiefe und hohe Stellen, vom Ausklinken bis zur Landung. */
function extremes(alt: number[]): number[] {
  const turns = [0];
  let candidate = 0;
  let up: boolean | null = null;
  for (let i = 1; i < alt.length; i++) {
    const last = turns[turns.length - 1];
    if (up === null) {
      if (Math.abs(alt[i] - alt[last]) >= RIPPLE) [up, candidate] = [alt[i] > alt[last], i];
    } else if (up ? alt[i] > alt[candidate] : alt[i] < alt[candidate]) candidate = i;
    else if (Math.abs(alt[i] - alt[candidate]) >= RIPPLE) {
      turns.push(candidate);
      [up, candidate] = [!up, i];
    }
  }
  if (candidate > turns[turns.length - 1]) turns.push(candidate);
  if (turns[turns.length - 1] < alt.length - 1) turns.push(alt.length - 1);
  return turns;
}

/** Legt die kleinsten Höhenwechsel zusammen, bis höchstens `count` Steigphasen übrig sind. */
function simplify(turns: number[], alt: number[], count: number): number[] {
  const list = [...turns];
  const rises = () => list.filter((i, k) => k > 0 && alt[i] > alt[list[k - 1]]).length;
  while (list.length > 2 && rises() > count) {
    let at = 1;
    let least = Infinity;
    for (let k = 0; k < list.length - 1; k++) {
      const swing = Math.abs(alt[list[k + 1]] - alt[list[k]]);
      if (swing < least) [least, at] = [swing, k];
    }
    // Start und Landung bleiben immer stehen.
    if (at === 0) list.splice(1, 1);
    else if (at === list.length - 2) list.splice(at, 1);
    else list.splice(at, 2);
  }
  return list;
}

export function condense(flight: FlightAnalysis): FlightPlan {
  const track = flight.track.slice(flight.release);
  const alt = track.map((f) => f.alt - flight.startAlt);
  // Bis zu jedem Punkt aufsummiert: Sekunden im Kreis und dabei gewonnene Höhe
  const circled = [0];
  const climbed = [0];
  for (let i = 1; i < track.length; i++) {
    const on = track[i].circling && track[i - 1].circling;
    circled.push(circled[i - 1] + (on ? track[i].t - track[i - 1].t : 0));
    climbed.push(climbed[i - 1] + (on ? alt[i] - alt[i - 1] : 0));
  }
  const end = track.length - 1;
  const real = track[end].t - track[0].t;
  const share = clamp(circled[end] / real, 0, 0.42);
  const total = clamp((real / 3600) * TUNING.day.secondsPerHour, SHORTEST, LONGEST);
  // Auch ohne einen einzigen Kreis soll das Auf und Ab zu sehen sein.
  const count = Math.max(1, Math.round((share * total) / CLIMB_SECONDS), Math.round(total / 25));
  const turns = simplify(extremes(alt), alt, count);

  interface Part { straight: number; metres: number; low: number; high: number; gain: number }
  const parts: Part[] = [];
  let from = 0;
  for (let k = 1; k < turns.length; k++) {
    const [low, high] = [turns[k - 1], turns[k]];
    if (alt[high] <= alt[low]) continue;
    const gain = alt[high] - alt[low];
    parts.push({
      straight: track[high].t - track[from].t - (circled[high] - circled[from]),
      metres: track[high].way - track[from].way,
      low: alt[low],
      high: alt[high],
      gain: climbed[high] - climbed[low] > 0.3 * gain ? gain : 0,
    });
    from = high;
  }
  const final = { straight: track[end].t - track[from].t - (circled[end] - circled[from]), metres: track[end].way - track[from].way };

  const gained = parts.reduce((sum, p) => sum + p.gain, 0);
  const circling = Math.min(share * total, LONGEST_CLIMB * parts.filter((p) => p.gain).length);
  const straight = Math.max(1, final.straight + parts.reduce((sum, p) => sum + p.straight, 0));
  const glides = [...parts, final].map((p) => Math.max(2, ((total - circling) * p.straight) / straight));
  // Echte Geschwindigkeit im Maßstab des Spiels. Unterschiede zwischen den Gleitstrecken bleiben in Grenzen erhalten.
  const goal = fair((flight.distance / WAY_SCALE / real) * (3600 / TUNING.day.secondsPerHour)) * total;
  const speeds = [...parts, final].map((p) => (p.straight > 0 ? p.metres / p.straight : 0));
  const waysAt = (factor: number) => speeds.map((v, i) => glides[i] * clamp(v * factor, GLIDE.min, GLIDE.max));
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  let [lo, hi] = [0, 1e4];
  for (let i = 0; i < 50; i++) {
    const middle = (lo + hi) / 2;
    if (sum(waysAt(middle)) < goal) lo = middle;
    else hi = middle;
  }
  const ways = waysAt(hi);
  return {
    legs: parts.map((p, i) => ({ glide: glides[i], way: ways[i], low: p.low, high: p.high, circle: gained ? (circling * p.gain) / gained : 0 })),
    final: { glide: glides[parts.length], way: ways[parts.length] },
    top: alt.reduce((a, b) => Math.max(a, b), 1),
  };
}

/** Wie lang und wie weit der Geist ungefähr fliegt, bevor eine Strecke feststeht. */
export function planSize({ legs, final }: FlightPlan): { seconds: number; metres: number } {
  return {
    seconds: legs.reduce((sum, l) => sum + l.glide + l.circle, final.glide),
    metres: legs.reduce((sum, l) => sum + l.way, final.way),
  };
}
