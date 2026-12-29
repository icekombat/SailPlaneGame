import { clamp } from '../core/math';
import { kmAt, type AirKind, type FlightLog } from './flight-log';
import { energyHeights, segmentsOf, type Segment } from './segments';
import { tippingOf, type Tipping } from './tipping';

/** Ein Aufwind, in dem mindestens ein ganzer Kreis geflogen wurde. */
export interface Climb {
  air: AirKind | null;
  km: number;
  /** Geflogene Vollkreise */
  turns: number;
  gain: number;
  /** Mittleres Steigen in m/s */
  rate: number;
  /** Höhe über Grund beim Einkreisen, null ohne Gelände */
  startAgl: number | null;
}

/** Was eine Aufwindart gebracht hat. */
export interface Gain {
  /** null = keine Aufwindart erkennbar */
  air: AirKind | null;
  gain: number;
  /** Geradeaus getragene Strecke */
  metres: number;
}

export interface Loss {
  fromKm: number;
  toKm: number;
  height: number;
  /** `sink` sinkende Luft (mindestens ein Drittel des Verlusts), `fast` deutlich schneller als sonst, null = nicht zu erkennen */
  cause: 'sink' | 'fast' | null;
  /** Fahrt dort im Verhältnis zur üblichen, null ohne Angabe */
  pace: number | null;
}

export interface Centring {
  /** Anteil 0..1 */
  share: number;
  /** Gemessen am möglichen Steigen oder nur am eigenen besten Kreis */
  basis: 'possible' | 'own';
}

export interface FlightAnalysis {
  seconds: number;
  km: number;
  segments: Segment[];
  climbs: Climb[];
  best: Climb | null;
  /** Mittleres Steigen über alle Kreise in m/s, null wenn nie gekreist wurde */
  meanClimb: number | null;
  /** Anteil der Zeit im Kreis, 0..1 */
  circling: number;
  gains: Gain[];
  /** Geradeaus ohne Landeanflug. `ratio` ist null, wenn dabei keine Höhe verloren ging. */
  glide: { metres: number; ratio: number | null } | null;
  loss: Loss | null;
  /** Größter Verlust beim Kreisen ab einer vollen Runde */
  circleLoss: { km: number; height: number } | null;
  centring: Centring | null;
  /** Stärkster Bart, der nur durchflogen wurde. `rate` ist das Steigen der Luft in m/s. */
  crossed: { km: number; rate: number } | null;
  /** Wo ein Flug kippte, der nicht auf einem Platz endete */
  tipping?: Tipping | null;
}

/** Das Fenster für den größten Verlust, als Anteil der Strecke und in Metern */
const LOSS_WINDOW = { share: 0.05, min: 1000, max: 5000 };
const MIN_LOSS = 80;
/** Ohne Angabe zu den Klappen gilt der letzte Abstieg unter dieser Höhe als Landeanflug. */
const PATTERN_AGL = 250;

/** Rechnet einen Flug aus. Kennt weder Spiel noch Browser und setzt keine Polare voraus. */
export function analyse(log: FlightLog): FlightAnalysis {
  const { points } = log;
  const energy = energyHeights(log);
  const segments = segmentsOf(log, energy);
  const last = points[points.length - 1];
  const seconds = points.length ? last.time - points[0].time : 0;
  const circles = segments.filter((s) => s.kind === 'circle').map((s) => ({ ...s, turns: turnsIn(log, s) }));
  const inCircles = circles.reduce((sum, s) => sum + s.seconds, 0);
  const turns = circles.reduce((sum, s) => sum + s.turns, 0);
  const worst = circles.filter((s) => s.turns >= 1 && s.gain <= -MIN_LOSS).sort((a, b) => a.gain - b.gain)[0];
  const climbs = climbsIn(log, circles);
  const straight = straightRuns(log, segments);
  return {
    seconds,
    km: points.length ? kmAt(log, last.x) : 0,
    segments,
    climbs,
    best: bestOf(climbs),
    meanClimb: turns >= 1 ? (circles.reduce((sum, s) => sum + s.gain, 0) / inCircles) * log.scale.climbToMs : null,
    circling: seconds > 0 ? inCircles / seconds : 0,
    gains: gainsOf(segments),
    glide: glideOf(log, energy, straight),
    loss: worstLoss(log, energy, straight),
    circleLoss: worst ? { km: kmAt(log, points[worst.from].x), height: -worst.gain } : null,
    centring: centringOf(log, energy, circles),
    crossed: strongestCrossed(log, segments),
    tipping: tippingOf(log),
  };
}

/** Ein Spieler kann die Kreisweite auch mitten im Aufwind ändern. */
function turnsIn({ points, scale }: FlightLog, s: Segment): number {
  let turns = 0;
  for (let i = s.from + 1; i <= s.to; i++) {
    const p = points[i];
    if (p.circling) turns += (p.time - points[i - 1].time) / (p.period ?? scale.circle);
  }
  return Math.round(turns * 1e6) / 1e6;
}

function climbsIn(log: FlightLog, circles: (Segment & { turns: number })[]): Climb[] {
  return circles.filter((s) => s.turns >= 1 && s.gain > 0).map((s) => {
    const start = log.points[s.from];
    return {
      air: s.air,
      km: kmAt(log, start.x),
      turns: s.turns,
      gain: s.gain,
      rate: (s.gain / s.seconds) * log.scale.climbToMs,
      startAgl: start.ground === undefined ? null : start.alt - start.ground,
    };
  });
}

/** Der schnellste Aufwind, der auch nennenswert Höhe gebracht hat. */
function bestOf(climbs: Climb[]): Climb | null {
  const most = Math.max(...climbs.map((c) => c.gain));
  return climbs.filter((c) => c.gain >= most / 3).reduce<Climb | null>((best, c) => (best && best.rate >= c.rate ? best : c), null);
}

function gainsOf(segments: Segment[]): Gain[] {
  const found = new Map<AirKind | null, Gain>();
  for (const s of segments) {
    if (s.kind === 'glide') continue;
    // Beim erfolglosen Kreisen ohne gemessenen Aufwind lässt sich keine Thermik belegen.
    const air = s.air ?? (s.kind === 'circle' && s.gain > 0 ? 'thermal' : null);
    const entry = found.get(air) ?? { air, gain: 0, metres: 0 };
    entry.gain += s.gain;
    if (s.kind === 'line') entry.metres += s.metres;
    found.set(air, entry);
  }
  return [...found.values()].sort((a, b) => b.gain - a.gain);
}

interface Range {
  from: number;
  to: number;
}

/** Zusammenhängende Stücke Geradeausflug, ohne Klappen und ohne Landeanflug. */
function straightRuns({ points }: FlightLog, segments: Segment[]): Range[] {
  let end = points.length - 1;
  if (points.every((p) => p.brakes === undefined))
    while (end > 0 && !points[end].circling && points[end].ground !== undefined && points[end].alt - points[end].ground! < PATTERN_AGL) end--;
  const out: Range[] = [];
  let open: Range | null = null;
  for (const s of segments) {
    if (s.kind === 'circle') open = null;
    else
      for (let i = s.from + 1; i <= Math.min(s.to, end); i++) {
        if (points[i].brakes) open = null;
        else if (open) open.to = i;
        else out.push((open = { from: i - 1, to: i }));
      }
  }
  return out;
}

function glideOf({ points, scale }: FlightLog, energy: Float64Array, runs: Range[]): FlightAnalysis['glide'] {
  let metres = 0;
  let lost = 0;
  for (const { from, to } of runs) {
    metres += points[to].x - points[from].x;
    lost += energy[from] - energy[to];
  }
  if (metres < LOSS_WINDOW.min) return null;
  return { metres, ratio: lost > 0 ? metres / lost / (scale.glide ?? 1) : null };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function worstLoss(log: FlightLog, energy: Float64Array, runs: Range[]): Loss | null {
  const { points } = log;
  if (points.length < 2) return null;
  const width = clamp((points[points.length - 1].x - points[0].x) * LOSS_WINDOW.share, LOSS_WINDOW.min, LOSS_WINDOW.max);
  let height = 0;
  let at: Range | null = null;
  for (const { from, to } of runs) {
    let j = from;
    for (let i = from; i < to; i++) {
      j = Math.max(j, i + 1);
      while (j < to && points[j].x - points[i].x < width) j++;
      if (energy[i] - energy[j] <= height) continue;
      height = energy[i] - energy[j];
      at = { from: i, to: j };
    }
  }
  if (!at || height < MIN_LOSS) return null;
  const part = points.slice(at.from, at.to + 1);
  const speeds = runs.flatMap((r) => points.slice(r.from, r.to + 1).map((p) => p.speed));
  const typical = speeds.includes(undefined) ? 0 : median(speeds as number[]);
  const pace = typical ? part.reduce((sum, p) => sum + p.speed!, 0) / part.length / typical : null;
  let sunk = 0;
  for (let i = 1; i < part.length; i++) sunk -= (part[i].lift ?? 0) * (part[i].time - part[i - 1].time);
  return {
    fromKm: kmAt(log, points[at.from].x),
    toKm: kmAt(log, points[at.to].x),
    height,
    cause: sunk > height / 3 ? 'sink' : pace !== null && pace > 1.25 ? 'fast' : null,
    pace,
  };
}

/** Am Hang und in der Welle gibt es keinen Kern, dort zählt Zentrieren nicht. */
const hasCore = (s: Segment) => s.air === null || s.air === 'thermal';

function centringOf(log: FlightLog, energy: Float64Array, circles: Segment[]): Centring | null {
  const { points, scale } = log;
  let possible = 0;
  let reached = 0;
  let turns = 0;
  for (const s of circles.filter(hasCore))
    for (let i = s.from + 1; i <= s.to; i++) {
      const p = points[i];
      if (!p.circling || p.lift === undefined || !p.possible || p.possible <= 0) continue;
      const dt = p.time - points[i - 1].time;
      possible += p.possible * dt;
      reached += p.lift * dt;
      turns += dt / (p.period ?? scale.circle);
    }
  if (turns >= 2 - 1e-6) return { share: clamp(reached / possible, 0, 1), basis: 'possible' };
  // Wer das mögliche Steigen kennt, hat dann einfach zu kurz gekreist.
  if (points.some((p) => p.possible !== undefined)) return null;
  return ownCentring(log, energy, circles);
}

/** Vergleicht jeden Aufwind mit dem besten eigenen Kreis darin. */
function ownCentring({ points, scale }: FlightLog, energy: Float64Array, circles: Segment[]): Centring | null {
  let gained = 0;
  let atBest = 0;
  for (const s of circles) {
    if (!hasCore(s) || s.seconds < 3 * scale.circle || s.gain <= 0) continue;
    let best = 0;
    let j = s.from;
    for (let i = s.from; i < s.to; i++) {
      while (j < s.to && points[j].time - points[i].time < scale.circle) j++;
      const time = points[j].time - points[i].time;
      if (time < scale.circle) break;
      best = Math.max(best, (energy[j] - energy[i]) / time);
    }
    gained += s.gain;
    atBest += best * s.seconds;
  }
  return atBest > 0 ? { share: clamp(gained / atBest, 0, 1), basis: 'own' } : null;
}

function strongestCrossed(log: FlightLog, segments: Segment[]): FlightAnalysis['crossed'] {
  let best: FlightAnalysis['crossed'] = null;
  for (const s of segments) {
    if (s.kind === 'circle') continue;
    for (let i = s.from + 1; i <= s.to; i++) {
      const { air, lift, x } = log.points[i];
      if (air !== 'thermal' || lift === undefined) continue;
      const rate = lift * log.scale.climbToMs;
      if (rate > (best?.rate ?? 0)) best = { km: kmAt(log, x), rate };
    }
  }
  return best;
}
