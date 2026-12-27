import { filterNode, gainNode } from './param';
import { FLAT_Q, noiseRms } from './levels';

export interface Note {
  at: number;
  freq: number;
  /** Spitzenwert, nicht in dB */
  level: number;
  /** Zeitkonstanten in Sekunden */
  attack?: number;
  decay: number;
  hold?: number;
  wave?: OscillatorType;
  /** Teiltöne als [Frequenzverhältnis, Anteil] */
  layers?: ReadonlyArray<readonly [number, number]>;
  slideTo?: number;
}

export interface Syllable {
  at: number;
  length: number;
  from: number;
  to: number;
}

/** Verlauf eines Werts als Schritte [Versatz in Sekunden, Ziel, Zeitkonstante] */
export type Course = ReadonlyArray<readonly [number, number, number]>;

interface Voice {
  env: GainNode;
  sources: AudioScheduledSourceNode[];
}

const PURE = [[1, 1]] as const;
/** Nach so vielen Zeitkonstanten ist ein Ausklang unhörbar (-60 dB). */
const SILENT = 7;

/**
 * Kurzlebige Stimmen, die sich nach dem Ausklingen selbst abbauen. Hüllkurven bestehen nur aus
 * setTargetAtTime: die lassen sich jederzeit abbrechen, ohne dass der Wert springt.
 */
export class Voices {
  private live = new Set<Voice>();

  constructor(private readonly ctx: BaseAudioContext, private readonly noise: AudioBuffer) {}

  /** Stimmen, die noch nicht abgebaut sind */
  get count(): number {
    return this.live.size;
  }

  private open(out: AudioNode, sources: AudioScheduledSourceNode[]): Voice {
    const voice = { env: gainNode(this.ctx, out), sources };
    this.live.add(voice);
    sources[0].onended = () => {
      voice.env.disconnect();
      this.live.delete(voice);
    };
    return voice;
  }

  private shape(env: GainNode, at: number, level: number, attack: number, hold: number, decay: number): number {
    env.gain.setTargetAtTime(level, at, attack);
    env.gain.setTargetAtTime(0, at + hold, decay);
    return at + hold + decay * SILENT;
  }

  play(out: AudioNode, note: Note): void {
    const { freq, level, decay, attack = 0.003, hold = attack * 5, wave = 'sine', layers = PURE, slideTo } = note;
    const at = Math.max(note.at, this.ctx.currentTime);
    const oscs = layers.map(() => this.ctx.createOscillator());
    const { env } = this.open(out, oscs);
    const end = this.shape(env, at, level, attack, hold, decay);
    layers.forEach(([ratio, share], i) => {
      const osc = oscs[i];
      osc.type = wave;
      osc.frequency.value = freq * ratio;
      if (slideTo) osc.frequency.setTargetAtTime(slideTo * ratio, at, decay * 0.5);
      osc.connect(share === 1 ? env : gainNode(this.ctx, env, share));
      osc.start(at);
      osc.stop(end);
    });
  }

  /** Mehrere kurze Laute mit gleitender Tonhöhe aus einem Oszillator. */
  chirp(out: AudioNode, syllables: Syllable[], level: number): void {
    const osc = this.ctx.createOscillator();
    const { env } = this.open(out, [osc]);
    let end = 0;
    for (const s of syllables) {
      osc.frequency.setValueAtTime(s.from, s.at);
      osc.frequency.setTargetAtTime(s.to, s.at, s.length * 0.4);
      end = this.shape(env, s.at, level, s.length * 0.15, s.length * 0.65, s.length * 0.12);
    }
    osc.connect(env);
    osc.start(syllables[0].at);
    osc.stop(end);
  }

  /** Länger laufender Klang hinter einem Tiefpass, `ratios` sind gegeneinander verstimmte Stimmen. */
  drone(out: AudioNode, at: number, ratios: readonly number[], pitch: Course, loud: Course, cutoff: number): void {
    const oscs = ratios.map(() => this.ctx.createOscillator());
    const { env } = this.open(out, oscs);
    const filter = filterNode(this.ctx, env, 'lowpass', cutoff, FLAT_Q);
    for (const [t, level, tau] of loud) env.gain.setTargetAtTime(level / ratios.length, at + t, tau);
    const [last, , fade] = loud[loud.length - 1];
    ratios.forEach((ratio, i) => {
      const osc = oscs[i];
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitch[0][1] * ratio, at);
      for (const [t, freq, tau] of pitch.slice(1)) osc.frequency.setTargetAtTime(freq * ratio, at + t, tau);
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + last + fade * SILENT);
    });
  }

  /** Kurzer Rauschstoß, `rms` ist der Effektivwert am Anfang. */
  burst(out: AudioNode, at: number, type: 'bandpass' | 'lowpass', freq: number, rms: number, decay: number): void {
    const start = Math.max(at, this.ctx.currentTime);
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const { env } = this.open(out, [source]);
    const end = this.shape(env, start, rms / noiseRms(type, freq, this.ctx.sampleRate), 0.002, 0.01, decay);
    source.connect(filterNode(this.ctx, env, type, freq, type === 'bandpass' ? 1 : FLAT_Q));
    source.start(start, Math.random() * (this.noise.duration - 2));
    source.stop(end);
  }

  /** Vorab berechneter Klang, der nach `decay` ausgedämpft wird. */
  sample(out: AudioNode, buffer: AudioBuffer, at: number, level: number, decay: number): void {
    const start = Math.max(at, this.ctx.currentTime);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const { env } = this.open(out, [source]);
    const end = this.shape(env, start, level, 0.002, 0.05, decay);
    source.connect(env);
    source.start(start);
    source.stop(Math.min(end, start + buffer.duration));
  }

  stopAll(now: number, fade: number): void {
    for (const { env, sources } of this.live) {
      env.gain.cancelScheduledValues(now);
      env.gain.setTargetAtTime(0, now, fade);
      for (const s of sources) s.stop(now + fade * SILENT);
    }
  }
}
