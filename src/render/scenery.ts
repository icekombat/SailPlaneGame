import type { RegionId } from '../config/regions';
import type { Rock } from './cliffs';
import type { Sprite } from './decor';
import type { Crop } from './landscape';

/** Wie eine Region am Boden aussieht. Die Ferne steht in vista/regions.ts. Wie sie sich fliegt, steht in config/regions.ts. */
export interface Scenery {
  /** Was am linken Rand, in der Mitte und am rechten Rand eines Abschnitts wächst */
  crops: { left: readonly Crop[]; middle: readonly Crop[]; right: readonly Crop[] };
  leaves: readonly [Sprite, Sprite, Sprite];
  conifers: readonly [Sprite, Sprite, Sprite];
  /** Ab diesem Wert 0..1 steht Laubwald statt Nadelwald */
  leafy: number;
  houses: 'plaster' | 'brick' | 'chalet' | 'timber' | 'slate';
  /** Sandbänke im flachen Wasser, darauf liegen Seehunde */
  tidal: boolean;
  /** Was auf dem höchsten Punkt eines Rückens steht, wenn dort kein Wahrzeichen ist */
  summit: { sprite: Sprite; size: number; chance: number } | null;
  /** Was am Dorfrand steht */
  landmark: { sprite: Sprite; size: number } | null;
  /** Hochgebirge mit Fels und Schnee statt Wiesenkuppen */
  alpine: boolean;
  /** Wie dicht die Rücken bewaldet sind, 0 = Wiesenkuppen */
  wooded: number;
  /** Gestein, das an steilen Kanten zutage tritt */
  cliffs: Rock | null;
  /** Blühende Heide oder grüne Wacholderheide */
  heath: 'purple' | 'green';
  lakes: number;
  /** Was die Heideflächen belebt */
  heathland: Heathland;
  /** Wie oft in einem Stück Feldland ein einzelner Hof steht, 0..1 */
  farms: number;
  /** Bäume in Hecken, an Wegen und um die Höfe */
  fieldTrees: readonly Sprite[];
}

export interface Heathland {
  /** Sandwege, die sich durch die Fläche winden */
  paths: boolean;
  /** Wie oft ein Bienenzaun, eine Herde und wie viele Findlinge */
  hives: number;
  flocks: number;
  boulders: number;
  /** Einzelne Bäume und Sträucher */
  trees: readonly Sprite[];
  /** Blütenpolster als gemalte Struktur */
  bloom: number;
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
  tidal: false,
  heathland: { paths: false, hives: 0, flocks: 0.6, boulders: 4, trees: ['birch0', 'pine1', 'bush1'], bloom: 0 },
  farms: 0.22,
  fieldTrees: ['leaf0', 'leaf1', 'oak0', 'grove0'],
} as const;

export const SCENERY: Record<RegionId, Scenery> = {
  kueste: {
    ...COMMON,
    crops: { left: ['pasture', 'bloom'], middle: ['pasture', 'mown', 'bloom', 'grain', 'pasture'], right: ['mown', 'rows'] },
    leafy: 0.3,
    houses: 'brick',
    landmark: { sprite: 'windmill', size: 1.8 },
    lakes: 0.2,
    tidal: true,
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
  },
  heide: {
    ...COMMON,
    crops: { left: ['grain', 'rows'], middle: ['grain', 'rows', 'plough', 'pasture', 'stubble'], right: ['plough', 'stubble', 'mown'] },
    leaves: ['birch0', 'leaf0', 'oak1'],
    conifers: ['pine0', 'pine1', 'pine2'],
    leafy: 0.64,
    houses: 'brick',
    landmark: { sprite: 'windmill', size: 1.8 },
    heath: 'purple',
    lakes: 0.35,
    heathland: { paths: true, hives: 0.45, flocks: 1, boulders: 7, trees: ['birch0', 'birch2', 'pine1', 'crook', 'broom', 'oak1'], bloom: 0.62 },
    farms: 0.45,
    fieldTrees: ['oak0', 'oak1', 'birch0', 'birch2', 'grove0'],
  },
  brandenburg: {
    ...COMMON,
    crops: { left: ['grain', 'rows'], middle: ['grain', 'stubble', 'plough', 'bloom', 'grain'], right: ['stubble', 'plough', 'mown'] },
    leaves: ['birch0', 'birch1', 'leaf0'],
    conifers: ['pine0', 'pine1', 'pine2'],
    leafy: 0.78,
    houses: 'brick',
    heath: 'purple',
    lakes: 0.3,
    heathland: { paths: true, hives: 0.15, flocks: 0.3, boulders: 3, trees: ['birch0', 'birch2', 'pine1', 'pine2', 'broom'], bloom: 0.3 },
    fieldTrees: ['birch0', 'pine2', 'oak1', 'poplar'],
  },
  teuto: {
    ...COMMON,
    leafy: 0.34,
    houses: 'timber',
    wooded: 0.9,
  },
  harz: {
    ...COMMON,
    conifers: ['fir0', 'snag', 'fir2'],
    leafy: 0.7,
    houses: 'timber',
    wooded: 0.85,
    lakes: 0.4,
  },
  sachsen: {
    ...COMMON,
    conifers: ['pine0', 'fir1', 'fir2'],
    wooded: 0.75,
    houses: 'timber',
    cliffs: 'sandstone',
  },
  thueringen: {
    ...COMMON,
    crops: { left: ['grain', 'bloom', 'rows'], middle: ['grain', 'bloom', 'plough', 'stubble', 'grain', 'mown'], right: ['plough', 'stubble', 'mown'] },
    conifers: ['fir0', 'fir1', 'fir2'],
    leafy: 0.66,
    houses: 'slate',
    wooded: 0.95,
    lakes: 0.15,
  },
  rhoen: {
    ...COMMON,
    houses: 'timber',
  },
  eifel: {
    ...COMMON,
    crops: { left: ['pasture', 'bloom', 'grain'], middle: ['pasture', 'mown', 'bloom', 'grain', 'rows'], right: ['mown', 'stubble', 'plough'] },
    leafy: 0.4,
    houses: 'timber',
    wooded: 0.55,
    lakes: 0.8,
  },
  bayerwald: {
    ...COMMON,
    crops: MEADOWS,
    conifers: ['fir0', 'snag', 'fir1'],
    leafy: 0.82,
    houses: 'chalet',
    wooded: 1,
    lakes: 0.75,
    summit: { sprite: 'cross', size: 0.7, chance: 0.5 },
  },
  alb: {
    ...COMMON,
    leafy: 0.3,
    wooded: 0.8,
    cliffs: 'limestone',
    lakes: 0.1,
  },
  schwarzwald: {
    ...COMMON,
    crops: MEADOWS,
    leafy: 0.86,
    houses: 'chalet',
    wooded: 0.95,
    lakes: 0.7,
  },
  alpen: {
    ...COMMON,
    crops: MEADOWS,
    leafy: 0.72,
    houses: 'chalet',
    summit: { sprite: 'cross', size: 0.8, chance: 1 },
    alpine: true,
    lakes: 0.9,
  },
};
