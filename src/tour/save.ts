import { isLevel, LEVEL_IDS, type Level } from '../config/levels';
import { TUNING } from '../config/tuning';
import { STAGES, type StageId } from './stages';
import { isDone, TURNAROUND, type StageLog, type Trip, type TripScore } from './trip';

export interface TourSave {
  trip: Trip | null;
  /** Beste Reise je Stufe */
  best: Partial<Record<Level, TripScore>>;
  /** Geschaffte Etappen. Bleiben auch, wenn die Reise neu beginnt. In Routenreihenfolge. */
  earned: StageId[];
}

const { startHour, endHour, secondsPerHour } = TUNING.day;
const LATEST = (endHour + TURNAROUND - startHour) * secondsPerHour;

const fields = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
const count = (v: unknown, from: number, to = 1e6): v is number => Number.isInteger(v) && (v as number) >= from && (v as number) <= to;

function parseScore(value: unknown): TripScore | null {
  const { days, points } = fields(value);
  return count(days, 1) && count(points, 0) ? { days, points } : null;
}

const isStageId = (v: unknown): v is StageId => STAGES.some((stage) => stage.id === v);

/** Die Etappen, die eine Reise bisher geschafft hat */
const doneStages = (trip: Trip | null): StageId[] => (trip ? STAGES.slice(0, trip.stage).map((stage) => stage.id) : []);

/** Vereinigt die verdienten Etappen mit denen aus den Reisen, ohne Doppelte und in Routenreihenfolge. */
export function withEarned(earned: readonly StageId[], ...trips: Array<Trip | null>): StageId[] {
  const ids = new Set<StageId>([...earned, ...trips.flatMap(doneStages)]);
  return STAGES.map((stage) => stage.id).filter((id) => ids.has(id));
}

/** Speichert eine Reise, ohne schon verdiente Etappen zu verlieren, auch wenn die alte Reise verworfen wird. */
export function keepTrip(store: TourSave, trip: Trip | null): TourSave {
  return { ...store, trip, earned: withEarned(store.earned, store.trip, trip) };
}

/** Nimmt nur eine Reise an, die in sich stimmt. */
function parseTrip(value: unknown): Trip | null {
  const { seed, level, day, time, stage, field, since, log, flight } = fields(value);
  if (!count(seed, 0, 1e9) || !isLevel(level) || !Array.isArray(log) || !count(stage, 0, STAGES.length) || log.length !== stage) return null;
  const done = log.map(parseScore);
  if (done.some((entry) => !entry)) return null;
  const stages = done as StageLog[];
  if (!count(since, 1) || since !== 1 + stages.reduce((sum, s) => sum + s.days, 0) || !count(day, since)) return null;
  if (typeof time !== 'number' || !(time >= 0 && time <= LATEST) || !count(field, 0, (STAGES[stage]?.legs ?? 1) - 1)) return null;
  if (flight !== null && !count(flight, 0, 100)) return null;
  const trip: Trip = { seed, level, day, time, stage, field, since, log: stages, flight };
  return isDone(trip) ? { ...trip, flight: null } : trip;
}

/** Aus allem, was im Speicher stehen könnte, wird ein brauchbarer Spielstand. */
export function parseSave(value: unknown): TourSave {
  const { trip, best, earned } = fields(value);
  const known: TourSave['best'] = {};
  for (const level of LEVEL_IDS) {
    const entry = parseScore(fields(best)[level]);
    if (entry) known[level] = entry;
  }
  const parsed = parseTrip(trip);
  // Frühere Spielstände kennen die Aufkleber noch nicht: Wer eine Bestleistung hat, ist angekommen.
  const arrived = Object.keys(known).length ? STAGES.map((stage) => stage.id) : [];
  const saved: StageId[] = Array.isArray(earned) ? earned.filter(isStageId) : [];
  return { trip: parsed, best: known, earned: withEarned([...saved, ...arrived], parsed) };
}
