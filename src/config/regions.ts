/** Eine Gegend Deutschlands: was das Gelände und die Luft dort besonders macht. */
export interface Region {
  id: RegionId;
  name: string;
  /** Ein Satz für die Auswahl */
  text: string;
  /** Lage auf der Karte, in Grad */
  lon: number;
  lat: number;
  /** Höhe der großen und der kleinen Hügelwellen */
  hills: readonly [number, number];
  /** Anteil der Abschnitte mit Hang und mit Wolkenstraße, der Rest ist frei */
  ridges: number;
  streets: number;
  ridge: {
    /** Abstand vom vorigen Flugplatz */
    offset: number;
    minLength: number;
    maxLength: number;
    minHeight: number;
    maxHeight: number;
    /** Länge des Anstiegs und des Abfalls */
    up: number;
    down: number;
    /** Abstand der Kuppen, 1 = wie in der Rhön */
    waves: number;
    /** Sinken im Lee hinter dem Kamm, 0 = keines */
    lee: number;
  };
  street: { minLength: number; maxLength: number };
  /** Stärke der Bärte und Höhe der Wolkenbasis, 1 = wie in der Rhön */
  thermals: number;
  /** Wie oft ein Bart fehlt, 0..1 */
  gaps: number;
  base: number;
  /** Anteile der Geländearten außerhalb von Plätzen und Hängen */
  ground: { field: number; forest: number; heath: number; village: number };
}

export type RegionId = 'heide' | 'rhoen' | 'alpen';

const HILLY_RIDGE = { offset: 4200, minLength: 4600, maxLength: 6400, minHeight: 230, maxHeight: 340, up: 1700, down: 1700, waves: 1, lee: 0 };

/** Von Nord nach Süd. */
export const REGIONS: Record<RegionId, Region> = {
  heide: {
    id: 'heide',
    name: 'Lüneburger Heide',
    text: 'Flach und weit: kein Hang, dafür lange Wolkenstraßen.',
    lon: 9.95,
    lat: 53.1,
    hills: [30, 12],
    ridges: 0,
    streets: 0.6,
    ridge: HILLY_RIDGE,
    street: { minLength: 5800, maxLength: 7600 },
    thermals: 1,
    gaps: 0.12,
    base: 0.96,
    ground: { field: 0.5, forest: 0.2, heath: 0.22, village: 0.08 },
  },
  rhoen: {
    id: 'rhoen',
    name: 'Rhön',
    text: 'Von allem etwas: Hänge, Bärte und Wolkenstraßen.',
    lon: 9.95,
    lat: 50.5,
    hills: [95, 26],
    ridges: 0.42,
    streets: 0.42,
    ridge: HILLY_RIDGE,
    street: { minLength: 5200, maxLength: 7200 },
    thermals: 1,
    gaps: 0.12,
    base: 1,
    ground: { field: 0.52, forest: 0.32, heath: 0, village: 0.16 },
  },
  alpen: {
    id: 'alpen',
    name: 'Alpen',
    text: 'Hohe Hänge und starke Bärte, aber kaum Platz zum Landen.',
    lon: 11.2,
    lat: 47.6,
    hills: [120, 30],
    ridges: 0.7,
    streets: 0,
    ridge: { offset: 3300, minLength: 7800, maxLength: 9000, minHeight: 520, maxHeight: 700, up: 3500, down: 2700, waves: 2, lee: 57 },
    street: { minLength: 5200, maxLength: 7200 },
    thermals: 1.12,
    gaps: 0.3,
    base: 1.15,
    ground: { field: 0.24, forest: 0.6, heath: 0, village: 0.16 },
  },
};

export const REGION_IDS = Object.keys(REGIONS) as RegionId[];

/** Jeden Tag geht es in eine andere Gegend. */
export const regionForDay = (date: Date): RegionId =>
  REGION_IDS[Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5) % REGION_IDS.length];

export const isRegion = (name: unknown): name is RegionId => typeof name === 'string' && Object.hasOwn(REGIONS, name);
