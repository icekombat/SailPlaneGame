import { REGION_IDS, REGIONS, type RegionId } from '../config/regions';
import { distance, type Place } from './geo';

/** Welche Region des Spiels der Gegend am nächsten liegt und wie weit sie weg ist. */
export function nearestRegion(place: Place): { id: RegionId; km: number } {
  const [best] = REGION_IDS.map((id) => ({ id, km: distance(place, REGIONS[id]) / 1000 })).sort((a, b) => a.km - b.km);
  return best;
}
