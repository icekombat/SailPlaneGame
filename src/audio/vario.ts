import { clamp, smoothstep } from '../core/math';
import { db, LEVEL } from './levels';
import { gainNode, Glide } from './param';

/** Der Steigton liegt immer in diesem Band. Die Musik bleibt darunter, die Signale meist darüber. */
export const VARIO_BAND = { low: 520, high: 1750 } as const;

const RISE = 4;
const SINK = -45;

/** 0..1, wird nach oben flacher, aber nie ganz flach: auch starke Bärte bleiben unterscheidbar. */
const strength = (vario: number) => 1 - Math.exp(-Math.max(0, vario) / 90);

export const climbPitch = (vario: number) => VARIO_BAND.low * (VARIO_BAND.high / VARIO_BAND.low) ** strength(vario);
/** Pieptöne pro Sekunde */
export const climbRate = (vario: number) => 2.5 + 8 * strength(vario);
export const sinkPitch = (vario: number) => clamp(300 + vario * 0.7, 160, 280);
/** Setzt weich ein, damit schnelles Gleiten nicht dauernd brummt. */
export const sinkAmount = (vario: number) => smoothstep(-SINK, 100, -vario);
/** Hohe Töne wirken lauter, darum etwas zurücknehmen. */
export const climbLevel = (vario: number) => db(LEVEL.vario) * (VARIO_BAND.low / climbPitch(vario)) ** 0.35;

export type VarioMode = 'off' | 'climb' | 'sink';

export function varioMode(vario: number, previous: VarioMode): VarioMode {
  // Kleine Hysterese, sonst flattert der Ton an der Schwelle.
  if (vario > (previous === 'climb' ? RISE - 2 : RISE)) return 'climb';
  return vario < SINK ? 'sink' : 'off';
}

const DUTY = 0.5;
const MIN_GAP = 0.3;

export interface Edge {
  at: number;
  on: boolean;
}

/**
 * Plant Anfang und Ende jedes Pieptons einzeln und erst kurz vorher. So liegt der Takt genau
 * auf der Audiouhr und folgt trotzdem sofort dem aktuellen Steigen.
 */
export class BeepClock {
  private on = false;
  private onset = -Infinity;
  private edge = -Infinity;

  reset(): void {
    this.on = false;
    this.onset = this.edge = -Infinity;
  }

  due(now: number, ahead: number, rate: number): Edge[] {
    const period = 1 / rate;
    const edges: Edge[] = [];
    for (;;) {
      const next = this.on ? this.onset + DUTY * period : Math.max(this.onset + period, this.edge + MIN_GAP * period);
      const at = Math.max(now, next);
      if (at >= now + ahead) return edges;
      this.on = !this.on;
      if (this.on) this.onset = at;
      this.edge = at;
      edges.push({ at, on: this.on });
    }
  }
}

/** Obertöne des Variotons: weicher als Dreieck, aber auch auf kleinen Lautsprechern hörbar. */
export const VARIO_PARTIALS = [0, 1, 0.3, 0.12, 0.04] as const;

export class Vario {
  private readonly osc: OscillatorNode;
  private readonly gate: AudioParam;
  private readonly pitch: Glide;
  private readonly level: Glide;
  private readonly clock = new BeepClock();
  private mode: VarioMode = 'off';

  constructor(ctx: AudioContext, out: AudioNode) {
    const level = gainNode(ctx, out);
    const gate = gainNode(ctx, level);
    this.osc = ctx.createOscillator();
    this.osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(VARIO_PARTIALS.length), new Float32Array(VARIO_PARTIALS)));
    this.osc.connect(gate);
    this.osc.start();
    this.gate = gate.gain;
    this.level = new Glide(level.gain, 0);
    this.pitch = new Glide(this.osc.frequency, VARIO_BAND.low);
  }

  update(vario: number, active: boolean, now: number, dt: number): void {
    const mode = active ? varioMode(vario, this.mode) : 'off';
    if (mode !== this.mode) {
      this.mode = mode;
      this.gate.cancelScheduledValues(now);
      this.gate.setTargetAtTime(mode === 'sink' ? 1 : 0, now, 0.015);
      this.clock.reset();
    }
    if (mode === 'climb') {
      this.pitch.to(climbPitch(vario), now, 0.012);
      this.level.to(climbLevel(vario), now, 0.012);
      // Der Vorlauf muss länger sein als ein Bild, sonst kämen die Flanken zu spät.
      for (const { at, on } of this.clock.due(now, clamp(dt * 1.6, 0.025, 0.06), climbRate(vario))) {
        this.gate.setTargetAtTime(on ? 1 : 0, at, on ? 0.005 : 0.016);
      }
    } else if (mode === 'sink') {
      this.pitch.to(sinkPitch(vario), now, 0.03);
      this.level.to(db(LEVEL.sink) * sinkAmount(vario), now, 0.06);
    }
  }
}
