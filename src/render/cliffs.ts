import { clamp } from '../core/math';
import { hash } from '../core/random';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { drawDecor, type Sprite } from './decor';
import { CELL, CELLS } from './landscape';
import { lit, type Palette } from './palette';

type Ctx = CanvasRenderingContext2D;
/** Elbsandstein oder der weiße Kalk der Alb */
export type Rock = 'sandstone' | 'limestone';

/** Punkt am Fels: Ort in Stützstellen und Höhe in Metern */
type Point = readonly [g: number, alt: number];
type Polygon = readonly Point[];

/** Fläche oder Linie mit fester Farbe. Gleiche Farben stecken in einem Pfad. */
interface Paint {
  color: string;
  alpha: number;
  shapes: Polygon[];
  /** Strichstärke, sonst wird gefüllt */
  line?: number;
}

/** Eine Felswand an einem steilen Hang, einmal ausgewürfelt und dann nur noch gezeichnet */
interface Wall {
  from: number;
  to: number;
  paints: Paint[];
  /** Bewuchs auf Absätzen und am Fuß */
  plants: ReadonlyArray<{ sprite: Sprite; g: number; alt: number; size: number }>;
}

/** Ab dieser Steigung tritt Fels zutage */
const STEEP = 0.15;
const LONGEST = 90;

/** Steiler Hang von der Oberkante `top` zum Tal, von oben nach unten gelesen */
interface Slope {
  seed: number;
  id: number;
  top: number;
  length: number;
  /** 1: fällt nach rechts in die Sonne, -1: fällt nach links in den Schatten */
  dir: 1 | -1;
  /** Höhe n Stützstellen hangabwärts der Oberkante, nie wieder ansteigend */
  fall: Float32Array;
}

/** Wie weit hangabwärts das Gelände auf diese Höhe gefallen ist */
function crossing(s: Slope, alt: number): number {
  let n = 0;
  while (n < s.length && s.fall[n + 1] > alt) n++;
  const step = s.fall[n] - s.fall[Math.min(s.length, n + 1)];
  return n + (step > 0 ? clamp((s.fall[n] - alt) / step, 0, 1) : 0);
}

/** Helle und dunkle Pflanzen auf einem Absatz. Sie brechen die Kanten. */
const TREAD: readonly Sprite[] = ['bush0', 'bush1', 'tuft0', 'bush1'];

/**
 * Elbsandstein: waagerechte Bänke, die am Hang als Treppe heraustreten, dazwischen versetzte
 * senkrechte Klüfte. So entstehen Quader statt Pfeiler.
 */
function sandstone(s: Slope, high: number, low: number, reach: number, salt: number): Pick<Wall, 'paints' | 'plants'> {
  const r = (n: number, channel: number) => hash(s.seed, s.id * 97 + salt * 512 + n, channel);
  const at = (n: number, alt: number): Point => [s.top + s.dir * n, alt];
  // Bänke von oben nach unten, mal dick, mal dünn
  const beds: number[] = [high];
  for (let n = 0; beds[beds.length - 1] > low + 6; n++) beds.push(Math.max(low, beds[beds.length - 1] - (r(n, 640) < 0.24 ? 6 + 4 * r(n, 641) : 17 + 21 * r(n, 641))));
  const start = crossing(s, high) - reach;
  /** Wo jede Bank vorn endet: immer etwas hinter der Geländelinie */
  const ends: number[] = [];
  beds.forEach((alt, n) => {
    const free = Math.max(start + 0.5, crossing(s, alt) - 0.1 - 0.7 * r(n, 642));
    // Oft stehen mehrere Bänke bündig übereinander, das gibt hohe Wände statt einer Treppe.
    ends.push(n && r(n, 644) < 0.38 ? Math.min(free, ends[n - 1] + 0.5 * r(n, 642)) : free);
  });
  /** Zur Hochfläche hin läuft die Wand in Stufen aus. */
  const back = beds.map((_, n) => start + (n === 0 ? 0 : (reach * 0.8 * n) / beds.length) * (0.5 + 0.9 * r(n, 643)));
  const face: Point[] = [];
  for (let n = 0; n < beds.length; n++) {
    if (n) face.push(at(ends[n - 1], beds[n]));
    face.push(at(ends[n], beds[n]));
  }
  for (let n = beds.length - 1; n >= 0; n--) {
    // Der Fuß ist ausgefranst, Schutt und Wald reichen verschieden hoch.
    if (n === beds.length - 1) for (let g = ends[n], k = 0; g > back[n]; g -= 0.8 + 2.4 * r(k, 645), k++) {
      const foot = low - 3 - 13 * r(k, 646);
      face.push(at(g, foot), at(Math.max(back[n], g - 0.5), foot + 3));
    }
    face.push(at(back[n], beds[n]));
    if (n) face.push(at(back[n], beds[n - 1]));
  }

  const pale: Polygon[] = [];
  const dark: Polygon[] = [];
  const patina: Polygon[] = [];
  const shade: Polygon[] = [];
  const lightEdge: Polygon[] = [];
  const joints: Polygon[] = [];
  const cracks: Polygon[] = [];
  const box = (a: number, b: number, up: number, down: number): Polygon => [at(a, up), at(b, up), at(b, down), at(a, down)];
  for (let n = 0; n + 1 < beds.length; n++) {
    const up = beds[n];
    const down = beds[n + 1];
    const thick = up - down;
    const a = back[n + 1];
    const b = ends[n];
    if (b - a < 0.4) continue;
    // Dünne Schichten wittern zurück und liegen im Schatten der Bank darüber.
    if (thick < 10) dark.push(box(a, b, up, down));
    joints.push([at(a, down), at(ends[n], down)]);
    if (thick < 10) continue;
    lightEdge.push([at(a, up - 1.5), at(b, up - 1.5)]);
    for (let g = a + 2.6 * r(n * 16, 647), k = 1; g < b && k < 16; k++) {
      const wide = 0.9 + 4.4 * r(n * 16 + k, 647) ** 1.5;
      const end = Math.min(b, g + wide);
      const tone = r(n * 16 + k, 648);
      if (tone < 0.24) pale.push(box(g, end, up - 1, down + 1));
      else if (tone < 0.4) patina.push(box(g, end, up, down + thick * 0.5 * r(n * 16 + k, 649)));
      // Kluft mit schmalem Schatten auf der sonnenabgewandten Seite
      const left = s.dir > 0 ? g : end;
      const width = Math.min(0.5, wide * 0.3) * s.dir;
      if (tone > 0.3) shade.push([at(left, up), at(left + width, up), at(left + width * 0.7, down), at(left, down)]);
      cracks.push([at(g, up), at(g + 0.12 * (r(n * 16 + k, 650) - 0.5), down + (tone > 0.75 ? thick * 0.4 : 0))]);
      g = end;
    }
  }
  // Einige Risse laufen durch mehrere Bänke.
  for (let n = 0; n < 5; n++) {
    const g = start + (ends[ends.length - 1] - start) * (n + 0.2 + 0.6 * r(n, 651)) / 5;
    const line = crossingAlt(s, g, beds, ends);
    const down = low + (line - low) * 0.45 * r(n, 652);
    if (line - down > 14) shade.push([at(g, line), at(g + 0.28, line), at(g + 0.1, down)]);
  }

  // Vorspringende Türme fassen mehrere Bänke zusammen.
  const towers: Polygon[] = [];
  const towerShade: Polygon[] = [];
  const count = 1 + Math.floor((ends[ends.length - 1] - start) / 6);
  for (let n = 0; n < count; n++) {
    const g = start + reach * 0.4 + ((ends[ends.length - 1] - start) * (n + 0.15 + 0.5 * r(n, 653))) / count;
    const wide = 1.3 + 2.4 * r(n, 654);
    const top = Math.min(crossingAlt(s, g, beds, ends), crossingAlt(s, g + wide, beds, ends)) - 1 - 12 * r(n, 655) ** 2;
    const foot = low - 8 - 12 * r(n, 656);
    if (top - foot < 26) continue;
    const mid = foot + (top - foot) * (0.35 + 0.35 * r(n, 657));
    towers.push([at(g + 0.15, top), at(g + wide - 0.1, top), at(g + wide - 0.1, mid), at(g + wide + 0.25, mid - 2), at(g + wide + 0.2, foot), at(g - 0.1, foot), at(g, mid)]);
    const l = s.dir > 0 ? g : g + wide;
    const w = wide * 0.3 * s.dir;
    towerShade.push([at(l, top), at(l + w, top), at(l + w * 0.7, mid), at(l + w * 1.1, foot), at(l, foot)]);
    for (let k = 1; k < beds.length; k++) if (beds[k] < top - 5 && beds[k] > foot + 4) joints.push([at(g, beds[k]), at(g + wide, beds[k])]);
  }

  const scree: Point[] = [];
  const s0 = back[beds.length - 1];
  const s1 = ends[beds.length - 1] + 1.5;
  scree.push(at(s0 - 1, low - 14));
  for (let k = 0; k <= 9; k++) scree.push(at(s0 + ((s1 - s0) * k) / 9, low - 9 + 13 * (r(k, 658) - 0.35)));
  scree.push(at(s1 + 1.5, low - 20));
  for (let k = 5; k >= 0; k--) scree.push(at(s0 + ((s1 - s0) * k) / 5, low - 20 - 12 * r(k, 659)));

  const plants: Array<Wall['plants'][number]> = [];
  const plant = (sprite: Sprite, n: number, alt: number, size: number) => plants.push({ sprite, g: s.top + s.dir * n, alt, size });
  for (let n = 1; n < beds.length; n++) {
    const tread = ends[n] - ends[n - 1];
    if (tread < 0.5) continue;
    const t = r(n, 660);
    const g = ends[n - 1] + tread * (0.3 + 0.5 * r(n, 661));
    // Auf den Absätzen krallen sich Kiefern fest.
    if (t < 0.42 && tread > 0.9) plant(t < 0.2 ? 'pine0' : 'pine2', g, beds[n] - 1, 0.42 + 0.3 * r(n, 662));
    else plant(TREAD[Math.floor(t * 4)], g, beds[n] - 1, 0.18 + 0.1 * r(n, 662));
  }
  for (let k = 0, g = s0; g < s1 + 1; g += 0.9 + 2 * r(k, 663), k++) {
    const t = r(k, 664);
    plant(t < 0.3 ? 'rock1' : t < 0.55 ? 'bush0' : t < 0.8 ? 'bush1' : 'fir1', g, low - 15 - 10 * r(k, 665), t < 0.3 ? 0.16 + 0.12 * t : t < 0.8 ? 0.26 : 0.55);
  }
  return {
    paints: [
      { color: '#8f8a5f', alpha: 0.85, shapes: [scree] },
      { color: '#cda874', alpha: 1, shapes: [face] },
      { color: '#e6c891', alpha: 0.75, shapes: pale },
      { color: '#6b5646', alpha: 0.42, shapes: dark },
      { color: '#5d544c', alpha: 0.38, shapes: patina },
      { color: '#4d4038', alpha: 0.42, shapes: shade },
      { color: '#5b4a3c', alpha: 0.62, shapes: cracks, line: 0.7 },
      { color: '#d9b680', alpha: 1, shapes: towers },
      { color: '#53453c', alpha: 0.42, shapes: towerShade },
      { color: '#5b4a3c', alpha: 0.6, shapes: joints, line: 0.9 },
      { color: '#f6e0b0', alpha: 0.6, shapes: lightEdge, line: 0.9 },
      // Nach links gewandte Wände liegen im Schatten.
      ...(s.dir < 0 ? [{ color: '#3f4650', alpha: 0.2, shapes: [face] }] : []),
    ],
    plants,
  };
}

/** Oberkante der Treppe über einem Ort */
function crossingAlt(s: Slope, n: number, beds: readonly number[], ends: readonly number[]): number {
  for (let i = 0; i < beds.length; i++) if (n <= ends[i]) return beds[i];
  return Math.min(beds[beds.length - 1], s.fall[clamp(Math.floor(n), 0, s.length)]);
}

/** Weißjura: einzelne helle, rundliche Felsköpfe mit bewachsenen Lücken, kaum geschichtet */
function limestone(s: Slope, high: number, low: number, reach: number, salt: number): Pick<Wall, 'paints' | 'plants'> {
  const r = (n: number, channel: number) => hash(s.seed, s.id * 97 + salt * 512 + n, channel);
  const at = (n: number, alt: number): Point => [s.top + s.dir * n, alt];
  const start = crossing(s, high) - reach;
  const end = crossing(s, low);
  const line = (n: number) => (n <= 0 ? Math.min(high, s.fall[0]) : Math.min(high, s.fall[Math.min(s.length, Math.ceil(n))]));
  const backs: Polygon[] = [];
  const faces: Polygon[] = [];
  const shade: Polygon[] = [];
  const pale: Polygon[] = [];
  const cracks: Polygon[] = [];
  const ledges: Polygon[] = [];
  const plants: Array<Wall['plants'][number]> = [];
  const plant = (sprite: Sprite, n: number, alt: number, size: number) => plants.push({ sprite, g: s.top + s.dir * n, alt, size });
  const scree: Polygon[] = [];
  let g = start;
  for (let n = 0; g < end && n < 24; n++) {
    // Vorn am Hang sind die Köpfe kleiner, aber immer eher hoch als breit.
    const room = line(g + 1.5) - low;
    const wide = Math.min(1.5 + 4 * r(n, 671) ** 1.3, 1.6 + room / 26);
    const top = Math.min(line(g), line(g + wide)) - 3 - 9 * r(n, 672);
    const tall = Math.max(22 + 16 * r(n, 673), (top - low) * (0.6 + 0.6 * r(n, 673)));
    const foot = top - tall;
    // Umriss mit bauchigen Seiten und unebenem Kopf
    const j = (k: number) => r(n * 16 + k, 674) - 0.5;
    const outline: Polygon = [
      at(g + wide * (0.06 + 0.1 * j(0)), foot), at(g + wide * 0.02 * (1 + j(1)), foot + tall * 0.45), at(g + wide * (0.1 + 0.08 * j(2)), foot + tall * 0.8),
      at(g + wide * 0.24, top - 4 * (j(3) + 0.5)), at(g + wide * (0.45 + 0.1 * j(4)), top), at(g + wide * 0.62, top - 7 * (j(5) + 0.5)), at(g + wide * 0.82, top - 3 - 6 * (j(6) + 0.5)),
      at(g + wide * (0.95 + 0.05 * j(7)), foot + tall * 0.7), at(g + wide * (1.02 + 0.06 * j(8)), foot + tall * 0.3), at(g + wide * 0.97, foot),
    ];
    (r(n, 675) < 0.35 ? backs : faces).push(outline);
    // Schattenseite mit gezackter Grenze
    const lit = s.dir > 0 ? (t: number) => t : (t: number) => 1 - t;
    shade.push([at(g + wide * lit(0.04), foot), at(g + wide * lit(0.02), foot + tall * 0.45), at(g + wide * lit(0.12), foot + tall * 0.8), at(g + wide * lit(0.24), top - 2),
      at(g + wide * lit(0.3 + 0.1 * j(9)), foot + tall * 0.66), at(g + wide * lit(0.24), foot + tall * 0.5), at(g + wide * lit(0.38 + 0.1 * j(10)), foot + tall * 0.26), at(g + wide * lit(0.3), foot)]);
    if (wide > 2.2) {
      const c = 0.5 + 0.16 * j(11);
      shade.push([at(g + wide * lit(c), top - tall * 0.12), at(g + wide * lit(c + 0.07), top - tall * 0.4), at(g + wide * lit(c + 0.03), foot + tall * 0.2), at(g + wide * lit(c - 0.03), foot + tall * 0.44)]);
      pale.push([at(g + wide * lit(c + 0.12), top - tall * 0.12), at(g + wide * lit(0.84), top - tall * 0.2), at(g + wide * lit(0.88), top - tall * 0.55), at(g + wide * lit(c + 0.2), top - tall * 0.5)]);
      ledges.push([at(g + wide * 0.12, foot + tall * (0.52 + 0.1 * j(12))), at(g + wide * 0.42, foot + tall * 0.5), at(g + wide * 0.62, foot + tall * (0.54 + 0.1 * j(13)))]);
    }
    cracks.push([at(g + wide * (0.66 + 0.2 * j(14)), top - 6), at(g + wide * (0.7 + 0.16 * j(14)), foot + tall * 0.5), at(g + wide * (0.64 + 0.2 * j(15)), foot + tall * 0.24)]);
    scree.push([at(g - wide * 0.12, foot - 7 - 5 * r(n, 676)), at(g + wide * 0.25, foot + 7), at(g + wide * 0.7, foot + 3 + 6 * r(n, 677)), at(g + wide * 1.15, foot - 9)]);
    if (r(n, 678) < 0.6) plant(r(n, 678) < 0.3 ? 'bush0' : 'bush1', g + wide * (0.2 + 0.5 * r(n, 679)), top - 3, 0.2);
    plant(r(n, 680) < 0.5 ? 'bush0' : 'leaf2', g + wide * r(n, 681), foot - 5, r(n, 680) < 0.5 ? 0.3 : 0.5);
    // Zwischen den Köpfen wächst Wald.
    const gap = r(n, 682) < 0.4 ? 1 + 2.6 * r(n, 683) : -0.25;
    if (gap > 0) for (let k = 0; k < 2; k++) plant(k ? 'leaf0' : 'leaf1', g + wide + gap * (0.25 + 0.5 * k), line(g + wide + gap) - 14 - 12 * r(n * 2 + k, 684), 0.5 + 0.2 * r(n * 2 + k, 685));
    g += wide + gap;
  }
  return {
    paints: [
      { color: '#b9b79c', alpha: 0.7, shapes: scree },
      { color: '#cfcdc2', alpha: 1, shapes: backs },
      { color: '#e8e3d6', alpha: 1, shapes: faces },
      { color: '#fbf8ef', alpha: 0.8, shapes: pale },
      { color: '#6f7a88', alpha: 0.45, shapes: shade },
      { color: '#6a6a66', alpha: 0.5, shapes: cracks, line: 0.8 },
      { color: '#8b8a80', alpha: 0.4, shapes: ledges, line: 0.8 },
      ...(s.dir < 0 ? [{ color: '#3f4650', alpha: 0.16, shapes: [...backs, ...faces] }] : []),
    ],
    plants,
  };
}

function build(world: World, seed: number, from: number, to: number, dir: 1 | -1, kind: Rock): Wall[] {
  const top = dir > 0 ? from : to;
  const length = to - from;
  const fall = new Float32Array(length + 2);
  for (let n = 0; n <= length + 1; n++) {
    const h = world.heightAt((top + dir * Math.min(n, length)) * CELL);
    fall[n] = n ? Math.min(fall[n - 1], h) : h;
  }
  const s: Slope = { seed, id: top, top, length, dir, fall };
  const drop = fall[0] - fall[length];
  // Flache Stufen bleiben Wiese.
  if (drop < 45) return [];
  const r = (n: number) => hash(seed, top, 690 + n);
  const high = fall[0] - 2;
  const make = kind === 'sandstone' ? sandstone : limestone;
  const wall = (up: number, down: number, reach: number, salt: number): Wall => {
    const a = top - dir * (reach + 2);
    const b = top + dir * (crossing(s, down) + 4);
    return { from: Math.min(a, b), to: Math.max(a, b), ...make(s, up, down, reach, salt) };
  };
  const first = kind === 'sandstone' ? Math.min(150, drop * (0.62 + 0.2 * r(0))) : Math.min(125, drop * (0.42 + 0.16 * r(0)));
  const walls = [wall(high, high - first, 3 + 4 * r(1), 0)];
  // An hohen Hängen tritt weiter unten noch eine kleinere Stufe heraus.
  const rest = drop - first;
  if (rest > 105) walls.push(wall(high - first - 30 - 12 * r(2), high - first - 30 - Math.min(66, rest * 0.42), 3.5, 1));
  return walls;
}

let owner: World | null = null;
const known = new Map<number, Wall[]>();

/** Alle Wände, deren steiles Stück in diesem Abschnitt beginnt */
function wallsOf(world: World, seed: number, index: number, kind: Rock): Wall[] {
  if (owner !== world) {
    owner = world;
    known.clear();
  }
  let list = known.get(index);
  if (list) return list;
  if (known.size > 60) known.clear();
  known.set(index, (list = []));
  const slope = (g: number) => (world.heightAt(g * CELL + 90) - world.heightAt(g * CELL - 90)) / 180;
  const side = (g: number) => {
    const v = slope(g);
    return v > STEEP ? 1 : v < -STEEP ? -1 : 0;
  };
  let before = side(index * CELLS - 1);
  for (let g = index * CELLS; g < (index + 1) * CELLS; g++) {
    const now = side(g);
    if (now !== 0 && now !== before) {
      let to = g;
      while (to - g < LONGEST && side(to + 1) === now) to++;
      list.push(...build(world, seed, g - 1, to + 1, now > 0 ? -1 : 1, kind));
    }
    before = now;
  }
  return list;
}

/** Felswände an steilen Kanten. `unit` ist die Höhe eines Hauses in Pixeln. */
export function drawCliffs(ctx: Ctx, cam: Camera, world: World, seed: number, p: Palette, kind: Rock, from: number, to: number, unit: number): void {
  const x0 = cam.sx(0);
  const step = CELL * cam.scale;
  const ground = cam.sy(0);
  const { scale } = cam;
  const trace = (points: Polygon) => {
    for (let i = 0; i < points.length; i++) {
      const x = x0 + points[i][0] * step;
      const y = ground - points[i][1] * scale;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
  };
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  // Eine Wand kann im Abschnitt davor beginnen.
  for (let i = from - 2; i <= to; i++) {
    for (const wall of wallsOf(world, seed, i, kind)) {
      if (x0 + wall.to * step < 0 || x0 + wall.from * step > cam.width) continue;
      for (const { color, alpha, shapes, line } of wall.paints) {
        ctx.beginPath();
        for (const points of shapes) trace(points);
        if (line) {
          ctx.strokeStyle = lit(color, p, alpha);
          ctx.lineWidth = line * Math.min(cam.ui, 2.6 * scale);
          ctx.stroke();
        } else {
          ctx.fillStyle = lit(color, p, alpha);
          ctx.fill();
        }
      }
      for (const { sprite, g, alt, size } of wall.plants) drawDecor(ctx, sprite, x0 + g * step, ground - alt * scale, size * unit);
    }
  }
}
