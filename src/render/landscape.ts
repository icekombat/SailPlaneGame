import { TUNING } from '../config/tuning';
import { hash, noise } from '../core/random';
import { sightsBetween, summitOn } from '../world/sights';
import type { Surface, World } from '../world/world';
import type { Sprite } from './decor';
import { legScenery, sceneryOf } from './mixed-land';
import { dip, noise2, streamCell, sway, wayDepth } from './organic';
import type { Fence, Near, Scenery } from './scenery';
import { NO_RAPE, season, seasonLook } from './season';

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

export type Crop = 'plough' | 'rows' | 'mown' | 'stubble' | 'grain' | 'bloom' | 'pasture' | 'vines';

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
  /** Ohne Angabe ein Wohnhaus. Giebelhaus, Scheune und reetgedecktes Hallenhaus sehen anders aus. */
  form?: 'gable' | 'barn' | 'hall' | 'forest';
  tone: number;
  roof: number;
  wide: number;
  tall: number;
  church: boolean;
  style: Scenery['houses'];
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

/** Wie hoch am Berg ein Punkt liegt, der im Bild um `d` weiter vorn ist. Ganz vorn ist man im Tal. */
export const levelAt = (height: number, d: number) => height * Math.max(0.12, 1 - d / 250);

/** Lichtung oder Matte am Hang: Mitte, halbe Breite in Metern, halbe Tiefe */
export interface Clearing {
  x: number;
  d: number;
  wide: number;
  deep: number;
  color: string;
}

/** Zaun oder Mauer längs zum Flug, zwischen zwei Stützstellen */
export interface Rail {
  a: number;
  b: number;
  d: number;
  kind: Fence;
}

export interface Segment {
  index: number;
  /** Aussehen der Gegend, in der das Stück liegt */
  look: Scenery;
  kind: Exclude<Surface, 'airfield'>;
  heights: Float32Array;
  /** Steigung je Stützstelle, auch an den Rändern stetig */
  slopes: Float32Array;
  highest: number;
  lowest: number;
  fields: Field[];
  /** Feldwege quer zur Flugrichtung, als Stützstelle */
  tracks: number[];
  /** Sandwege durch die Heide: Tiefe, Ausschlag, Breite und Lage der Schwünge */
  paths: ReadonlyArray<readonly [base: number, swing: number, width: number, phase: number]>;
  road: boolean;
  lake: Lake | null;
  clearings: Clearing[];
  fences: Rail[];
  /** Tiefe eines Deichs, sonst 0 */
  dike: number;
  /** Stützstelle, an der oben ein Bach entspringt, sonst -1 */
  stream: number;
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
  vines: ['#b9a57a', '#ab9770'],
};
/** Neben der Landebahn nichts, was ihr ähnlich sieht */
const BESIDE: readonly Crop[] = ['grain', 'plough', 'stubble', 'rows'];

/** Vorn ist alles etwas größer. */
export const nearer = (d: number) => 1 + d / 130;

const hasRoad = (seed: number, i: number, kind: Segment['kind']) =>
  kind === 'village' || (kind === 'field' && hash(seed, Math.floor(i / 5), 530) < 0.6);

function build(world: World, seed: number, index: number): Segment {
  const kind = world.segmentSurface(index);
  const from = index * SEG;
  const region = world.regionAt(from + SEG / 2);
  const look = sceneryOf(world, seed, index, kind === 'ridge');
  const heights = new Float32Array(CELLS + 1);
  for (let k = 0; k <= CELLS; k++) heights[k] = world.heightAt(from + k * CELL);
  const slopes = heights.map((_, k) => (world.heightAt(from + k * CELL + 90) - world.heightAt(from + k * CELL - 90)) / 180);
  const r = (n: number, channel: number) => hash(seed, index * 512 + n, channel);
  const items: Item[] = [];
  const fields: Field[] = [];
  const tracks: number[] = [];
  const road = hasRoad(seed, index, kind);
  let lake: Lake | null = null;
  const add = (x: number, d: number, sprite: Sprite, size: number) => items.push({ x, d, sprite, size: size * nearer(d) });
  const paths: Array<readonly [number, number, number, number]> = [];
  const first = index * CELLS;
  const tree = (n: number) => look.fieldTrees[Math.floor(r(n, 544) * look.fieldTrees.length)];

  const clearings: Clearing[] = [];
  const fences: Rail[] = [];
  let dike = 0;
  let stream = -1;
  /** Räumt weg, was dort stehen würde, wo etwas anderes hinkommt. */
  const clear = (x: number, d: number, wide: number, deep: number) => {
    for (let n = items.length - 1; n >= 0; n--) if (Math.abs(items[n].x - x) < wide && Math.abs(items[n].d - d) < deep) items.splice(n, 1);
  };
  /** Stellt eine Gruppe um (cx, cd) auf. */
  const group = (g: Near, cx: number, cd: number, salt: number) => {
    if (g.rows) {
      const cols = Math.ceil(g.count / 3);
      const gap = g.spread / cols;
      clear(cx, cd + 10, g.spread / 2 + 20, 24);
      for (let k = 0; k < g.count; k++) {
        const row = Math.floor(k / cols);
        add(cx + (k % cols - (cols - 1) / 2) * gap + (row % 2) * gap * 0.5 + (r(salt + k, 701) - 0.5) * 8, cd + row * 11 + (r(salt + k, 702) - 0.5) * 3, g.sprite, g.size * (0.85 + 0.3 * r(salt + k, 703)));
      }
      return;
    }
    for (let k = 0; k < g.count; k++) {
      const x = cx + (r(salt + k, 704) - 0.5) * g.spread;
      const d = cd + (r(salt + k, 705) - 0.5) * Math.min(26, g.spread * 0.2);
      // Große Einzelstücke brauchen Platz.
      if (g.size > 0.5 && g.count < 4) clear(x, d, 70 * g.size, 16);
      add(x, Math.max(1, d), g.sprite, g.size * (0.8 + 0.4 * r(salt + k, 706)));
    }
  };
  // Der Weg über den Hang hängt nur vom Ort ab.
  /** Berg und Wald sind durch Lichtungen und Wege gegliedert. */
  const wild = kind === 'ridge' || kind === 'forest';
  const way = wild && look.hill?.path ? ([54, 26, 1.8, hash(seed, 1, 707) * 6] as const) : null;
  const onWay = (x: number, d: number) => !!way && Math.abs(d - wayDepth(first + (x - from) / CELL, way[0], way[1], way[3])) < 8 * nearer(d);
  const onStream = (x: number, d: number) => stream >= 0 && Math.abs((x - from) / CELL - streamCell(stream, d)) < 1.1 + d / 200;
  /** Liegt dort eine Lichtung? */
  const open = (x: number, d: number) => clearings.some((c) => ((x - c.x) / c.wide) ** 2 + ((d - c.d) / c.deep) ** 2 < 1);
  if (wild && look.hill) {
    const { hill } = look;
    for (let n = 0; n < hill.clearings; n++) {
      const d = 18 + r(n, 708) ** 1.2 * 190;
      clearings.push({
        x: from + SEG * ((n + 0.2 + 0.6 * r(n, 709)) / hill.clearings),
        d,
        wide: (90 + 130 * r(n, 710)) * (0.6 + 0.4 * nearer(d)),
        deep: (9 + 9 * r(n, 711)) * nearer(d),
        color: hill.meadow[Math.floor(r(n, 712) * hill.meadow.length)],
      });
    }
    if (way) paths.push([...way]);
    if (r(0, 713) < hill.stream) stream = Math.round(CELLS * (0.15 + 0.7 * r(1, 713)));
    if (hill.fence) for (let n = 0; n < 2; n++) {
      const c = clearings[Math.floor(r(n, 714) * clearings.length)];
      const a = Math.max(0, Math.round((c.x - from - c.wide) / CELL));
      const b = Math.min(CELLS, Math.round((c.x - from + c.wide) / CELL));
      fences.push({ a, b, d: c.d + c.deep * 0.9, kind: hill.fence });
    }
  }

  // Benachbarte Felder tragen nie dieselbe Frucht.
  let last: Crop | null = null;
  const home = world.nearestAirfield(from + SEG / 2);
  const plant = (a: number, b: number, d0: number, d1: number, n: number) => {
    const beside = d0 === 0 && Math.abs(from + ((a + b) / 2) * CELL - home.x) < home.halfLength + SEG / 2;
    const edge = a === 0 ? look.crops.left : b === CELLS ? look.crops.right : look.crops.middle;
    const fresh = edge.filter((c) => c !== last && (!beside || BESIDE.includes(c)));
    const choice = fresh.length ? fresh : edge;
    const sown: Crop = choice[Math.floor(r(n, 532) * choice.length)];
    last = sown;
    // Dieselbe Flur sieht je nach Jahreszeit anders aus.
    const turned = seasonLook().crops[sown];
    let crop = turned ? turned[Math.floor(r(n, 580) * turned.length)] : sown;
    if (crop === 'bloom' && season() === 'spring' && NO_RAPE.has(region.id)) crop = 'pasture';
    fields.push({ a, b, d0, d1, crop, color: COLORS[crop][r(n, 533) < 0.5 ? 0 : 1] });
    const place = (count: number, sprite: (k: number) => Sprite, size: number) => {
      for (let k = 0; k < count; k++) {
        const d = d0 + 9 + r(n * 16 + k, 534) * Math.min(d1 - d0 - 12, 100);
        add(from + (a + 3 + r(n * 16 + k, 535) * (b - a - 6)) * CELL, d, sprite(k), size);
      }
    };
    if (crop === 'stubble') place(seasonLook().bales, () => 'bale', 0.24);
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
    // Knicks entlang der Feldgrenzen: unregelmäßig, mit Lücken und dann und wann einem Baum
    const hedge = (k: number, d0: number, d1: number, id: number, share: number) => {
      for (let d = d0 + 4, n = 0; d < d1; d += (4.5 + 4 * r(id + n, 539)) * nearer(d), n++) {
        if (noise(seed, (d + id * 13) / 19, 541) > share) continue;
        const big = r(id + n, 540) < 0.2;
        add(from + k * CELL + sway(first + k, d) + (r(id + n, 543) - 0.5) * 12, d, big ? tree(id + n) : n % 2 ? 'bush0' : 'bush1', big ? 0.5 + 0.35 * r(id + n, 542) : 0.22 + 0.16 * r(id + n, 542));
      }
    };
    for (let k = 1; k < 3; k++) {
      const style = r(k, 538);
      const until = split ? near - 5 : FRONT - 6;
      if (style < 0.42) hedge(cuts[k], 2, until, k * 40, 0.66);
      else if (style < 0.68) tracks.push(cuts[k]);
    }
    // Auch vorn steht hier und da eine Hecke
    for (let k = 0; k < 3; k++) if (r(k, 546) < 0.34) hedge(Math.round(CELLS * (0.2 + 0.28 * k + 0.12 * r(k, 547))), (split ? near : 8) + 6, FRONT - 6, 200 + k * 40, 0.52);
    // Baumreihe zwischen hinterem und vorderem Feld
    if (split && !road && r(5, 531) < 0.75) {
      for (let n = 0; n < 40; n++) {
        const x = from + (n + r(n, 541)) * (SEG / 40);
        if (noise(seed, x / 190, 548) < 0.42) continue;
        const k = Math.round((x - from) / CELL);
        const big = r(n, 542) < 0.3;
        add(x, near + dip(first + k, near) + (r(n, 549) - 0.5) * 3, big ? tree(n) : r(n, 542) < 0.65 ? 'bush0' : 'bush1', big ? 0.48 + 0.3 * r(n, 540) : 0.24 + 0.14 * r(n, 540));
      }
    }
    if (!road && r(6, 531) < look.lakes) {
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

  // Ein einzelner Hof mit seinen Bäumen
  if (kind === 'field' && !lake && r(9, 531) < look.farms) {
    const x = from + SEG * (0.2 + 0.6 * r(10, 531));
    const d = (road ? ROAD + 30 : 58) + 34 * r(11, 531);
    for (let n = items.length - 1; n >= 0; n--) if (items[n].d > d - 30 && items[n].d < d + 22 && Math.abs(items[n].x - x) < 150) items.splice(n, 1);
    const lamps = (n: number) => [0.37 + 0.24 * r(n, 512), 0.37 + 0.24 * r(n, 513)] as const;
    const style = look.houses;
    items.push({ x, d, size: 1.05 * nearer(d), house: { form: style === 'brick' || style === 'reet' ? 'hall' : style === 'forest' ? 'forest' : style === 'chalet' ? undefined : 'gable', tone: 0, roof: 1, wide: 1.55, tall: 0.72, church: false, style, lamps: lamps(1) } });
    items.push({ x: x + 105, d: d + 8, size: 0.9 * nearer(d), house: { form: 'barn', tone: 1, roof: r(12, 531) < 0.5 ? 0 : 1, wide: 1.5, tall: 0.55, church: false, style, lamps: [1, 1] } });
    if (r(13, 531) < 0.6) items.push({ x: x - 100, d: d + 14, size: 0.7 * nearer(d), house: { form: 'barn', tone: 2, roof: 0, wide: 1.1, tall: 0.55, church: false, style, lamps: [1, 1] } });
    // Die großen Bäume stehen hinter und neben den Häusern.
    for (const [n, dx, dd] of [[0, -62, -14], [1, 52, -18], [2, 150, -4], [3, -140, 3], [4, 6, -22]] as const) add(x + dx + 24 * (r(n, 551) - 0.5), d + dd, n % 2 ? 'oak1' : tree(n), 0.66 + 0.26 * r(n, 552));
    for (let n = 0; n < 7; n++) add(x - 120 + n * 40, d + 25 + 4 * r(n, 553), 'bush1', 0.17);
  }

  if (kind === 'field' && look.fence) {
    for (let n = 0; n < 2; n++) {
      if (r(n, 715) > 0.6) continue;
      const a = Math.round(CELLS * (0.05 + 0.5 * r(n, 716)));
      fences.push({ a, b: Math.min(CELLS, a + Math.round(CELLS * (0.2 + 0.25 * r(n, 717)))), d: (road ? ROAD + 12 : 50) + 46 * r(n, 718), kind: look.fence });
    }
  }
  if (kind === 'field' && r(0, 719) < look.dike) {
    dike = road ? ROAD + 30 : 62;
    clear(from + SEG / 2, dike, SEG / 2 + 40, 15);
    // Schafe weiden auf der Krone.
    for (let n = 0; n < 14; n++) if (r(n, 720) < 0.6) add(from + SEG * ((n + r(n, 721)) / 14), dike - 7 + 9 * r(n, 722), r(n, 723) < 0.5 ? 'sheep' : 'sheep2', 0.2);
  }
  if ((kind === 'field' || kind === 'village') && !lake) {
    look.near.forEach((g, i) => {
      if (r(i, 724) >= g.chance) return;
      const d = g.d[0] + (g.d[1] - g.d[0]) * r(i, 725);
      // Im Dorf bleibt vorn nur Platz hinter den Häusern.
      group(g, from + SEG * (0.14 + 0.72 * r(i, 726)), dike && Math.abs(d - dike) < 24 ? dike + 30 : kind === 'village' ? d + 24 : d, 800 + i * 40);
    });
  }
  // Alleen säumen die Landstraße.
  if (road && hash(seed, Math.floor(index / 4), 727) < look.avenue) {
    for (let n = 0; n < 24; n++) for (const [side, d, size] of [[0, ROAD - 8, 0.5], [1, ROAD + 7, 0.44]] as const) {
      add(from + (n + 0.3 + side * 0.4 + 0.15 * r(n * 2 + side, 728)) * (SEG / 24), d, n % 5 ? 'oak1' : 'birch0', size * (0.85 + 0.3 * r(n * 2 + side, 729)));
    }
  }
  // Stege an den Seen und Schilf am Ufer
  if (lake && look.lakes > 0.6) {
    add(lake.x - lake.half * 0.45, lake.d + lake.deep * 0.9, 'jetty', 0.26);
    for (let n = 0; n < 14; n++) add(lake.x + Math.cos(n * 2.4) * lake.half * 1.02, lake.d + Math.sin(n * 2.4) * lake.deep * 1.1, 'reed', 0.15);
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
        const x = from + ((n - 0.2 + 1.4 * r(id, 550)) / count) * SEG;
        const t = r(id, 551);
        // Die Reihen verschwimmen, sonst stünde der Wald wie gepflanzt.
        const at = Math.max(1, d + 15 * (r(id, 554) - 0.4) * nearer(d));
        if (open(x, at) || onWay(x, at) || onStream(x, at)) continue;
        // Laub- und Nadelwald wechseln in großen Flecken.
        const leaves = noise2(seed, x / 260, d / 55, 552) * 0.75 + r(id, 553) * 0.25 > look.leafy - 0.08;
        const sprite: Sprite = leaves ? look.leaves[t < 0.4 ? 0 : t < 0.6 ? 1 : 2] : look.conifers[t < 0.4 ? 0 : t < 0.7 ? 1 : 2];
        // Dazu hohe und niedrige Bestände
        const stand = noise2(seed, x / 150, d / 30, 558);
        add(x, at, sprite, ((leaves ? 0.6 : 0.64) + 0.34 * r(id, 555)) * (0.78 + 0.52 * stand));
      }
    }
    // Am Waldrand wachsen Sträucher.
    for (const [edge, next] of [[0, index - 1], [CELLS, index + 1]] as const) {
      if (world.segmentSurface(next) === 'forest') continue;
      for (let d = 3, n = 0; d < 260; d += (5 + 5 * r(edge + n, 559)) * nearer(d), n++) add(from + edge * CELL + sway(first + edge, d) + (edge ? 1 : -1) * 10 * r(edge + n, 561), d, n % 3 ? 'bush0' : 'bush1', 0.22 + 0.18 * r(edge + n, 562));
    }
  }

  if (kind === 'water') {
    for (let n = 0; n < 3; n++) if (r(n, 630) < 0.6) add(from + (0.16 + 0.68 * r(n, 631)) * SEG, 26 + 80 * r(n, 632), r(n, 633) < 0.6 ? 'sail0' : 'sail1', 0.62);
    for (const [side, next] of [[0, index - 1], [1, index + 1]] as const) {
      if (world.segmentSurface(next) === 'water') continue;
      for (let n = 0; n < 40; n++) {
        const id = side * 64 + n;
        const d = 2 + r(id, 634) * 200;
        add(from + (side ? 1 - 0.05 * r(id, 635) : 0.05 * r(id, 635)) * SEG, d, n % 9 === 0 ? 'bush0' : 'reed', 0.24 + 0.12 * r(id, 636));
      }
    }
  }

  if (kind === 'heath') {
    const { heathland } = look;
    if (heathland.paths) {
      paths.push([46 + 20 * r(0, 620), 10 + 8 * r(1, 620), 2.6, r(2, 620) * 6]);
      paths.push([150 + 60 * r(3, 620), 26 + 14 * r(4, 620), 3.2, r(5, 620) * 6]);
    }
    for (let n = 0; n < 190; n++) {
      const x = from + r(n, 600) * SEG;
      const d = 3 + r(n, 601) ** 1.4 * 440;
      const t = r(n, 602);
      // Wacholder steht in Gruppen, dazwischen blüht die Heide.
      const group = noise2(seed, x / 210, d / 42, 603);
      if (group > 0.66 && t < 0.62) add(x, d, t < 0.22 ? 'juniper2' : t < 0.42 ? 'juniper0' : 'juniper1', (t < 0.22 ? 0.46 : 0.26) + 0.36 * r(n, 604));
      else if (group < 0.3 && t < 0.24) add(x, d, heathland.trees[Math.floor(r(n, 608) * heathland.trees.length)], 0.5 + 0.5 * r(n, 604));
      else if (t > 0.985) add(x, d, 'juniper1', 0.3 + 0.3 * r(n, 604));
      // Die Blüte selbst ist gemalt, einzelne Büschel braucht es nur wenige.
      else if (r(n, 609) < 0.45) add(x, d, look.heath === 'green' ? (t < 0.5 ? 'tuft0' : 'tuft1') : t < 0.34 ? 'heather0' : t < 0.68 ? 'heather1' : 'tuft1', 0.12 + 0.1 * r(n, 604));
    }
    // Findlinge liegen einzeln oder zu zweit.
    for (let n = 0; n < heathland.boulders; n++) {
      const x = from + r(n, 621) * SEG;
      const d = 10 + r(n, 622) ** 1.3 * 300;
      add(x, d, 'boulder', 0.16 + 0.22 * r(n, 623) ** 2);
      if (r(n, 624) < 0.4) add(x + 24, d + 2, 'rock2', 0.11);
    }
    // Herden von Heidschnucken, manche Tiere grasen
    for (let herd = 0; herd < 2; herd++) {
      if (r(herd, 625) > heathland.flocks) continue;
      const flock = from + SEG * (0.18 + 0.4 * herd + 0.24 * r(herd, 605));
      const deep = herd ? 70 + 80 * r(herd, 626) : 20 + 16 * r(herd, 626);
      for (let n = 0; n < (herd ? 11 : 18); n++) {
        const id = herd * 32 + n;
        add(flock + (r(id, 606) - 0.5) * 300 * (0.4 + r(id, 627)), deep + 24 * r(id, 607), r(id, 628) < 0.55 ? 'sheep' : 'sheep2', 0.17 + 0.05 * r(id, 629));
      }
    }
    for (let n = 0; n < 2; n++) if (r(n, 640) < heathland.hives) add(from + SEG * (0.14 + 0.6 * r(n, 641) + 0.1 * n), (n ? 105 : 30) + 26 * r(n, 642), 'hives', 0.34);
  }

  if (kind === 'ridge' && look.alpine) {
    const heightAt = (x: number) => heights[Math.min(CELLS, Math.max(0, Math.round((x - from) / CELL)))];
    for (let n = 0; n < 230; n++) {
      const x = from + r(n, 610) * SEG;
      const d = 1 + r(n, 611) ** 1.6 * 450;
      const t = r(n, 612);
      // Je weiter vorn, desto tiefer im Tal: Wald unten, Almwiese, dann Geröll.
      const level = levelAt(heightAt(x), d) + (noise(seed, x / 260 + d / 60, 613) - 0.5) * 170;
      if (onWay(x, d) || (level < 380 && (open(x, d) || onStream(x, d)))) continue;
      if (level < 230) add(x, d, t < 0.4 ? 'fir0' : t < 0.75 ? 'fir1' : 'fir2', 0.46 + 0.3 * r(n, 614));
      else if (level < 370) {
        if (t < 0.18) add(x, d, 'fir2', 0.3 + 0.16 * r(n, 614));
        else if (t < 0.22) add(x, d, t < 0.2 ? 'cow0' : 'cow1', 0.2);
        else add(x, d, t < 0.6 ? 'tuft0' : 'tuft1', 0.15);
      } else if (t < 0.34) add(x, d, t < 0.12 ? 'rock0' : t < 0.24 ? 'rock1' : 'rock2', 0.1 + 0.2 * r(n, 614) ** 2);
    }
  } else if (kind === 'ridge' && look.wooded) {
    const slopeAt = (x: number) => slopes[Math.min(CELLS, Math.max(0, Math.round((x - from) / CELL)))];
    for (let d = 1, row = 0; d < DEEPEST; d += 12 * nearer(d), row++) {
      const count = Math.round(28 / (1 + d / 220));
      for (let n = 0; n < count; n++) {
        const id = row * 40 + n;
        const x = from + ((n - 0.2 + 1.4 * r(id, 550)) / count) * SEG;
        const at = Math.max(1, d + 16 * (r(id, 554) - 0.4) * nearer(d));
        // An der Felskante hält sich kein Baum, und ein paar Lichtungen lockern den Wald auf.
        if (look.cliffs && d < 42 && Math.abs(slopeAt(x)) > 0.16) continue;
        if (open(x, at) || onWay(x, at) || onStream(x, at)) continue;
        if (noise(seed, x / 300 + d / 70, 556) > look.wooded * 0.8 + 0.12) {
          if (r(id, 557) < 0.5) add(x, d, r(id, 557) < 0.1 ? 'rock1' : r(id, 557) < 0.3 ? 'tuft0' : 'bush1', 0.18);
          continue;
        }
        const t = r(id, 551);
        const leaves = noise2(seed, x / 260, d / 55, 552) * 0.75 + r(id, 553) * 0.25 > look.leafy - 0.08;
        const stand = noise2(seed, x / 150, d / 30, 558);
        add(x, at, leaves ? look.leaves[t < 0.4 ? 0 : t < 0.6 ? 1 : 2] : look.conifers[t < 0.4 ? 0 : t < 0.7 ? 1 : 2], ((leaves ? 0.54 : 0.58) + 0.28 * r(id, 555)) * (0.8 + 0.48 * stand));
      }
    }
  } else if (kind === 'ridge') {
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
      if (onWay(x, d) || onStream(x, d) || (open(x, d) && t < 0.8)) continue;
      if (stony > 0.6 && t < 0.6) add(x, d, t < 0.2 ? 'rock0' : t < 0.4 ? 'rock1' : 'rock2', 0.13 + 0.3 * r(n, 567) ** 2);
      else if (stony < 0.36 && t < 0.6) add(x, d, t < 0.22 ? 'fir1' : t < 0.32 ? 'fir0' : t < 0.45 ? 'bush0' : 'bush1', t < 0.32 ? 0.7 : 0.3);
      else add(x, d, t < 0.5 ? 'tuft0' : 'tuft1', 0.15);
    }
  }

  if (wild && look.hill) {
    const { hill } = look;
    hill.open.forEach((g, i) => {
      clearings.forEach((c, n) => {
        // Jede Gruppe sucht sich ihre Lichtung.
        if ((n + i) % hill.open.length || r(i * 8 + n, 730) >= g.chance) return;
        // Im Hochgebirge nur unterhalb der Felsen
        if (look.alpine && levelAt(heights[Math.min(CELLS, Math.max(0, Math.round((c.x - from) / CELL)))], c.d) > 420) return;
        const salt = 1200 + i * 200 + n * 24;
        group({ ...g, spread: Math.min(g.spread, c.wide * 1.4) }, c.x + (r(salt, 731) - 0.5) * c.wide * 0.5, c.d + (r(salt, 732) - 0.5) * c.deep * 0.6, salt);
      });
    });
    hill.loose.forEach((g, i) => {
      if (r(i, 733) >= g.chance) return;
      group(g, from + SEG * (0.1 + 0.8 * r(i, 734)), g.d[0] + (g.d[1] - g.d[0]) * r(i, 735) ** 1.3, 2200 + i * 40);
    });
  }

  if (kind === 'village') {
    for (let row = 0; row < 2; row++) {
      for (let n = 0; n < 11; n++) {
        const id = row * 16 + n;
        const t = r(id, 510);
        const church = !row && n === 5;
        if (!church && r(id, 517) < (row ? 0.3 : 0.12)) continue;
        const u = r(id, 518);
        const form: House['form'] = church || look.houses === 'chalet' ? undefined
          : look.houses === 'reet' ? (u < 0.55 ? 'hall' : u < 0.65 ? 'barn' : undefined)
          : look.houses === 'forest' ? (u < 0.45 ? 'forest' : u < 0.55 ? 'barn' : undefined)
          : u < 0.3 ? 'gable' : u < 0.42 ? 'barn' : u < 0.56 && look.houses === 'brick' ? 'hall' : undefined;
        const wide = church ? 0.8 : form === 'gable' ? 0.9 + 0.35 * t : form ? 1.25 + 0.45 * t : 0.9 + 0.75 * t;
        const house: House = {
          form, tone: Math.floor(3 * r(id, 519)), roof: r(id, 511) < (look.houses === 'reet' && form === 'hall' ? 0.15 : 0.5) ? 0 : 1, wide, tall: church ? 2 : form === 'gable' ? 0.62 + 0.24 * t : 0.6 + 0.35 * t, church, style: look.houses,
          lamps: [0.37 + 0.24 * r(id, 512), 0.37 + 0.24 * r(id, 513)],
        };
        // Die Häuser stehen nicht in Reih und Glied.
        const d = church ? 3 : row ? 17 + 9 * r(id, 514) : 1.5 + 8 * r(id, 514);
        items.push({ x: from + (0.06 + ((n + (r(id, 520) - 0.5) * 0.7 + row * 0.4) / 11) * 0.88) * SEG, d, size: (row ? 1.08 : 0.96) * (0.9 + 0.2 * r(id, 521)), house });
      }
    }
    for (let n = 0; n < 40; n++) {
      const t = r(n, 515);
      const d = n < 16 ? 0.5 + 12 * t : 27 + 170 * t * t * (n % 3 ? 0.35 : 1) + (t > 0.05 ? 12 : 0);
      add(from + r(n, 516) * SEG, d, n % 4 ? (n % 2 ? tree(n) : 'leaf0') : 'bush1', n % 4 ? 0.36 + 0.34 * r(n, 522) : 0.26);
    }
  }
  // Wo zwei Arten von Land aneinanderstoßen, wachsen Büsche und Bäume in lockerer Reihe.
  const before = world.segmentSurface(index - 1);
  if (before !== kind && kind !== 'water' && kind !== 'forest' && !(kind === 'ridge' && (look.alpine || look.wooded)) && before !== 'water' && before !== 'forest') {
    for (let d = 8, n = 0; d < 320; d += (7 + 9 * r(n, 563)) * nearer(d), n++) {
      if (noise(seed, d / 37 + index * 11, 564) < 0.45) continue;
      const big = r(n, 565) < 0.28;
      add(from + sway(first, d) + (r(n, 566) - 0.5) * 16, d, big ? tree(n) : n % 2 ? 'bush0' : 'bush1', big ? 0.42 + 0.3 * r(n, 567) : 0.2 + 0.16 * r(n, 567));
    }
  }
  if (kind === 'village' && look.landmark) add(from + SEG * 0.965, 1.5, look.landmark.sprite, look.landmark.size);
  const { summit } = legScenery(world, from + SEG / 2);
  if (summit && (kind === 'ridge' || region.ridge.peaks)) {
    const leg = Math.floor((from + SEG / 2) / TUNING.world.airfieldSpacing);
    // Auf dem ersten Rücken steht es immer.
    const top = leg < 2 || hash(seed, leg, 615) < summit.chance ? summitOn(world, leg) : null;
    if (top !== null && top >= from && top < from + SEG) {
      for (let n = items.length - 1; n >= 0; n--) if (items[n].d < 6 && Math.abs(items[n].x - top) < 90) items.splice(n, 1);
      add(top, 1, summit.sprite, summit.size);
    }
  }
  // Vor und neben einem Wahrzeichen wächst nichts, was es verdeckt.
  for (const { sight, x } of sightsBetween(world, from - 400, from + SEG + 400)) {
    const clear = 60 * sight.size;
    for (let n = items.length - 1; n >= 0; n--) if (items[n].d < 26 && Math.abs(items[n].x - x) < clear) items.splice(n, 1);
  }
  // Die Landebahn bleibt frei.
  const strip = world.nearestAirfield(from + SEG / 2);
  const kept = items.filter((it) => it.d > 24 || Math.abs(it.x - strip.x) > strip.halfLength + 60).sort((a, b) => a.d - b.d);
  return { index, look, kind, heights, slopes, highest: Math.max(...heights), lowest: Math.min(...heights), fields, tracks, paths, road, lake, clearings, fences, dike, stream, items: kept };
}

let owner: World | null = null;
let painted = season();
const segments = new Map<number, Segment>();

/** Das Aussehen eines Abschnitts ist fest und wird nur einmal ausgewürfelt. */
export function segmentOf(world: World, seed: number, index: number): Segment {
  if (owner !== world || painted !== season()) {
    owner = world;
    painted = season();
    segments.clear();
  }
  let segment = segments.get(index);
  if (!segment) {
    if (segments.size > 40) segments.clear();
    segments.set(index, (segment = build(world, seed, index)));
  }
  return segment;
}
