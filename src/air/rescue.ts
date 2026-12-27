/**
 * Die letzte Rettung: ab und zu ein schwacher Aufwind dicht über einem trockenen Feld oder Dorf.
 * Ein Staubwirbel verrät ihn. Er rettet, aber das Steigen ist mühsam und endet bald.
 */
import { TUNING } from '../config/tuning';
import { smoothstep } from '../core/math';
import { hash } from '../core/random';
import type { World } from '../world/world';

export const RESCUE = {
  spacing: 2600,
  jitter: 800,
  chance: 0.8,
  lift: 62,
  radius: 200,
  /** Trägt von hier bis hier über Grund voll, darüber läuft er aus */
  low: 60,
  high: 450,
  gone: 560,
} as const;

export interface Rescue {
  index: number;
  x: number;
}

export function rescueAt(world: World, index: number): Rescue | null {
  if (index < 1) return null;
  const x = index * RESCUE.spacing + (hash(world.seed, index, 1100) - 0.5) * 2 * RESCUE.jitter;
  if (hash(world.seed, index, 1101) >= RESCUE.chance || world.regionAt(x).thermals <= 0) return null;
  const surface = world.surfaceAt(x);
  return surface === 'field' || surface === 'village' ? { index, x } : null;
}

export function rescuesBetween(world: World, from: number, to: number): Rescue[] {
  const out: Rescue[] = [];
  for (let i = Math.floor((from - RESCUE.jitter) / RESCUE.spacing); i <= Math.ceil((to + RESCUE.jitter) / RESCUE.spacing); i++) {
    const rescue = rescueAt(world, i);
    if (rescue && rescue.x >= from && rescue.x <= to) out.push(rescue);
  }
  return out;
}

/** Wie stark er zur Tageszeit noch ist. `power`: Antrieb der Sonne wie bei den Bärten. */
export const rescuePower = (power: number) => Math.min(1, power * 1.3) * smoothstep(0.25, 0.45, power);

/** Steigen durch alle Rettungsaufwinde. `dz`: Abstand quer zur Flugbahn vom Kern. */
export function rescueLift(world: World, x: number, agl: number, power: number, dz: number): number {
  if (agl >= RESCUE.gone || power <= 0) return 0;
  const band = smoothstep(TUNING.landing.flare / 20, RESCUE.low, agl) * (1 - smoothstep(RESCUE.high, RESCUE.gone, agl));
  let lift = 0;
  for (const r of rescuesBetween(world, x - 2 * RESCUE.radius, x + 2 * RESCUE.radius)) {
    lift += RESCUE.lift * Math.exp(-((Math.hypot(x - r.x, dz) / RESCUE.radius) ** 4));
  }
  return lift * band * rescuePower(power);
}
