import { cloudAt } from '../air/clouds';
import { cloudBase, windPower } from '../air/day';
import { showerOnLeg, WEATHER } from '../air/weather';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { clamp, smoothstep } from '../core/math';
import { noise } from '../core/random';
import { buffet } from '../flight/stall';
import { ridgeLift } from '../world/ridges';
import { db, FLAT_Q, LEVEL, noiseRms } from './levels';
import { filterNode, gainNode, Glide } from './param';
import type { Syllable, Voices } from './voices';

/** Stärken der Umgebungsgeräusche, 1 = Pegel aus `LEVEL`. */
export interface Surroundings {
  speed: number;
  wind: number;
  hiss: number;
  brakes: number;
  ridge: number;
  rain: number;
  roll: number;
  winch: number;
  /** Nähe zum Boden 0..1 */
  ground: number;
  /** Wie dicht die Wolke um das Flugzeug ist 0..1 */
  fog: number;
}

/** Obergrenze des Fahrtwinds, erreicht bei Höchstfahrt. */
export const MAX_WIND = 3.8;
export const MAX_HISS = 7.4;

export function rainAt(game: Game): number {
  const { seed, weather, time, hour, glider: g } = game.state;
  if (weather !== 'showers') return 0;
  const shower = showerOnLeg(seed, Math.floor(g.x / TUNING.world.airfieldSpacing), time);
  if (!shower) return 0;
  const { halfWidth } = TUNING.shower;
  const inside = 1 - smoothstep(halfWidth * 0.7, halfWidth * 1.05, Math.abs(g.x - shower.x));
  const base = cloudBase(hour, game.world.regionAt(g.x));
  return shower.strength * inside * (1 - smoothstep(base - 60, base + 60, g.alt));
}

export function surroundings(game: Game): Surroundings {
  const { weather, hour, phase, result, glider: g } = game.state;
  const airborne = phase === 'flying' || phase === 'circling';
  const moving = airborne || phase === 'launch' || phase === 'rollout';
  const speed = moving ? g.speed / TUNING.flight.bestSpeed : 0;
  const height = g.alt - game.world.heightAt(g.x);
  const ridge = airborne ? clamp(ridgeLift(game.world, g.x, height, windPower(hour) * WEATHER[weather].wind) / 120, 0, 1) : 0;
  return {
    speed,
    ridge,
    wind: Math.min(MAX_WIND, speed ** 2 + 1.2 * ridge),
    hiss: Math.min(MAX_HISS, speed ** 3),
    // Kurz vor dem Strömungsabriss rüttelt es wie mit Klappen.
    brakes: moving ? Math.max(g.brakes * clamp(speed, 0, 1), game.rules.stall && phase === 'flying' ? buffet(g) : 0) : 0,
    rain: airborne || phase === 'rollout' ? rainAt(game) : 0,
    roll: phase === 'rollout' && result?.kind !== 'crash' ? clamp(speed * 1.5, 0, 1) : 0,
    winch: phase === 'launch' ? 1 : 0,
    ground: 1 - smoothstep(60, 320, height),
    fog: airborne ? cloudAt(game.air, game.state.seed, g.x, g.alt, game.state.time).fog : 0,
  };
}

/** Regen als fertige Schleife: feines Rauschen und einzelne Tropfen auf der Haube. */
function rainBuffer(ctx: BaseAudioContext, rms: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, rate * 4, rate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() - 0.5;
    data[i] = (white - last) * 0.35;
    last = white;
  }
  for (let drop = 0; drop < 180; drop++) {
    const at = Math.floor(Math.random() * data.length);
    const w = (2 * Math.PI * (1900 + 2600 * Math.random())) / rate;
    const loud = 0.25 + 0.6 * Math.random() ** 2;
    const fade = rate * (0.002 + 0.004 * Math.random());
    for (let i = 0; i < fade * 6; i++) data[(at + i) % data.length] += loud * Math.sin(w * i) * Math.exp(-i / fade);
  }
  const scale = rms / Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
  for (let i = 0; i < data.length; i++) data[i] = clamp(data[i] * scale, -4 * rms, 4 * rms);
  return buffer;
}

const between = (a: number, b: number) => a + (b - a) * Math.random();

function birdCall(at: number): Syllable[] {
  const kind = Math.floor(Math.random() * 3);
  const f = between(3000, 4300);
  if (kind === 0) {
    // Triller
    return Array.from({ length: 4 + Math.floor(Math.random() * 4) }, (_, i) => ({ at: at + i * 0.085, length: 0.055, from: f * 1.12, to: f }));
  }
  if (kind === 1) {
    // Zwei Rufe und ein fallender
    return [
      { at, length: 0.07, from: f, to: f * 1.1 },
      { at: at + 0.15, length: 0.07, from: f, to: f * 1.1 },
      { at: at + 0.32, length: 0.18, from: f * 1.05, to: f * 0.82 },
    ];
  }
  return [{ at, length: 0.13, from: f * 1.2, to: f * 0.9 }];
}

const cricketCall = (at: number): Syllable[] =>
  [0, 1, 2].map((i) => ({ at: at + i * 0.034, length: 0.022, from: 4350, to: 4300 }));

const WIND_Q = 0.8;
const HISS = { freq: 3400, q: 0.8 };
const BRAKE = { freq: 850, q: 0.6 };
const ROLL_FREQ = 260;
const RAIN_RMS = 0.1;

export class Ambience {
  private readonly rate: number;
  private readonly windTone: Glide;
  private readonly wind: Glide;
  private readonly hiss: Glide;
  private readonly brakes: Glide;
  private readonly roll: Glide;
  private readonly rain: Glide;
  private readonly winch: Glide;
  private readonly winchTone: Glide;
  private nextCall = 0;

  constructor(ctx: AudioContext, private readonly out: AudioNode, private readonly voices: Voices, noiseBuffer: AudioBuffer) {
    this.rate = ctx.sampleRate;
    const loop = (buffer: AudioBuffer) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.start();
      return source;
    };
    const white = loop(noiseBuffer);
    const layer = (type: BiquadFilterType, freq: number, q: number) => {
      const gain = gainNode(ctx, out);
      const filter = filterNode(ctx, gain, type, freq, q);
      white.connect(filter);
      return { gain: new Glide(gain.gain), filter };
    };
    const wind = layer('bandpass', 200, WIND_Q);
    this.wind = wind.gain;
    this.windTone = new Glide(wind.filter.frequency);
    this.hiss = layer('bandpass', HISS.freq, HISS.q).gain;
    this.brakes = layer('bandpass', BRAKE.freq, BRAKE.q).gain;
    this.roll = layer('lowpass', ROLL_FREQ, FLAT_Q).gain;

    const rain = gainNode(ctx, out);
    loop(rainBuffer(ctx, RAIN_RMS)).connect(rain);
    this.rain = new Glide(rain.gain);

    const winch = gainNode(ctx, out);
    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.connect(filterNode(ctx, winch, 'lowpass', 340, FLAT_Q));
    motor.start();
    this.winch = new Glide(winch.gain);
    this.winchTone = new Glide(motor.frequency, 60);
  }

  /** `wildlife` aus: am Flugplatz rufen die Tiere aus airfield.ts. */
  update(game: Game, now: number, wildlife = true): void {
    const s = surroundings(game);
    // Böen, am Hang kräftiger; Klappen und Räder rütteln schneller.
    const gust = 1 - (0.2 + 0.3 * s.ridge) * noise(7, now * (0.5 + 0.6 * s.ridge), 1);
    const shake = 0.65 + 0.35 * noise(7, now * 15, 2);

    // In der Wolke klingt der Fahrtwind wie in Watte.
    const tone = (190 + 170 * Math.min(2.2, s.speed)) * (1 - 0.35 * s.fog);
    this.windTone.to(tone, now, 0.08);
    this.wind.to((db(LEVEL.wind) * s.wind * gust) / noiseRms('bandpass', tone, this.rate, WIND_Q), now, 0.08);
    this.hiss.to((db(LEVEL.hiss) * s.hiss * gust * (1 - 0.7 * s.fog)) / noiseRms('bandpass', HISS.freq, this.rate, HISS.q), now, 0.08);
    this.brakes.to((db(LEVEL.brakes) * s.brakes * shake) / noiseRms('bandpass', BRAKE.freq, this.rate, BRAKE.q), now, 0.04);
    this.roll.to((db(LEVEL.roll) * s.roll * shake) / noiseRms('lowpass', ROLL_FREQ, this.rate), now, 0.03);
    this.rain.to((db(LEVEL.rain) * s.rain) / RAIN_RMS, now, 0.2);

    this.winch.to(db(LEVEL.winch) * s.winch, now, s.winch ? 0.15 : 0.04);
    this.winchTone.to(60 + 55 * Math.sin(Math.min(game.state.launchAngle, Math.PI / 2)), now, 0.05);
    if (wildlife) this.callAnimals(s.ground, game.state.hour, now);
  }

  private callAnimals(ground: number, hour: number, now: number): void {
    if (now < this.nextCall) return;
    const crickets = smoothstep(18.2, 19.6, hour);
    const evening = Math.random() < crickets;
    this.nextCall = now + (evening ? between(0.55, 1) : between(0.9, 3.4));
    if (ground < 0.05) return;
    const at = now + 0.05;
    // In der Dämmerung schweigen die Vögel, bevor alle Grillen da sind.
    const level = evening ? 0.7 : between(0.35, 1) * (1 - smoothstep(17.6, 19.4, hour));
    if (level > 0.05) this.voices.chirp(this.out, evening ? cricketCall(at) : birdCall(at), db(LEVEL.nature) * level * ground);
  }
}
