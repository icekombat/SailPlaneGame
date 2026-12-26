import { hash } from '../core/random';
import { css, mix, type Palette } from './palette';

type Ctx = CanvasRenderingContext2D;
/** x von -1 bis 1 über die Breite des Bergs, y von 0 (Fuß) bis 1 (Hochfläche) */
type Point = readonly [x: number, y: number];
type Polygon = readonly Point[];

/** Ein Tafelberg, auf Breite und Höhe eins gebracht. Gleiche Farben liegen beieinander. */
interface Table {
  talus: Polygon;
  wall: Polygon;
  shade: Polygon[];
  pale: Polygon[];
  /** Dunkle, zurückgewitterte Schichten und Schichtfugen */
  beds: Polygon[];
  joints: Polygon[];
  cap: Polygon;
}

const known = new Map<string, Table>();

function build(seed: number, n: number, layer: number): Table {
  const r = (i: number, c: number) => hash(seed, n * 64 + i, 500 + layer * 20 + c);
  // Mal eine geschlossene Tafel, mal eine zerklüftete Kette aus Türmen
  const broken = r(0, 0) < 0.35;
  const weights: number[] = [];
  for (let i = 0; i < (broken ? 8 : 6); i++) weights.push(0.35 + 1.7 * r(i, 1) ** 1.6);
  const sum = weights.reduce((a, b) => a + b, 0);
  const cuts = [-1];
  for (const w of weights) cuts.push(cuts[cuts.length - 1] + (2 * w) / sum);
  const last = weights.length - 1;
  // Zu den Rändern hin fällt der Berg in Absätzen ab.
  const tops = weights.map((_, i) => {
    const edge = i === 0 || i === last ? 0.12 + 0.2 * r(i, 2) : 0;
    return 1 - edge - (broken ? 0.24 * r(i, 3) ** 1.5 : 0.045 * r(i, 3));
  });
  /** So weit steckt die Wand hinter der Schutthalde. */
  const foot = 0.38;
  /** Schichtfugen liegen im ganzen Berg gleich hoch. */
  const layers = [0.92 - 0.04 * r(0, 5), 0.8 - 0.05 * r(1, 5), 0.69 - 0.04 * r(2, 5), 0.6 - 0.04 * r(3, 5)];

  const wall: Point[] = [];
  const shade: Polygon[] = [];
  const pale: Polygon[] = [];
  const beds: Polygon[] = [];
  const joints: Polygon[] = [];
  weights.forEach((_, i) => {
    const a = cuts[i];
    const b = cuts[i + 1];
    const w = b - a;
    const top = tops[i];
    const step = Math.min(top - 0.05, layers[1 + Math.floor(2 * r(i, 6))]);
    wall.push([a + 0.012, top], [b - 0.012, top - 0.015 * r(i, 7)]);
    // Links Schatten, der auf halber Höhe an einem Absatz springt
    const s = w * (0.22 + 0.24 * r(i, 8));
    shade.push([[a, top], [a + s, top], [a + s * 0.8, step], [a + s * 1.25, step], [a + s * 0.9, foot], [a, foot]]);
    if (r(i, 9) < 0.6 && w > 0.2) pale.push([[a + w * 0.55, top - 0.01], [a + w * 0.92, top - 0.01], [a + w * 0.92, step], [a + w * 0.62, step]]);
    if (w > 0.34) {
      const x = a + w * (0.5 + 0.25 * r(i, 10));
      shade.push([[x, step], [x + 0.022, step], [x + 0.008, 0.5 + 0.06 * r(i, 11)]]);
    }
    for (const y of layers) {
      if (y > top - 0.03 || y < foot + 0.03) continue;
      joints.push([[a + 0.01, y], [b - 0.01, y + 0.008 * (r(i, 12) - 0.5)]]);
    }
  });
  beds.push(...[1, 2].map((k): Polygon => {
    const y = layers[k];
    const reach = tops.map((t, i) => (t > y + 0.02 ? i : -1)).filter((i) => i >= 0);
    const a = cuts[reach[0]] + 0.01;
    const b = cuts[reach[reach.length - 1] + 1] - 0.01;
    return [[a, y], [b, y], [b, y - 0.022], [a, y - 0.028]];
  }));
  wall.push([1.01, foot], [-1.01, foot]);

  // Wald steht nur oben und ist in der Mitte am höchsten.
  const cap: Point[] = [];
  weights.forEach((_, i) => {
    const a = cuts[i] + 0.012;
    const b = cuts[i + 1] - 0.012;
    cap.push([a, tops[i] - 0.004]);
    const bumps = Math.max(2, Math.round((b - a) * 11));
    for (let k = 0; k <= bumps; k++) {
      const x = a + ((b - a) * k) / bumps;
      cap.push([x, tops[i] + (0.012 + 0.05 * r(i * 8 + k, 13)) * (k === 0 || k === bumps ? 0.5 : 1)]);
    }
    cap.push([b, tops[i] - 0.02]);
  });
  for (let i = last; i >= 0; i--) cap.push([cuts[i + 1] - 0.012, tops[i] - 0.012 - 0.03 * r(i, 14)], [(cuts[i] + cuts[i + 1]) / 2, tops[i] - 0.008], [cuts[i] + 0.012, tops[i] - 0.03 * r(i, 15)]);

  // Schutthalde mit Wald, oben mit unruhigem Rand an die Wand gelehnt
  const talus: Point[] = [[-3, -0.03], [-2.3, 0.09], [-1.7, 0.24], [-1.25, 0.4], [-1.04, 0.49]];
  for (let k = 0; k <= 10; k++) talus.push([-0.95 + k * 0.19, 0.44 + 0.1 * r(k, 16)]);
  talus.push([1.04, 0.5], [1.3, 0.39], [1.75, 0.23], [2.4, 0.08], [3, -0.03]);
  return { talus, wall, shade, pale, beds, joints, cap };
}

function tableOf(seed: number, n: number, layer: number): Table {
  const key = `${seed}:${layer}:${n}`;
  let table = known.get(key);
  if (!table) {
    if (known.size > 80) known.clear();
    known.set(key, (table = build(seed, n, layer)));
  }
  return table;
}

export interface TableRange {
  layer: number;
  /** Abstand und Höhe der Berge */
  gap: number;
  tall: number;
  haze: number;
}

/** Tafelberge der Sächsischen Schweiz: geschichtete Sandsteinwände über bewaldetem Fuß */
export function drawTables(ctx: Ctx, seed: number, p: Palette, range: TableRange, offset: number, zoom: number, width: number, bottom: number, line: number): void {
  const { layer, gap, tall, haze } = range;
  const seen: Array<{ table: Table; x: number; h: number; half: number }> = [];
  for (let n = Math.floor(offset / gap) - 1; n <= Math.floor((offset + width / zoom) / gap) + 1; n++) {
    const r = (c: number) => hash(seed, n, 480 + layer * 10 + c);
    if (r(0) < 0.18) continue;
    const x = ((n + 0.5 + 0.4 * (r(1) - 0.5)) * gap - offset) * zoom;
    const half = gap * (0.13 + 0.13 * r(3)) * zoom;
    if (x + half * 3 < 0 || x - half * 3 > width) continue;
    seen.push({ table: tableOf(seed, n, layer), x, h: tall * (0.55 + 0.45 * r(2)) * zoom, half });
  }
  const trace = (parts: (t: Table) => readonly Polygon[]) => {
    ctx.beginPath();
    for (const { table, x, h, half } of seen) for (const points of parts(table)) for (let i = 0; i < points.length; i++) {
      const px = x + points[i][0] * half;
      const py = bottom - points[i][1] * h;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
  };
  const tone = (color: readonly [number, number, number], alpha = 1) => css(mix(mix(color, p.tint, p.tintAmount), p.skyLow, haze), alpha);
  const fill = (parts: (t: Table) => readonly Polygon[], color: string) => {
    ctx.fillStyle = color;
    trace(parts);
    ctx.fill();
  };
  const wood = tone([62, 98, 72]);
  fill((t) => [t.wall], tone([208, 176, 126]));
  fill((t) => t.pale, tone([232, 206, 158], 0.8));
  fill((t) => t.beds, tone([120, 98, 84], 0.5));
  fill((t) => t.shade, tone([112, 98, 96], 0.55));
  ctx.strokeStyle = tone([104, 84, 74], 0.6);
  ctx.lineWidth = line;
  trace((t) => t.joints);
  ctx.stroke();
  fill((t) => [t.talus], wood);
  fill((t) => [t.cap], wood);
}
