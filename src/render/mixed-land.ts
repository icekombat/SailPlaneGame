/*
 * Das Aussehen am Boden im Übergang zweier Gegenden: Stücke beider Seiten liegen durcheinander,
 * die Bäume mischen sich nach und nach. Berge gehören immer ganz zu einer Gegend.
 */
import { TUNING } from '../config/tuning';
import { hash } from '../core/random';
import { regionOnLeg } from '../world/ridges';
import type { World } from '../world/world';
import { SCENERY, type Scenery } from './scenery';
import type { Sprite } from './decor';

const SEG = TUNING.world.segmentSize;
const REACH = 4500;

export const legScenery = (world: World, x: number) => SCENERY[regionOnLeg(world, Math.floor(x / TUNING.world.airfieldSpacing)).id];

export function sceneryOf(world: World, seed: number, index: number, ridge: boolean): Scenery {
  const mid = (index + 0.5) * SEG;
  if (ridge) return legScenery(world, mid);
  const cross = world.crossing(mid, REACH);
  if (!cross) return SCENERY[world.regionAt(mid).id];
  const { t } = cross;
  const a = SCENERY[cross.from.id];
  const b = SCENERY[cross.to.id];
  const pick = (channel: number) => hash(seed, index, channel) < t;
  // Nicht rein zufällig: Sonst läge das neue Land schon weit vorn als einzelner Fleck.
  const side = t + (hash(seed, index, 880) - 0.5) * 0.7 > 0.5 ? b : a;
  const trio = (u: Scenery['leaves'], v: Scenery['leaves'], channel: number): Scenery['leaves'] =>
    [0, 1, 2].map((n) => (pick(channel + n) ? v : u)[n]) as unknown as readonly [Sprite, Sprite, Sprite];
  const share = Math.round(t * 8);
  return {
    ...side,
    leaves: trio(a.leaves, b.leaves, 881),
    conifers: trio(a.conifers, b.conifers, 884),
    leafy: a.leafy + (b.leafy - a.leafy) * t,
    fieldTrees: Array.from({ length: 8 }, (_, n) => {
      const from = n < share ? b.fieldTrees : a.fieldTrees;
      return from[n % from.length];
    }),
  };
}
