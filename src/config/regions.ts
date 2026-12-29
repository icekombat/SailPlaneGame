export interface Peaks {
  /** Ungefährer Abstand der Gipfel */
  spacing: number;
  /** So tief reichen die Scharten, als Anteil der Gipfelhöhe */
  notch: number;
  /** Anteil der Breite, der oben eben ist: 0 = Spitze, 1 = Tafel */
  flat: number;
  /** Der erste Bergzug ist niedriger, als Anteil der Höhe */
  first: number;
  /** Sinken im Lee der Gipfel */
  lee: number;
  /** Bei starkem Wind stehen dahinter Leewellen */
  wave: boolean;
}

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
  /** Höhe der Flugplätze */
  plain: number;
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
    /** Einzelne Gipfel mit Scharten dazwischen statt eines langen Rückens */
    peaks: Peaks | null;
  };
  street: { minLength: number; maxLength: number };
  /** Stärke der Bärte und Höhe der Wolkenbasis, 1 = wie in der Rhön */
  thermals: number;
  /** Wie oft ein Bart fehlt, 0..1 */
  gaps: number;
  base: number;
  /** Die Thermik erwacht spät: Um 11 Uhr fehlt dieser Anteil, ab 14 Uhr ist sie voll da. */
  late?: number;
  /** Anteile der Geländearten außerhalb von Plätzen und Hängen */
  ground: { field: number; forest: number; heath: number; water: number; village: number };
}

export type RegionId = 'kueste' | 'seen' | 'heide' | 'brandenburg' | 'teuto' | 'harz' | 'sachsen' | 'thueringen' | 'rhoen' | 'eifel' | 'bayerwald' | 'alb' | 'schwarzwald' | 'alpen';

const HILLY_RIDGE = { offset: 4200, minLength: 4600, maxLength: 6400, minHeight: 230, maxHeight: 340, up: 1700, down: 1700, waves: 1, peaks: null };

/** Von Nord nach Süd. */
export const REGIONS: Record<RegionId, Region> = {
  kueste: {
    id: 'kueste',
    name: 'Nordseeküste',
    text: 'An der Seewindfront trägt es weit, aber tief. Im Watt kannst du nicht landen.',
    lon: 8.6,
    lat: 53.68,
    hills: [4, 2],
    plain: 3,
    ridges: 0,
    streets: 0.85,
    ridge: HILLY_RIDGE,
    street: { minLength: 6400, maxLength: 7600 },
    thermals: 1.05,
    gaps: 0,
    base: 0.95,
    ground: { field: 0.56, forest: 0.04, heath: 0, water: 0.26, village: 0.14 },
  },
  seen: {
    id: 'seen',
    name: 'Seenplatte',
    text: 'Über den Seen steigt nichts. Such die Bärte über Feldern und Wald.',
    lon: 12.7,
    lat: 53.4,
    hills: [9, 4],
    plain: 6,
    ridges: 0,
    streets: 0.3,
    ridge: HILLY_RIDGE,
    street: { minLength: 5200, maxLength: 7000 },
    thermals: 1.08,
    gaps: 0.05,
    base: 1,
    ground: { field: 0.36, forest: 0.28, heath: 0, water: 0.28, village: 0.08 },
  },
  heide: {
    id: 'heide',
    name: 'Lüneburger Heide',
    text: 'Flach und weit: kein Hang, dafür lange Wolkenstraßen.',
    lon: 9.95,
    lat: 53.1,
    hills: [7, 3],
    plain: 5,
    ridges: 0,
    streets: 0.6,
    ridge: HILLY_RIDGE,
    street: { minLength: 5800, maxLength: 7600 },
    thermals: 1,
    gaps: 0.12,
    base: 0.96,
    ground: { field: 0.5, forest: 0.2, heath: 0.22, water: 0, village: 0.08 },
  },
  brandenburg: {
    id: 'brandenburg',
    name: 'Brandenburg',
    text: 'Über Sand und Kiefern steigen die stärksten Bärte. Doch von einem zum nächsten ist es weit.',
    lon: 13.1,
    lat: 52.15,
    hills: [16, 6],
    plain: 8,
    ridges: 0,
    streets: 0.3,
    ridge: HILLY_RIDGE,
    street: { minLength: 5200, maxLength: 6800 },
    thermals: 1.2,
    gaps: 0.36,
    base: 1.2,
    ground: { field: 0.38, forest: 0.46, heath: 0.05, water: 0.04, village: 0.07 },
  },
  teuto: {
    id: 'teuto',
    name: 'Teutoburger Wald',
    text: 'Ein langer, niedriger Kamm. Bleib dicht dran, dann trägt er dich weit.',
    lon: 8.7,
    lat: 51.98,
    hills: [50, 16],
    plain: 18,
    ridges: 0.92,
    streets: 0,
    ridge: { offset: 2700, minLength: 9000, maxLength: 9700, minHeight: 150, maxHeight: 220, up: 1300, down: 1300, waves: 1.3, peaks: null },
    street: { minLength: 5200, maxLength: 7200 },
    thermals: 0.98,
    gaps: 0.15,
    base: 0.95,
    ground: { field: 0.5, forest: 0.32, heath: 0, water: 0, village: 0.18 },
  },
  harz: {
    id: 'harz',
    name: 'Harz',
    text: 'Ein einziger hoher Block. Vorn trägt der Hang, dahinter sinkt es, und bei starkem Wind stehen dort Wellen.',
    lon: 10.62,
    lat: 51.78,
    hills: [70, 24],
    plain: 24,
    ridges: 0.8,
    streets: 0.1,
    ridge: {
      offset: 3000, minLength: 7800, maxLength: 9000, minHeight: 520, maxHeight: 640, up: 1600, down: 1300, waves: 1,
      peaks: { spacing: 8400, notch: 0.8, flat: 0.3, first: 0.72, lee: 90, wave: true },
    },
    street: { minLength: 5200, maxLength: 7000 },
    thermals: 1.02,
    gaps: 0.26,
    base: 1.1,
    ground: { field: 0.42, forest: 0.44, heath: 0, water: 0, village: 0.14 },
  },
  sachsen: {
    id: 'sachsen',
    name: 'Sächsische Schweiz',
    text: 'Tafelberge: An der Felskante steigt es kräftig, oben ist es ruhig.',
    lon: 14.05,
    lat: 50.95,
    hills: [70, 24],
    plain: 26,
    ridges: 0.8,
    streets: 0.1,
    ridge: {
      offset: 3300, minLength: 7400, maxLength: 9000, minHeight: 330, maxHeight: 460, up: 900, down: 900, waves: 1,
      peaks: { spacing: 2000, notch: 0.9, flat: 0.45, first: 0.75, lee: 80, wave: false },
    },
    street: { minLength: 5200, maxLength: 7000 },
    thermals: 1,
    gaps: 0.25,
    base: 1,
    ground: { field: 0.36, forest: 0.5, heath: 0, water: 0, village: 0.14 },
  },
  thueringen: {
    id: 'thueringen',
    name: 'Thüringer Wald',
    text: 'Vor dir liegt das flache Becken, dann der Rennsteig: ein langer, schmaler Kamm, der bei Wind weit trägt.',
    lon: 10.75,
    lat: 50.72,
    hills: [34, 12],
    plain: 16,
    ridges: 0.9,
    streets: 0.08,
    ridge: { offset: 3200, minLength: 8600, maxLength: 9200, minHeight: 290, maxHeight: 370, up: 900, down: 1500, waves: 2.4, peaks: null },
    street: { minLength: 5200, maxLength: 7000 },
    thermals: 0.98,
    gaps: 0.24,
    base: 1.04,
    ground: { field: 0.56, forest: 0.24, heath: 0, water: 0, village: 0.2 },
  },
  rhoen: {
    id: 'rhoen',
    name: 'Rhön',
    text: 'Von allem etwas: Hänge, Bärte und Wolkenstraßen.',
    lon: 9.95,
    lat: 50.5,
    hills: [95, 26],
    plain: 30,
    ridges: 0.42,
    streets: 0.42,
    ridge: HILLY_RIDGE,
    street: { minLength: 5200, maxLength: 7200 },
    thermals: 1,
    gaps: 0.12,
    base: 1,
    ground: { field: 0.52, forest: 0.32, heath: 0, water: 0, village: 0.16 },
  },
  eifel: {
    id: 'eifel',
    name: 'Vulkaneifel',
    text: 'Lauter einzelne Vulkankegel: Jeder trägt nur kurz, also spring vom einen zum nächsten.',
    lon: 6.95,
    lat: 50.3,
    hills: [90, 28],
    plain: 30,
    ridges: 0.78,
    streets: 0.12,
    ridge: {
      offset: 3200, minLength: 7800, maxLength: 9200, minHeight: 280, maxHeight: 380, up: 800, down: 800, waves: 1,
      peaks: { spacing: 2700, notch: 0.97, flat: 0.06, first: 0.85, lee: 55, wave: false },
    },
    street: { minLength: 5200, maxLength: 7000 },
    thermals: 1,
    gaps: 0.2,
    base: 1.02,
    ground: { field: 0.46, forest: 0.32, heath: 0, water: 0.08, village: 0.14 },
  },
  bayerwald: {
    id: 'bayerwald',
    name: 'Bayerischer Wald',
    text: 'Runde Waldberge und kaum ein Feld. Die Bärte kommen spät, dann aber kräftig.',
    lon: 13.2,
    lat: 49.05,
    hills: [200, 55],
    plain: 34,
    ridges: 0.7,
    streets: 0.1,
    ridge: {
      offset: 3400, minLength: 7600, maxLength: 8800, minHeight: 440, maxHeight: 560, up: 2000, down: 2000, waves: 1,
      peaks: { spacing: 3800, notch: 0.62, flat: 0.28, first: 0.7, lee: 45, wave: true },
    },
    street: { minLength: 5200, maxLength: 7000 },
    thermals: 1.16,
    gaps: 0.28,
    base: 1.16,
    // Schwächerer Vormittag, aber vor den ersten Waldbergen noch nutzbar.
    late: 0.30,
    ground: { field: 0.15, forest: 0.73, heath: 0, water: 0.03, village: 0.09 },
  },
  alb: {
    id: 'alb',
    name: 'Schwäbische Alb',
    text: 'Vorn der steile Trauf mit gutem Hangwind, dahinter die weite Hochfläche.',
    lon: 9.45,
    lat: 48.52,
    hills: [80, 24],
    plain: 28,
    ridges: 0.75,
    streets: 0.2,
    ridge: {
      offset: 3300, minLength: 7600, maxLength: 9000, minHeight: 300, maxHeight: 390, up: 1100, down: 1700, waves: 1,
      peaks: { spacing: 9000, notch: 0.9, flat: 0.8, first: 0.75, lee: 50, wave: false },
    },
    street: { minLength: 5200, maxLength: 7000 },
    thermals: 1.02,
    gaps: 0.15,
    base: 1.05,
    ground: { field: 0.42, forest: 0.24, heath: 0.22, water: 0, village: 0.12 },
  },
  schwarzwald: {
    id: 'schwarzwald',
    name: 'Schwarzwald',
    text: 'Hohe Rücken und starke Bärte. Zwischen den Tannen gibt es kaum Felder.',
    lon: 8.15,
    lat: 48.15,
    hills: [170, 45],
    plain: 30,
    ridges: 0.62,
    streets: 0.12,
    ridge: { offset: 3600, minLength: 6200, maxLength: 7800, minHeight: 380, maxHeight: 520, up: 2000, down: 2000, waves: 1.5, peaks: null },
    street: { minLength: 5200, maxLength: 7000 },
    thermals: 1.06,
    gaps: 0.32,
    base: 1.12,
    ground: { field: 0.14, forest: 0.76, heath: 0, water: 0, village: 0.1 },
  },
  alpen: {
    id: 'alpen',
    name: 'Alpen',
    text: 'Von Gipfel zu Gipfel: vor dem Berg steigt es, dahinter sinkt es.',
    lon: 11.2,
    lat: 47.6,
    hills: [150, 40],
    plain: 30,
    ridges: 0.88,
    streets: 0,
    ridge: {
      offset: 2900, minLength: 8200, maxLength: 9400, minHeight: 900, maxHeight: 1120, up: 1300, down: 1300, waves: 1,
      peaks: { spacing: 2150, notch: 0.72, flat: 0, first: 0.57, lee: 140, wave: true },
    },
    street: { minLength: 5200, maxLength: 7200 },
    thermals: 1.12,
    gaps: 0.45,
    base: 1.3,
    ground: { field: 0.24, forest: 0.6, heath: 0, water: 0, village: 0.16 },
  },
};

export const REGION_IDS = Object.keys(REGIONS) as RegionId[];

const dayNumber = (year: number, month: number, day: number) => Math.floor(Date.UTC(year, month, day) / 864e5);

/**
 * Bis Ende 2026 lief die Tagesstrecke durch zwölf Regionen. Diese Reihenfolge bleibt für alle
 * vergangenen Tage stehen, sonst hätte jeder alte Tag nachträglich eine andere Strecke.
 */
const FIRST_TWELVE: readonly RegionId[] = ['kueste', 'seen', 'heide', 'brandenburg', 'teuto', 'harz', 'sachsen', 'rhoen', 'eifel', 'alb', 'schwarzwald', 'alpen'];
const ALL_FROM = dayNumber(2027, 0, 1);

/** Jeden Tag geht es in eine andere Gegend. */
export const regionForDay = (date: Date): RegionId => {
  const day = dayNumber(date.getFullYear(), date.getMonth(), date.getDate());
  const list = day < ALL_FROM ? FIRST_TWELVE : REGION_IDS;
  return list[day % list.length];
};

export const isRegion = (name: unknown): name is RegionId => typeof name === 'string' && Object.hasOwn(REGIONS, name);
