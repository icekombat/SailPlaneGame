import { TUNING } from '../config/tuning';
import { clamp } from '../core/math';
import type { Glider } from '../core/state';
import type { World } from '../world/world';

const L = TUNING.landing;

/** So weit kommt man noch, wenn man ab jetzt die Klappen voll zieht und am Ende abfängt. */
export const brakeDistance = (height: number) => height * L.brakeReach + L.flare * clamp(height / 70, 0, 1);

/**
 * Kommt man auf dem nächsten Platz auf, wenn man jetzt die Klappen zieht?
 * `soon`: noch zu weit weg, `late`: man schießt über die Bahn hinaus.
 */
export function landingWindow(g: Glider, world: World): 'soon' | 'now' | 'late' | null {
  const field = world.nextAirfield(g.x);
  if (field.index === 0) return null;
  // An beiden Bahnenden bleibt Reserve für Reaktionszeit, Sinken und Aufwind unterwegs.
  const touchdown = g.x + brakeDistance(g.alt - world.heightAt(field.x));
  if (touchdown > field.x + field.halfLength - 400) return 'late';
  return touchdown > field.x - field.halfLength + 250 ? 'now' : 'soon';
}
