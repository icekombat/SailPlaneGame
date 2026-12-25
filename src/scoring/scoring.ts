import { TUNING } from '../config/tuning';
import type { GameState, LandingKind, RunResult } from '../core/state';
import type { Surface } from '../world/world';

const S = TUNING.scoring;

export const distanceKm = (x: number) => Math.max(0, x - TUNING.world.startX) / 1000;

/** Je weiter der Platz vom Start entfernt ist, desto höher der Bonus. */
export const airfieldMultiplier = (index: number) => 1 + S.airfieldBonusStep * index;

export function judgeLanding(s: GameState, surface: Surface, airfieldIndex: number, sink: number): RunResult {
  let kind: LandingKind = surface === 'airfield' ? 'airfield' : surface === 'field' ? 'outlanding' : 'crash';
  if (sink > TUNING.landing.crashSink) kind = 'crash';
  const soft = kind !== 'crash' && sink < TUNING.landing.softSink;
  const multiplier =
    kind === 'airfield' ? airfieldMultiplier(airfieldIndex) : kind === 'outlanding' ? S.outlandingFactor : S.crashFactor;
  const km = distanceKm(s.glider.x);
  const bonus = soft ? S.softLandingPoints : 0;
  return {
    kind,
    surface,
    soft,
    km,
    multiplier,
    bonus,
    points: Math.round(km * S.pointsPerKm * multiplier) + bonus,
    hour: s.hour,
    airfields: s.airfieldsPassed,
    maxAlt: s.maxAlt,
  };
}
