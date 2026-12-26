import { distance, type Place } from './geo';

/** Ein Punkt der Aufzeichnung. `alt` ist die Höhe über dem Meer, Lücken sind schon gefüllt. */
export interface Fix extends Place {
  /** Sekunden seit 0 Uhr UTC am ersten Tag, läuft über Mitternacht weiter */
  t: number;
  alt: number;
}

export interface IgcFile {
  /** Tag der ersten Aufzeichnung (UTC) wie 2026-05-31 */
  date: string | null;
  type: string | null;
  registration: string | null;
  fixes: Fix[];
  /** Unbrauchbare Punkte: kaputte Zeilen, ohne Empfang oder unmöglich weit weg */
  dropped: number;
  /** Welche Höhe die Datei hergab */
  source: 'pressure' | 'gps';
}

export type IgcProblem = 'empty' | 'format' | 'nofix' | 'noalt' | 'size';

const PROBLEMS: Record<IgcProblem, string> = {
  empty: 'Die Datei ist leer.',
  format: 'Das ist keine IGC-Datei. Gesucht ist die Aufzeichnung eines Flugs mit der Endung .igc.',
  nofix: 'In der Datei steht kein brauchbarer Flugweg. Vielleicht hatte der Logger keinen GPS-Empfang.',
  noalt: 'In der Datei fehlen die Höhen, ohne sie lässt sich der Flug nicht nachfliegen.',
  size: 'Die Datei ist zu groß für einen einzelnen Flug.',
};

/** Fehler mit einem Text, der so auf der Seite stehen kann. */
export class IgcError extends Error {
  constructor(readonly problem: IgcProblem | 'short', text = PROBLEMS[problem as IgcProblem]) {
    super(text);
    this.name = 'IgcError';
  }
}

/** Mehr als ein ganzer Tag im Sekundentakt mit allen Zusatzangaben */
export const MAX_BYTES = 30e6;
const DAY = 86400;

interface Raw extends Place {
  t: number;
  pressure: number;
  gps: number;
}

/** B HHMMSS DDMMmmmN DDDMMmmmE A PPPPP GGGGG, dahinter beliebige Zusatzangaben des Loggers */
const FIX = /^B(\d\d)(\d\d)(\d\d)(\d\d)(\d{5})([NS])(\d{3})(\d{5})([EW])([AV])([-\d]\d{4})([-\d]\d{4})/;

function readFix(line: string): Raw | 'invalid' | null {
  const m = FIX.exec(line);
  if (!m) return null;
  const [hour, minute, second] = [+m[1], +m[2], +m[3]];
  // 60 gibt es als Schaltsekunde.
  if (hour > 23 || minute > 59 || second > 60) return null;
  const [latMinutes, lonMinutes] = [+m[5] / 1000, +m[8] / 1000];
  const lat = +m[4] + latMinutes / 60;
  const lon = +m[7] + lonMinutes / 60;
  if (latMinutes >= 60 || lonMinutes >= 60 || lat > 90 || lon > 180) return null;
  // Ohne Empfang wiederholt der Logger nur den letzten Ort, manche schreiben Nullen.
  if (m[10] === 'V' || (lat === 0 && lon === 0)) return 'invalid';
  return { t: hour * 3600 + minute * 60 + second, lat: m[6] === 'S' ? -lat : lat, lon: m[9] === 'W' ? -lon : lon, pressure: +m[11], gps: +m[12] };
}

/** HFDTE310526 oder HFDTEDATE:310526,01 */
function readDate(line: string): string | null {
  const m = /^H[A-Z]DTE(?:DATE)?[:\s]*(\d\d)(\d\d)(\d\d)/i.exec(line);
  if (!m) return null;
  const [day, month, year] = [+m[1], +m[2], +m[3] + (+m[3] < 80 ? 2000 : 1900)];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
}

/** HFGTYGLIDERTYPE:LS 4 oder HFGTYLS 4. Andere Kopfzeilen, vor allem der Pilotenname, werden nie gelesen. */
function readHeader(line: string, code: 'GTY' | 'GID', label: string): string | null {
  if (line[0] !== 'H' || line.slice(2, 5).toUpperCase() !== code) return null;
  const rest = line.slice(5);
  const value = rest.includes(':') ? rest.slice(rest.indexOf(':') + 1) : rest.replace(new RegExp(`^${label}`, 'i'), '');
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f\ufffd]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return /[\p{L}\p{N}]/u.test(text) && !/^(unknown|n\/a|none|not set|unbekannt)$/i.test(text) ? text : null;
}

/** Verschiebt die Uhrzeit um ganze Tage, bis sie am nächsten an `near` liegt. */
const onDayOf = (t: number, near: number) => t + DAY * Math.round((near - t) / DAY);

/** Nach so langer Pause beginnt ein neues Stück, dann ist jeder Abstand möglich. */
const PAUSE = 900;
/** Schneller ist kein Segelflugzeug über Grund, auch nicht mit Föhn im Rücken. */
const TOO_FAST = 160;

const follows = (a: Raw, b: Raw, t: number) =>
  t > a.t && t - a.t <= PAUSE && distance(a, b) <= 60 + TOO_FAST * (t - a.t);

/**
 * Sortiert Ausreißer aus: Jeder Punkt kommt an das längste der letzten Stücke, zu dem er in Zeit und Ort passt.
 * Einzelne Irrläufer bleiben so allein und fallen weg, selbst wenn der allererste Punkt falsch ist.
 */
function trustworthy(raw: Raw[]): Raw[] {
  const pieces: Raw[][] = [];
  /** Die zuletzt fortgesetzten Stücke, das jüngste vorn */
  let recent: Raw[][] = [];
  let main: Raw[] | null = null;
  for (const fix of raw) {
    let home: Raw[] | null = null;
    for (const piece of recent) {
      const last = piece[piece.length - 1];
      if ((!home || piece.length > home.length) && follows(last, fix, onDayOf(fix.t, last.t))) home = piece;
    }
    if (home) fix.t = onDayOf(fix.t, home[home.length - 1].t);
    if (home) home.push(fix);
    else {
      if (main) fix.t = onDayOf(fix.t, main[main.length - 1].t);
      pieces.push((home = [fix]));
    }
    if (recent[0] !== home) recent = [home, ...recent.filter((p) => p !== home)].slice(0, 6);
    if (!main || home.length >= main.length) main = home;
  }
  const longest = main!.length;
  const solid = pieces.filter((p) => p.length >= Math.min(5, longest)).sort((a, b) => b.length - a.length).slice(0, 200);
  const kept: Raw[][] = [];
  for (const p of solid) {
    const overlaps = kept.some((k) => p[0].t <= k[k.length - 1].t && p[p.length - 1].t >= k[0].t);
    if (!overlaps) kept.push(p);
  }
  return kept.sort((a, b) => a[0].t - b[0].t).flat();
}

const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** Fehlende Höhen auffüllen, Zacken glätten und dauerhafte Sprünge des Sensors herausrechnen. */
function cleanHeights(times: number[], heights: number[]): number[] {
  const known = heights.map((h, i) => (Number.isNaN(h) ? -1 : i)).filter((i) => i >= 0);
  const filled: number[] = [];
  for (let i = 0, k = 0; i < heights.length; i++) {
    while (k < known.length - 1 && known[k + 1] <= i) k++;
    const [a, b] = [known[k], known[Math.min(k + 1, known.length - 1)]];
    const part = a === b || i <= a ? 0 : (times[i] - times[a]) / (times[b] - times[a]);
    filled.push(heights[a] + (heights[b] - heights[a]) * part);
  }
  let shift = 0;
  let before = 0;
  return filled.map((h, i) => {
    const calm = i < 2 || i > filled.length - 3 ? h : median(filled.slice(i - 2, i + 3));
    if (i > 0) {
      const step = calm - before;
      // Kein Segelflugzeug steigt oder fällt so schnell.
      if (Math.abs(step) > 60 + 50 * (times[i] - times[i - 1])) shift -= step;
    }
    before = calm;
    return calm + shift;
  });
}

/** Liest die Aufzeichnung eines Flugs. Wirft `IgcError`, wenn sich damit nichts anfangen lässt. */
export function parseIgc(text: string): IgcFile {
  if (text.length > MAX_BYTES) throw new IgcError('size');
  if (!text.trim()) throw new IgcError('empty');
  let date: string | null = null;
  let type: string | null = null;
  let registration: string | null = null;
  let dropped = 0;
  let records = 0;
  const raw: Raw[] = [];
  for (const part of text.replace(/^\ufeff/, '').split(/[\r\n]+/)) {
    const line = part.trimStart();
    if (line[0] === 'B' && line[1] >= '0' && line[1] <= '9') {
      records++;
      const fix = readFix(line);
      if (fix && fix !== 'invalid') raw.push(fix);
      else dropped++;
    } else if (line[0] === 'H') {
      date ??= readDate(line);
      type ??= readHeader(line, 'GTY', 'GLIDERTYPE');
      registration ??= readHeader(line, 'GID', 'GLIDERID');
    }
  }
  if (!records) throw new IgcError(date || type ? 'nofix' : 'format');
  if (raw.length < 2) throw new IgcError('nofix');

  const track = trustworthy(raw);
  dropped += raw.length - track.length;
  // Ohne Drucksensor oder ohne GPS-Höhe steht im jeweiligen Feld durchgehend 0.
  const usable = (name: 'pressure' | 'gps') => track.filter((f) => Number.isFinite(f[name]) && f[name] !== 0).length > track.length / 2;
  const source = usable('pressure') ? 'pressure' : usable('gps') ? 'gps' : null;
  if (!source) throw new IgcError('noalt');
  const other = source === 'pressure' ? 'gps' : 'pressure';
  const heights = cleanHeights(track.map((f) => f.t), track.map((f) => {
    const h = f[source];
    // Eine einzelne 0 ist am Meer eine echte Höhe, über dem Mittelgebirge ein Ausfall.
    return !Number.isFinite(h) || (h === 0 && Math.abs(f[other]) > 200) ? NaN : h;
  }));
  // Die Druckhöhe gilt für Normaldruck. Der Vergleich mit dem GPS am Anfang macht daraus die Höhe über dem Meer.
  let offset = 0;
  if (source === 'pressure' && usable('gps')) {
    const start = track.slice(0, 60).map((f, i) => (f.gps ? f.gps - heights[i] : NaN)).filter((d) => Math.abs(d) < 500);
    if (start.length) offset = median(start);
  }
  const fixes = track.map((f, i) => ({ t: f.t, lat: f.lat, lon: f.lon, alt: heights[i] + offset }));
  const first = Math.floor(fixes[0].t / DAY) * DAY;
  if (first) for (const f of fixes) f.t -= first;
  return { date, type, registration, fixes, dropped, source };
}
