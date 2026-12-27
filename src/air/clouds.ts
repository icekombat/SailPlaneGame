import { TUNING } from '../config/tuning';
import { clamp, smoothstep } from '../core/math';
import { hash } from '../core/random';
import type { Air, ThermalStage } from './air';
import { cloudBase, hourAt, thermalPower } from './day';
import { streetClouds, streetOnLeg } from './streets';
import { showersOnLeg, type Shower } from './weather';

const C = TUNING.cloud;

export interface CloudLook {
  id: number;
  x: number;
  /** Halbe Breite und Höhe in Metern */
  w: number;
  h: number;
  fray: number;
  alpha: number;
}

/** Zwei bis drei Türme einer Wolke, `u` quer von -1 bis 1, Höhe als Anteil von `h`. */
export function towersOf(seed: number, id: number): ReadonlyArray<{ u: number; w: number; h: number }> {
  const r = (i: number) => hash(seed, id * 64 + i, 405);
  const main = (r(0) - 0.5) * 0.5;
  return [
    { u: main, w: 0.62, h: 1 },
    { u: main + (r(1) < 0.5 ? -1 : 1) * (0.42 + 0.2 * r(2)), w: 0.46, h: 0.45 + 0.35 * r(3) },
    { u: (r(4) - 0.5) * 1.3, w: 0.4, h: 0.3 + 0.3 * r(5) },
  ];
}

/** Oberkante über der Basis an der Stelle `u`, als Anteil der Wolkenhöhe. */
export const skyline = (towers: ReturnType<typeof towersOf>, u: number) =>
  Math.max(0.05 * (1 - u * u), ...towers.map((t) => t.h * Math.max(0, 1 - ((u - t.u) / t.w) ** 2) * (1 - Math.abs(u) ** 3)));

/** Kräftige Bärte bauen große Wolken. */
export function cloudSize(strength: number, stage: Pick<ThermalStage, 'growth' | 'fray'>): { w: number; h: number } {
  const power = strength / TUNING.air.strength;
  return {
    w: (270 + 230 * power) * (0.35 + 0.65 * stage.growth) * (1 + 0.18 * stage.fray),
    h: (200 + 170 * power) * (0.25 + 0.75 * stage.growth) * (1 - 0.42 * stage.fray),
  };
}

const lookOf = (id: number, x: number, strength: number, stage: ThermalStage): CloudLook =>
  ({ id, x, fray: stage.fray, alpha: stage.alpha, ...cloudSize(strength, stage) });

/** Alle Haufenwolken zwischen zwei Orten, die der Bärte und die der Wolkenstraßen. */
/** `lane`: welche Reihe. `streets`: Wolkenstraßen gehören beiden Reihen und werden nur einmal gebraucht. */
export function cloudsBetween(air: Air, seed: number, time: number, hour: number, from: number, to: number, lane = 0, streets = true): CloudLook[] {
  // Bei Blauthermik bleibt der Himmel leer, in Übungen ganz ohne Thermik auch.
  if (!air.sky.clouds || air.world.regionAt((from + to) / 2).thermals <= 0) return [];
  const out = air.thermalsBetween(from, to, lane).map((t) => lookOf(t.id, t.x, t.strength, air.stage(t, time)));
  if (!streets) return out;
  const spacing = TUNING.world.airfieldSpacing;
  const alpha = smoothstep(0.05, 0.45, thermalPower(hour));
  for (let leg = Math.floor(from / spacing); leg <= Math.floor(to / spacing); leg++) {
    const street = streetOnLeg(air.world, leg);
    if (!street) continue;
    streetClouds(street).forEach((x, i) => {
      if (x < from || x > to) return;
      const id = 100000 + leg * 64 + i;
      out.push(lookOf(id, x, TUNING.air.strength * (0.55 + 0.33 * hash(seed, id, 420)), { lift: 1, growth: 0.8, fray: 0, alpha }));
    });
  }
  return out;
}

/** Die breite, schwere Wolke über einem Schauer. */
export const showerCloud = (shower: Shower): CloudLook => {
  const half = TUNING.shower.halfWidth;
  return { id: 200000 + shower.id, x: shower.x, w: half * 1.3, h: half * 0.62, fray: 0, alpha: 0.98 * shower.strength };
};

/** Was man am Ort des Flugzeugs von der Wolke merkt. */
export interface InCloud {
  /** 0 = freie Sicht, 1 = mitten in der Wolke */
  fog: number;
  /** 0 = an der dunklen Basis, 1 = oben im Licht */
  height: number;
  /** In einer Regenwolke */
  rain: boolean;
}

const CLEAR: InCloud = { fog: 0, height: 0, rain: false };

/** Wie dicht die Wolke an dieser Stelle ist. Sie hat dieselbe Form wie die gemalte. */
export function cloudAt(air: Air, seed: number, x: number, alt: number, time: number, lane = 0): InCloud {
  const hour = hourAt(time);
  const up = alt - cloudBase(hour, air.world.regionAt(x));
  if (up <= 0 || !air.sky.clouds) return CLEAR;
  const looks = cloudsBetween(air, seed, time, hour, x - 1000, x + 1000, Math.round(lane));
  for (const shower of showersOnLeg(seed, Math.floor(x / TUNING.world.airfieldSpacing), time, air.sky.showers)) looks.push(showerCloud(shower));
  let best = CLEAR;
  for (const c of looks) {
    const u = (x - c.x) / c.w;
    if (Math.abs(u) >= 1 || c.alpha <= 0) continue;
    const top = skyline(towersOf(seed, c.id), u) * c.h * 1.1;
    const fog = c.alpha * (1 - 0.6 * c.fray) * smoothstep(0, C.dense, up) * smoothstep(0, C.edge, top - up) * (1 - smoothstep(0.8, 1, Math.abs(u)));
    if (fog > best.fog) best = { fog, height: clamp(up / c.h, 0, 1), rain: c.id >= 200000 };
  }
  return best;
}
