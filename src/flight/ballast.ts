import { waterFor, type Plane } from '../config/planes';
import type { Controls, Glider } from '../core/state';
import { polarOf } from './polar';

/** So lange läuft ein voller Tank aus. In echt sind es wenige Minuten, hier vergeht der Tag schneller. */
export const DUMP_SECONDS = 4;

/** Macht ein Flugzeug mit diesem Muster startklar. */
export function equip(g: Glider, plane: Plane, wet: boolean): void {
  g.water = wet ? waterFor(plane) : 0;
  g.plane = polarOf(plane, g.water);
}

/** Öffnet oder schließt auf Wunsch die Ventile und lässt Wasser ab. */
export function stepBallast(g: Glider, plane: Plane, controls: Controls, dt: number): void {
  if (!g.water) return;
  if (controls.dump) g.dumping = !g.dumping;
  if (!g.dumping) return;
  g.water = Math.max(0, g.water - (waterFor(plane) / DUMP_SECONDS) * dt);
  if (g.water === 0) g.dumping = false;
  g.plane = polarOf(plane, g.water);
}
