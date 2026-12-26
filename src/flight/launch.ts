import { TUNING } from '../config/tuning';
import { clamp } from '../core/math';
import type { GameState } from '../core/state';
import { performanceOf } from './polar';

const L = TUNING.launch;

/** Windenstart: das Flugzeug folgt einem Bogen, bis ausgeklinkt wird. */
export function stepLaunch(s: GameState, groundAlt: number, dt: number): void {
  const g = s.glider;
  const spinUp = clamp(s.phaseTime / 0.9, 0.12, 1);
  s.launchAngle += L.rate * spinUp * dt;
  const a = s.launchAngle;
  const x = TUNING.world.startX + (L.length * a) / (Math.PI / 2);
  const alt = groundAlt + L.height * Math.sin(a);
  g.speed = clamp(Math.hypot(x - g.x, alt - g.alt) / dt, 40, 600);
  g.vario = (alt - g.alt) / dt;
  g.pitch = Math.atan2(L.height * Math.cos(a), L.length / (Math.PI / 2)) * clamp(a * 5, 0, 1);
  g.x = x;
  g.alt = alt;
}

/** 1 = genau am höchsten Punkt ausgeklinkt, 0 = weit daneben. */
export const releaseQuality = (angle: number) => clamp(1 - Math.abs(angle - Math.PI / 2) / L.releaseWindow, 0, 1);

export function release(s: GameState): number {
  const q = releaseQuality(s.launchAngle);
  const { bestSpeed } = performanceOf(s.glider);
  s.glider.speed = bestSpeed * 0.85 + L.speedBonus * (bestSpeed / TUNING.flight.bestSpeed) * q;
  s.glider.pitch = clamp(s.glider.pitch, -0.1, 0.35);
  return q;
}
