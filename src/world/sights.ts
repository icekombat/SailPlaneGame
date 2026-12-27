import { SIGHTS, type Sight } from '../config/sights';
import { TUNING } from '../config/tuning';
import { hash } from '../core/random';
import { regionOnLeg, ridgeOnLeg } from './ridges';
import type { World } from './world';

const W = TUNING.world;

export interface PlacedSight {
  sight: Sight;
  x: number;
}

/** Der höchste Punkt des Rückens auf diesem Abschnitt der Strecke. */
export function summitOn(world: World, leg: number): number | null {
  const ridge = ridgeOnLeg(world, leg);
  if (!ridge) return null;
  let best = ridge.from;
  for (let x = ridge.from; x < ridge.to; x += 40) if (world.heightAt(x) > world.heightAt(best)) best = x;
  return best;
}

/** Freies Land abseits von Plätzen, Hängen und Wasser */
function openGround(world: World, leg: number, distance = 1): number | null {
  const start = leg * W.airfieldSpacing;
  const ridge = ridgeOnLeg(world, leg);
  const free: number[] = [];
  /** Notfalls tut es auch eine Lichtung oder der Dorfrand. */
  const tight: number[] = [];
  for (let i = world.segmentIndex(start) + 2; (i + 1) * W.segmentSize < start + W.airfieldSpacing; i++) {
    const x = (i + 0.5) * W.segmentSize;
    const field = world.nearestAirfield(x);
    if (Math.abs(x - field.x) < field.halfLength + 700 * distance) continue;
    if (ridge && x > ridge.from - 500 * distance && x < ridge.to + 500 * distance) continue;
    const kind = world.segmentSurface(i);
    if (kind === 'field' || kind === 'heath') free.push(x);
    else if (kind !== 'water' && kind !== 'ridge') tight.push(x);
  }
  const spots = free.length ? free : tight;
  // Zwischen langen Bergzügen ist es eng, dann rückt es näher heran.
  if (!spots.length) return distance > 0.4 ? openGround(world, leg, distance - 0.3) : null;
  // Das erste Wahrzeichen soll niemand verpassen.
  const reach = leg === 0 ? Math.ceil(spots.length / 2) : spots.length;
  return spots[Math.floor(hash(world.seed, leg, 700) * reach)];
}

const known = new WeakMap<World, Map<number, PlacedSight[]>>();

/** Wahrzeichen zwischen Platz `leg` und dem nächsten, der Reihe nach alle der Region. */
export function sightsOnLeg(world: World, leg: number): readonly PlacedSight[] {
  if (leg < 0) return [];
  let legs = known.get(world);
  if (!legs) known.set(world, (legs = new Map()));
  let list = legs.get(leg);
  if (!list) {
    list = [];
    const own = SIGHTS[regionOnLeg(world, leg).id];
    const pick = (place: Sight['place'], turn: number, x: number | null) => {
      const choice = own.filter((s) => s.place === place);
      if (x !== null && choice.length) list!.push({ x, sight: choice[(turn + Math.floor(hash(world.seed, 0, 701) * choice.length)) % choice.length] });
    };
    pick('ground', leg, openGround(world, leg));
    // Gipfel gibt es nicht überall, deshalb zählen hier nur die Bergzüge.
    let turn = 0;
    for (let n = 0; n < leg; n++) if (ridgeOnLeg(world, n)) turn++;
    pick('summit', turn, summitOn(world, leg));
    list.sort((a, b) => a.x - b.x);
    legs.set(leg, list);
  }
  return list;
}

export function sightsBetween(world: World, from: number, to: number): PlacedSight[] {
  const out: PlacedSight[] = [];
  for (let leg = Math.floor(from / W.airfieldSpacing); leg <= Math.floor(to / W.airfieldSpacing); leg++)
    for (const s of sightsOnLeg(world, leg)) if (s.x >= from && s.x <= to) out.push(s);
  return out;
}
