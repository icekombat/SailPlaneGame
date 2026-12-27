import { CLUB, PLANE_IDS, type PlaneChoice } from '../config/planes';

/** Reihenfolge in der Halle: vorn das Vereinsflugzeug, dann die Muster nach Leistung. */
export const ROW: readonly PlaneChoice[] = [CLUB, ...PLANE_IDS];

/** Freier Platz zwischen zwei Flugzeugen in Metern */
const GAP = 2.2;

/**
 * Mitten der Stellplätze in Metern. `halves` sind die halben Spannweiten,
 * `seen` ist der Anteil davon, den man von vorn sieht. So bleibt der Maßstab für alle gleich.
 */
export function stalls(halves: readonly number[], seen: number): number[] {
  const out = [0];
  for (let i = 1; i < halves.length; i++) out.push(out[i - 1] + (halves[i - 1] + halves[i]) * seen + GAP);
  return out;
}

export const clampIndex = (i: number) => Math.min(ROW.length - 1, Math.max(0, i));

export function nearest(centres: readonly number[], at: number): number {
  let best = 0;
  for (let i = 1; i < centres.length; i++) if (Math.abs(centres[i] - at) < Math.abs(centres[best] - at)) best = i;
  return best;
}

/**
 * Wohin es nach einem Wischen geht. `at` ist die Stelle beim Loslassen in Metern,
 * `dragged` der Weg des Fingers in Pixeln (nach links negativ). Ein kurzer Wisch reicht für das Nachbarflugzeug.
 */
export function afterSwipe(centres: readonly number[], from: number, at: number, dragged: number): number {
  const there = nearest(centres, at);
  if (there !== from || Math.abs(dragged) < 40) return there;
  return clampIndex(from - Math.sign(dragged));
}

/** Gleitzahl als Strecke: Aus 1.000 m Höhe so viele Kilometer weit */
export const reachKm = (glide: number) => Math.round(glide);
