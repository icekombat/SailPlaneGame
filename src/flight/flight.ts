import { TUNING } from '../config/tuning';
import { approach, clamp } from '../core/math';
import type { Controls, Glider } from '../core/state';

const F = TUNING.flight;

/** Widerstand geteilt durch Gewicht, also der Sinus des Gleitwinkels. */
export function dragRatio(speed: number, brakes = 0): number {
  const r = speed / F.bestSpeed;
  return (r * r + 1 / (r * r)) / (2 * F.bestGlide) + brakes * F.brakeDrag * r * r;
}

/** Eigensinken in ruhiger Luft (positiv). */
export const polarSink = (speed: number, brakes = 0) => speed * dragRatio(speed, brakes);

/**
 * Geradeausflug. Der Knüppel gibt eine Sollfahrt vor, das Flugzeug nickt, um sie
 * zu erreichen. Dadurch wird Höhe zu Fahrt und umgekehrt, ohne Energie zu schenken.
 */
export function stepFlight(g: Glider, controls: Controls, lift: number, dt: number): void {
  const stick = clamp(controls.stick, -1, 1);
  g.brakes += (Number(controls.brakes) - g.brakes) * approach(8, dt);

  const ratio = g.speed / F.bestSpeed;
  const wanted = stick > 0 ? 1 + (F.pullRatio - 1) * stick : 1 - (F.pushRatio - 1) * stick;
  const gain = stick === 0 ? F.trimGain : F.stickGain;
  const drag = dragRatio(g.speed, g.brakes);
  const trim = -Math.asin(Math.min(0.9, drag));
  const target = clamp(trim + gain * (ratio - wanted), -F.maxPitch, F.maxPitch);
  g.pitch += (target - g.pitch) * approach(F.pitchResponse, dt);

  g.speed = Math.max(F.bestSpeed * 0.45, g.speed - F.gravity * (Math.sin(g.pitch) + drag) * dt);
  g.x += g.speed * Math.cos(g.pitch) * dt;
  g.alt += (g.speed * Math.sin(g.pitch) + lift) * dt;

  g.lift = lift;
  g.vario = lift - g.speed * drag;
  g.heading += (0 - g.heading) * approach(9, dt);
  g.bank += (0 - g.bank) * approach(6, dt);
}

/** Führt die Anzeige des Varios nach, auf Wunsch träge wie bei einem echten Gerät. */
export function readVario(g: Glider, lag: boolean, dt: number): void {
  g.reading = lag ? g.reading + (g.vario - g.reading) * approach(1 / TUNING.lag.seconds, dt) : g.vario;
}

/** Ankunftshöhe über Grund bei bestem Gleiten, mit etwas Reserve für Sinken unterwegs. */
export function arrivalHeight(g: Glider, distance: number, groundAlt: number): number {
  const energyHeight = Math.max(0, g.speed ** 2 - F.bestSpeed ** 2) / (2 * F.gravity);
  return g.alt + energyHeight * 0.8 - distance / (F.bestGlide * 0.8) - groundAlt;
}
