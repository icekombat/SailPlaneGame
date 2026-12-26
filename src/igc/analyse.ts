import { bearing, distance, lonStep, turn, type Place } from './geo';
import { IgcError, type Fix, type IgcFile } from './parse';

export interface Phase {
  kind: 'climb' | 'glide';
  /** Erster und letzter Punkt in `track` */
  from: number;
  to: number;
  seconds: number;
  /** Höhengewinn, beim Gleiten meist negativ */
  gain: number;
  /** Zurückgelegte Strecke in Metern. Beim Kreisen zählt nur der Versatz mit dem Wind. */
  way: number;
}

export interface TrackPoint extends Fix {
  circling: boolean;
  /** Strecke seit dem Start in Metern, ohne die Umwege beim Kreisen */
  way: number;
}

export interface FlightAnalysis {
  date: string | null;
  type: string | null;
  /** Vom Start bis zur Landung */
  track: TrackPoint[];
  /** Punkt des Ausklinkens. Er steht nicht in der Datei, sondern ist aus dem Höhenverlauf geschätzt. */
  release: number;
  releaseEstimated: true;
  /** Lückenlos vom Ausklinken bis zur Landung */
  phases: Phase[];
  /** Vom Start bis zur Landung */
  seconds: number;
  /** Geflogene Strecke nach dem Ausklinken in Metern, keine Wertungsstrecke */
  distance: number;
  maxAlt: number;
  /** Höhe des Startplatzes, bei Aufzeichnungen ohne Start die des Landeplatzes */
  startAlt: number;
  /** Mittleres Steigen in allen Kreisen, null ohne Kreise */
  meanClimb: number | null;
  /** Anteil der Zeit nach dem Ausklinken, in der gekreist wurde */
  circlingShare: number;
  /** Mitte des Flugs, um die passende Region zu finden */
  centre: Place;
}

/** Kürzer lohnt sich das Nachfliegen nicht. */
export const MIN_SECONDS = 15 * 60;

/** Letzter Punkt, der höchstens `seconds` nach Punkt i liegt, wandert mit i mit. */
function* windows(fixes: ReadonlyArray<{ t: number }>, seconds: number): Generator<[number, number]> {
  let j = 0;
  for (let i = 0; i < fixes.length; i++) {
    while (j < fixes.length - 1 && fixes[j + 1].t - fixes[i].t <= seconds) j++;
    yield [i, j];
  }
}

/** Der längste Flug in der Datei. Wo das Flugzeug Minuten am selben Fleck steht, ist einer zu Ende. */
function findFlight(fixes: Fix[]): [number, number] {
  const still = new Uint8Array(fixes.length);
  for (const [i, j] of windows(fixes, 180)) {
    if (fixes[j].t - fixes[i].t < 120) continue;
    let calm = true;
    for (let k = i; k <= j && calm; k += Math.max(1, (j - i) >> 3)) calm = distance(fixes[i], fixes[k]) < 60;
    if (calm && distance(fixes[i], fixes[j]) < 60) still.fill(1, i, j + 1);
  }
  let best: [number, number] = [0, 0];
  const length = ([a, b]: [number, number]) => fixes[b].t - fixes[a].t;
  for (let i = 0; i < fixes.length; i++) {
    if (still[i]) continue;
    const from = i;
    while (i < fixes.length - 1 && !still[i + 1]) i++;
    if (length([from, i]) > length(best)) best = [from, i];
  }
  // Rollen und Schieben gehören nicht dazu.
  const part = fixes.slice(best[0], best[1] + 1);
  const quick = [...windows(part, 20)].filter(([i, j]) => j > i && distance(part[i], part[j]) > 14 * (part[j].t - part[i].t));
  if (!quick.length) return [best[0], best[0]];
  return [best[0] + quick[0][0], best[0] + quick[quick.length - 1][1]];
}

/** Je Punkt: Wird gerade gekreist? */
function findCircling(track: Fix[]): boolean[] {
  const n = track.length;
  const gaps = track.slice(1).map((f, i) => f.t - track[i].t).sort((a, b) => a - b);
  const coarse = gaps[gaps.length >> 1] > 9;
  // Aufsummierte Drehung: Beim Hin und Her heben sich die Winkel auf, im Kreis wachsen sie.
  const turned = new Float64Array(n);
  let course = NaN;
  let anchor = 0;
  for (let i = 1; i < n; i++) {
    turned[i] = turned[i - 1];
    // Zu dicht beieinander verrät der Kurs nur das Rauschen des GPS.
    if (distance(track[anchor], track[i]) < 15) continue;
    const next = bearing(track[anchor], track[i]);
    if (track[i].t - track[anchor].t > 15) course = NaN;
    if (!Number.isNaN(course)) turned[i] += turn(course, next);
    course = next;
    anchor = i;
  }
  const votes = new Uint8Array(n);
  for (const [i, j] of windows(track, coarse ? 80 : 40)) {
    const seconds = track[j].t - track[i].t;
    if (seconds < 24) continue;
    const circling = coarse
      // Bei seltenen Punkten sieht man keine Kreise mehr, nur dass es nicht vorangeht.
      ? distance(track[i], track[j]) < 9 * seconds && track[j].alt > track[i].alt
      : Math.abs(turned[j] - turned[i]) > 0.105 * seconds && Math.abs(turned[j] - turned[i]) > 1.6 * Math.PI;
    if (circling) votes.fill(1, i, j + 1);
  }
  const circling = Array.from(votes, Boolean);
  // Kurzes Verlagern unterbricht den Bart nicht, ein einzelner Kreis ist noch keiner.
  dropShort(track, circling, false, 25);
  dropShort(track, circling, true, 45);
  return circling;
}

function dropShort(track: Fix[], flags: boolean[], value: boolean, seconds: number): void {
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] !== value) continue;
    const from = i;
    while (i < flags.length - 1 && flags[i + 1] === value) i++;
    const edge = from === 0 || i === flags.length - 1;
    if (track[i].t - track[from].t < seconds && !(edge && !value)) flags.fill(!value, from, i + 1);
  }
}

/** Manche Aufzeichnung beginnt erst unterwegs, dann fehlt der steile Anfang. */
function startsInAir(track: Fix[]): boolean {
  const later = track.find((f) => f.t - track[0].t >= 90);
  return !later || later.alt - track[0].alt < 50;
}

/** Schleppzug oder Winde enden, wo es das erste Mal nicht mehr weiter hinaufgeht oder das Kreisen beginnt. */
function findRelease(track: TrackPoint[]): number {
  const [start] = track;
  if (startsInAir(track)) return 0;
  for (const [i, j] of windows(track, 40)) {
    const height = track[i].alt - start.alt;
    const late = track[i].t - start.t > 1500 || height > 1800;
    if (late || (height > 100 && (track[i].circling || track[j].alt - track[i].alt < 12))) return i;
    if (j === track.length - 1) break;
  }
  return 0;
}

/** Strecke in Schritten von mindestens zehn Sekunden, damit das Zittern des GPS nicht mitzählt. */
function measure(track: Fix[], circling: boolean[]): Float64Array {
  const way = new Float64Array(track.length);
  let anchor = 0;
  for (let i = 1; i < track.length; i++) {
    const change = circling[i] !== circling[anchor];
    if (i < track.length - 1 && !change && (circling[i] || track[i].t - track[anchor].t < 10)) continue;
    const d = distance(track[anchor], track[i]);
    const span = track[i].t - track[anchor].t;
    for (let k = anchor + 1; k <= i; k++) way[k] = way[anchor] + (d * (track[k].t - track[anchor].t)) / span;
    anchor = i;
  }
  return way;
}

export function analyseFlight(file: IgcFile): FlightAnalysis {
  const [from, to] = findFlight(file.fixes);
  const fixes = file.fixes.slice(from, to + 1);
  const seconds = file.fixes[to].t - file.fixes[from].t;
  if (seconds < MIN_SECONDS) {
    throw new IgcError('short', seconds < 60 ? 'In der Datei ist kein Flug zu finden, nur Stillstand am Boden.' : `Der Flug ist mit ${Math.round(seconds / 60)} Minuten zu kurz. Nimm einen ab ${MIN_SECONDS / 60} Minuten.`);
  }
  const circling = findCircling(fixes);
  const way = measure(fixes, circling);
  const track = fixes.map((f, i): TrackPoint => ({ ...f, circling: circling[i], way: way[i] }));
  const release = findRelease(track);

  const phases: Phase[] = [];
  for (let i = release; i < track.length - 1; ) {
    let end = i + 1;
    while (end < track.length - 1 && circling[end] === circling[i]) end++;
    phases.push({
      kind: circling[i] ? 'climb' : 'glide',
      from: i,
      to: end,
      seconds: track[end].t - track[i].t,
      gain: track[end].alt - track[i].alt,
      way: way[end] - way[i],
    });
    i = end;
  }
  const climbs = phases.filter((p) => p.kind === 'climb');
  const circled = climbs.reduce((sum, p) => sum + p.seconds, 0);
  const free = track[track.length - 1].t - track[release].t;
  let lat = 0;
  let lon = 0;
  for (const f of track) {
    lat += f.lat / track.length;
    lon += lonStep(track[0].lon, f.lon) / track.length;
  }
  const day = file.date && new Date(Date.parse(file.date) + Math.floor(track[0].t / 86400) * 864e5).toISOString().slice(0, 10);
  return {
    date: day,
    type: file.type,
    track,
    release,
    releaseEstimated: true,
    phases,
    seconds,
    distance: way[track.length - 1] - way[release],
    maxAlt: track.reduce((top, f) => Math.max(top, f.alt), -Infinity),
    startAlt: startsInAir(track) ? track[track.length - 1].alt : track[0].alt,
    meanClimb: circled ? climbs.reduce((sum, p) => sum + p.gain, 0) / circled : null,
    circlingShare: free > 0 ? circled / free : 0,
    centre: { lat, lon: track[0].lon + lon },
  };
}

export interface FlightSample {
  /** Sekunden seit dem Start */
  time: number;
  /** Strecke seit dem Start in Metern */
  distance: number;
  /** Höhe über dem Startplatz in Metern */
  alt: number;
  circling: boolean;
}

/** Der Flug als einfache Liste ohne Koordinaten, etwa für die Auswertung oder ein Höhenprofil. */
export function flightSamples({ track, startAlt }: FlightAnalysis, every = 10): FlightSample[] {
  const samples: FlightSample[] = [];
  let next = -Infinity;
  track.forEach((f, i) => {
    if (f.t < next && i < track.length - 1) return;
    next = f.t + every;
    samples.push({ time: f.t - track[0].t, distance: f.way, alt: f.alt - startAlt, circling: f.circling });
  });
  return samples;
}
