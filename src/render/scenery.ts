import type { RegionId } from '../config/regions';
import type { Sprite } from './decor';
import type { Crop } from './landscape';

/** Was am Horizont steht. */
export type Backdrop =
  | {
      kind: 'hills';
      /** Größe der drei Bergketten von fern nach nah */
      sizes: readonly [number, number, number];
      /** Wie dunkel der Wald auf ihnen ist, 0..1 */
      dark: number;
    }
  | { kind: 'peaks' }
  /** Einzelne Tafelberge */
  | { kind: 'tables' }
  | { kind: 'plain'; /** Anteil der Windparks */ turbines: number; water: 'sea' | 'lakes' | null };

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
  /** Wahrzeichen am Dorfrand */
  landmark: { sprite: Sprite; size: number } | null;
  /** Hochgebirge mit Fels und Schnee statt Wiesenkuppen */
  alpine: boolean;
  /** Wie dicht die Rücken bewaldet sind, 0 = Wiesenkuppen */
  wooded: number;
  /** Farbe der Felswände an steilen Kanten */
  cliffs: string | null;
  /** Blühende Heide oder grüne Wacholderheide */
  heath: 'purple' | 'green';
  lakes: number;
  backdrop: Backdrop;
}

// Am linken und rechten Rand wächst Verschiedenes, so sieht man nie zwei gleiche Felder nebeneinander.
const MIXED: Scenery['crops'] = {
  left: ['grain', 'rows', 'pasture'],
  middle: ['mown', 'grain', 'rows', 'plough', 'pasture', 'stubble', 'bloom', 'grain', 'mown', 'rows'],
  right: ['mown', 'plough', 'stubble', 'bloom'],
};
const MEADOWS: Scenery['crops'] = { left: ['pasture', 'bloom'], middle: ['pasture', 'mown', 'bloom'], right: ['mown', 'stubble'] };

const COMMON = {
  crops: MIXED,
  leaves: ['leaf0', 'leaf1', 'leaf2'],
  conifers: ['fir0', 'fir1', 'fir2'],
  leafy: 0.56,
  houses: 'plaster',
  summit: null,
  landmark: null,
  alpine: false,
  wooded: 0,
  cliffs: null,
  heath: 'green',
  lakes: 0.5,
} as const;

export const SCENERY: Record<RegionId, Scenery> = {
  kueste: {
    ...COMMON,
    crops: { left: ['pasture', 'bloom'], middle: ['pasture', 'mown', 'bloom', 'grain', 'pasture'], right: ['mown', 'rows'] },
    leafy: 0.3,
    houses: 'brick',
    landmark: { sprite: 'lighthouse', size: 2.7 },
    lakes: 0.2,
    backdrop: { kind: 'plain', turbines: 0.45, water: 'sea' },
  },
  seen: {
    ...COMMON,
    crops: { left: ['grain', 'bloom'], middle: ['grain', 'bloom', 'mown', 'rows', 'pasture'], right: ['stubble', 'mown'] },
    leaves: ['birch0', 'leaf0', 'leaf2'],
    conifers: ['pine0', 'fir1', 'pine2'],
    leafy: 0.45,
    houses: 'brick',
    landmark: { sprite: 'windmill', size: 1.8 },
    lakes: 0.95,
    backdrop: { kind: 'plain', turbines: 0.12, water: 'lakes' },
  },
  heide: {
    ...COMMON,
    crops: { left: ['grain', 'rows'], middle: ['grain', 'rows', 'plough', 'pasture', 'stubble'], right: ['plough', 'stubble', 'mown'] },
    leaves: ['birch0', 'birch1', 'birch0'],
    conifers: ['pine0', 'pine1', 'pine2'],
    leafy: 0.64,
    houses: 'brick',
    landmark: { sprite: 'windmill', size: 1.8 },
    heath: 'purple',
    lakes: 0.35,
    backdrop: { kind: 'plain', turbines: 0.5, water: null },
  },
  teuto: {
    ...COMMON,
    leafy: 0.34,
    houses: 'brick',
    summit: { sprite: 'hermann', size: 2.3, chance: 0.5 },
    wooded: 0.9,
    backdrop: { kind: 'hills', sizes: [190, 150, 110], dark: 0.25 },
  },
  sachsen: {
    ...COMMON,
    conifers: ['pine0', 'fir1', 'fir2'],
    summit: { sprite: 'fortress', size: 1.5, chance: 0.5 },
    wooded: 0.75,
    cliffs: '#d3b27c',
    backdrop: { kind: 'tables' },
  },
  rhoen: {
    ...COMMON,
    summit: { sprite: 'radome', size: 1.6, chance: 0.5 },
    backdrop: { kind: 'hills', sizes: [330, 230, 150], dark: 0 },
  },
  alb: {
    ...COMMON,
    leafy: 0.3,
    summit: { sprite: 'castle', size: 2.4, chance: 0.6 },
    wooded: 0.8,
    cliffs: '#e6e0d0',
    lakes: 0.1,
    backdrop: { kind: 'hills', sizes: [300, 170, 120], dark: 0.12 },
  },
  schwarzwald: {
    ...COMMON,
    crops: MEADOWS,
    leafy: 0.86,
    houses: 'chalet',
    wooded: 0.95,
    lakes: 0.7,
    backdrop: { kind: 'hills', sizes: [430, 330, 210], dark: 0.55 },
  },
  alpen: {
    ...COMMON,
    crops: MEADOWS,
    leafy: 0.72,
    houses: 'chalet',
    summit: { sprite: 'cross', size: 0.8, chance: 1 },
    alpine: true,
    lakes: 0.9,
    backdrop: { kind: 'peaks' },
  },
};
