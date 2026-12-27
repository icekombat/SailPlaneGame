import type { RegionId } from '../config/regions';
import { clamp } from '../core/math';
import { mix, type Palette, type RGB } from './palette';

/** Das Licht einer Gegend: Seeluft, Föhn oder Dunst über den Tälern. */
interface Air {
  /** Himmel oben, in der Mitte und am Horizont, jeweils um die Mittagszeit */
  top: RGB;
  mid: RGB;
  low: RGB;
  /** Farbe, in der die Ferne verschwindet */
  far: RGB;
  /** Wie stark sich das vom gewöhnlichen Tag absetzt, 0..1 */
  amount: number;
}

/** Schleierwolken: Muster, Deckkraft und Höhe im Bild als Anteil */
export interface Veil {
  seed: number;
  alpha: number;
  y: number;
}

const AIR: Record<RegionId, Air & { veil: Veil }> = {
  // Weites, helles Meereslicht
  kueste: { top: [44, 138, 208], mid: [146, 207, 232], low: [232, 243, 240], far: [160, 196, 208], amount: 0.8, veil: { seed: 11, alpha: 0.8, y: 0.1 } },
  seen: { top: [36, 112, 190], mid: [120, 184, 228], low: [221, 238, 240], far: [150, 188, 202], amount: 0.8, veil: { seed: 23, alpha: 0.45, y: 0.02 } },
  // Warmer Staub über Sand und Heide
  heide: { top: [66, 134, 196], mid: [150, 194, 220], low: [242, 232, 218], far: [180, 186, 196], amount: 0.8, veil: { seed: 5, alpha: 0.6, y: 0.06 } },
  // Trockene, klare Luft über heißem Sand
  brandenburg: { top: [30, 116, 204], mid: [126, 188, 230], low: [240, 236, 220], far: [168, 188, 200], amount: 0.8, veil: { seed: 83, alpha: 0.3, y: 0.04 } },
  // Milchige, feuchte Luft
  teuto: { top: [70, 134, 188], mid: [150, 192, 212], low: [226, 234, 228], far: [156, 184, 190], amount: 0.8, veil: { seed: 31, alpha: 0.75, y: 0.0 } },
  // Kühl und windig
  harz: { top: [50, 112, 176], mid: [138, 180, 204], low: [218, 228, 230], far: [140, 168, 186], amount: 0.85, veil: { seed: 97, alpha: 0.85, y: 0.02 } },
  sachsen: { top: [52, 122, 190], mid: [144, 188, 214], low: [240, 233, 214], far: [172, 186, 190], amount: 0.8, veil: { seed: 17, alpha: 0.5, y: 0.05 } },
  // Klare Höhenluft über dunklem Wald, dahinter Schleier
  thueringen: { top: [56, 120, 184], mid: [140, 182, 210], low: [228, 232, 224], far: [142, 170, 188], amount: 0.85, veil: { seed: 127, alpha: 0.65, y: 0.04 } },
  rhoen: { top: [38, 118, 200], mid: [116, 180, 228], low: [222, 236, 240], far: [146, 184, 210], amount: 0.8, veil: { seed: 41, alpha: 0.6, y: 0.03 } },
  eifel: { top: [46, 124, 192], mid: [134, 188, 216], low: [224, 234, 224], far: [150, 184, 188], amount: 0.8, veil: { seed: 109, alpha: 0.55, y: 0.06 } },
  // Tiefblaue Waldferne, Kamm hinter Kamm
  bayerwald: { top: [34, 96, 170], mid: [112, 164, 206], low: [208, 222, 232], far: [112, 148, 184], amount: 0.9, veil: { seed: 137, alpha: 0.5, y: 0.01 } },
  alb: { top: [48, 122, 196], mid: [138, 190, 222], low: [234, 237, 224], far: [160, 188, 198], amount: 0.8, veil: { seed: 53, alpha: 0.5, y: 0.08 } },
  // Kühle Waldluft
  schwarzwald: { top: [42, 104, 172], mid: [128, 176, 204], low: [212, 227, 226], far: [134, 170, 186], amount: 0.85, veil: { seed: 61, alpha: 0.4, y: 0.0 } },
  // Föhn: tiefblau und bis zum letzten Gipfel klar
  alpen: { top: [24, 92, 178], mid: [88, 158, 220], low: [204, 228, 242], far: [140, 176, 212], amount: 0.9, veil: { seed: 71, alpha: 0.85, y: 0.0 } },
};

export const veilOf = (region: RegionId): Veil => AIR[region].veil;

const known = new WeakMap<Palette, Map<RegionId, Palette>>();

/** Gleiche Tageszeit, gleiche Gegend: dasselbe Objekt, damit andere Bilder ihr Alter erkennen. */
export function airOver(region: RegionId, p: Palette): Palette {
  let list = known.get(p);
  if (!list) known.set(p, (list = new Map()));
  let out = list.get(region);
  if (!out) {
    const a = AIR[region];
    // Der Abend färbt überall ähnlich, nur ein Hauch der Gegend bleibt.
    const day = 1 - 0.88 * clamp((p.tintAmount - 0.08) / 0.24, 0, 1);
    const t = a.amount * day;
    list.set(region, (out = {
      ...p,
      skyTop: mix(p.skyTop, a.top, t),
      skyMid: mix(p.skyMid, a.mid, t),
      skyLow: mix(p.skyLow, a.low, t),
      hillFar: mix(p.hillFar, a.far, t),
      hillMid: mix(p.hillMid, a.far, t * 0.35),
    }));
  }
  return out;
}
