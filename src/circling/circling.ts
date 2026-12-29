import type { Air } from '../air/air';
import { TUNING } from '../config/tuning';
import { approach } from '../core/math';
import { readVario } from '../flight/flight';
import { performanceOf } from '../flight/polar';
import type { TapQuality } from '../core/events';
import type { Circle, Controls, GameState } from '../core/state';

const C = TUNING.circle;
export const SAMPLE_COUNT = 28;

export function enterCircle(s: GameState): void {
  const g = s.glider;
  g.heading = 0;
  s.circle = {
    cx: g.x,
    cz: C.radius,
    targetX: g.x,
    targetZ: C.radius,
    angle: 0,
    cooldown: 0.25,
    time: 0,
    samples: new Array(SAMPLE_COUNT).fill(null),
    width: 0,
    radius: C.radius,
    period: C.period,
    sinkFactor: 1,
    side: 1,
    turn: 1,
  };
}

const radiusOf = (c: Circle) => c.radius ?? C.radius;
const planeZ = (c: Circle) => c.cz - (c.turn ?? 1) * radiusOf(c) * Math.cos(c.angle);

/** Andersherum: Der Kreis wird an der Flugbahn gespiegelt, was man bisher gehört hat, gilt nicht mehr. */
export function reverseCircle(s: GameState): void {
  const c = s.circle!;
  c.side = c.side === -1 ? 1 : -1;
  // Mitte und Drehung laufen weich hinterher, das Flugzeug springt nicht.
  c.targetZ = -c.targetZ;
  c.samples.fill(null);
}

/** Stellt den Kreis um eine Stufe enger oder weiter. Die Mitte bleibt, wo sie ist. */
export function setWidth(s: GameState, by: -1 | 1): boolean {
  const c = s.circle!;
  const next = Math.max(-1, Math.min(1, (c.width ?? 0) + by)) as -1 | 0 | 1;
  if (next === (c.width ?? 0)) return false;
  c.width = next;
  return true;
}

export function stepCircle(s: GameState, air: Air, controls: Controls, dt: number): void {
  const g = s.glider;
  const c = s.circle!;
  const { circleSpeed, circleSink } = performanceOf(g);
  c.time += dt;
  c.cooldown = Math.max(0, c.cooldown - dt);
  const shape = C.widths[(c.width ?? 0) + 1];
  const turn = approach(4, dt);
  c.radius = radiusOf(c) + (shape.radius - radiusOf(c)) * turn;
  c.period = (c.period ?? C.period) + (shape.period - (c.period ?? C.period)) * turn;
  c.sinkFactor = (c.sinkFactor ?? 1) + (shape.sink - (c.sinkFactor ?? 1)) * turn;
  c.angle = (c.angle + (2 * Math.PI * dt) / c.period) % (2 * Math.PI);
  const turned = (c.turn ?? 1) + ((c.side ?? 1) - (c.turn ?? 1)) * approach(6, dt);
  c.turn = turned;
  c.cx += (c.targetX - c.cx) * approach(5, dt);
  c.cz += (c.targetZ - c.cz) * approach(5, dt);

  g.brakes += (Number(controls.brakes) - g.brakes) * approach(8, dt);
  g.x = c.cx + c.radius * Math.sin(c.angle);
  const side = c.side ?? 1;
  g.heading = turned > 0 ? c.angle : 2 * Math.PI - c.angle;
  g.bank += (side * (0.7 - 0.18 * (c.width ?? 0)) - g.bank) * approach(6, dt);
  g.pitch += (0 - g.pitch) * approach(6, dt);

  // Überschüssige Fahrt wird beim Eindrehen zu Höhe.
  const before = g.speed;
  g.speed += (circleSpeed - g.speed) * approach(3, dt);
  g.alt += (before ** 2 - g.speed ** 2) / (2 * TUNING.flight.gravity);

  g.lift = air.liftAt(g.x, g.alt, s.time, planeZ(c), g.lane);
  g.vario = g.lift - circleSink * c.sinkFactor * (g.flapDrag ?? 1) - C.brakeSink * g.brakes - C.reverseSink * (1 - Math.abs(turned));
  g.alt += g.vario * dt;
  readVario(g, air.rules.lag, dt);

  c.samples[Math.floor((c.angle / (2 * Math.PI)) * SAMPLE_COUNT) % SAMPLE_COUNT] = g.reading;
}

/** Verlegt den Kreis dorthin, wo das Flugzeug gerade ist. Lohnt sich beim stärksten Steigen. */
export function tapCentre(s: GameState, air: Air): TapQuality | null {
  const c = s.circle!;
  if (c.cooldown > 0) return null;
  c.cooldown = C.tapCooldown;

  const thermal = air.nearest(c.cx, s.glider.alt, s.time, undefined, s.glider.lane);
  if (!thermal || air.stage(thermal, s.time).lift <= 0.05) return s.glider.vario > 0 ? 'even' : 'nolift';

  const core = air.core(thermal, s.time, s.glider.alt);
  // Der Rettungsaufwind trägt in beiden Richtungen.
  if (thermal.rescue && c.side === -1) core.z = -core.z;
  const dx = core.x - c.targetX;
  const dz = core.z - c.targetZ;
  const distance = Math.hypot(dx, dz);
  if (distance < C.centredDistance) return 'centred';

  const dirX = Math.sin(c.angle);
  const dirZ = -(c.side ?? 1) * Math.cos(c.angle);
  const aim = (dirX * dx + dirZ * dz) / distance;
  const quality: TapQuality = aim > 0.8 ? 'perfect' : aim > 0.3 ? 'good' : 'bad';
  const reach = { perfect: C.shiftPerfect, good: C.shiftGood, bad: C.shiftBad }[quality];
  const shift = Math.min(reach, distance);
  c.targetX += dirX * shift;
  c.targetZ += dirZ * shift;
  return quality;
}

export function exitCircle(s: GameState, heightAboveGround: number): void {
  const g = s.glider;
  // Beim Ausleiten höchstens die halbe verbleibende Höhe auf einmal in Fahrt
  // tauschen. Den Rest holt sich das Flugzeug im normalen Geradeausflug.
  const { exitSpeed } = performanceOf(g);
  if (g.speed < exitSpeed) {
    const twiceGravity = 2 * TUNING.flight.gravity;
    const needed = (exitSpeed ** 2 - g.speed ** 2) / twiceGravity;
    const available = Math.max(0, heightAboveGround) / 2;
    g.alt -= Math.min(needed, available);
    g.speed = needed <= available ? exitSpeed : Math.sqrt(g.speed ** 2 + available * twiceGravity);
  }
  if (g.heading > Math.PI) g.heading -= 2 * Math.PI;
  s.circle = null;
}
