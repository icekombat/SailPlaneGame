import { REGIONS, type Region } from '../config/regions';
import { TUNING } from '../config/tuning';
import { lerp, smoothstep } from '../core/math';
import { hash, noise } from '../core/random';
import { regionOnLeg, ridgeAt, ridgeHeight, type Land } from './ridges';

const W = TUNING.world;

export type Surface = 'airfield' | 'field' | 'heath' | 'forest' | 'water' | 'village' | 'ridge';

export interface Airfield {
  index: number;
  x: number;
  halfLength: number;
}

export class World implements Land {
  constructor(readonly seed: number, readonly region: Region = REGIONS.rhoen) {}

  /** Die Gegend an dieser Stelle */
  regionAt(_x: number): Region {
    return this.region;
  }

  airfield(index: number): Airfield {
    const jitter = index === 0 ? 0 : (hash(this.seed, index, 200) - 0.5) * 2 * W.airfieldJitter;
    return { index, x: index * W.airfieldSpacing + jitter, halfLength: W.airfieldHalfLength };
  }

  nearestAirfield(x: number): Airfield {
    return this.airfield(Math.max(0, Math.round(x / W.airfieldSpacing)));
  }

  /** Nächster Platz, dessen Bahnende noch vor uns liegt. */
  nextAirfield(x: number): Airfield {
    let i = Math.max(0, Math.floor(x / W.airfieldSpacing) - 1);
    while (this.airfield(i).x + W.airfieldHalfLength < x) i++;
    return this.airfield(i);
  }

  /** Geländehöhe, an Flugplätzen eingeebnet. */
  heightAt(x: number): number {
    const { hills: [large, small], plain } = this.regionAt(x);
    const hills = noise(this.seed, x / 2400, 210) * large + noise(this.seed, x / 700, 211) * small;
    const field = this.nearestAirfield(x);
    const away = Math.abs(x - field.x) - field.halfLength;
    return lerp(plain, hills, smoothstep(50, 900, away)) + ridgeHeight(this, x);
  }

  segmentIndex(x: number): number {
    return Math.floor(x / W.segmentSize);
  }

  segmentSurface(i: number): Exclude<Surface, 'airfield'> {
    const from = i * W.segmentSize;
    const field = this.nearestAirfield(from + W.segmentSize / 2);
    if (Math.abs(from + W.segmentSize / 2 - field.x) < field.halfLength + W.segmentSize * 0.75) return 'field';
    if (ridgeAt(this, from + W.segmentSize / 2) && !this.isPlateau(from)) return 'ridge';
    const r = hash(this.seed, i, 220);
    const { field: fields, forest, heath, water } = this.regionAt(from).ground;
    if (r < fields) return 'field';
    if (r < fields + forest) return 'forest';
    if (r < fields + forest + heath) return 'heath';
    // Am Start gibt es immer festen Boden unter den Bärten.
    if (r < fields + forest + heath + water) return i * W.segmentSize < W.dryStart ? 'field' : 'water';
    return 'village';
  }

  /** Auf einer weiten Hochfläche liegen Felder und Dörfer wie im Tal. */
  private isPlateau(from: number): boolean {
    const { peaks } = regionOnLeg(this, Math.floor((from + W.segmentSize / 2) / W.airfieldSpacing)).ridge;
    if (!peaks || peaks.flat < 0.7) return false;
    const rise = (a: number, b: number) => Math.abs(ridgeHeight(this, from + b * W.segmentSize) - ridgeHeight(this, from + a * W.segmentSize));
    return ridgeHeight(this, from + W.segmentSize / 2) > 150 && rise(0, 0.5) < 35 && rise(0.5, 1) < 35;
  }

  surfaceAt(x: number): Surface {
    const field = this.nearestAirfield(x);
    if (Math.abs(x - field.x) <= field.halfLength) return 'airfield';
    return this.segmentSurface(this.segmentIndex(x));
  }
}
