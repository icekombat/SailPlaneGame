/** Erfundene Flüge als IGC-Text. Im Projekt gibt es bewusst keine echten Flugdaten. */
export interface FakeFlight {
  lat?: number;
  lon?: number;
  /** Sekunden seit 0 Uhr UTC */
  start?: number;
  /** Sekunden zwischen zwei Punkten */
  every?: number;
  /** Je Bart: Gleitstrecke davor in km, tiefste Höhe, höchste Höhe über dem Platz. `straight` steigt ohne Kreise. */
  legs?: Array<{ km: number; low: number; high: number; straight?: boolean }>;
  /** Gleitstrecke nach Hause in km */
  home?: number;
  field?: number;
  climb?: number;
  cruise?: number;
  wind?: number;
  header?: string[];
  eol?: string;
  /** Zusatzangaben hinter jedem Punkt */
  extra?: string;
  /** Verändert oder verwirft einzelne Zeilen */
  edit?: (line: string, index: number) => string | string[];
}

export const LEGS: NonNullable<FakeFlight['legs']> = [
  { km: 12, low: 450, high: 1250 }, { km: 22, low: 700, high: 1500 }, { km: 30, low: 260, high: 1450 }, { km: 24, low: 900, high: 1700 },
  { km: 28, low: 800, high: 1650 }, { km: 26, low: 600, high: 1550 }, { km: 25, low: 750, high: 1500 },
];

const pad = (v: number, n: number) => String(Math.round(v)).padStart(n, '0');
const height = (v: number) => (v < 0 ? `-${pad(-v, 4)}` : pad(v, 5));
const degrees = (v: number, digits: number, names: string) => {
  const minutes = Math.round(Math.abs(v) * 60000);
  return `${pad(Math.floor(minutes / 60000), digits)}${pad(minutes % 60000, 5)}${names[v < 0 ? 1 : 0]}`;
};

export function fakeIgc(options: FakeFlight = {}): string {
  const { lat = 50.5, lon = 9.95, start = 10 * 3600, every = 4, legs = LEGS, home = 20, field = 500, climb = 2, cruise = 30, wind = 4, eol = '\r\n', extra = '' } = options;
  const lines: string[] = [];
  let [t, north, east, alt, course] = [start, 0, 0, field, 0.4];
  const put = () => {
    if ((t - start) % every) return;
    const clock = t % 86400;
    const p = lat + north / 111195;
    const l = ((lon + east / (111195 * Math.cos((lat * Math.PI) / 180)) + 540) % 360) - 180;
    lines.push(`B${pad(Math.floor(clock / 3600), 2)}${pad(Math.floor(clock / 60) % 60, 2)}${pad(clock % 60, 2)}${degrees(p, 2, 'NS')}${degrees(l, 3, 'EW')}A${height(alt - 40)}${height(alt + 5)}${extra}`);
  };
  const step = (speed: number, up: number, turn = 0) => {
    course += turn;
    north += speed * Math.cos(course);
    east += speed * Math.sin(course) + (speed ? wind : 0);
    alt += up;
    t++;
    put();
  };
  const glide = (metres: number, to: number, speed = cruise) => {
    const n = Math.max(1, Math.round(metres / speed));
    const up = (to - alt) / n;
    for (let i = 0; i < n; i++) step(speed, up, 0.02 * Math.sin(i / 40));
  };
  put();
  for (let i = 0; i < 240; i++) step(0, 0);
  // Schleppstart auf 600 m
  for (let i = 0; i < 20; i++) step(20, 0);
  while (alt < field + 600) step(30, 2.6);
  for (const leg of legs) {
    glide(leg.km * 1000, field + leg.low);
    if (leg.straight) glide(((leg.high - leg.low) / 1.2) * cruise, field + leg.high);
    else while (alt < field + leg.high) step(25, climb, (2 * Math.PI) / 24);
  }
  glide(home * 1000, field);
  for (let i = 0; i < 400; i++) step(0, 0);
  const { header = ['AXXXTEST', 'HFDTE310526', 'HFPLTPILOTINCHARGE:Erika Mustermann', 'HFGTYGLIDERTYPE:LS 4', 'HFGIDGLIDERID:D-0000'], edit = (line: string) => line } = options;
  return [...header, ...lines.flatMap(edit), 'GABCDEF'].join(eol) + eol;
}
