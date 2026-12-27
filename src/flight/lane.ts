/** Wechsel zwischen den beiden Wolkenreihen. */
import { TUNING } from '../config/tuning';
import { clamp } from '../core/math';
import type { Glider } from '../core/state';

const L = TUNING.lane;

export const switching = (g: Glider) => (g.lane ?? 0) !== (g.laneTarget ?? 0);

/** Darf man jetzt zur anderen Reihe? `height`: über Grund */
export const maySwitch = (g: Glider, height: number) => height >= L.minHeight && g.stall <= 0;

export function startSwitch(g: Glider): void {
  g.laneTarget = 1 - (g.laneTarget ?? 0);
}

/**
 * Ein Schritt quer: Er kommt nach dem gewöhnlichen Schritt geradeaus. Die Kurve kostet etwas Strecke
 * und Höhe. `from` ist der Ort davor.
 */
export function stepSwitch(g: Glider, from: number, dt: number): void {
  if (!switching(g)) return;
  const target = g.laneTarget ?? 0;
  const lane = g.lane ?? 0;
  g.lane = clamp(target, lane - dt / L.seconds, lane + dt / L.seconds);
  g.x = from + (g.x - from) * (1 - L.detour);
  g.alt -= L.sink * dt;
  g.vario -= L.sink;
  g.bank = Math.sin(Math.PI * g.lane) * 0.6;
}
