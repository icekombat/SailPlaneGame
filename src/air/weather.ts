import { TUNING } from '../config/tuning';
import { smoothstep } from '../core/math';
import { hash } from '../core/random';

export type WeatherKind = 'cumulus' | 'blue' | 'windy' | 'showers';

export interface Weather {
  kind: WeatherKind;
  name: string;
  tip: string;
  thermals: number;
  wind: number;
}

export const WEATHER: Record<WeatherKind, Weather> = {
  cumulus: { kind: 'cumulus', name: 'Wolkenthermik', tip: 'Flieg unter die prallen Wolken', thermals: 1, wind: 1 },
  blue: { kind: 'blue', name: 'Blauthermik', tip: 'Keine Wolken heute: Achte auf Bussarde und flimmernde Luft', thermals: 1.12, wind: 0.9 },
  windy: { kind: 'windy', name: 'Starker Wind', tip: 'Schwache Bärte, aber der Hang trägt heute kräftig', thermals: 0.86, wind: 1.4 },
  showers: { kind: 'showers', name: 'Schauer', tip: 'Vor dem Regen steigt es, darin geht es steil abwärts', thermals: 1.06, wind: 1 },
};

export const isWeather = (name: string | null): name is WeatherKind => name !== null && Object.hasOwn(WEATHER, name);

export function weatherFor(seed: number): WeatherKind {
  const r = hash(seed, 0, 250);
  return r < 0.4 ? 'cumulus' : r < 0.6 ? 'blue' : r < 0.8 ? 'windy' : 'showers';
}

const S = TUNING.shower;

export interface Shower {
  /** Eindeutig je Schauer, für die Form der Wolke */
  id: number;
  x: number;
  /** 0 = trocken, 1 = voller Regen */
  strength: number;
}

function shower(seed: number, index: number, time: number, offset: number, channel: number, id: number): Shower {
  const x = index * TUNING.world.airfieldSpacing + offset + (hash(seed, index, channel) - 0.5) * 600;
  const phase = (time / S.period + hash(seed, index, channel + 1)) % 1;
  // Eine Weile nach Sonnenuntergang regnet es sich aus, sonst segelte ein guter Gleiter ewig von Schauer zu Schauer.
  const night = smoothstep(S.over, S.over + 30, time);
  const strength = smoothstep(0.05, 0.2, phase) * (1 - smoothstep(0.55, 0.68, phase)) * (1 - night);
  return { id, x, strength };
}

/** Schauer stehen vor den Flugplätzen und kommen und gehen. */
export const showerOnLeg = (seed: number, index: number, time: number): Shower | null =>
  index < 0 ? null : shower(seed, index, time, S.legOffset, 251, index);

/** Alle Schauer eines Abschnitts. `amount`: 0 = keine, 1 = vereinzelt, 2 = viele */
export function showersOnLeg(seed: number, index: number, time: number, amount = 1): Shower[] {
  const first = amount > 0 ? showerOnLeg(seed, index, time) : null;
  if (!first) return [];
  // Vom Start aus bleibt es auch an nassen Tagen bei einem.
  return amount > 1 && index > 0 ? [shower(seed, index, time, S.secondOffset, 253, 100000 + index), first] : [first];
}

/** Sinken im Regen, Steigen an der Vorderseite. */
export function showerLift(seed: number, x: number, alt: number, base: number, time: number, amount = 1): number {
  let lift = 0;
  for (const { x: at, strength } of showersOnLeg(seed, Math.floor(x / TUNING.world.airfieldSpacing), time, amount)) {
    if (strength <= 0) continue;
    const d = x - at;
    const rain = 1 - smoothstep(S.halfWidth * 0.7, S.halfWidth, Math.abs(d));
    const front = smoothstep(-S.halfWidth - S.front, -S.halfWidth - S.front * 0.5, d) * (1 - smoothstep(-S.halfWidth - 60, -S.halfWidth, d));
    const below = 1 - smoothstep(base - 90, base, alt);
    lift += strength * (S.lift * front * below - S.sink * rain);
  }
  return lift;
}
