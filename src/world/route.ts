/*
 * Eine Strecke durch mehrere Gegenden. Jede beginnt auf einem ganzen Abschnitt, also bei einem Flugplatz.
 * Ihre Zahlenwerte gehen rund um diese Grenze weich ineinander über.
 */
import type { Region } from '../config/regions';
import { TUNING } from '../config/tuning';
import { lerp, smoothstep } from '../core/math';

export interface Part {
  region: Region;
  /** Erster Abschnitt dieser Gegend. Darf vor dem Start liegen, also negativ sein. */
  from: number;
}
export type Route = readonly Part[];

/** So weit vor und hinter der Grenze wird gemischt, zusammen rund 6 km. */
export const BLEND = 3000;
/** Name, Kennung und Bauweise wechseln erst hinter dem Platz an der Grenze, dort fällt es nicht auf. */
export const SWITCH = 2600;
/** In solchen Schritten werden die gemischten Gegenden aufgehoben. */
const STEP = 100;

/** Zwei Gegenden und wie weit man schon in der zweiten ist, 0..1 */
export interface Crossing {
  from: Region;
  to: Region;
  t: number;
}

const mix = (a: Region, b: Region, t: number, before: boolean): Region => {
  const n = (x: number, y: number) => lerp(x, y, t);
  const side = before ? a : b;
  const late = a.late || b.late ? n(a.late ?? 0, b.late ?? 0) : undefined;
  return {
    ...side,
    hills: [n(a.hills[0], b.hills[0]), n(a.hills[1], b.hills[1])],
    plain: n(a.plain, b.plain),
    thermals: n(a.thermals, b.thermals),
    gaps: n(a.gaps, b.gaps),
    base: n(a.base, b.base),
    ...(late === undefined ? {} : { late }),
    ground: {
      field: n(a.ground.field, b.ground.field),
      forest: n(a.ground.forest, b.ground.forest),
      heath: n(a.ground.heath, b.ground.heath),
      water: n(a.ground.water, b.ground.water),
      village: n(a.ground.village, b.ground.village),
    },
  };
};

export class Blend {
  private readonly mixed = new Map<number, Region>();

  constructor(private readonly parts: Route) {}

  private border(i: number): number {
    return this.parts[i].from * TUNING.world.airfieldSpacing;
  }

  /** Nummer der Gegend, deren Abschnitte an dieser Stelle liegen */
  private partAt(x: number): number {
    let i = 0;
    while (i + 1 < this.parts.length && x >= this.border(i + 1)) i++;
    return i;
  }

  /** Grenze in Reichweite als Nummer der Gegend dahinter, sonst 0 */
  private near(i: number, x: number, reach: number): number {
    if (i > 0 && x - this.border(i) < reach) return i;
    return i + 1 < this.parts.length && this.border(i + 1) - x < reach ? i + 1 : 0;
  }

  regionAt(x: number): Region {
    const i = this.partAt(x);
    const j = this.near(i, x, BLEND);
    if (!j) return this.parts[i].region;
    const k = Math.round((x - this.border(j)) / STEP);
    const key = j * 1000 + k;
    let region = this.mixed.get(key);
    if (!region) {
      const d = k * STEP;
      const { region: a } = this.parts[j - 1];
      const { region: b } = this.parts[j];
      region = d <= -BLEND ? a : d >= BLEND ? b : mix(a, b, smoothstep(-BLEND, BLEND, d), d < SWITCH);
      this.mixed.set(key, region);
    }
    return region;
  }

  /** Stufenlos, für das Gelände: Ein Sprung in den Hügeln wäre eine Kante. */
  terrain(x: number): { large: number; small: number; plain: number } {
    const i = this.partAt(x);
    const j = this.near(i, x, BLEND);
    const a = this.parts[j ? j - 1 : i].region;
    const b = this.parts[j || i].region;
    const t = j ? smoothstep(-BLEND, BLEND, x - this.border(j)) : 0;
    const out = this.out;
    out.large = lerp(a.hills[0], b.hills[0], t);
    out.small = lerp(a.hills[1], b.hills[1], t);
    out.plain = lerp(a.plain, b.plain, t);
    return out;
  }
  private readonly out = { large: 0, small: 0, plain: 0 };

  /** Der Übergang, in dem man sich befindet, mit frei gewählter Breite. Sonst null. */
  crossing(x: number, reach: number): Crossing | null {
    const i = this.partAt(x);
    const j = this.near(i, x, reach);
    if (!j) return null;
    return { from: this.parts[j - 1].region, to: this.parts[j].region, t: smoothstep(-reach, reach, x - this.border(j)) };
  }
}
