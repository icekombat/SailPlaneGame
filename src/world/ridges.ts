import type { Region } from '../config/regions';
import { TUNING } from '../config/tuning';
import { clamp, smoothstep } from '../core/math';
import { hash, noise } from '../core/random';

const R = TUNING.ridge;

/** Die Landschaft ergibt sich allein aus Strecke und Region. */
export interface Land {
  readonly seed: number;
  /** Die Gegend an dieser Stelle. Auf der Reise wechselt sie unterwegs. */
  regionAt(x: number): Region;
}

/** Die Gegend eines ganzen Abschnitts, gemessen in seiner Mitte */
export const regionOnLeg = (land: Land, leg: number) => land.regionAt((leg + 0.5) * TUNING.world.airfieldSpacing);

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
export function legFeature(land: Land, index: number): LegFeature {
  const { seed } = land;
  const region = regionOnLeg(land, index);
  if (index < 0 || (!region.ridges && !region.streets)) return 'none';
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
  const R = regionOnLeg(land, index).ridge;
  const length = R.minLength + (R.maxLength - R.minLength) * hash(seed, index, 231);
  const from = index * TUNING.world.airfieldSpacing + R.offset + hash(seed, index, 232) * 1200;
  return { index, from, to: from + length, height: R.minHeight + (R.maxHeight - R.minHeight) * hash(seed, index, 233) };
}

export const ridgeAt = (land: Land, x: number) => {
  const ridge = ridgeOnLeg(land, Math.floor(x / TUNING.world.airfieldSpacing));
  return ridge && x >= ridge.from && x <= ridge.to ? ridge : null;
};

interface Peak {
  x: number;
  height: number;
  /** Breite der Windseite und der steileren Rückseite */
  front: number;
  back: number;
}

const known = new WeakMap<Land, Map<number, Peak[]>>();

/** Gipfel eines Bergzugs. Sie stehen fest und werden nur einmal ausgewürfelt. */
export function peaksOf(land: Land, ridge: Ridge): Peak[] {
  const { peaks } = regionOnLeg(land, ridge.index).ridge;
  if (!peaks) return [];
  let legs = known.get(land);
  if (!legs) known.set(land, (legs = new Map()));
  let list = legs.get(ridge.index);
  if (!list) {
    const r = (n: number, channel: number) => hash(land.seed, ridge.index * 16 + n, channel);
    const count = Math.max(1, Math.round((ridge.to - ridge.from) / peaks.spacing));
    const gap = (ridge.to - ridge.from) / count;
    // Der höchste Gipfel steht nie ganz vorn, und der erste Bergzug ist etwas niedriger.
    const highest = Math.min(count - 1, 1 + Math.floor(r(0, 236) * (count - 1)));
    const size = ridge.height * (ridge.index === 0 ? peaks.first : 1);
    list = Array.from({ length: count }, (_, n) => ({
      x: ridge.from + gap * (n + 0.58 + 0.2 * (r(n, 237) - 0.5)),
      height: size * (n === highest ? 1 : 0.62 + 0.28 * r(n, 238)),
      front: gap * (0.72 + 0.12 * r(n, 239)),
      back: gap * (0.5 + 0.1 * r(n, 240)),
    }));
    legs.set(ridge.index, list);
  }
  return list;
}

/** Zusätzliche Geländehöhe des Rückens an dieser Stelle. */
export function ridgeHeight(land: Land, x: number): number {
  const ridge = ridgeAt(land, x);
  if (!ridge) return 0;
  const { up, down, waves: w, peaks } = regionOnLeg(land, ridge.index).ridge;
  const shape = smoothstep(ridge.from, ridge.from + up, x) * (1 - smoothstep(ridge.to - down, ridge.to, x));
  if (peaks) {
    let top = 0;
    for (const p of peaksOf(land, ridge)) {
      const t = Math.max(0, Math.abs(x - p.x) / (x < p.x ? p.front : p.back) - peaks.flat) / (1 - peaks.flat);
      // Oben spitz, am Fuß flach auslaufend
      if (t < 1) top = Math.max(top, p.height * (0.72 * (1 - t) + 0.28 * (1 - t) ** 3));
    }
    const floor = ridge.height * (1 - peaks.notch) * 0.75;
    // Niedrige und ebene Berge sind weniger zerklüftet.
    const size = Math.min(1, ridge.height / 900);
    const rough = size * (1 - 0.8 * peaks.flat);
    const crags = ((noise(land.seed, x / 230, 234) - 0.5) * 80 + (noise(land.seed, x / 90, 235) - 0.5) * 34) * rough;
    // Weicher Übergang, damit die Scharten keine Knicke bekommen
    const soft = Math.max(top, floor) + 60 * size * Math.exp(-(((top - floor) / (90 * size)) ** 2));
    return Math.max(0, soft + crags * smoothstep(0.1, 0.5, shape)) * shape;
  }
  // Kuppen und Sättel: man muss dem Gelände folgen, um im Aufwindband zu bleiben.
  const waves = noise(land.seed, x / (900 * w), 234) * 0.7 + noise(land.seed, x / (420 * w), 235) * 0.3;
  return ridge.height * shape * (0.72 + 0.5 * waves);
}

const steepness = (land: Land, x: number, reach: number) => (ridgeHeight(land, x + reach) - ridgeHeight(land, x - reach)) / (2 * reach);

/** 0..1: Wie sehr man hinter einem Gipfel im Lee ist. */
export function leeAt(land: Land, x: number): number {
  const ridge = ridgeAt(land, x);
  return ridge && regionOnLeg(land, ridge.index).ridge.peaks ? smoothstep(0.06, 0.28, -steepness(land, x, 220)) : 0;
}

/** Aufwind am Hang: am stärksten dicht über dem Boden, weiter oben ist er weg. */
export function ridgeLift(land: Land, x: number, agl: number, wind: number): number {
  const ridge = ridgeAt(land, x);
  if (!ridge) return 0;
  const { peaks } = regionOnLeg(land, ridge.index).ridge;
  if (peaks) {
    const P = TUNING.peak;
    const slope = steepness(land, x, 220);
    if (slope > 0) return (P.lift * smoothstep(0, 0.08, slope) + P.slopeLift * Math.min(P.maxSlope, slope)) * (1 - smoothstep(P.fullBand, P.topBand, agl)) * wind;
    // Der erste Bergzug verzeiht noch, und starker Wind soll fordern, aber nicht erschlagen.
    const force = peaks.lee * (ridge.index === 0 ? 0.6 : 1) * Math.min(1.1, wind);
    return -force * leeAt(land, x) * (1 - smoothstep(P.leeTop * 0.5, P.leeTop, agl));
  }
  const along = smoothstep(ridge.from, ridge.from + 500, x) * (1 - smoothstep(ridge.to - 700, ridge.to, x));
  const slope = clamp((ridgeHeight(land, x + 60) - ridgeHeight(land, x - 60)) / 120, 0, 0.35);
  const band = 1 - smoothstep(R.fullBand, R.topBand, agl);
  return (R.lift + R.slopeLift * slope) * along * band * wind;
}
