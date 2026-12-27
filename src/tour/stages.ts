import type { RegionId } from '../config/regions';

/** Ein echter Flugplatz auf der Route, Lage in Grad */
export interface Stop {
  name: string;
  lon: number;
  lat: number;
}

/** Kennung einer Etappe. Sie bleibt, wenn sich die Reihenfolge ändert, die Nummer nicht. */
export type StageId = 'nordholz' | 'waren' | 'uelzen' | 'oerlinghausen' | 'pirna' | 'wasserkuppe' | 'hahnweide' | 'winzeln' | 'unterwoessen';

export interface Stage extends Stop {
  id: StageId;
  region: RegionId;
  /** So viele Plätze weit ist das Ziel, jeder rund 16 km hinter dem vorigen */
  legs: number;
}

export const START: Stop = { name: 'St. Peter-Ording', lon: 8.69, lat: 54.31 };

/** Jede Etappe führt durch eine Region zu einem ihrer Segelflugplätze. */
export const STAGES: readonly Stage[] = [
  { id: 'nordholz', region: 'kueste', name: 'Nordholz-Spieka', lon: 8.64, lat: 53.77, legs: 3 },
  { id: 'waren', region: 'seen', name: 'Waren-Vielist', lon: 12.65, lat: 53.57, legs: 3 },
  { id: 'uelzen', region: 'heide', name: 'Uelzen', lon: 10.46, lat: 52.98, legs: 3 },
  { id: 'oerlinghausen', region: 'teuto', name: 'Oerlinghausen', lon: 8.66, lat: 51.93, legs: 3 },
  { id: 'pirna', region: 'sachsen', name: 'Pirna', lon: 13.91, lat: 50.98, legs: 3 },
  { id: 'wasserkuppe', region: 'rhoen', name: 'Wasserkuppe', lon: 9.95, lat: 50.5, legs: 3 },
  { id: 'hahnweide', region: 'alb', name: 'Hahnweide', lon: 9.43, lat: 48.63, legs: 3 },
  { id: 'winzeln', region: 'schwarzwald', name: 'Winzeln', lon: 8.43, lat: 48.28, legs: 3 },
  { id: 'unterwoessen', region: 'alpen', name: 'Unterwössen', lon: 12.44, lat: 47.73, legs: 3 },
];
