/** Wie die beiden Wolkenreihen im Bild zueinander stehen. Die eigene ist immer die große. */
import { lerp } from '../core/math';
import type { Camera } from './camera';

/** `depth`: 0 = eigene Reihe, 1 = die andere. Beim Wechsel dazwischen. */
export function depthOf(cam: Camera, depth: number): { size: number; alpha: number; drop: number } {
  return { size: lerp(1, 0.52, depth), alpha: lerp(1, 0.9, depth), drop: depth * cam.height * DROP };
}

/** So weit rückt die andere Reihe im Bild nach unten, zum Horizont hin, als Anteil der Höhe. Höher verschwände sie hinter den großen Wolken. */
const DROP = 0.17;

/** Reihen von hinten nach vorn, mit ihrem Abstand zur eigenen. Ohne zweite Reihe nur die gewohnte. */
export function rows(lanes: boolean, lane = 0): ReadonlyArray<{ lane: number; depth: number }> {
  if (!lanes) return [{ lane: 0, depth: 0 }];
  return [0, 1].map((l) => ({ lane: l, depth: Math.abs(l - lane) })).sort((a, b) => b.depth - a.depth);
}
