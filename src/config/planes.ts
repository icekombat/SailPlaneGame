/**
 * Echte Segelflugzeuge mit echten Werten in echten Einheiten: Meter, Kilogramm, km/h, m/s.
 * Was daraus im Spiel wird, rechnet flight/polar.ts aus.
 *
 * Die Polare gilt für `polar.mass`, die Flugmasse ohne Wasser. Quellen: Hersteller (Schleicher, Schempp-Hirth), Flughandbücher,
 * Musterzulassungen der EASA, Messungen der Idaflieg, Jane's und Wikipedia. Widersprechen sie sich,
 * steht der Grund für die Wahl daneben.
 */

export type PlaneId =
  | 'grunau' | 'ka6' | 'k8' | 'ask13' | 'libelle' | 'astir' | 'asw20' | 'ask21' | 'ls4'
  | 'discus' | 'ash25' | 'asw22' | 'duo' | 'ls8' | 'asw27' | 'eta' | 'asg29';
/** Das Vereinsflugzeug, auf das Tagesstrecke, Flugschule und Balance abgestimmt sind. */
export const CLUB = 'club';
export type PlaneChoice = PlaneId | typeof CLUB;

export interface Polar {
  /** Flugmasse, für die die Werte gelten, ohne Wasserballast */
  mass: number;
  glide: number;
  glideSpeed: number;
  sink: number;
  sinkSpeed: number;
}

/** Äußere Merkmale für die Zeichnung. Farben sind typisch, aber frei gewählt. */
export interface PlaneShape {
  tail: 'T' | 'cross';
  build: 'plastic' | 'wood' | 'fabric';
  /** Tragflächen mit gerader Mitte und runden Enden oder schlank zugespitzt */
  wing: 'straight' | 'tapered';
  winglets?: boolean;
  /** Vorpfeilung in Grad */
  forward?: number;
  open?: boolean;
  accent: string;
}

export interface Plane {
  id: PlaneId;
  name: string;
  klass: string;
  /** Jahr des Erstflugs */
  year: number;
  seats: 1 | 2;
  span: number;
  area: number;
  length: number;
  empty: number;
  maxMass: number;
  /** Wasser in Litern, das in die Tanks passt, 0 = keine Tanks */
  tank: number;
  /** Wölbklappen, die man im Flug verstellt */
  flaps?: true;
  /** Zulässige Höchstgeschwindigkeit */
  vne: number;
  polar: Polar;
  text: string;
  shape: PlaneShape;
}

const RED = '#e2412f';
const BLUE = '#2b62b5';

/** Geordnet nach Leistung, die einfachsten zuerst. */
export const PLANES: Record<PlaneId, Plane> = {
  // Geringstes Sinken und Fahrt dazu aus derselben Quelle. 0,85 m/s bei 55 km/h (Jane's) hieße besser als 17.
  grunau: {
    id: 'grunau', name: 'Grunau Baby IIb', klass: 'Übungsflugzeug', year: 1932, seats: 1,
    span: 13.57, area: 14.2, length: 6.09, empty: 170, maxMass: 250, tank: 0, vne: 150,
    polar: { mass: 250, glide: 17, glideSpeed: 60, sink: 0.9, sinkSpeed: 50 },
    text: 'Holz, Stoff und Fahrtwind im Gesicht. Tausende haben darauf fliegen gelernt.',
    shape: { tail: 'cross', build: 'wood', wing: 'straight', open: true, accent: '#8f4a22' },
  },
  // Schleicher nennt 25 in der Tabelle, die eigene Polare zeigt 27 wie das Handbuch.
  k8: {
    id: 'k8', name: 'K 8 B', klass: 'Übungsflugzeug', year: 1957, seats: 1,
    span: 15, area: 14.15, length: 7, empty: 191, maxMass: 310, tank: 0, vne: 200,
    polar: { mass: 280, glide: 27, glideSpeed: 73, sink: 0.67, sinkSpeed: 60 },
    text: 'Langsam und gutmütig, steigt in jedem Hauch. Gegen den Wind kommt sie kaum voran.',
    shape: { tail: 'cross', build: 'fabric', wing: 'straight', accent: '#e8a72e' },
  },
  ask13: {
    id: 'ask13', name: 'ASK 13', klass: 'Schuldoppelsitzer', year: 1966, seats: 2,
    span: 16, area: 17.5, length: 8.18, empty: 296, maxMass: 480, tank: 0, vne: 200,
    polar: { mass: 470, glide: 27, glideSpeed: 85, sink: 0.8, sinkSpeed: 68 },
    text: 'Holz, Stahlrohr und Stoff, zu erkennen an den nach vorn gepfeilten Flächen.',
    shape: { tail: 'cross', build: 'fabric', wing: 'straight', forward: 6, accent: '#d8432f' },
  },
  ka6: {
    id: 'ka6', name: 'Ka 6 CR', klass: 'Standardklasse', year: 1958, seats: 1,
    span: 15, area: 12.4, length: 6.66, empty: 185, maxMass: 300, tank: 0, vne: 200,
    polar: { mass: 285, glide: 29, glideSpeed: 80, sink: 0.68, sinkSpeed: 68 },
    text: 'Leistung aus Holz, in den Sechzigern vorn in der Standardklasse.',
    shape: { tail: 'cross', build: 'wood', wing: 'tapered', accent: RED },
  },
  ask21: {
    id: 'ask21', name: 'ASK 21', klass: 'Schuldoppelsitzer', year: 1978, seats: 2,
    span: 17, area: 17.95, length: 8.35, empty: 360, maxMass: 600, tank: 0, vne: 280,
    polar: { mass: 470, glide: 34, glideSpeed: 90, sink: 0.65, sinkSpeed: 67 },
    text: 'In diesem Doppelsitzer lernen heute viele das Fliegen.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', accent: RED },
  },
  libelle: {
    id: 'libelle', name: 'Standard Libelle 201 B', klass: 'Standardklasse', year: 1967, seats: 1,
    span: 15, area: 9.8, length: 6.19, empty: 185, maxMass: 350, tank: 50, vne: 250,
    polar: { mass: 304, glide: 34.5, glideSpeed: 92, sink: 0.68, sinkSpeed: 81 },
    text: 'Klein, leicht und aus Glasfaser: einer der ersten Kunststoffflieger in großer Zahl.',
    shape: { tail: 'cross', build: 'plastic', wing: 'tapered', accent: RED },
  },
  // Die oft genannten 38 gelten mit vollen Tanks bei 105 km/h.
  astir: {
    id: 'astir', name: 'Astir CS', klass: 'Standardklasse', year: 1974, seats: 1,
    span: 15, area: 12.4, length: 6.47, empty: 255, maxMass: 450, tank: 100, vne: 250,
    polar: { mass: 330, glide: 36, glideSpeed: 92, sink: 0.6, sinkSpeed: 75 },
    text: 'Dicke Flächen, viel Platz, robust: In vielen Vereinen der erste Einsitzer.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', accent: BLUE },
  },
  ls4: {
    id: 'ls4', name: 'LS 4', klass: 'Standardklasse', year: 1980, seats: 1,
    span: 15, area: 10.5, length: 6.83, empty: 238, maxMass: 472, tank: 140, vne: 270,
    polar: { mass: 361, glide: 40.5, glideSpeed: 100, sink: 0.61, sinkSpeed: 75 },
    text: 'Fliegt sich so ausgewogen, dass sie bis heute viele Freunde hat.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', accent: RED },
  },
  asw20: {
    id: 'asw20', name: 'ASW 20', klass: '15-Meter-Klasse', year: 1977, seats: 1, flaps: true,
    span: 15, area: 10.5, length: 6.82, empty: 255, maxMass: 454, tank: 120, vne: 265,
    polar: { mass: 357, glide: 42, glideSpeed: 95, sink: 0.59, sinkSpeed: 84 },
    text: 'Mit Wölbklappen: vorn im Wettbewerb, langsam im Bart.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', accent: BLUE },
  },
  // Jane's nennt 45, nachgemessen wurden rund 42.
  discus: {
    id: 'discus', name: 'Discus b', klass: 'Standardklasse', year: 1984, seats: 1,
    span: 15, area: 10.58, length: 6.58, empty: 233, maxMass: 525, tank: 184, vne: 250,
    polar: { mass: 317, glide: 42.2, glideSpeed: 100, sink: 0.59, sinkSpeed: 78 },
    text: 'Die geschwungene Vorderkante war neu und machte Schule.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', accent: BLUE },
  },
  duo: {
    id: 'duo', name: 'Duo Discus', klass: 'Doppelsitzerklasse (20 m)', year: 1993, seats: 2,
    span: 20, area: 16.4, length: 8.62, empty: 410, maxMass: 700, tank: 198, vne: 250,
    polar: { mass: 609, glide: 46, glideSpeed: 102, sink: 0.56, sinkSpeed: 90 },
    text: 'Zu zweit auf große Strecke, ohne auf Leistung zu verzichten.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', accent: BLUE },
  },
  ls8: {
    id: 'ls8', name: 'LS 8 (18 m)', klass: '18-Meter-Klasse', year: 1994, seats: 1,
    span: 18, area: 11.4, length: 6.72, empty: 285, maxMass: 525, tank: 190, vne: 280,
    polar: { mass: 376, glide: 48, glideSpeed: 94, sink: 0.51, sinkSpeed: 81 },
    text: 'Weltmeister der Standardklasse, hier mit den langen Flächen.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', winglets: true, accent: RED },
  },
  asw27: {
    id: 'asw27', name: 'ASW 27 B', klass: '15-Meter-Klasse', year: 1995, seats: 1, flaps: true,
    span: 15, area: 9, length: 6.55, empty: 235, maxMass: 500, tank: 180, vne: 285,
    polar: { mass: 324, glide: 48, glideSpeed: 100, sink: 0.5, sinkSpeed: 80 },
    text: 'Kleine Flächen für hohes Tempo. Mit vollen Tanks kaum einzuholen.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', winglets: true, accent: RED },
  },
  asg29: {
    id: 'asg29', name: 'ASG 29 (18 m)', klass: '18-Meter-Klasse', year: 2005, seats: 1, flaps: true,
    span: 18, area: 10.5, length: 6.585, empty: 280, maxMass: 600, tank: 170, vne: 270,
    polar: { mass: 355, glide: 50, glideSpeed: 95, sink: 0.47, sinkSpeed: 81 },
    text: 'Schnell im Gleiten und zugleich stark im Bart.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', winglets: true, accent: BLUE },
  },
  ash25: {
    id: 'ash25', name: 'ASH 25 (25 m)', klass: 'Offene Klasse', year: 1986, seats: 2, flaps: true,
    span: 25, area: 16.31, length: 9, empty: 470, maxMass: 750, tank: 120, vne: 280,
    polar: { mass: 555, glide: 57, glideSpeed: 90, sink: 0.42, sinkSpeed: 75 },
    text: 'Der große Doppelsitzer für Tausend-Kilometer-Flüge zu zweit.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', accent: RED },
  },
  asw22: {
    id: 'asw22', name: 'ASW 22 B (25 m)', klass: 'Offene Klasse', year: 1986, seats: 1, flaps: true,
    span: 25, area: 16.31, length: 7.95, empty: 455, maxMass: 750, tank: 220, vne: 280,
    polar: { mass: 538, glide: 60, glideSpeed: 90, sink: 0.41, sinkSpeed: 78 },
    text: 'Offene Klasse: Erlaubt ist, was weit gleitet.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', accent: BLUE },
  },
  // Werte des Herstellers. Die Idaflieg maß 2003 am noch nicht ausgereiften Flugzeug gut 60.
  eta: {
    id: 'eta', name: 'eta', klass: 'Offene Klasse', year: 2000, seats: 2, flaps: true,
    span: 30.9, area: 18.55, length: 9.6, empty: 710, maxMass: 850, tank: 0, vne: 280,
    polar: { mass: 850, glide: 70, glideSpeed: 108, sink: 0.4, sinkSpeed: 100 },
    text: 'Fast 31 Meter Spannweite. Gebaut, um die 70 zu erreichen.',
    shape: { tail: 'T', build: 'plastic', wing: 'tapered', winglets: true, accent: RED },
  },
};

export const PLANE_IDS = Object.keys(PLANES) as PlaneId[];
export const isPlaneId = (v: unknown): v is PlaneId => typeof v === 'string' && Object.hasOwn(PLANES, v);

/** So viele Liter dürfen zur Flugmasse der Polare dazu, ohne die höchste Flugmasse zu überschreiten. */
export const waterFor = (p: Plane) => Math.min(p.tank, p.maxMass - p.polar.mass);
