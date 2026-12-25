import type { Region } from '../config/regions';
import { TUNING } from '../config/tuning';
import { clamp, smoothstep } from '../core/math';
import { hash, noise } from '../core/random';

const R = TUNING.ridge;

/** Die Landschaft ergibt sich allein aus Strecke und Region. */
export interface Land {
  readonly seed: number;
  readonly region: Region;
}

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
export function legFeature({ seed, region }: Land, index: number): LegFeature {
  if (index < 0) return 'none';
  if (index < 2 && !region.streets) return 'ridge';
  if (index < 2 && !region.ridges) return 'street';
  // Auf den ersten beiden Abschnitten lernt man beide Routen kennen.
  const firstIsRidge = hash(seed, 0, 230) < 0.5;
  if (index < 2) return (index === 0) === firstIsRidge ? 'ridge' : 'street';
  const r = hash(seed, index, 230);
  return r < region.ridges ? 'ridge' : r < region.ridges + region.streets ? 'street' : 'none';
}

export function ridgeOnLeg(land: Land, index: number): Ridge | null {
  if (legFeature(land, index) !== 'ridge') return null;
  const { seed } = land;
  const R = land.region.ridge;
  const length = R.minLength + (R.maxLength - R.minLength) * hash(seed, index, 231);
  const from = index * TUNING.world.airfieldSpacing + R.offset + hash(seed, index, 232) * 1200;
  return { index, from, to: from + length, height: R.minHeight + (R.maxHeight - R.minHeight) * hash(seed, index, 233) };
}

export const ridgeAt = (land: Land, x: number) => {
  const ridge = ridgeOnLeg(land, Math.floor(x / TUNING.world.airfieldSpacing));
  return ridge && x >= ridge.from && x <= ridge.to ? ridge : null;
};

/** Zusätzliche Geländehöhe des Rückens an dieser Stelle. */
export function ridgeHeight(land: Land, x: number): number {
  const ridge = ridgeAt(land, x);
  if (!ridge) return 0;
  const { up, down, waves: w } = land.region.ridge;
  const shape = smoothstep(ridge.from, ridge.from + up, x) * (1 - smoothstep(ridge.to - down, ridge.to, x));
  // Kuppen und Sättel: man muss dem Gelände folgen, um im Aufwindband zu bleiben.
  const waves = noise(land.seed, x / (900 * w), 234) * 0.7 + noise(land.seed, x / (420 * w), 235) * 0.3;
  return ridge.height * shape * (0.72 + 0.5 * waves);
}

/** 0..1: Wie weit man schon im Lee des Rückens ist. */
export function leeAt(land: Land, ridge: Ridge, x: number): number {
  const { down, lee } = land.region.ridge;
  return lee ? smoothstep(ridge.to - down, ridge.to - down * 0.6, x) * (1 - smoothstep(ridge.to - 300, ridge.to, x)) : 0;
}

/** Aufwind am Hang: am stärksten dicht über dem Boden, weiter oben ist er weg. */
export function ridgeLift(land: Land, x: number, agl: number, wind: number): number {
  const ridge = ridgeAt(land, x);
  if (!ridge) return 0;
  const along = smoothstep(ridge.from, ridge.from + 500, x) * (1 - smoothstep(ridge.to - 700, ridge.to, x));
  const slope = clamp((ridgeHeight(land, x + 60) - ridgeHeight(land, x - 60)) / 120, 0, 0.35);
  const band = 1 - smoothstep(R.fullBand, R.topBand, agl);
  const lift = (R.lift + R.slopeLift * slope) * along * band * wind;
  const { lee } = land.region.ridge;
  if (!lee) return lift;
  // Hinter dem Kamm stürzt die Luft wieder hinab.
  const behind = leeAt(land, ridge, x);
  // Der erste Kamm verzeiht noch, und starker Wind soll fordern, aber nicht erschlagen.
  const force = lee * (ridge.index === 0 ? 0.5 : 1) * Math.min(1.1, wind);
  return lift * (1 - behind) - force * behind * (1 - smoothstep(R.leeTop * 0.6, R.leeTop, agl));
}
