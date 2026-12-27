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
  houses: 'plaster' | 'brick' | 'chalet' | 'timber' | 'slate' | 'reet' | 'forest';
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
  /** Was im Feldland und am Dorfrand aus der Nähe auffällt */
  near: readonly Near[];
  /** Wie die Hänge gegliedert sind */
  hill: Hill | null;
  /** Wie oft eine Straße eine Allee ist, 0..1 */
  avenue: number;
  /** Wie oft ein Deich durchs Feldland läuft, 0..1 */
  dike: number;
  /** Zäune oder Lesesteinmauern zwischen den Feldern */
  fence: Fence | null;
}

export type Fence = 'wood' | 'stone';

/** Eine Gruppe gleicher Dinge */
export interface Near {
  sprite: Sprite;
  /** Wie oft sie in einem Abschnitt vorkommt, 0..1 */
  chance: number;
  count: number;
  size: number;
  /** Streuung quer zum Flug in Metern */
  spread: number;
  /** Tiefe, von bis */
  d: readonly [number, number];
  /** In Reihen gepflanzt statt verstreut */
  rows?: boolean;
}

export interface Hill {
  /** Lichtungen und Matten je Abschnitt */
  clearings: number;
  /** Farben dieser Flecken */
  meadow: readonly string[];
  /** Ein Weg, der sich über den Hang zieht: Rand, Mitte, helle Spur */
  path: readonly [string, string, string] | null;
  /** Wie oft ein Bach herabläuft, 0..1 */
  stream: number;
  fence: Fence | null;
  /** Was auf den Lichtungen steht */
  open: readonly Near[];
  /** Was frei am Hang steht, auch mitten im Wald */
  loose: readonly Near[];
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

const near = (sprite: Sprite, chance: number, count: number, size: number, spread: number, d: readonly [number, number], rows = false): Near => ({ sprite, chance, count, size, spread, d, rows });
/** Streuobstwiese */
const orchard = (chance: number) => near('fruit', chance, 12, 0.34, 130, [44, 76], true);

const EARTH = ['#8d8660', '#d5c59a', '#e9ddb8'] as const;
const CHALK = ['#93936c', '#e8e0c4', '#f6f0dc'] as const;
const FOREST_ROAD = ['#5f6b45', '#c3b28a', '#d8caa4'] as const;
const GREENS = ['#86a957', '#9cbb62', '#a9b96a'] as const;

/** Bewaldeter Hang mit Lichtungen und einem Forstweg */
const woodland: Hill = { clearings: 3, meadow: GREENS, path: FOREST_ROAD, stream: 0, fence: null, open: [], loose: [] };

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
  near: [],
  hill: null,
  avenue: 0,
  dike: 0,
  fence: null,
} as const;

export const SCENERY: Record<RegionId, Scenery> = {
  kueste: {
    ...COMMON,
    crops: { left: ['pasture', 'bloom'], middle: ['pasture', 'mown', 'bloom', 'grain', 'pasture'], right: ['mown', 'rows'] },
    leafy: 0.3,
    landmark: { sprite: 'windmill', size: 1.8 },
    lakes: 0.2,
    tidal: true,
    houses: 'reet',
    dike: 0.6,
    fieldTrees: ['windtree', 'windtree', 'bush0', 'grove0'],
    near: [near('windtree', 0.4, 4, 0.55, 150, [50, 100]), near('holstein', 0.55, 8, 0.23, 150, [46, 110])],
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
    fieldTrees: ['pine0', 'birch0', 'oak0', 'birch2', 'grove0'],
    near: [near('stork', 0.45, 3, 0.24, 90, [44, 100]), near('pine1', 0.35, 9, 0.62, 100, [52, 100])],
    hill: { clearings: 2, meadow: ['#90b060', '#a6b86c'], path: ['#8f8a5c', '#cdbb8e', '#e2d4a8'], stream: 0, fence: null, open: [near('stack', 0.3, 2, 0.3, 80, [0, 0])], loose: [] },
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
    avenue: 0.8,
    // Schneisen und sandige Lichtungen im Kiefernforst
    hill: { clearings: 3, meadow: ['#c9b87c', '#a8a86a', '#d6c48c'], path: ['#8f8a5c', '#d8c494', '#ecdcae'], stream: 0, fence: null, open: [near('stack', 0.5, 2, 0.3, 80, [0, 0]), near('seat', 0.4, 1, 0.45, 20, [0, 0])], loose: [] },
    near: [near('pine2', 0.4, 18, 0.55, 110, [48, 96], true), near('solar', 0.16, 8, 0.2, 110, [52, 88], true), near('stork', 0.2, 2, 0.24, 60, [46, 90])],
  },
  teuto: {
    ...COMMON,
    leafy: 0.34,
    houses: 'timber',
    wooded: 0.9,
    near: [orchard(0.35), near('grove0', 0.2, 3, 0.7, 120, [56, 100])],
    hill: { ...woodland, path: EARTH, open: [near('limepit', 0.22, 1, 0.9, 0, [0, 0]), near('seat', 0.3, 1, 0.45, 20, [0, 0])], loose: [near('whitecrag', 0.14, 1, 0.6, 0, [24, 90])] },
  },
  harz: {
    ...COMMON,
    conifers: ['fir0', 'snag', 'fir2'],
    leafy: 0.7,
    houses: 'timber',
    wooded: 0.85,
    lakes: 0.4,
    hill: { clearings: 4, meadow: ['#9d9a72', '#8fa866', '#aaa47e'], path: FOREST_ROAD, stream: 0.35, fence: null, open: [near('snag', 0.8, 14, 0.55, 110, [0, 0]), near('stack', 0.3, 2, 0.3, 70, [0, 0])], loose: [near('tor', 0.4, 1, 0.75, 0, [14, 120])] },
  },
  sachsen: {
    ...COMMON,
    conifers: ['pine0', 'fir1', 'fir2'],
    wooded: 0.75,
    houses: 'timber',
    cliffs: 'sandstone',
    near: [orchard(0.18)],
    hill: { ...woodland, path: EARTH, open: [near('needles', 0.5, 1, 1.1, 0, [0, 0])], loose: [near('needles', 0.6, 2, 1.25, 260, [20, 150])] },
  },
  thueringen: {
    ...COMMON,
    crops: { left: ['grain', 'bloom', 'rows'], middle: ['grain', 'bloom', 'plough', 'stubble', 'grain', 'mown'], right: ['plough', 'stubble', 'mown'] },
    conifers: ['fir0', 'fir1', 'fir2'],
    leafy: 0.66,
    houses: 'slate',
    wooded: 0.95,
    lakes: 0.15,
    near: [near('hay', 0.3, 7, 0.26, 140, [48, 100])],
    hill: { clearings: 4, meadow: GREENS, path: CHALK, stream: 0, fence: null, open: [near('hay', 0.4, 5, 0.24, 90, [0, 0]), near('seat', 0.3, 1, 0.45, 30, [0, 0]), near('stack', 0.3, 2, 0.3, 80, [0, 0])], loose: [near('marker', 0.5, 1, 0.3, 0, [46, 62])] },
  },
  rhoen: {
    ...COMMON,
    houses: 'timber',
    near: [orchard(0.22)],
    fence: 'stone',
    hill: { clearings: 4, meadow: ['#a9b566', '#8fa756', '#bcb46c', '#6f9450'], path: EARTH, stream: 0.2, fence: 'stone', open: [near('sheep', 0.6, 12, 0.17, 130, [0, 0]), near('grove0', 0.3, 2, 0.6, 90, [0, 0])], loose: [near('basalt', 0.55, 3, 0.35, 120, [16, 160]), near('grove0', 0.6, 2, 0.75, 220, [30, 170])] },
  },
  eifel: {
    ...COMMON,
    crops: { left: ['pasture', 'bloom', 'grain'], middle: ['pasture', 'mown', 'bloom', 'grain', 'rows'], right: ['mown', 'stubble', 'plough'] },
    leafy: 0.4,
    houses: 'timber',
    wooded: 0.55,
    lakes: 0.8,
    near: [near('broom', 0.5, 9, 0.3, 130, [46, 104]), orchard(0.1)],
    hill: { clearings: 4, meadow: ['#94ab58', '#a8ae5c', '#83a552'], path: EARTH, stream: 0, fence: null, open: [near('broom', 0.8, 12, 0.3, 120, [0, 0]), near('lavapit', 0.35, 1, 0.95, 0, [0, 0])], loose: [near('basalt', 0.3, 2, 0.3, 90, [20, 130])] },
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
    fence: 'wood',
    near: [near('barnlet', 0.55, 2, 0.34, 150, [48, 100]), near('hay', 0.25, 6, 0.24, 120, [50, 105])],
    hill: { clearings: 4, meadow: ['#90a85c', '#a2a468', '#7f9c55'], path: FOREST_ROAD, stream: 0.4, fence: null, open: [near('blocks', 0.6, 3, 0.4, 90, [0, 0]), near('barnlet', 0.3, 1, 0.4, 20, [0, 0]), near('snag', 0.4, 7, 0.55, 110, [0, 0])], loose: [near('blocks', 0.35, 2, 0.5, 80, [12, 100]), near('seat', 0.2, 1, 0.45, 0, [30, 130])] },
  },
  alb: {
    ...COMMON,
    leafy: 0.3,
    wooded: 0.8,
    cliffs: 'limestone',
    lakes: 0.1,
    crops: { left: ['grain', 'rows', 'bloom'], middle: ['grain', 'bloom', 'plough', 'stubble', 'mown', 'pasture'], right: ['vines', 'stubble', 'mown'] },
    near: [orchard(0.7), near('juniper2', 0.25, 6, 0.4, 130, [60, 110])],
    hill: { clearings: 4, meadow: ['#b3b470', '#a2ad66', '#c0b97c'], path: CHALK, stream: 0, fence: null, open: [near('juniper0', 0.9, 14, 0.36, 140, [0, 0]), near('juniper2', 0.6, 4, 0.44, 120, [0, 0]), near('sheep', 0.6, 14, 0.17, 120, [0, 0])], loose: [near('whitecrag', 0.45, 1, 0.75, 0, [20, 110])] },
  },
  schwarzwald: {
    ...COMMON,
    leafy: 0.86,
    wooded: 0.95,
    lakes: 0.7,
    crops: { left: ['pasture', 'vines'], middle: ['pasture', 'mown', 'bloom'], right: ['mown', 'stubble'] },
    houses: 'forest',
    fence: 'wood',
    near: [orchard(0.2), near('barnlet', 0.3, 1, 0.36, 40, [56, 96])],
    hill: { clearings: 4, meadow: ['#8db357', '#a3c263', '#7ea850'], path: FOREST_ROAD, stream: 0.55, fence: 'wood', open: [near('cow0', 0.5, 6, 0.21, 100, [0, 0]), near('barnlet', 0.3, 1, 0.42, 20, [0, 0]), near('hay', 0.3, 4, 0.24, 90, [0, 0])], loose: [near('tor', 0.12, 1, 0.55, 0, [30, 120])] },
  },
  alpen: {
    ...COMMON,
    crops: MEADOWS,
    leafy: 0.72,
    houses: 'chalet',
    summit: { sprite: 'cross', size: 0.8, chance: 1 },
    alpine: true,
    lakes: 0.9,
    fence: 'wood',
    near: [near('barnlet', 0.75, 3, 0.34, 200, [46, 108]), near('chapel', 0.14, 1, 0.55, 0, [50, 80]), near('hay', 0.25, 6, 0.22, 110, [48, 100])],
    hill: { clearings: 5, meadow: ['#8fae5a', '#a2bb66', '#7d9e52'], path: EARTH, stream: 0.6, fence: 'wood', open: [near('alm', 0.75, 1, 0.55, 30, [0, 0]), near('cow1', 0.7, 6, 0.2, 110, [0, 0]), near('barnlet', 0.3, 1, 0.38, 60, [0, 0])], loose: [near('shrine', 0.12, 1, 0.5, 0, [30, 110]), near('blocks', 0.4, 2, 0.35, 90, [20, 140])] },
  },
};
