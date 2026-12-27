/** Was die nächsten Bärte taugen, wenn man dort ankommt: für die Warnung voraus. */
import type { Air } from './air';
import { USABLE } from './fair';
import { streetAt } from './streets';

/** So schnell kommt ein gemütlicher Flug geradeaus voran */
const PACE = 350;
const REACH = 9000;
/** Ein einzelner toter Bart ist normal, ab zwei hintereinander lohnt sich Höhe. */
const WORTH = 2;

/** So weit ohne tragenden Bart ist auch ohne zerfallende Wolken eine Flaute */
const FAR = 6500;

/** Was bis zum nächsten tragenden Bart kommt: zerfallende Bärte und die Strecke dorthin. */
export function lullAhead(air: Air, x: number, time: number): { dead: number; metres: number } {
  let dead = 0;
  for (const t of air.thermalsBetween(x + 400, x + REACH)) {
    if (air.stage(t, time + (t.x - x) / PACE).lift >= USABLE) return { dead, metres: t.x - x };
    dead++;
  }
  return { dead, metres: REACH };
}

export function warningAhead(air: Air, x: number, time: number): string | null {
  // Unter der Wolkenstraße trägt es auch ohne Bärte.
  if (air.weather !== 'blue' && streetAt(air.world, x + 2000)) return null;
  const { dead, metres } = lullAhead(air, x, time);
  if (dead >= WORTH && air.weather !== 'blue') return `Voraus zerfallen ${dead === 2 ? 'zwei' : 'mehrere'} Wolken. Nimm Höhe mit.`;
  return dead >= WORTH || metres > FAR ? 'Voraus trägt eine Weile nichts. Nimm Höhe mit.' : null;
}
