import type { WeatherKind } from '../air/weather';
import type { Region } from '../config/regions';
import { hash } from '../core/random';

export type Strength = 'weak' | 'good' | 'strong';

export interface DayWeather {
  kind: WeatherKind;
  strength: Strength;
}

/** `thermals` und `base` gelten zusätzlich zu dem, was die Region mitbringt. */
export const STRENGTHS: Record<Strength, { name: string; text: string; thermals: number; base: number }> = {
  weak: { name: 'schwach', text: 'Schwache Bärte, tiefe Wolken: Das Ziel ist schwer zu erreichen.', thermals: 0.58, base: 0.74 },
  good: { name: 'gut', text: 'Ordentliches Steigen: Das Ziel ist zu schaffen.', thermals: 1, base: 1 },
  strong: { name: 'stark', text: 'Kräftige Bärte bis hoch hinauf: Ein Tag für Strecke.', thermals: 1.12, base: 1.08 },
};

const weakAt = (seed: number, day: number) => day > 1 && hash(seed, day, 802) < 0.4;

/** Das Wetter steht mit der Reise fest, die Vorhersage stimmt also immer. Auf einen schwachen Tag folgt nie noch einer. */
export function weatherOn(seed: number, day: number): DayWeather {
  const r = hash(seed, day, 801);
  const kind: WeatherKind = r < 0.34 ? 'cumulus' : r < 0.56 ? 'blue' : r < 0.78 ? 'windy' : 'showers';
  const weak = weakAt(seed, day) && !weakAt(seed, day - 1);
  return { kind, strength: weak ? 'weak' : hash(seed, day, 803) < 0.4 ? 'strong' : 'good' };
}

export const regionOn = (region: Region, { strength }: DayWeather): Region => ({
  ...region,
  thermals: region.thermals * STRENGTHS[strength].thermals,
  base: region.base * STRENGTHS[strength].base,
});
