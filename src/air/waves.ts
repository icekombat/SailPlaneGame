import { TUNING } from '../config/tuning';
import { smoothstep } from '../core/math';
import { ridgeOnLeg, type Land } from '../world/ridges';

const W = TUNING.wave;

/** Ein ortsfestes Aufwindband der Leewelle, darüber steht eine Linsenwolke. */
export interface Crest {
  x: number;
  strength: number;
}

/** Bei starkem Wind schwingt die Luft hinter hohen Bergen in Wellen auf und ab. */
export function crestsOnLeg(land: Land, index: number): Crest[] {
  if (!land.region.ridge.peaks?.wave) return [];
  const ridge = ridgeOnLeg(land, index);
  if (!ridge) return [];
  return W.strengths.map((strength, n) => ({ x: ridge.to + W.offset + n * W.length, strength }));
}

export function crestsBetween(land: Land, from: number, to: number): Crest[] {
  const spacing = TUNING.world.airfieldSpacing;
  const out: Crest[] = [];
  // Die letzte Welle eines Abschnitts kann schon über dem nächsten Platz stehen.
  for (let leg = Math.floor(from / spacing) - 1; leg <= Math.floor(to / spacing); leg++)
    for (const crest of crestsOnLeg(land, leg)) if (crest.x >= from && crest.x <= to) out.push(crest);
  return out;
}

/** Bis hierhin trägt die Welle, weit über die Haufenwolken hinaus. */
export const waveTop = (base: number) => base + W.above;

/** Ruhiges, breites Steigen weit oben, dahinter ebenso ruhiges Sinken. Dicht am Boden ist nichts davon zu spüren. */
export function waveLift(land: Land, x: number, alt: number, agl: number, base: number): number {
  if (!land.region.ridge.peaks?.wave) return 0;
  const top = waveTop(base);
  const height = smoothstep(W.lowest, W.fullFrom, agl) * (1 - smoothstep(top - 200, top, alt));
  if (height <= 0) return 0;
  let lift = 0;
  for (const crest of crestsBetween(land, x - W.length, x + W.length)) {
    const d = x - crest.x;
    lift += crest.strength * (W.lift * Math.exp(-((d / W.width) ** 2)) - W.sink * Math.exp(-(((d - W.length / 2) / W.width) ** 2)));
  }
  return lift * height;
}
