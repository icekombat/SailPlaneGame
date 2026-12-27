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
import { arrivals, deadEnd, freshFor, USABLE } from './fair';
import { RESCUE, rescueLift, rescuesBetween } from './rescue';
import { cloudBase, hourAt, thermalPower, windPower } from './day';

const T = TUNING.air;
/** Kennungen der hinteren Reihe beginnen hier */
export const REAR = 300000;
/** Ein Ersatzbart ist mindestens so stark, als Anteil eines gewöhnlichen. Er soll helfen, nicht verwöhnen. */
const STAND_IN = 0.6;
/** Weil kaum noch Lücken bleiben, tragen die Bärte im Ganzen etwas schwächer, sonst käme man viel weiter als früher. */
const FAIR_POWER = 0.87;

export interface Thermal {
  id: number;
  x: number;
  /** Versatz des Kerns in die Tiefe, relativ zur Flugbahn */
  z: number;
  strength: number;
  radius: number;
  period: number;
  offset: number;
  /** Schwacher Aufwind in Bodennähe, ohne Lebenslauf und ohne Wolke */
  rescue?: boolean;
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
  private behind = new Map<number, Thermal | null>();
  /** Je Zelle: für welche Tempos sie beim Ankommen nicht trägt */
  private bad: boolean[][] = [];
  private badBehind: boolean[][] = [];
  private started = 0;
  /** Die Werte des Tages, aus Wetterkarte oder eigenem Wetter */
  readonly sky: Sky;
  /** Die Flugschule will ihre Luft genau so, wie die Lektionen sie zeigen: ohne Ersatzbärte und Rettung. */
  plain = false;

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
    this.behind.clear();
    this.bad = [];
    this.badBehind = [];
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
    // Jede Zelle hängt von den beiden davor ab, deshalb wird der Reihe nach gebaut.
    for (let k = this.bad.length; k <= i; k++) this.build(k);
    return this.cache.get(i) ?? null;
  }

  /** Legt Zelle `i` an und verhindert, dass drei hintereinander beim Ankommen nicht tragen. */
  private build(i: number): void {
    let { thermal, there } = this.roll(i);
    let bad = this.missed(thermal, there.x);
    if (i >= 3 && !this.plain && deadEnd(bad, this.bad[i - 1], this.bad[i - 2])) {
      const x = this.landNear(i, there.x);
      if (x !== null) {
        const life = freshFor(arrivals(x, this.started), there.period);
        thermal = { ...there, ...life, x, strength: Math.max(there.strength, T.strength * STAND_IN) };
        bad = this.missed(thermal, x);
      }
    }
    this.cache.set(i, thermal);
    this.bad[i] = bad;
  }

  /** Für welche Tempos trägt die Zelle beim Ankommen nicht? Vor dem Start gibt es nichts zu verpassen. */
  private missed(thermal: Thermal | null, x: number): boolean[] {
    // Wo fast überall Wolkenstraßen stehen, tragen sie auch ohne Bart. Sonst wäre man dort viel zu schnell.
    const street = this.sky.clouds && this.world.regionAt(x).streets > 0.7 && !!streetAt(this.world, x);
    return arrivals(x, this.started).map((t) => !street && (!thermal || this.stage(thermal, t).lift < USABLE));
  }

  /** Über Wasser steigt nichts. Ein Ersatzbart weicht an Land aus, wenn die Zelle welches hat. */
  private landNear(i: number, x: number): number | null {
    for (const at of [x, ...[0, -0.5, 0.5, -1, 1].map((f) => i * T.cellSize * this.sky.spacing + f * T.jitter)]) {
      if (this.world.surfaceAt(at) !== 'water') return at;
    }
    return null;
  }

  /** Was der Tag für Zelle `i` ausgewürfelt hat: `thermal`, wenn dort wirklich ein Bart steht. */
  private roll(i: number): { thermal: Thermal | null; there: Thermal } {
    const r = (channel: number) => hash(this.seed, i, 100 + channel);
    const cellSize = T.cellSize * this.sky.spacing;
    const x = i * cellSize + (r(1) - 0.5) * 2 * T.jitter;
    // Die ersten Bärte sind immer gut und frisch, wenn man ankommt: der Einstieg soll gelingen.
    const first = i === 1;
    const helper = i === 2 || i === 5;
    const period = T.minPeriod + r(3) * (T.maxPeriod - T.minPeriod);
    const there: Thermal = {
      id: i,
      x: first ? i * cellSize : x,
      z: TUNING.circle.radius * (1 + (r(2) < 0.5 ? -1 : 1) * (first ? T.minOffset : T.minOffset + (T.maxOffset - T.minOffset) * r(6))),
      strength: T.strength * (first ? 1.1 : helper ? 1 : 0.6 + 0.8 * r(4)),
      radius: T.radius * (0.9 + 0.35 * r(5)),
      period: first || helper ? T.maxPeriod : period,
      offset: (first ? 0.2 : i === 2 ? 0.08 : i === 5 ? 0.87 : r(7)) - this.started / (first || helper ? T.maxPeriod : period),
    };
    // Unter Wolkenstraßen steht nur jeder zweite Bart: genug, um sich von unten hochzuarbeiten.
    const stands = i >= 1 && (first || (this.world.surfaceAt(x) !== 'water' && (helper || r(0) >= this.world.regionAt(x).gaps) && (i % 2 === 0 || !this.sky.clouds || !streetAt(this.world, x))));
    return { thermal: stands ? there : null, there };
  }

  /**
   * Zelle `i` der hinteren Reihe. Sie steht um eine halbe Zelle versetzt und hat eigene Zufallskanäle,
   * die vordere Reihe bleibt davon unberührt.
   */
  private rearCell(i: number): Thermal | null {
    for (let k = this.badBehind.length; k <= i; k++) this.buildRear(k);
    return this.behind.get(i) ?? null;
  }

  /** Auch hinten folgen höchstens zwei tote Zellen aufeinander: Wer dort tief ist, kommt nicht mehr hinüber. */
  private buildRear(i: number): void {
    const r = (channel: number) => hash(this.seed, i, 1150 + channel);
    const middle = i + 0.5;
    const x = middle * T.cellSize * this.sky.spacing + (r(1) - 0.5) * 2 * T.jitter;
    const period = T.minPeriod + r(3) * (T.maxPeriod - T.minPeriod);
    const there: Thermal = {
      id: REAR + i,
      x,
      z: TUNING.circle.radius * (1 + (r(2) < 0.5 ? -1 : 1) * (T.minOffset + (T.maxOffset - T.minOffset) * r(6))),
      strength: T.strength * (TUNING.lane.weakest + TUNING.lane.spread * r(4)),
      radius: T.radius * (0.9 + 0.35 * r(5)),
      period,
      offset: r(7) - this.started / period,
    };
    const stands = i >= 1 && this.world.surfaceAt(x) !== 'water' && (i % 2 === 0 || !this.sky.clouds || !streetAt(this.world, x));
    let thermal = stands ? there : null;
    // Auch hier soll der Einstieg gelingen: Der erste Bart ist frisch, wenn man ankommt, dafür nur gewöhnlich stark.
    if (thermal && i === 1) thermal = { ...thermal, ...freshFor(arrivals(x, this.started), period), strength: Math.min(there.strength, T.strength) };
    let bad = this.missed(thermal, x);
    if (i >= 3 && deadEnd(bad, this.badBehind[i - 1], this.badBehind[i - 2])) {
      const at = this.landNear(middle, x);
      if (at !== null) {
        thermal = { ...there, ...freshFor(arrivals(at, this.started), period), x: at, strength: Math.max(there.strength, T.strength * STAND_IN) };
        bad = this.missed(thermal, at);
      }
    }
    this.behind.set(i, thermal);
    this.badBehind[i] = bad;
  }

  /** `lane`: 0 ist die gewohnte Reihe, 1 die hintere. */
  thermalsBetween(x0: number, x1: number, lane = 0): Thermal[] {
    const out: Thermal[] = [];
    const from = Math.floor((x0 - T.jitter) / (T.cellSize * this.sky.spacing));
    const to = Math.ceil((x1 + T.jitter) / (T.cellSize * this.sky.spacing));
    for (let i = from; i <= to; i++) {
      const t = lane ? this.rearCell(i) : this.cell(i);
      if (t) out.push(t);
    }
    return out;
  }

  stage(thermal: Thermal, time: number): ThermalStage {
    if (thermal.rescue) return { lift: 1, growth: 0, fray: 0, alpha: 0 };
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
    if (thermal.rescue) return { x: thermal.x, z: thermal.z };
    const a = time * 0.3 + thermal.id * 1.7;
    // Wo man die Seite wählt, rücken Kerne vor der Kreismitte ein Stück weiter nach vorn: Rechtsherum
    // passt der Kreis dort viel besser. Die Einstiegsbärte bleiben, wo sie sind.
    const easy = thermal.id === 1 || thermal.id === 2 || thermal.id === 5;
    const across = this.rules.turns && !easy && thermal.z < TUNING.circle.radius ? TUNING.circle.across * TUNING.circle.radius : 0;
    return {
      x: thermal.x + this.lean(thermal.x, alt, time) + Math.sin(a) * T.coreDrift,
      z: thermal.z - across + Math.sin(a * 0.8 + 2) * T.coreDrift,
    };
  }

  /** Nächster Bart, solange man noch in seiner Reichweite ist. */
  nearest(x: number, alt: number, time: number, reach = 420, lane = 0): Thermal | null {
    let best: Thermal | null = null;
    let nearest = reach;
    // Schräg im Wind steht der Bart unten weit vor seiner Wolke.
    const foot = x - this.lean(x, alt, time);
    for (const t of this.thermalsBetween(foot - reach, foot + reach, Math.round(lane))) {
      const d = Math.abs(t.x - foot);
      if (d > nearest) continue;
      nearest = d;
      best = t;
    }
    // Dicht über dem Boden zählt auch der Rettungsaufwind, erst recht, wenn der Bart darüber nicht trägt.
    if (!this.plain && alt - this.world.heightAt(x) < RESCUE.gone) {
      const dead = !best || this.stage(best, time).lift <= 0.05;
      for (const r of rescuesBetween(this.world, x - reach, x + reach)) {
        const d = Math.abs(r.x - x);
        if (d > reach || (!dead && d >= nearest)) continue;
        nearest = d;
        best = { id: -r.index, x: r.x, z: TUNING.circle.radius, strength: RESCUE.lift, radius: RESCUE.radius, period: 1, offset: 0, rescue: true };
      }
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

  /** Zählt Bärte einer Reihe und das Sinken um sie herum zu `lift`. */
  private addThermals(lift: number, lane: number, x: number, alt: number, time: number, z: number | undefined, power: number, base: number, foot: number): number {
    const { torn } = this.rules;
    const rough = torn ? TUNING.torn : { radius: 1, strength: 1, ringSink: 1 };
    for (const t of this.thermalsBetween(x - 900, x + 900, lane)) {
      const stage = this.stage(t, time);
      const core = this.core(t, time, alt);
      const dz = z === undefined ? 0 : z - core.z;
      const d = Math.hypot(x - core.x, dz);
      const s = t.radius * rough.radius;
      const gust = torn ? 1 + TUNING.torn.gust * (2 * noise(this.seed + t.id, time * TUNING.torn.gustRate, 272) - 1) : 1;
      lift += t.strength * rough.strength * gust * power * stage.lift * foot * this.topOut(t, stage, alt - base) * Math.exp(-(d * d) / (2 * s * s));
      if (stage.lift > 0) lift -= T.ringSink * rough.ringSink * power * stage.lift * Math.exp(-(((d - 2.7 * s) / s) ** 2));
    }
    return lift;
  }

  /** Vertikale Luftbewegung. Ohne z gilt der Flug mitten durch den Bart. */
  liftAt(x: number, alt: number, time: number, z?: number, lane = 0): number {
    const hour = hourAt(time);
    const sky = this.sky;
    const region = this.world.regionAt(x);
    const power = thermalPower(hour, region) * sky.thermals * region.thermals * this.sunlight(time) * (this.plain ? 1 : FAIR_POWER);
    const base = cloudBase(hour, region);
    const foot = 0.35 + 0.65 * smoothstep(60, 300, alt);
    let lift = -T.ambientSink * Math.min(1, power * 2);
    // Beim Wechsel zählen beide Reihen, je nachdem, wie weit man schon drüben ist.
    if (lane <= 0) lift = this.addThermals(lift, 0, x, alt, time, z, power, base, foot);
    else if (lane >= 1) lift = this.addThermals(lift, 1, x, alt, time, z, power, base, foot);
    else lift = (1 - lane) * this.addThermals(lift, 0, x, alt, time, z, power, base, foot) + lane * this.addThermals(lift, 1, x, alt, time, z, power, base, foot);
    if (!this.plain) lift += rescueLift(this.world, x, alt - this.world.heightAt(x), power, z === undefined ? 0 : (this.rules.turns ? Math.abs(z) : z) - TUNING.circle.radius);
    if (sky.clouds) lift += streetLift(this.world, x, alt, base, power);
    if (sky.showers) lift += showerLift(this.seed, x, alt, base, time, sky.showers);
    if (sky.waves) lift += waveLift(this.world, x, alt, alt - this.world.heightAt(x), base) * Math.min(1, windPower(hour));
    return lift + ridgeLift(this.world, x, alt - this.world.heightAt(x), windPower(hour) * sky.wind);
  }
}
