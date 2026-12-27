import { CALM, type Rules } from '../config/rules';
import { TUNING } from '../config/tuning';
import { clamp, curve, lerp, smoothstep } from '../core/math';
import { hash, noise } from '../core/random';
import { ridgeLift } from '../world/ridges';
import type { World } from '../world/world';
import { cloudSize } from './clouds';
import { streetAt, streetLift } from './streets';
import { waveLift } from './waves';
import { showerLift, type WeatherKind } from './weather';
import { skyOf, type Custom, type Sky } from './custom';
import { coverAt } from './veil';
import { cloudBase, hourAt, thermalPower, windPower } from './day';

const T = TUNING.air;

export interface Thermal {
  id: number;
  x: number;
  /** Versatz des Kerns in die Tiefe, relativ zur Flugbahn */
  z: number;
  strength: number;
  radius: number;
  period: number;
  offset: number;
}

export interface ThermalStage {
  /** Anteil der vollen Stärke, unter zerfallenden Wolken negativ */
  lift: number;
  /** Größe der Wolke 0..1 */
  growth: number;
  /** Wie zerrupft sie aussieht 0..1 */
  fray: number;
  alpha: number;
}

const LIFE = [
  [0, 0], [0.12, 0.6], [0.28, 1], [0.58, 0.9], [0.7, 0], [0.76, -T.decaySink], [0.9, -T.decaySink], [0.97, 0], [1, 0],
] as const;

/** Die Luft hängt nur vom Seed und der Zeit ab, gleiche Seeds ergeben also gleiche Tage. */
export class Air {
  private cache = new Map<number, Thermal | null>();
  private started = 0;
  /** Die Werte des Tages, aus Wetterkarte oder eigenem Wetter */
  readonly sky: Sky;

  constructor(
    private readonly seed: number,
    readonly world: World,
    readonly weather: WeatherKind = 'cumulus',
    readonly rules: Rules = CALM,
    custom: Custom | null = null,
  ) {
    this.sky = skyOf(weather, custom);
  }

  /** Die ersten Bärte sollen auch bei einem späten Start frisch sein. */
  startAt(time: number): void {
    this.started = time;
    this.cache.clear();
  }

  /** Wie dicht hohe Wolken vor der Sonne stehen, 0..1. */
  cover(time: number): number {
    return this.rules.veil ? coverAt(this.seed, time) : 0;
  }

  /** Anteil der Thermik, den die Sonne gerade noch antreibt. */
  sunlight(time: number): number {
    return 1 - (1 - TUNING.veil.left) * this.cover(time);
  }

  /** Versatz eines schräg stehenden Barts in dieser Höhe. Oben trifft er seine Wolke. */
  lean(x: number, alt: number, time: number): number {
    if (!this.rules.drift) return 0;
    const height = clamp(alt / cloudBase(hourAt(time), this.world.regionAt(x)), 0, 1);
    return -TUNING.drift.lean * this.sky.wind * (1 - height);
  }

  private cell(i: number): Thermal | null {
    const known = this.cache.get(i);
    if (known !== undefined) return known;
    const r = (channel: number) => hash(this.seed, i, 100 + channel);
    let thermal: Thermal | null = null;
    const cellSize = T.cellSize * this.sky.spacing;
    const x = i * cellSize + (r(1) - 0.5) * 2 * T.jitter;
    // Die ersten Bärte sind immer gut und frisch, wenn man ankommt: der Einstieg soll gelingen.
    const first = i === 1;
    const helper = i === 2 || i === 5;
    // Unter Wolkenstraßen steht nur jeder zweite Bart: genug, um sich von unten hochzuarbeiten.
    if (i >= 1 && (first || (this.world.surfaceAt(x) !== 'water' && (helper || r(0) >= this.world.regionAt(x).gaps) && (i % 2 === 0 || !this.sky.clouds || !streetAt(this.world, x))))) {
      const period = T.minPeriod + r(3) * (T.maxPeriod - T.minPeriod);
      thermal = {
        id: i,
        x: first ? i * cellSize : x,
        z: TUNING.circle.radius * (1 + (r(2) < 0.5 ? -1 : 1) * (first ? T.minOffset : T.minOffset + (T.maxOffset - T.minOffset) * r(6))),
        strength: T.strength * (first ? 1.1 : helper ? 1 : 0.6 + 0.8 * r(4)),
        radius: T.radius * (0.9 + 0.35 * r(5)),
        period: first || helper ? T.maxPeriod : period,
        offset: (first ? 0.2 : i === 2 ? 0.08 : i === 5 ? 0.87 : r(7)) - this.started / (first || helper ? T.maxPeriod : period),
      };
    }
    this.cache.set(i, thermal);
    return thermal;
  }

  thermalsBetween(x0: number, x1: number): Thermal[] {
    const out: Thermal[] = [];
    const from = Math.floor((x0 - T.jitter) / (T.cellSize * this.sky.spacing));
    const to = Math.ceil((x1 + T.jitter) / (T.cellSize * this.sky.spacing));
    for (let i = from; i <= to; i++) {
      const t = this.cell(i);
      if (t) out.push(t);
    }
    return out;
  }

  stage(thermal: Thermal, time: number): ThermalStage {
    const p = (((time / thermal.period + thermal.offset) % 1) + 1) % 1;
    const power = thermalPower(hourAt(time));
    return {
      lift: curve(LIFE, p),
      growth: smoothstep(0, 0.28, p),
      fray: smoothstep(0.54, 0.7, p),
      alpha: smoothstep(0, 0.06, p) * (1 - smoothstep(0.84, 0.97, p)) * smoothstep(0, 0.35, power),
    };
  }

  /** Der Kern wandert langsam, deshalb muss man beim Kurbeln nachzentrieren. */
  core(thermal: Thermal, time: number, alt: number): { x: number; z: number } {
    const a = time * 0.3 + thermal.id * 1.7;
    return {
      x: thermal.x + this.lean(thermal.x, alt, time) + Math.sin(a) * T.coreDrift,
      z: thermal.z + Math.sin(a * 0.8 + 2) * T.coreDrift,
    };
  }

  /** Nächster Bart, solange man noch in seiner Reichweite ist. */
  nearest(x: number, alt: number, time: number, reach = 420): Thermal | null {
    let best: Thermal | null = null;
    let nearest = reach;
    // Schräg im Wind steht der Bart unten weit vor seiner Wolke.
    const foot = x - this.lean(x, alt, time);
    for (const t of this.thermalsBetween(foot - reach, foot + reach)) {
      const d = Math.abs(t.x - foot);
      if (d > nearest) continue;
      nearest = d;
      best = t;
    }
    return best;
  }

  /** Wie viel vom Bart in dieser Höhe übrig ist. Ohne Wolke endet er an der Basis, sonst erst oben in der Wolke. */
  private topOut(thermal: Thermal, stage: ThermalStage, aboveBase: number): number {
    if (aboveBase <= -90) return 1;
    const cloud = this.sky.clouds ? stage.alpha : 0;
    const { h } = cloudSize(thermal.strength, stage);
    return 1 - smoothstep(lerp(-90, TUNING.cloud.fadeFrom * h, cloud), TUNING.cloud.fadeTo * h * cloud, aboveBase);
  }

  /** Vertikale Luftbewegung. Ohne z gilt der Flug mitten durch den Bart. */
  liftAt(x: number, alt: number, time: number, z?: number): number {
    const hour = hourAt(time);
    const sky = this.sky;
    const region = this.world.regionAt(x);
    const power = thermalPower(hour, region) * sky.thermals * region.thermals * this.sunlight(time);
    const base = cloudBase(hour, region);
    const foot = 0.35 + 0.65 * smoothstep(60, 300, alt);
    const { torn } = this.rules;
    const rough = torn ? TUNING.torn : { radius: 1, strength: 1, ringSink: 1 };
    let lift = -T.ambientSink * Math.min(1, power * 2);
    for (const t of this.thermalsBetween(x - 900, x + 900)) {
      const stage = this.stage(t, time);
      const core = this.core(t, time, alt);
      const dz = z === undefined ? 0 : z - core.z;
      const d = Math.hypot(x - core.x, dz);
      const s = t.radius * rough.radius;
      const gust = torn ? 1 + TUNING.torn.gust * (2 * noise(this.seed + t.id, time * TUNING.torn.gustRate, 272) - 1) : 1;
      lift += t.strength * rough.strength * gust * power * stage.lift * foot * this.topOut(t, stage, alt - base) * Math.exp(-(d * d) / (2 * s * s));
      if (stage.lift > 0) lift -= T.ringSink * rough.ringSink * power * stage.lift * Math.exp(-(((d - 2.7 * s) / s) ** 2));
    }
    if (sky.clouds) lift += streetLift(this.world, x, alt, base, power);
    if (sky.showers) lift += showerLift(this.seed, x, alt, base, time, sky.showers);
    if (sky.waves) lift += waveLift(this.world, x, alt, alt - this.world.heightAt(x), base) * Math.min(1, windPower(hour));
    return lift + ridgeLift(this.world, x, alt - this.world.heightAt(x), windPower(hour) * sky.wind);
  }
}
