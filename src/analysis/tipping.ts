/**
 * Wo ist der Flug gekippt? Nur für Flüge, die abseits eines Platzes endeten, und nur,
 * was die Aufzeichnung wirklich hergibt.
 */
import { TUNING } from '../config/tuning';
import { kmAt, type FlightLog } from './flight-log';

export interface Tipping {
  /** Hier begann der letzte Abstieg */
  km: number;
  /** Höhe über Grund an dieser Stelle */
  height: number;
  /** Danach noch geflogene Strecke in km */
  left: number;
  /** Stärkstes Steigen, durch das man danach nur geradeaus flog, falls es sich gelohnt hätte */
  passed: { km: number; rate: number } | null;
}

/** So viel Höhe muss ein Aufwind gebracht haben, damit danach ein neuer Abstieg beginnt. */
const REGAINED = 100;
/** Ab diesem Steigen der Luft in m/s hätte sich Kreisen gelohnt. */
const WORTH = 1.5;

export function tippingOf(log: FlightLog): Tipping | null {
  const { points, marks, scale } = log;
  const last = points[points.length - 1];
  const fields = marks?.filter((m) => m.kind === 'airfield') ?? [];
  if (!last || last.ground === undefined || last.alt - last.ground > 40 || !fields.length) return null;
  if (fields.some((f) => Math.abs(f.x - last.x) <= TUNING.world.airfieldHalfLength)) return null;
  let top = points.length - 1;
  for (let i = top - 1; i >= 0; i--) {
    if (points[i].alt > points[top].alt) top = i;
    else if (points[i].alt < points[top].alt - REGAINED) break;
  }
  const from = points[top];
  const left = kmAt(log, last.x) - kmAt(log, from.x);
  if (from.ground === undefined || left < 2) return null;
  let passed: Tipping['passed'] = null;
  for (const p of points.slice(top + 1)) {
    const rate = (p.lift ?? 0) * scale.climbToMs;
    const high = p.ground !== undefined && p.alt - p.ground > 150;
    if (!p.circling && !p.brakes && high && rate >= WORTH && rate > (passed?.rate ?? 0)) passed = { km: kmAt(log, p.x), rate };
  }
  return { km: kmAt(log, from.x), height: from.alt - from.ground, left, passed };
}
