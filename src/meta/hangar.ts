import type { Level } from '../config/levels';
import { CLUB, isPlaneId, PLANE_IDS, PLANES, type Plane, type PlaneChoice } from '../config/planes';
import { bestAnywhere, load, save } from './storage';

const KEY = 'sailplane.plane';

/** Womit man im freien Flug startet */
export interface Aircraft {
  plane: PlaneChoice;
  /** Mit vollen Wassertanks. Merkt sich den Wunsch auch bei Mustern ohne Tanks. */
  wet: boolean;
}

export const CLUB_AIRCRAFT: Aircraft = { plane: CLUB, wet: false };

export function loadAircraft(): Aircraft {
  const stored = load(KEY) as Partial<Record<keyof Aircraft, unknown>> | null;
  return { plane: isPlaneId(stored?.plane) ? stored.plane : CLUB, wet: stored?.wet === true };
}

export const saveAircraft = (aircraft: Aircraft) => save(KEY, aircraft);

/** Daten des Musters, null beim Vereinsflugzeug. */
export const planeOf = (choice: PlaneChoice): Plane | null => (choice === CLUB ? null : PLANES[choice]);

export const planeName = (choice: PlaneChoice) => planeOf(choice)?.name ?? 'Vereinsflugzeug';

/** Der beste Flug dieser Stufe über alle Muster und womit er gelang. */
export function bestFlight(level: Level): { points: number; plane: PlaneChoice } {
  let best = { points: bestAnywhere(level), plane: CLUB as PlaneChoice };
  for (const plane of PLANE_IDS) {
    const points = bestAnywhere(level, plane);
    if (points > best.points) best = { points, plane };
  }
  return best;
}
