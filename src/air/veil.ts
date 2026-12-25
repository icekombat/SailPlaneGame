import { TUNING } from '../config/tuning';
import { smoothstep } from '../core/math';
import { hash } from '../core/random';

const V = TUNING.veil;

/** Wie dicht hohe Wolken gerade vor der Sonne stehen, 0..1. Je Zeitfenster höchstens einmal. */
export function coverAt(seed: number, time: number): number {
  const i = Math.floor(time / V.every);
  if (i < 1 || hash(seed, i, 270) > V.chance) return 0;
  const from = i * V.every + hash(seed, i, 271) * (V.every - V.length);
  return smoothstep(from, from + V.ramp, time) * (1 - smoothstep(from + V.length - V.ramp, from + V.length, time));
}
