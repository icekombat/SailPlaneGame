import type { RegionId } from '../config/regions';

/** Ein echter Flugplatz auf der Route, Lage in Grad */
export interface Stop {
  name: string;
  lon: number;
  lat: number;
}

/** Kennung einer Etappe. Sie bleibt, wenn sich die Reihenfolge ändert, die Nummer nicht. */
export type StageId = 'nordholz' | 'waren' | 'uelzen' | 'luesse' | 'oerlinghausen' | 'ballenstedt' | 'pirna' | 'daun' | 'wasserkuppe' | 'hahnweide' | 'winzeln' | 'unterwoessen';

export interface Stage extends Stop {
  id: StageId;
  region: RegionId;
  /** So viele Plätze weit ist das Ziel, jeder rund 16 km hinter dem vorigen */
  legs: number;
}

export const START: Stop = { name: 'St. Peter-Ording', lon: 8.69, lat: 54.31 };

/** Der gewohnte Weg. Jede Etappe führt durch eine Region zu einem ihrer Segelflugplätze. */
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

/** Eine Abzweigung: An dieser Stelle der Reise stehen zwei gleich lange Wege zur Wahl. */
export interface Fork {
  /** Nummer der Etappe in STAGES */
  slot: number;
  /** Der andere Weg */
  other: Stage;
  /** Ein Satz zum gewohnten und einer zum anderen Weg */
  notes: readonly [string, string];
}

export const FORKS: readonly Fork[] = [
  {
    slot: 2,
    other: { id: 'luesse', region: 'brandenburg', name: 'Lüsse', lon: 12.67, lat: 52.14, legs: 3 },
    notes: ['Flach und weit, lange Wolkenstraßen tragen dich.', 'Sehr starke Bärte über Sand und Kiefern, aber weit auseinander.'],
  },
  {
    slot: 3,
    other: { id: 'ballenstedt', region: 'harz', name: 'Ballenstedt', lon: 11.23, lat: 51.75, legs: 3 },
    notes: ['Ein langer, niedriger Kamm, an dem du dicht entlangfliegst.', 'Ein hoher Block: vorn trägt der Hang, dahinter sinkt es.'],
  },
  {
    slot: 4,
    other: { id: 'daun', region: 'eifel', name: 'Daun', lon: 6.86, lat: 50.18, legs: 3 },
    notes: ['Tafelberge mit kräftigem Aufwind an den Felskanten.', 'Lauter Vulkankegel: Spring von einem zum nächsten.'],
  },
];

/** Alle Etappen in Routenreihenfolge, die anderen Wege hinter den gewohnten */
export const ALL_STAGES: readonly Stage[] = STAGES.flatMap((stage, i) => [stage, ...FORKS.filter((f) => f.slot === i).map((f) => f.other)]);

export const isStageId = (v: unknown): v is StageId => ALL_STAGES.some((stage) => stage.id === v);

/** Die Etappe an dieser Stelle. `way` nennt die gewählten anderen Wege. */
export function stageAt(way: readonly StageId[] | undefined, slot: number): Stage {
  const fork = FORKS.find((f) => f.slot === slot);
  return fork && way?.includes(fork.other.id) ? fork.other : STAGES[slot];
}

export const routeOf = (way?: readonly StageId[]): Stage[] => STAGES.map((_, i) => stageAt(way, i));

/** So viele Plätze liegen vor dem Anfang dieser Etappe. Alle Wege sind gleich lang. */
export const legsBefore = (slot: number) => STAGES.slice(0, slot).reduce((sum, stage) => sum + stage.legs, 0);
