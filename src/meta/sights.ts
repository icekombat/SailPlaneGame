import type { RegionId } from '../config/regions';
import { ALL_SIGHTS, SIGHTS, type Sight } from '../config/sights';
import type { Game } from '../core/game';
import { sightsBetween } from '../world/sights';

/** So weit vorher erscheint der Name, dann ist das Wahrzeichen gut im Bild. */
const AHEAD = 500;

/** Meldet jedes Wahrzeichen, an dem ein Flug vorbeikommt. */
export class SightWatcher {
  private reached: number;

  constructor(private readonly game: Game, private readonly onPass: (sight: Sight) => void) {
    this.reached = game.state.glider.x + AHEAD;
  }

  step(): void {
    const { phase, glider } = this.game.state;
    const x = glider.x + AHEAD;
    if ((phase !== 'flying' && phase !== 'circling') || x <= this.reached) return;
    for (const { sight } of sightsBetween(this.game.world, this.reached, x)) this.onPass(sight);
    this.reached = x + 0.001;
  }
}

export const sightsSeenIn = (region: RegionId, seen: ReadonlySet<string>) => SIGHTS[region].filter((s) => seen.has(s.id)).length;
export const allSeenIn = (region: RegionId, seen: ReadonlySet<string>) => sightsSeenIn(region, seen) === SIGHTS[region].length;
export const allSeen = (seen: ReadonlySet<string>) => ALL_SIGHTS.every((s) => seen.has(s.id));
