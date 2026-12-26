import { TUNING } from '../config/tuning';
import { clamp } from '../core/math';
import { arrivalHeight } from './flight';
import { CLUB_PERFORMANCE, performanceOf } from './polar';
import type { Glider } from '../core/state';
import type { World } from '../world/world';

const L = TUNING.landing;

/** Wie viele Meter bis `reach` voraus zum Überfliegen des Geländes fehlen. Negativ = so viel Luft bleibt. */
export function missingHeight(g: Glider, world: World, reach: number, margin = 60): number {
  let missing = -Infinity;
  for (let d = 100; d <= reach; d += 100) missing = Math.max(missing, margin - arrivalHeight(g, d, world.heightAt(g.x + d)));
  return missing;
}

/** Steilheit des Gleitwegs mit vollen Klappen */
const steepness = (bestGlide: number) => TUNING.flight.brakeDrag + 1 / bestGlide;

/** So weit kommt man noch, wenn man ab jetzt die Klappen voll zieht und am Ende abfängt. */
export const brakeDistance = (height: number, { bestSpeed, bestGlide } = CLUB_PERFORMANCE) =>
  height * L.brakeReach * (steepness(CLUB_PERFORMANCE.bestGlide) / steepness(bestGlide)) +
  L.flare * (bestSpeed / CLUB_PERFORMANCE.bestSpeed) * clamp(height / 70, 0, 1);

/**
 * Kommt man auf dem nächsten Platz auf, wenn man jetzt die Klappen zieht?
 * `soon`: noch zu weit weg, `late`: man schießt über die Bahn hinaus.
 */
export function landingWindow(g: Glider, world: World): 'soon' | 'now' | 'late' | null {
  const field = world.nextAirfield(g.x);
  if (field.index === 0) return null;
  // An beiden Bahnenden bleibt Reserve für Reaktionszeit, Sinken und Aufwind unterwegs.
  const touchdown = g.x + brakeDistance(g.alt - world.heightAt(field.x), performanceOf(g));
  if (touchdown > field.x + field.halfLength - 400) return 'late';
  return touchdown > field.x - field.halfLength + 250 ? 'now' : 'soon';
}
