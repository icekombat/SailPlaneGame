/**
 * Wölbklappen: Sie ändern die Flügelform etwas. Passt die Stellung zum Flug, sinkt man ein wenig weniger,
 * passt sie nicht, ein wenig mehr. Nur Muster, die in echt welche haben.
 */
import { TUNING } from '../config/tuning';
import type { Glider } from '../core/state';
import { performanceOf } from './polar';

const W = TUNING.flaps;
/** 1: Kreisen (nach unten), 0: Gleiten, -1: Schnell (nach oben) */
export type Flap = -1 | 0 | 1;
/** Die Taste geht reihum: Gleiten, Kreisen, Schnell */
const NEXT: Record<Flap, Flap> = { 0: 1, 1: -1, [-1]: 0 };

export const nextFlap = (g: Glider): Flap => (g.flap = NEXT[g.flap ?? 0]);

/** Welche Stellung gerade passt */
export function wantedFlap(g: Glider, circling: boolean): Flap {
  const { bestSpeed } = performanceOf(g);
  if (circling || g.speed < bestSpeed * W.slow) return 1;
  return g.speed > bestSpeed * W.fast ? -1 : 0;
}

/** Vielfaches des Eigensinkens: 0,96 passend, 1 eine Stufe daneben, 1,04 zwei daneben */
export const flapDrag = (g: Glider, circling: boolean): number => 1 + W.step * (Math.abs((g.flap ?? 0) - wantedFlap(g, circling)) - 1);
