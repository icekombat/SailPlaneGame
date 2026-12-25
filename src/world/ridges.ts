import { TUNING } from '../config/tuning';
import { clamp, smoothstep } from '../core/math';
import { hash, noise } from '../core/random';

const R = TUNING.ridge;

/** Ein lang gezogener Höhenrücken, an dem der Wind nach oben abgelenkt wird. */
export interface Ridge {
  index: number;
  from: number;
  to: number;
  height: number;
}

/** Was auf dem Abschnitt zwischen Platz `index` und dem nächsten wartet. */
export type LegFeature = 'ridge' | 'street' | 'none';

/** Hang ist die tiefe, Wolkenstraße die hohe Route. Beide wechseln sich zufällig ab. */
export function legFeature(seed: number, index: number): LegFeature {
  if (index < 0) return 'none';
  // Auf den ersten beiden Abschnitten lernt man beide Routen kennen.
  const firstIsRidge = hash(seed, 0, 230) < 0.5;
  if (index < 2) return (index === 0) === firstIsRidge ? 'ridge' : 'street';
  const r = hash(seed, index, 230);
  return r < 0.42 ? 'ridge' : r < 0.84 ? 'street' : 'none';
}

export function ridgeOnLeg(seed: number, index: number): Ridge | null {
  if (legFeature(seed, index) !== 'ridge') return null;
  const length = R.minLength + (R.maxLength - R.minLength) * hash(seed, index, 231);
  const from = index * TUNING.world.airfieldSpacing + R.legOffset + hash(seed, index, 232) * 1200;
  return { index, from, to: from + length, height: R.minHeight + (R.maxHeight - R.minHeight) * hash(seed, index, 233) };
}

export const ridgeAt = (seed: number, x: number) => {
  const ridge = ridgeOnLeg(seed, Math.floor(x / TUNING.world.airfieldSpacing));
  return ridge && x >= ridge.from && x <= ridge.to ? ridge : null;
};

/** Zusätzliche Geländehöhe des Rückens an dieser Stelle. */
export function ridgeHeight(seed: number, x: number): number {
  const ridge = ridgeAt(seed, x);
  if (!ridge) return 0;
  const shape = smoothstep(ridge.from, ridge.from + R.ramp, x) * (1 - smoothstep(ridge.to - R.ramp, ridge.to, x));
  // Kuppen und Sättel: man muss dem Gelände folgen, um im Aufwindband zu bleiben.
  const waves = noise(seed, x / 900, 234) * 0.7 + noise(seed, x / 420, 235) * 0.3;
  return ridge.height * shape * (0.72 + 0.5 * waves);
}

/** Aufwind am Hang: am stärksten dicht über dem Boden, weiter oben ist er weg. */
export function ridgeLift(seed: number, x: number, agl: number, wind: number): number {
  const ridge = ridgeAt(seed, x);
  if (!ridge) return 0;
  const along = smoothstep(ridge.from, ridge.from + 500, x) * (1 - smoothstep(ridge.to - 700, ridge.to, x));
  const slope = clamp((ridgeHeight(seed, x + 60) - ridgeHeight(seed, x - 60)) / 120, 0, 0.35);
  const band = 1 - smoothstep(R.fullBand, R.topBand, agl);
  return (R.lift + R.slopeLift * slope) * along * band * wind;
}
