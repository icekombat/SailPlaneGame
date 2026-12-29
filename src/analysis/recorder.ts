import { hourAt, cloudBase, thermalPower, windPower } from '../air/day';
import { streetLift } from '../air/streets';
import { waveLift } from '../air/waves';
import { showerLift } from '../air/weather';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { GLIDE } from '../flight/polar';
import { ridgeLift } from '../world/ridges';
import { sightsBetween } from '../world/sights';
import type { AirKind, FlightLog, FlightMark, FlightPoint, FlightScale } from './flight-log';

export const GAME_SCALE: FlightScale = { climbToMs: TUNING.display.climbToMs, gravity: TUNING.flight.gravity, glide: GLIDE, circle: TUNING.circle.period };

const PER_SECOND = 6;
/** Sind es mehr, fällt jeder zweite Punkt weg. So bleibt auch ein endloser Flug klein. */
const MAX_POINTS = 4000;
/** Erst ab 1 m/s trägt die Luft spürbar. */
const CARRIES = 1 / TUNING.display.climbToMs;

/** Welche Aufwindart am Ort des Flugzeugs am meisten beiträgt. Thermik ist, was die anderen nicht erklären. */
export function airAt(game: Game): AirKind | null {
  const { world, state: s, air } = game;
  const { x, alt, lift } = s.glider;
  if (lift < CARRIES) return null;
  const hour = hourAt(s.time);
  const region = world.regionAt(x);
  const base = cloudBase(hour, region);
  const agl = alt - world.heightAt(x);
  const { thermals, wind, clouds, waves, showers } = air.sky;
  const power = thermalPower(hour, region) * thermals * region.thermals * air.sunlight(s.time);
  const parts: Record<AirKind, number> = {
    thermal: 0,
    ridge: ridgeLift(world, x, agl, windPower(hour) * wind),
    street: !clouds ? 0 : streetLift(world, x, alt, base, power),
    wave: waves ? waveLift(world, x, alt, agl, base) * Math.min(1, windPower(hour)) : 0,
    shower: showers ? showerLift(s.seed, x, alt, base, s.time, showers) : 0,
  };
  parts.thermal = lift - parts.ridge - parts.street - parts.wave - parts.shower;
  return (Object.keys(parts) as AirKind[]).reduce((best, kind) => (parts[kind] > parts[best] ? kind : best));
}

/** Steigen auf einem Kreis genau um den Kern des nächsten Barts, 0 wenn dort nichts steigt. */
function possibleLift({ air, state: s }: Game): number {
  const { alt } = s.glider;
  const thermal = air.nearest(s.circle!.cx, alt, s.time, undefined, s.glider.lane);
  if (!thermal || air.stage(thermal, s.time).lift <= 0.05) return 0;
  const core = air.core(thermal, s.time, alt);
  const r = s.circle!.radius ?? TUNING.circle.radius;
  const at = (x: number) => air.liftAt(x, alt, s.time, core.z, s.glider.lane);
  return (at(core.x - r) + at(core.x + r)) / 2;
}

/** Schreibt einen Flug für die Auswertung mit. Nach jedem Simulationsschritt `record()` aufrufen. */
export class FlightRecorder {
  private points: FlightPoint[] = [];
  private every = 1 / PER_SECOND;
  private next = 0;
  private landed = false;

  constructor(private readonly game: Game) {}

  record(): void {
    const { phase, time } = this.game.state;
    if (this.landed) return;
    if (phase === 'rollout' || phase === 'finished') {
      // Der Moment des Aufsetzens gehört noch dazu.
      this.landed = true;
      if (this.points.length) this.push();
    } else if ((phase === 'flying' || phase === 'circling') && time >= this.next) {
      this.push();
      this.next = time + this.every - 1e-6;
      if (this.points.length < MAX_POINTS) return;
      this.points = this.points.filter((_, i) => i % 2 === 0);
      this.every *= 2;
    }
  }

  finish(): FlightLog {
    const { world } = this.game;
    const { points } = this;
    const marks: FlightMark[] = [];
    if (points.length) {
      const from = TUNING.world.startX;
      const to = points[points.length - 1].x;
      for (let i = 0; world.airfield(i).x - world.airfield(i).halfLength <= to; i++) marks.push({ kind: 'airfield', x: world.airfield(i).x, name: i ? `Platz ${i}` : 'Start' });
      for (const { sight, x } of sightsBetween(world, from, to)) marks.push({ kind: 'sight', x, name: sight.name });
      marks.sort((a, b) => a.x - b.x);
    }
    return { points, scale: GAME_SCALE, lag: this.game.rules.lag, origin: TUNING.world.startX, marks };
  }

  private push(): void {
    const { state: s, world } = this.game;
    const { x, alt, speed, lift, brakes } = s.glider;
    const point: FlightPoint = { time: s.time, x, alt, speed, lift, circling: s.phase === 'circling', ground: world.heightAt(x), brakes: brakes > 0.3, air: airAt(this.game) };
    if (point.circling) {
      point.period = s.circle!.period;
      point.possible = possibleLift(this.game);
    }
    this.points.push(point);
  }
}
