import type { RegionId } from '../config/regions';
import type { Sprite } from './decor';
import type { Crop } from './landscape';

/** Was am Horizont steht. */
export type Backdrop =
  | { kind: 'hills'; /** Größe der drei Bergketten von fern nach nah */ sizes: readonly [number, number, number] }
  | { kind: 'peaks' }
  | { kind: 'plain' };

/** Wie eine Region aussieht. Wie sie sich fliegt, steht in config/regions.ts. */
export interface Scenery {
  /** Was am linken Rand, in der Mitte und am rechten Rand eines Abschnitts wächst */
  crops: { left: readonly Crop[]; middle: readonly Crop[]; right: readonly Crop[] };
  leaves: readonly [Sprite, Sprite, Sprite];
  conifers: readonly [Sprite, Sprite, Sprite];
  /** Ab diesem Wert 0..1 steht Laubwald statt Nadelwald */
  leafy: number;
  houses: 'plaster' | 'brick' | 'chalet';
  /** Wahrzeichen auf dem höchsten Punkt eines Rückens */
  summit: { sprite: Sprite; size: number; chance: number } | null;
  /** Hochgebirge mit Fels und Schnee statt Wiesenkuppen */
  alpine: boolean;
  lakes: number;
  backdrop: Backdrop;
}

export const SCENERY: Record<RegionId, Scenery> = {
  heide: {
    crops: { left: ['grain', 'rows'], middle: ['grain', 'rows', 'plough', 'pasture', 'stubble'], right: ['plough', 'stubble', 'mown'] },
    leaves: ['birch0', 'birch1', 'birch0'],
    conifers: ['pine0', 'pine1', 'pine2'],
    leafy: 0.64,
    houses: 'brick',
    summit: null,
    alpine: false,
    lakes: 0.35,
    backdrop: { kind: 'plain' },
  },
  rhoen: {
    // Am linken und rechten Rand wächst Verschiedenes, so sieht man nie zwei gleiche Felder nebeneinander.
    crops: {
      left: ['grain', 'rows', 'pasture'],
      middle: ['mown', 'grain', 'rows', 'plough', 'pasture', 'stubble', 'bloom', 'grain', 'mown', 'rows'],
      right: ['mown', 'plough', 'stubble', 'bloom'],
    },
    leaves: ['leaf0', 'leaf1', 'leaf2'],
    conifers: ['fir0', 'fir1', 'fir2'],
    leafy: 0.56,
    houses: 'plaster',
    summit: { sprite: 'radome', size: 1.6, chance: 0.5 },
    alpine: false,
    lakes: 0.5,
    backdrop: { kind: 'hills', sizes: [330, 230, 150] },
  },
  alpen: {
    crops: { left: ['pasture', 'bloom'], middle: ['pasture', 'mown', 'bloom'], right: ['mown', 'stubble'] },
    leaves: ['leaf0', 'leaf1', 'leaf2'],
    conifers: ['fir0', 'fir1', 'fir2'],
    leafy: 0.72,
    houses: 'chalet',
    summit: { sprite: 'cross', size: 0.8, chance: 1 },
    alpine: true,
    lakes: 0.9,
    backdrop: { kind: 'peaks' },
  },
};
