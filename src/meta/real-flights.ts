import type { WeatherKind } from '../air/weather';
import type { Region } from '../config/regions';
import type { Rules } from '../config/rules';
import { TUNING } from '../config/tuning';
import type { FlightAnalysis } from '../igc/analyse';
import type { FlightPlan, Leg } from '../igc/condense';
import { replay } from '../igc/replay';
import { distanceKm } from '../scoring/scoring';
import { ghostFrom, PER_SECOND, type GhostTrack } from './ghost';
import { load, save } from './storage';

/** Echte Flüge zum Nachfliegen. Gemerkt wird nur der verdichtete Flug, nie Koordinaten, Namen oder Kennzeichen. */
export interface RealFlight {
  id: string;
  /** Wie 2026-05-31 */
  date: string | null;
  type: string | null;
  /** Echte Strecke, Dauer und größte Höhe */
  km: number;
  seconds: number;
  maxAlt: number;
  plan: FlightPlan;
}

const KEY = 'sailplane.real';
const KEEP = 6;

export function realFlight(flight: FlightAnalysis, plan: FlightPlan): RealFlight {
  const round = (v: number) => Math.round(v * 10) / 10;
  const km = round(flight.distance / 1000);
  return {
    id: `${flight.date ?? 'flug'}-${Math.round(flight.seconds)}-${Math.round(km)}`,
    date: flight.date,
    type: flight.type,
    km,
    seconds: Math.round(flight.seconds),
    maxAlt: Math.round(flight.maxAlt),
    plan: {
      legs: plan.legs.map((l) => ({ glide: round(l.glide), way: round(l.way), low: round(l.low), high: round(l.high), circle: round(l.circle) })),
      final: { glide: round(plan.final.glide), way: round(plan.final.way) },
      top: round(plan.top),
    },
  };
}

const within = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;
const isLeg = (l: Partial<Leg> | null) =>
  !!l && within(l.glide, 0, 400) && within(l.way, 0, 4e5) && within(l.low, -2e3, 2e4) && within(l.high, -2e3, 2e4) && within(l.circle, 0, 400);

function isFlight(v: unknown): v is RealFlight {
  const f = v as Partial<RealFlight> | null;
  const { legs, final, top } = f?.plan ?? {};
  return !!f && typeof f.id === 'string' && /^[\w-]{1,60}$/.test(f.id)
    && (f.date === null || (typeof f.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(f.date)))
    && (f.type === null || (typeof f.type === 'string' && f.type.length <= 40))
    && within(f.km, 0, 1e4) && within(f.seconds, 0, 1e6) && within(f.maxAlt, -500, 2e4)
    && Array.isArray(legs) && legs.length <= 40 && legs.every(isLeg)
    && within(final?.glide, 0, 400) && within(final?.way, 0, 4e5) && within(top, 1, 2e4);
}

/** Zuletzt geflogene zuerst. */
export function loadReal(): RealFlight[] {
  const stored = load(KEY);
  return Array.isArray(stored) ? stored.filter(isFlight).slice(0, KEEP) : [];
}

export const saveReal = (flight: RealFlight) => save(KEY, [flight, ...loadReal().filter((f) => f.id !== flight.id)].slice(0, KEEP));

export const removeReal = (id: string) => save(KEY, loadReal().filter((f) => f.id !== id));

/** Der echte Flug als Geist auf einer bestimmten Strecke. `points` ist seine Strecke ohne Bonus. */
export function realGhost({ plan }: RealFlight, seed: number, weather: WeatherKind, region: Region, rules: Rules): GhostTrack {
  const { poses, x } = replay(plan, PER_SECOND, seed, weather, region, rules);
  return ghostFrom(poses, distanceKm(x) * TUNING.scoring.pointsPerKm, 'Echter Flug');
}
