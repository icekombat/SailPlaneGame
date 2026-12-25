import { TUNING } from '../config/tuning';
import { hash, noise } from '../core/random';
import type { Surface, World } from '../world/world';
import type { Sprite } from './decor';

const SEG = TUNING.world.segmentSize;
/** Stützstellen der Geländelinie je Abschnitt */
export const CELLS = 65;
export const CELL = SEG / CELLS;
/** Tiefe der Straße. Alle Tiefen zählen von der Geländelinie zum Betrachter hin. */
export const ROAD = 33;
/** So tief reicht der Boden auf dem höchsten Bildschirm */
const DEEPEST = 480;
/** Tiefen, an denen weitere Feldreihen beginnen */
const FRONT = 118;
const NEAREST = 235;

export type Crop = 'plough' | 'rows' | 'mown' | 'stubble' | 'grain' | 'bloom' | 'pasture';

export interface Field {
  /** Von Stützstelle a bis b, von Tiefe d0 bis d1 */
  a: number;
  b: number;
  d0: number;
  d1: number;
  crop: Crop;
  color: string;
}

export interface House {
  tone: number;
  roof: number;
  wide: number;
  tall: number;
  church: boolean;
  /** Ab welcher Dämmerung Licht brennt, je Fenster */
  lamps: readonly [number, number];
}

export interface Item {
  x: number;
  d: number;
  size: number;
  sprite?: Sprite;
  house?: House;
}

export interface Lake {
  x: number;
  d: number;
  half: number;
  deep: number;
}

export interface Segment {
  index: number;
  kind: Exclude<Surface, 'airfield'>;
  heights: Float32Array;
  highest: number;
  lowest: number;
  fields: Field[];
  /** Feldwege quer zur Flugrichtung, als Stützstelle */
  tracks: number[];
  road: boolean;
  lake: Lake | null;
  items: Item[];
}

const COLORS: Record<Crop, readonly string[]> = {
  plough: ['#a98a62', '#9c7f5e'],
  rows: ['#86b254', '#79a650'],
  mown: ['#a3cc66', '#93c05f'],
  stubble: ['#dcc681', '#d3ba78'],
  grain: ['#e0c768', '#d4b45c'],
  bloom: ['#e6d75c', '#c9cf62'],
  pasture: ['#8fb85a', '#9dc267'],
};
const CROPS: readonly Crop[] = ['mown', 'grain', 'rows', 'plough', 'pasture', 'stubble', 'bloom', 'grain', 'mown', 'rows'];
/** Am linken und rechten Rand eines Abschnitts wächst Verschiedenes, so sieht man nie zwei gleiche Felder nebeneinander. */
const LEFT: readonly Crop[] = ['grain', 'rows', 'pasture'];
const RIGHT: readonly Crop[] = ['mown', 'plough', 'stubble', 'bloom'];
/** Neben der Landebahn nichts, was ihr ähnlich sieht */
const BESIDE: readonly Crop[] = ['grain', 'plough', 'stubble', 'rows'];

/** Vorn ist alles etwas größer. */
export const nearer = (d: number) => 1 + d / 130;

const hasRoad = (seed: number, i: number, kind: Segment['kind']) =>
  kind === 'village' || (kind === 'field' && hash(seed, Math.floor(i / 5), 530) < 0.6);

function build(world: World, seed: number, index: number): Segment {
  const kind = world.segmentSurface(index);
  const from = index * SEG;
  const heights = new Float32Array(CELLS + 1);
  for (let k = 0; k <= CELLS; k++) heights[k] = world.heightAt(from + k * CELL);
  const r = (n: number, channel: number) => hash(seed, index * 512 + n, channel);
  const items: Item[] = [];
  const fields: Field[] = [];
  const tracks: number[] = [];
  const road = hasRoad(seed, index, kind);
  let lake: Lake | null = null;
  const add = (x: number, d: number, sprite: Sprite, size: number) => items.push({ x, d, sprite, size: size * nearer(d) });

  // Benachbarte Felder tragen nie dieselbe Frucht.
  let last: Crop | null = null;
  const home = world.nearestAirfield(from + SEG / 2);
  const plant = (a: number, b: number, d0: number, d1: number, n: number) => {
    const beside = d0 === 0 && Math.abs(from + ((a + b) / 2) * CELL - home.x) < home.halfLength + SEG / 2;
    const edge = a === 0 ? LEFT : b === CELLS ? RIGHT : CROPS;
    const choice = edge.filter((c) => c !== last && (!beside || BESIDE.includes(c)));
    const crop: Crop = choice[Math.floor(r(n, 532) * choice.length)];
    last = crop;
    fields.push({ a, b, d0, d1, crop, color: COLORS[crop][r(n, 533) < 0.5 ? 0 : 1] });
    const place = (count: number, sprite: (k: number) => Sprite, size: number) => {
      for (let k = 0; k < count; k++) {
        const d = d0 + 9 + r(n * 16 + k, 534) * Math.min(d1 - d0 - 12, 100);
        add(from + (a + 3 + r(n * 16 + k, 535) * (b - a - 6)) * CELL, d, sprite(k), size);
      }
    };
    if (crop === 'stubble') place(5, () => 'bale', 0.24);
    if (crop === 'pasture' && r(n, 536) < 0.65) place(6, (k) => (r(n * 16 + k, 537) < 0.5 ? 'cow0' : 'cow1'), 0.22);
  };

  if (kind === 'field') {
    const near = road ? ROAD + 4 : 40 + 12 * r(0, 531);
    const split = r(1, 531) < 0.75;
    const cuts = [0, Math.round(CELLS * (0.27 + 0.13 * r(2, 531))), Math.round(CELLS * (0.62 + 0.13 * r(3, 531))), CELLS];
    for (let k = 0; k < 3; k++) plant(cuts[k], cuts[k + 1], 0, split ? near : FRONT, k);
    if (split) {
      const middle = Math.round(CELLS * (0.38 + 0.26 * r(4, 531)));
      plant(0, middle, near, FRONT, 4);
      plant(middle, CELLS, near, FRONT, 5);
    }
    for (let k = 1; k < 3; k++) {
      const style = r(k, 538);
      const until = split ? near - 5 : FRONT - 6;
      if (style < 0.34) for (let d = 5, n = 0; d < until; d += 5.5 * nearer(d), n++) add(from + cuts[k] * CELL + (r(k * 40 + n, 539) - 0.5) * 9, d, n % 5 === 3 ? 'leaf1' : n % 2 ? 'bush0' : 'bush1', n % 5 === 3 ? 0.5 : 0.3);
      else if (style < 0.6) tracks.push(cuts[k]);
    }
    // Baumreihe zwischen hinterem und vorderem Feld
    if (split && !road && r(5, 531) < 0.7) for (let n = 0; n < 34; n++) if (r(n, 540) < 0.72) add(from + (n + r(n, 541)) * (SEG / 34), near, r(n, 542) < 0.22 ? 'leaf0' : r(n, 542) < 0.6 ? 'bush0' : 'bush1', r(n, 542) < 0.22 ? 0.6 : 0.32);
    if (!road && r(6, 531) < 0.5) {
      const x = from + SEG * (0.36 + 0.28 * r(7, 531));
      const half = 130 + 130 * r(8, 531);
      const at = (dx: number) => world.heightAt(x + dx);
      // Wasser liegt waagerecht, am Hang sähe das falsch aus.
      if (Math.max(Math.abs(at(-half) - at(0)), Math.abs(at(half) - at(0))) < 14) lake = { x, d: near + 16, half, deep: 9 };
    }
    if (lake) {
      const { x, d, half } = lake;
      for (let n = items.length - 1; n >= 0; n--) if (items[n].d > d - 14 && items[n].d < d + 24 && Math.abs(items[n].x - x) < half + 45) items.splice(n, 1);
      for (let n = 0; n < 5; n++) add(x + (r(n, 543) < 0.5 ? -1 : 1) * half * (0.96 + 0.2 * r(n, 544)), d - 3 + 9 * r(n, 545), n % 2 ? 'bush0' : 'leaf0', n % 2 ? 0.3 : 0.55);
    }
  }

  // Nur auf hohen Bildschirmen zu sehen
  if (kind === 'field' || kind === 'village') {
    const m0 = Math.round(CELLS * (0.36 + 0.13 * r(2, 531)));
    const m1 = Math.round(CELLS * (0.55 + 0.13 * r(3, 531)));
    plant(0, m0, FRONT, NEAREST, 6);
    plant(m0, CELLS, FRONT, NEAREST, 7);
    plant(0, m1, NEAREST, Infinity, 8);
    plant(m1, CELLS, NEAREST, Infinity, 9);
  }

  if (kind === 'forest') {
    for (let d = 1, row = 0; d < DEEPEST; d += 11 * nearer(d), row++) {
      const count = Math.round(31 / (1 + d / 220));
      for (let n = 0; n < count; n++) {
        const id = row * 40 + n;
        const x = from + ((n + 0.1 + 0.8 * r(id, 550)) / count) * SEG;
        const t = r(id, 551);
        // Laub- und Nadelwald wechseln in großen Flecken.
        const leaves = noise(seed, x / 420 + d / 60, 552) * 0.75 + r(id, 553) * 0.25 > 0.56;
        const sprite: Sprite = leaves ? (t < 0.4 ? 'leaf0' : t < 0.6 ? 'leaf1' : 'leaf2') : t < 0.4 ? 'fir0' : t < 0.7 ? 'fir1' : 'fir2';
        add(x, d + 5 * r(id, 554), sprite, (leaves ? 0.72 : 0.78) + 0.36 * r(id, 555));
      }
    }
  }

  if (kind === 'ridge') {
    for (let n = 0; n < 24; n++) {
      const t = r(n, 560);
      const x = from + ((n + r(n, 561) * 1.6) / 24) * SEG;
      // Auf Kuppen stehen Felsgruppen, in den Senken Bäume.
      const wooded = noise(seed, x / 210, 568) + (t - 0.5) * 0.5 > 0.5;
      if (wooded) add(x, 1, t < 0.3 ? 'fir0' : t < 0.7 ? 'fir1' : 'fir2', 0.5 + 0.55 * r(n, 562));
      else add(x, 1.5, t < 0.3 ? 'rock0' : t < 0.5 ? 'rock1' : 'rock2', 0.2 + 0.4 * r(n, 562) ** 2);
    }
    for (let n = 0; n < 135; n++) {
      const x = from + r(n, 563) * SEG;
      const d = 7 + r(n, 564) ** 1.5 * 460;
      const t = r(n, 565);
      // Felsen und Büsche stehen in Gruppen, dazwischen bleibt Wiese.
      const stony = noise(seed, x / 260 + d / 45, 566);
      if (stony > 0.6 && t < 0.6) add(x, d, t < 0.2 ? 'rock0' : t < 0.4 ? 'rock1' : 'rock2', 0.13 + 0.3 * r(n, 567) ** 2);
      else if (stony < 0.36 && t < 0.6) add(x, d, t < 0.22 ? 'fir1' : t < 0.32 ? 'fir0' : t < 0.45 ? 'bush0' : 'bush1', t < 0.32 ? 0.7 : 0.3);
      else add(x, d, t < 0.5 ? 'tuft0' : 'tuft1', 0.15);
    }
  }

  if (kind === 'village') {
    for (let row = 0; row < 2; row++) {
      for (let n = 0; n < 11; n++) {
        const id = row * 16 + n;
        const t = r(id, 510);
        if (row && t < 0.35) continue;
        const church = !row && n === 5;
        const house: House = {
          tone: n % 3, roof: r(id, 511) < 0.5 ? 0 : 1, wide: church ? 0.8 : 0.95 + 0.7 * t, tall: church ? 2 : 0.7 + 0.3 * t, church,
          lamps: [0.37 + 0.24 * r(id, 512), 0.37 + 0.24 * r(id, 513)],
        };
        items.push({ x: from + (0.06 + ((n + t * 0.55 + row * 0.35) / 11) * 0.88) * SEG, d: row ? 19 + 4 * r(id, 514) : 2, size: row ? 1.1 : 1, house });
      }
    }
    for (let n = 0; n < 30; n++) {
      const t = r(n, 515);
      add(from + r(n, 516) * SEG, n < 12 ? 1 + 8 * t : 27 + 160 * t * t * (n % 3 ? 0.35 : 1) + (t > 0.05 ? 12 : 0), n % 4 ? (n % 2 ? 'leaf1' : 'leaf0') : 'bush1', n % 4 ? 0.42 + 0.22 * t : 0.28);
    }
  }
  // Die Landebahn bleibt frei.
  const strip = world.nearestAirfield(from + SEG / 2);
  const kept = items.filter((it) => it.d > 24 || Math.abs(it.x - strip.x) > strip.halfLength + 60).sort((a, b) => a.d - b.d);
  return { index, kind, heights, highest: Math.max(...heights), lowest: Math.min(...heights), fields, tracks, road, lake, items: kept };
}

let owner: World | null = null;
const segments = new Map<number, Segment>();

/** Das Aussehen eines Abschnitts ist fest und wird nur einmal ausgewürfelt. */
export function segmentOf(world: World, seed: number, index: number): Segment {
  if (owner !== world) {
    owner = world;
    segments.clear();
  }
  let segment = segments.get(index);
  if (!segment) {
    if (segments.size > 40) segments.clear();
    segments.set(index, (segment = build(world, seed, index)));
  }
  return segment;
}
