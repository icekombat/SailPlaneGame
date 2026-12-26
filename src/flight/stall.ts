import { TUNING } from '../config/tuning';
import type { Controls, Glider } from '../core/state';
import { stepFlight } from './flight';
import { performanceOf } from './polar';

const S = TUNING.stall;

/** 0..1: So stark schüttelt sich das Flugzeug, bevor die Strömung abreißt. */
export const buffet = (g: Glider) => (g.stall > 0 ? 1 : g.slow / S.warning);

/**
 * Geradeausflug, bei dem die Strömung abreißen kann. Liefert true im Augenblick des Abrisses.
 * Dicht über dem Boden gilt das nicht, dort wird mit gezogenem Knüppel gelandet.
 */
export function stepWithStall(g: Glider, controls: Controls, lift: number, height: number, dt: number): boolean {
  if (g.stall > 0) {
    // Die Nase fällt von selbst, der Knüppel hilft erst danach wieder.
    g.stall = Math.max(0, g.stall - dt);
    stepFlight(g, { ...controls, stick: -1 }, lift, dt);
    g.alt -= S.sink * dt;
    g.vario -= S.sink;
    return false;
  }
  stepFlight(g, controls, lift, dt);
  const slow = height > S.minHeight && g.speed < performanceOf(g).bestSpeed * S.ratio;
  g.slow = Math.max(0, g.slow + (slow ? dt : -2 * dt));
  if (g.slow < S.warning) return false;
  g.slow = 0;
  g.stall = S.seconds;
  return true;
}
