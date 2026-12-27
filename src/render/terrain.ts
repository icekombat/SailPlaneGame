import { TUNING } from '../config/tuning';
import { clamp, smoothstep } from '../core/math';
import { hash, noise } from '../core/random';
import { ridgeOnLeg } from '../world/ridges';
import type { World } from '../world/world';
import { drawAirfields } from './airfields';
import type { Camera } from './camera';
import { drawCliffs } from './cliffs';
import { drawDecor, drawGlow, drawShadow, prepareDecor, type Sprite } from './decor';
import { drawBounds, drawHill, fringe, gullies } from './dress';
import { paintField, sandPath } from './ground';
import { grainFill, lowSun } from './paint';
import { seasonLook, seasonRGB } from './season';
import { CELL, CELLS, levelAt, nearer, ROAD, segmentOf, type Field, type House, type Lake, type Segment } from './landscape';
import { drawSights } from './sights';
import { legScenery } from './mixed-land';
import { css, lit, mix, type Palette } from './palette';
import { band, bandPath, floorAt, layers, px, py, side, SLANT, stripOf, trace, type Layer, type Strip } from './strip';

const SEG = TUNING.world.segmentSize;

type Ctx = CanvasRenderingContext2D;

/** Linien entlang der Feldgrenze. Werden sie zu eng, blendet jede zweite weich aus. */
function furrows(ctx: Ctx, cam: Camera, s: Strip, f: Field, metres: number, width: number, color: string, alpha: number) {
  const gap = metres * cam.scale;
  const sx0 = px(s, f.a, 0) + gap / 2;
  const count = Math.floor(((f.b - f.a) * CELL) / metres);
  const d0 = f.d0 * cam.ui;
  const deepest = Math.min(f.d1 * cam.ui, s.bottom - cam.sy(s.seg.highest));
  // Nur Linien, die irgendwo ins Bild reichen
  const first = Math.max(0, Math.floor((d0 * SLANT - 5 - sx0) / gap));
  const last = Math.min(count, Math.ceil((cam.width + 5 + deepest * SLANT - sx0) / gap) + 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.6, gap * width);
  for (let odd = 0; odd < 2; odd++) {
    const fade = odd ? smoothstep(2.6, 4.6, gap) : 1;
    if (fade <= 0) continue;
    ctx.globalAlpha = alpha * fade;
    ctx.beginPath();
    for (let n = first + ((first + odd) % 2); n < last; n += 2) {
      const sx = sx0 + n * gap;
      const k = f.a + ((n + 0.5) * metres) / CELL;
      const i = Math.floor(k);
      const y = s.y[i] + (s.y[Math.min(CELLS, i + 1)] - s.y[i]) * (k - i);
      const d1 = Math.min(f.d1 * cam.ui, s.bottom - y);
      if (sx - d0 * SLANT < -5 || sx - d1 * SLANT > cam.width + 5 || d1 <= d0) continue;
      ctx.moveTo(sx - d0 * SLANT, y + d0);
      ctx.lineTo(sx - d1 * SLANT, y + d1);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Reihen parallel zur Geländelinie, nach vorn mit wachsendem Abstand. */
function rows(ctx: Ctx, cam: Camera, s: Strip, f: Field, first: number, gap: number, width: number, color: string, alpha: number, dash?: readonly [number, number]) {
  // Gestrichelte Reihen fangen immer am Feldrand an, sonst wandern die Striche.
  const a = dash ? f.a : Math.max(f.a, s.lo);
  const b = Math.min(f.b, s.hi);
  if (a >= b || b <= s.lo) return;
  const end = Math.min(f.d1 - 1.5, (cam.height - cam.sy(s.seg.lowest)) / cam.ui + 6);
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width * cam.ui;
  if (dash) ctx.setLineDash(dash.map((m) => m * cam.scale));
  let n = 0;
  if (!dash) ctx.beginPath();
  for (let d = f.d0 + first; d < end; d += gap * nearer(d), n++) {
    if (dash) {
      ctx.lineWidth = width * cam.ui * nearer(d);
      ctx.lineDashOffset = (n % 2) * (dash[0] + dash[1]) * 0.5 * cam.scale;
      ctx.beginPath();
    }
    trace(ctx, s, a, b, d, true);
    if (dash) ctx.stroke();
  }
  if (!dash) ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function field(ctx: Ctx, cam: Camera, s: Strip, f: Field, p: Palette) {
  if (cam.sy(s.seg.highest) + f.d0 * cam.ui > s.bottom || f.a >= s.hi || f.b <= s.lo) return;
  paintField(ctx, cam, s, f, p, (inner) => crop(ctx, cam, s, inner, p));
}

function crop(ctx: Ctx, cam: Camera, s: Strip, f: Field, p: Palette) {
  switch (f.crop) {
    case 'plough':
      furrows(ctx, cam, s, f, 13, 0.42, lit('#6f5638', p), 0.5);
      break;
    case 'mown':
      furrows(ctx, cam, s, f, 54, 0.5, lit('#d3ec94', p), 0.36);
      break;
    case 'grain':
      furrows(ctx, cam, s, f, 11, 0.4, lit('#b08f3c', p), 0.26);
      // Fahrgassen
      furrows(ctx, cam, s, f, 86, 0.05, lit('#8f7434', p), 0.6);
      break;
    case 'rows':
      rows(ctx, cam, s, f, 3, 5, 1.7, lit('#4f7d38', p), 0.55);
      break;
    case 'stubble':
      rows(ctx, cam, s, f, 3, 5, 1.1, lit('#a68a48', p), 0.7, [4, 12]);
      break;
    case 'bloom':
      rows(ctx, cam, s, f, 2.5, 4, 1.6, lit('#fff3a0', p), 0.6, [7, 15]);
      break;
    case 'pasture':
      rows(ctx, cam, s, f, 5, 9, 1.4, lit('#6c9a45', p), 0.5, [9, 52]);
      break;
    case 'vines':
      // Rebzeilen laufen den Hang hinab.
      furrows(ctx, cam, s, f, 24, 0.34, lit('#4f7a34', p), 0.9);
      furrows(ctx, cam, s, f, 24, 0.1, lit('#8fb04c', p), 0.9);
      break;
  }
}

function track(ctx: Ctx, cam: Camera, s: Strip, k: number, p: Palette) {
  const end = Math.min(s.seg.road ? ROAD : 118, floorAt(s, k));
  ctx.lineCap = 'round';
  for (const [w, color] of [[5.5, '#7f9f52'], [3.6, '#cdb98c'], [1, '#a5a868']] as const) {
    ctx.strokeStyle = lit(color, p);
    ctx.lineWidth = w * cam.ui;
    ctx.beginPath();
    ctx.moveTo(px(s, k, 0), py(s, k, 0));
    side(ctx, s, k, 0, end, 0);
    ctx.stroke();
  }
}

type Zone = readonly [color: string, depth: number, wave: number];

/** Unregelmäßige hellere und dunklere Zonen gliedern Hang, Heide und Dorfwiese. */
const ZONES = {
  greenHeath: [['#a3b566', 5, 26], ['#8aa05a', 34, 60], ['#768f50', 100, 110]],
  purpleHeath: [['#a87fae', 5, 26], ['#93709c', 34, 60], ['#7f6a80', 100, 110]],
  woods: [['#36593b', 6, 34], ['#2d4f36', 60, 80]],
  meadows: [['#6c8a4d', 6, 34], ['#5d7b48', 40, 70], ['#506e43', 105, 110]],
  village: [['#8dae5d', 8, 22], ['#80a354', 44, 60]],
  mountain: [['', 0, 0], ['', 6, 18], ['', 22, 30], ['', 46, 40], ['', 78, 60], ['', 130, 80]],
} as const satisfies Record<string, readonly Zone[]>;
type ZoneKind = keyof typeof ZONES;

const edges = new WeakMap<Segment, Float32Array[]>();
/** Tiefe je Stützstelle, in der die Zonen beginnen. Sie steht für jeden Abschnitt fest. */
function edgesOf(seg: Segment, seed: number, kind: ZoneKind): Float32Array[] {
  let list = edges.get(seg);
  if (!list) {
    list = ZONES[kind].map(([, depth, wave], n) => Float32Array.from({ length: CELLS + 1 }, (_, k) => {
      const x = seg.index * CELLS + k;
      return depth + wave * (noise(seed, x / 17, 570 + n) * 0.75 + noise(seed, x / 5, 580 + n) * 0.25);
    }));
    edges.set(seg, list);
  }
  return list;
}

function zones(ctx: Ctx, s: Strip, seed: number, p: Palette, ground: string, kind: ZoneKind) {
  const from = edgesOf(s.seg, seed, kind);
  layers(ctx, s, [{ fill: lit(ground, p), from: null }, ...ZONES[kind].map(([color], n): Layer => ({ fill: lit(color, p), from: from[n] }))]);
}

/** Bodenfarbe im Hochgebirge nach Höhe über dem Tal: Wald, Alm, Geröll, Fels, Schnee. */
const ALPINE = [[170, [78, 114, 62]], [250, [122, 156, 82]], [320, [140, 160, 100]], [390, [134, 134, 132]], [610, [156, 157, 158]], [680, [226, 233, 239]], [820, [250, 252, 254]]] as const;

function alpineColor(level: number, shade: number, p: Palette): string {
  let i = 1;
  while (i < ALPINE.length - 1 && ALPINE[i][0] < level) i++;
  const [low, from] = ALPINE[i - 1];
  const [high, to] = ALPINE[i];
  // Die Sonne steht rechts: Linke Flanken liegen im bläulichen Schatten.
  const ground = mix(seasonRGB(...(mix(from, to, smoothstep(low, high, level)).map(Math.round) as [number, number, number])), [52, 66, 98], shade);
  return css(mix(ground, p.tint, p.tintAmount));
}

/** Bildtiefe, für die der Farbverlauf der jeweiligen Schicht gilt. Weiter vorn liegt man tiefer am Berg. */
const MOUNTAIN_DEPTHS = [0, 14, 34, 62, 100, 160] as const;
const STOPS = 5;

/** Kante oder Rinne im Fels */
interface Crag {
  k: number;
  d: number;
  tall: number;
  wide: number;
}

interface Rock {
  /** Gruppen, in denen sich nichts überlappt. Jede wird in einem Zug gemalt. */
  crags: Crag[][];
  /** Schichten des Hangs, gültig für `light` */
  layers: Layer[];
  light: Palette | null;
}

const rocks = new WeakMap<Segment, Rock>();

function rockOf(ctx: Ctx, seg: Segment, seed: number, p: Palette): Rock {
  let rock = rocks.get(seg);
  if (!rock) {
    const crags: Crag[][] = [];
    const apart = (a: Crag, b: Crag) => {
      const x = (a.k - b.k) * CELL - (a.d - b.d) * SLANT * 2;
      return x > a.wide + b.wide * 0.75 || -x > b.wide + a.wide * 0.75 || a.d > b.d + b.tall || b.d > a.d + a.tall;
    };
    for (let n = 0; n < 150; n++) {
      const r = (channel: number) => hash(seed, seg.index * 64 + n, channel);
      const k = Math.round(r(621) * (CELLS - 6) + 3);
      const d = 1 + r(622) ** 1.3 * 130;
      if (levelAt(seg.heights[k], d) < 360) continue;
      const crag = { k, d, tall: 12 + 40 * r(623), wide: 22 + 45 * r(624) };
      const group = crags.find((list) => list.every((c) => apart(c, crag)));
      group ? group.push(crag) : crags.push([crag]);
    }
    rocks.set(seg, (rock = { crags, layers: [], light: null }));
  }
  if (rock.light !== p) {
    rock.light = p;
    const from = edgesOf(seg, seed, 'mountain');
    rock.layers = MOUNTAIN_DEPTHS.map((depth, n) => {
      const fill = ctx.createLinearGradient(0, 0, 1, 0);
      for (let k = 0; k <= CELLS; k += STOPS) {
        const rough = (noise(seed, (seg.index * CELLS + k) / 11, 620) - 0.5) * 110;
        fill.addColorStop(k / CELLS, alpineColor(levelAt(seg.heights[k], depth) + rough, 0.4 * smoothstep(-0.3, 0.3, seg.slopes[k]), p));
      }
      return { fill, from: n ? from[n] : null, depth };
    });
  }
  return rock;
}

function mountain(ctx: Ctx, cam: Camera, s: Strip, seed: number, p: Palette) {
  const { crags, layers: slope } = rockOf(ctx, s.seg, seed, p);
  layers(ctx, s, slope);
  // Kanten und Rinnen im Fels: links im Schatten, rechts im Licht
  const dark = lit('#5f6770', p, 0.34);
  const light = lit('#ffffff', p, 0.26);
  const { ui, scale } = cam;
  for (const group of crags) for (const side of [0, 1]) {
    ctx.fillStyle = side ? light : dark;
    ctx.beginPath();
    for (const c of group) {
      const x = px(s, c.k, c.d);
      const y = py(s, c.k, c.d);
      if (x < -60 || x > cam.width + 60 || y > cam.height) continue;
      const tall = c.tall * ui;
      const wide = c.wide * scale;
      ctx.moveTo(x, y);
      ctx.lineTo(x - wide * 0.15, y + tall * 0.8);
      if (side) ctx.lineTo(x + wide * 0.75, y + tall * 0.9);
      else ctx.lineTo(x - wide, y + tall);
    }
    ctx.fill();
  }
}

/** Bei Ebbe liegen Sandbänke frei, auf manchen dösen Seehunde. */
function sandbanks(ctx: Ctx, cam: Camera, s: Strip, p: Palette, seed: number) {
  const { ui, scale } = cam;
  for (let n = 0; n < 7; n++) {
    const r = (c: number) => hash(seed, s.seg.index * 16 + n, 650 + c);
    if (r(0) > 0.75) continue;
    const half = (70 + 130 * r(1)) * scale;
    const d = n < 4 ? 8 + 12 * r(2) : 95 + 90 * r(2);
    const k = Math.round((0.2 + 0.6 * r(3)) * CELLS);
    const x = px(s, k, d);
    const y = py(s, k, d);
    if (x + half * 1.2 < 0 || x - half * 1.2 > cam.width) continue;
    const deep = (2.2 + d * 0.045) * ui;
    for (const [grow, color] of [[1.12, '#a9b9ab'], [1, '#cdbb8e'], [0.72, '#dfd0a4']] as const) {
      ctx.fillStyle = lit(color, p);
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const wide = grow * (0.86 + 0.16 * Math.sin(a * 3 + n) + 0.08 * Math.sin(a * 5 + n * 2));
        ctx.lineTo(x + Math.cos(a) * half * wide - Math.sin(a) * deep * SLANT, y + Math.sin(a) * deep * grow);
      }
      ctx.fill();
    }
    if (r(4) > 0.5) continue;
    const u = (5 * scale + 2 * ui) * nearer(d) * 0.7;
    ctx.fillStyle = lit('#6b6a68', p);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const sx = x + (i - 2 + 0.6 * (r(5 + i) - 0.5)) * u * 3.4;
      if (Math.abs(sx - x) > half * 0.7) continue;
      const side = i % 2 ? 1 : -1;
      // Kopf und Flossen hoch wie eine Banane
      ctx.moveTo(sx - side * u * 1.5, y - u * 0.7);
      ctx.quadraticCurveTo(sx, y + u * 0.9, sx + side * u * 1.4, y - u * 0.8);
      ctx.quadraticCurveTo(sx + side * u * 0.5, y - u * 0.9, sx - side * u * 1.5, y - u * 0.7);
    }
    ctx.fill();
  }
}

/** Offenes Wasser bis zu den Nachbarn, mit unruhigem Ufer */
function openWater(ctx: Ctx, cam: Camera, s: Strip, world: World, p: Palette, seed: number, clock: number) {
  const water = (i: number) => world.segmentSurface(i) === 'water';
  const top = cam.sy(s.seg.lowest);
  const surface = ctx.createLinearGradient(0, top, 0, cam.height);
  surface.addColorStop(0, css(mix(p.skyLow, [92, 150, 178], 0.45)));
  surface.addColorStop(1, css(mix(p.skyTop, [38, 92, 120], 0.5)));
  const left = water(s.seg.index - 1) ? 0 : 1.1;
  const right = water(s.seg.index + 1) ? 0 : 1.1;
  const deep = (cam.height + 20 - top) / cam.ui;
  const shore = (d: number, side: number) => side * (1 + 1.6 * noise(seed, d / 13 + s.seg.index * 40, side === left ? 645 : 646));
  const outline = (grow: number) => {
    ctx.beginPath();
    const at = (k: number, d: number) => [px(s, k, d) + (k >= CELLS ? 0.7 : 0), py(s, Math.round(k), d)] as const;
    const steps = 14;
    for (let n = 0; n <= steps; n++) {
      const d = 1.5 + (deep * n) / steps;
      ctx.lineTo(...at(left ? Math.max(0, shore(d, left) - grow) : 0, d));
    }
    for (let n = steps; n >= 0; n--) {
      const d = 1.5 + (deep * n) / steps;
      ctx.lineTo(...at(right ? CELLS - Math.max(0, shore(d, right) - grow) : CELLS, d));
    }
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = lit('#d9c79a', p);
  outline(0.5);
  ctx.fillStyle = surface;
  outline(0);
  if (s.seg.look.tidal) sandbanks(ctx, cam, s, p, seed);
  // Glitzern und kleine Wellen
  ctx.strokeStyle = css(p.sun, 0.55);
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.2 * cam.ui;
  ctx.beginPath();
  for (let n = 0; n < 60; n++) {
    const id = s.seg.index * 64 + n;
    const d = 5 + hash(seed, id, 647) ** 1.6 * deep * 0.95;
    const k = 4 + hash(seed, id, 648) * (CELLS - 8);
    const len = (4 + 9 * hash(seed, id, 649)) * cam.ui * (1 + d / 120) * (0.6 + 0.4 * Math.sin(clock * 1.5 + n));
    const x = px(s, k, d);
    if (x < -40 || x > cam.width + 40) continue;
    const y = py(s, Math.round(k), d);
    ctx.moveTo(x - len, y);
    ctx.lineTo(x + len, y);
  }
  ctx.stroke();
}

function lakeSurface(ctx: Ctx, cam: Camera, world: World, l: Lake, p: Palette, seed: number, clock: number) {
  const x = cam.sx(l.x) - l.d * cam.ui * SLANT;
  const y = cam.sy(world.heightAt(l.x)) + l.d * cam.ui;
  const w = l.half * cam.scale;
  const h = l.deep * cam.ui;
  if (x + w * 1.3 < 0 || x - w * 1.3 > cam.width) return;
  const id = Math.round(l.x);
  const shore = (grow: number, dy: number) => {
    const at = (i: number) => {
      const a = (i / 12) * Math.PI * 2;
      const r = 0.82 + 0.3 * hash(seed, id + (i % 12), 590) + grow;
      return [x + Math.cos(a) * w * r - Math.sin(a) * h * SLANT, y + dy + Math.sin(a) * h * r] as const;
    };
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      if (!i) {
        const [zx, zy] = at(11);
        ctx.moveTo((zx + ax) / 2, (zy + ay) / 2);
      }
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    ctx.fill();
  };
  ctx.fillStyle = lit('#6f8f4a', p);
  shore(0.12, 0);
  ctx.fillStyle = lit('#c9b88a', p);
  shore(0.05, 0.5 * cam.ui);
  const water = ctx.createLinearGradient(0, y - h, 0, y + h);
  water.addColorStop(0, css(mix(p.skyLow, [70, 120, 150], 0.3)));
  water.addColorStop(1, css(mix(p.skyTop, [40, 84, 110], 0.35)));
  ctx.fillStyle = water;
  shore(0, 0);
  ctx.strokeStyle = css(p.sun, 0.75);
  ctx.lineWidth = 1.1 * cam.ui;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const v = hash(seed, id + i, 591) * 1.2 - 0.6;
    const len = w * (0.05 + 0.09 * hash(seed, id + i, 592)) * (0.75 + 0.25 * Math.sin(clock * 1.4 + i * 2));
    const cx = x + w * (0.25 + (hash(seed, id + i, 593) - 0.5) * 0.9);
    ctx.moveTo(cx - len, y + v * h);
    ctx.lineTo(cx + len, y + v * h);
  }
  ctx.stroke();
}

const CAR_CELL = 3300;
const CARS = ['#d8432f', '#f3f1ea', '#2f6fb0', '#3b4148', '#e0a92e'];

function roads(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, strips: readonly Strip[], clock: number) {
  const seg = (i: number) => segmentOf(world, seed, i);
  const from = strips[0].seg.index;
  const to = from + strips.length - 1;
  // Endet die Straße mitten im Feldland, biegt sie nach vorn ab. Im Wald verschwindet sie einfach.
  const bends = (i: number) => !seg(i).road && seg(i).kind === 'field';
  ctx.beginPath();
  let any = false;
  for (let i = from; i <= to; i++) {
    const s = strips[i - from];
    if (!s.seg.road) continue;
    any = true;
    const joined = i > from && seg(i - 1).road;
    const start = !joined && bends(i - 1) ? 5 : 0;
    const end = bends(i + 1) ? CELLS - 5 : CELLS;
    if (start) {
      const d = Math.max(ROAD + 16, floorAt(s, 2));
      ctx.moveTo(px(s, 2, d), py(s, 2, d));
      ctx.lineTo(px(s, 2, ROAD + 14), py(s, 2, ROAD + 14));
      ctx.quadraticCurveTo(px(s, 2, ROAD), py(s, 2, ROAD), px(s, start, ROAD), py(s, start, ROAD));
    }
    trace(ctx, s, start, end, ROAD, !joined && !start);
    if (end < CELLS) {
      const k = CELLS - 2;
      const d = Math.max(ROAD + 16, floorAt(s, k));
      ctx.quadraticCurveTo(px(s, k, ROAD), py(s, k, ROAD), px(s, k, ROAD + 14), py(s, k, ROAD + 14));
      ctx.lineTo(px(s, k, d), py(s, k, d));
    }
  }
  if (!any) return;
  const u = cam.ui;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (const [w, color] of [[8.4, '#8a9c5e'], [6.2, '#c9c6bb'], [5, '#84868a']] as const) {
    ctx.strokeStyle = lit(color, p);
    ctx.lineWidth = w * u;
    ctx.stroke();
  }
  ctx.strokeStyle = lit('#f1efe6', p, 0.75);
  ctx.lineWidth = 0.7 * u;
  ctx.setLineDash([14 * cam.scale, 16 * cam.scale]);
  ctx.stroke();
  ctx.setLineDash([]);

  const night = smoothstep(0.3, 0.45, p.tintAmount);
  const size = 11 * cam.scale + 3.2 * u;
  for (let c = Math.floor(cam.left / CAR_CELL) - 1; c <= Math.floor(cam.right / CAR_CELL) + 1; c++) {
    if (hash(seed, c, 595) > 0.6) continue;
    const dir = hash(seed, c, 596) < 0.5 ? 1 : -1;
    const way = (((hash(seed, c, 597) + (dir * clock * 85) / CAR_CELL) % 1) + 1) % 1;
    const x = (c + way) * CAR_CELL;
    const i = world.segmentIndex(x);
    if (i < from || i > to || !seg(i).road) continue;
    const inside = x - i * SEG;
    const alpha = Math.min(1, way * 25, (1 - way) * 25, seg(i - 1).road ? 1 : (inside - 100) / 60, seg(i + 1).road ? 1 : (SEG - 100 - inside) / 60);
    if (alpha <= 0) continue;
    const lane = ROAD + dir * 1.2;
    const sx = cam.sx(x) - lane * u * SLANT;
    const sy = cam.sy(world.heightAt(x)) + lane * u + 1;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(16,24,30,0.3)';
    ctx.fillRect(sx - size * 0.95, sy - size * 0.12, size * 1.9, size * 0.24);
    ctx.fillStyle = lit(CARS[Math.floor(hash(seed, c, 598) * CARS.length)], p);
    ctx.beginPath();
    ctx.roundRect(sx - size * 0.9, sy - size * 0.55, size * 1.8, size * 0.5, size * 0.16);
    ctx.roundRect(sx - size * 0.5 - dir * size * 0.08, sy - size * 0.92, size, size * 0.5, size * 0.18);
    ctx.fill();
    ctx.fillStyle = lit('#28394a', p);
    ctx.fillRect(sx - size * 0.38 - dir * size * 0.08, sy - size * 0.82, size * 0.76, size * 0.26);
    ctx.beginPath();
    ctx.arc(sx - size * 0.5, sy - size * 0.08, size * 0.18, 0, Math.PI * 2);
    ctx.arc(sx + size * 0.5, sy - size * 0.08, size * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (night > 0) drawGlow(ctx, sx + dir * size * 1.2, sy - size * 0.35, size * 1.6, night * alpha);
  }
}

/** Scheune, Giebelhaus und Hallenhaus. Sie haben eigene Umrisse, damit nicht ein Dorf wie das andere aussieht. */
function farmhouse(ctx: Ctx, h: House, x: number, y: number, u: number, p: Palette) {
  const w = u * h.wide;
  const tall = u * h.tall;
  const x0 = x - w / 2;
  const brick = h.style === 'brick' || h.style === 'reet';
  const poly = (color: string, points: ReadonlyArray<readonly [number, number]>, alpha = 1) => {
    ctx.fillStyle = lit(color, p, alpha);
    ctx.beginPath();
    for (const [a, b] of points) ctx.lineTo(x0 + a * w, y - b);
    ctx.fill();
  };
  const barn = h.form === 'barn';
  const wall = barn ? ['#8a5e42', '#77513a', '#9a6b48'][h.tone] : brick ? ['#b4604a', '#a5543f', '#c17f62'][h.tone] : ['#f3ead8', '#e6d5bb', '#dfe0da'][h.tone];
  if (h.form === 'forest') {
    // Schwarzwaldhof: ein riesiges Walmdach, das tief über die Wände reicht
    poly('#e9e0cc', [[0.1, 0], [0.1, tall * 0.34], [0.9, tall * 0.34], [0.9, 0]]);
    poly('#7a5236', [[0.1, tall * 0.34], [0.1, tall * 0.72], [0.9, tall * 0.72], [0.9, tall * 0.34]]);
    const ridge = tall + u * 0.6;
    poly('#5d4a3c', [[-0.1, tall * 0.5], [0.2, ridge], [0.8, ridge], [1.1, tall * 0.5]]);
    poly('#47382e', [[-0.1, tall * 0.5], [0.2, ridge], [0.34, tall * 0.56]]);
    poly('#75604c', [[0.62, tall * 0.62], [0.8, ridge], [1.1, tall * 0.5]]);
    ctx.fillStyle = lit('#3d2a1e', p);
    ctx.fillRect(x0 + 0.12 * w, y - tall * 0.5, 0.76 * w, Math.max(0.7, u * 0.05));
  } else if (h.form === 'gable') {
    const top = tall + u * 0.44;
    poly(wall, [[0.08, 0], [0.08, tall], [0.5, top], [0.92, tall], [0.92, 0]]);
    poly('#7a6f68', [[0.08, 0], [0.08, tall], [0.28, tall + u * 0.21], [0.28, 0]], 0.3);
    const roof = h.roof ? '#8b4236' : '#5f5a58';
    poly(roof, [[-0.05, tall * 0.86], [0.5, top + u * 0.15], [0.5, top], [0.08, tall]]);
    poly(h.roof ? '#b05a46' : '#77716c', [[0.5, top + u * 0.15], [1.05, tall * 0.86], [0.92, tall], [0.5, top]]);
    // Schornstein und Fensterchen im Giebel
    ctx.fillStyle = lit('#7a5548', p);
    ctx.fillRect(x0 + 0.68 * w, y - top - u * 0.12, u * 0.11, u * 0.24);
    ctx.fillStyle = lit('#55646f', p);
    ctx.fillRect(x0 + 0.46 * w, y - tall - u * 0.2, u * 0.1, u * 0.12);
  } else {
    // Langes Haus: das Dach reicht tief und ist an den Enden abgewalmt.
    const rise = u * (h.form === 'hall' ? 0.66 : 0.46);
    poly(wall, [[0.04, 0], [0.04, tall], [0.96, tall], [0.96, 0]]);
    poly('#4d4a50', [[0.04, 0], [0.04, tall], [0.26, tall], [0.26, 0]], 0.3);
    const thatch = h.form === 'hall' && h.roof === 1;
    const dark = thatch ? '#6f6346' : barn && !h.roof ? '#575b60' : '#86412f';
    const light = thatch ? '#8f8058' : barn && !h.roof ? '#70757a' : '#a8543c';
    poly(light, [[-0.06, tall * 0.7], [0.2, tall + rise], [0.8, tall + rise], [1.06, tall * 0.7]]);
    poly(dark, [[-0.06, tall * 0.7], [0.2, tall + rise], [0.3, tall * 0.7]]);
    if (thatch) poly('#5b5a3c', [[0.18, tall + rise], [0.2, tall + rise + u * 0.07], [0.8, tall + rise + u * 0.07], [0.82, tall + rise]]);
  }
  // Tor oder Tür
  const door = barn || h.form === 'hall' ? 0.24 : 0.14;
  poly('#4a3326', [[0.55, 0], [0.55, tall * 0.62], [0.55 + door, tall * 0.62], [0.55 + door, 0]]);
  if (barn) return;
  const size = u * 0.16;
  h.lamps.forEach((dusk, n) => {
    const wx = x0 + w * (n ? 0.82 : 0.36) - size / 2;
    const wy = y - tall * (h.form === 'forest' ? 0.3 : 0.62);
    // Weiße Laibung, sonst ist das Fenster nur ein Loch.
    ctx.fillStyle = lit('#f4efe2', p);
    ctx.fillRect(wx - size * 0.18, wy - size * 0.18, size * 1.36, size * 1.56);
    const on = smoothstep(dusk, dusk + 0.02, p.tintAmount);
    ctx.fillStyle = lit('#5b6b78', p);
    ctx.fillRect(wx, wy, size, size * 1.2);
    if (on <= 0) return;
    ctx.fillStyle = `rgba(255,221,140,${on})`;
    ctx.fillRect(wx, wy, size, size * 1.2);
    drawGlow(ctx, wx + size / 2, wy + size / 2, u * 0.7, on * 0.7);
  });
}

function house(ctx: Ctx, h: House, x: number, y: number, u: number, p: Palette) {
  if (h.form) return farmhouse(ctx, h, x, y, u, p);
  const w = u * h.wide;
  const tall = u * h.tall;
  const x0 = x - w / 2;
  const reet = h.style === 'reet';
  const brick = h.style === 'brick' || reet;
  const chalet = h.style === 'chalet' || h.style === 'forest';
  // In Thüringen sind Dächer und oft auch Wände mit Schiefer gedeckt.
  const slate = h.style === 'slate';
  const walls = brick ? ['#b4604a', '#a5543f', '#c17f62'] : slate ? ['#f3ead8', '#76828f', '#e6e2d6'] : ['#f3ead8', '#e6d5bb', '#dfe0da'];
  ctx.fillStyle = lit(h.church ? (brick ? '#a9563f' : '#efe8da') : walls[h.tone], p);
  ctx.fillRect(x0, y - tall, w, tall);
  // Die sonnenabgewandte Seite liegt im Schatten.
  ctx.fillStyle = lit('#8d8577', p, 0.35);
  ctx.fillRect(x0, y - tall, w * 0.24, tall);
  if (chalet && !h.church) {
    // Oben Holz, unten weiß verputzt
    ctx.fillStyle = lit(h.tone ? '#8a5e3c' : '#75492f', p);
    ctx.fillRect(x0, y - tall, w, tall * 0.55);
  }
  if (h.style === 'timber' && !h.church) {
    // Fachwerk: dunkle Balken auf hellem Putz
    ctx.strokeStyle = lit('#5a4030', p);
    ctx.lineWidth = Math.max(0.7, u * 0.055);
    ctx.beginPath();
    for (const v of [0.02, 0.48, 0.98]) {
      ctx.moveTo(x0, y - tall * v);
      ctx.lineTo(x0 + w, y - tall * v);
    }
    for (let k = 0; k <= 4; k++) {
      ctx.moveTo(x0 + (w * k) / 4, y);
      ctx.lineTo(x0 + (w * k) / 4, y - tall);
    }
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + w * 0.25, y - tall * 0.48);
    ctx.moveTo(x0 + w, y);
    ctx.lineTo(x0 + w * 0.75, y - tall * 0.48);
    ctx.stroke();
  }
  const onion = chalet && h.church;
  const rise = u * (h.church ? (onion ? 0.5 : 1.7) : chalet ? 0.42 : 0.5);
  const eave = chalet && !h.church ? 0.72 : h.church ? 0.62 : 0.68;
  if (!h.church) {
    ctx.fillStyle = lit('#8a7263', p);
    ctx.fillRect(x + w * 0.2, y - tall - rise * 0.92, u * 0.13, rise * 0.6);
  }
  const roof = onion ? ['#4d7a6c', '#6b9c8b'] : h.church ? ['#5d6670', '#76818c'] : reet && h.roof ? ['#6f6346', '#8f8058'] : slate ? ['#3d4753', '#596573'] : brick && h.roof ? ['#6b5a47', '#8f7a5e'] : chalet ? ['#5a4436', '#7a6250'] : h.roof ? ['#8b4236', '#a55243'] : ['#a34c36', '#c4654a'];
  ctx.fillStyle = lit(roof[1], p);
  ctx.beginPath();
  ctx.moveTo(x - w * eave, y - tall + 0.5);
  ctx.lineTo(x, y - tall - rise);
  ctx.lineTo(x + w * eave, y - tall + 0.5);
  ctx.fill();
  ctx.fillStyle = lit(roof[0], p);
  ctx.beginPath();
  ctx.moveTo(x - w * eave, y - tall + 0.5);
  ctx.lineTo(x, y - tall - rise);
  ctx.lineTo(x - w * 0.12, y - tall + 0.5);
  ctx.fill();

  if (onion) {
    // Zwiebelturm
    ctx.fillStyle = lit(roof[1], p);
    ctx.beginPath();
    ctx.arc(x, y - tall - rise * 0.95, u * 0.33, 0, Math.PI * 2);
    ctx.moveTo(x - u * 0.2, y - tall - rise * 1.4);
    ctx.lineTo(x, y - tall - rise * 3);
    ctx.lineTo(x + u * 0.2, y - tall - rise * 1.4);
    ctx.fill();
  }
  const side = u * 0.17;
  const wy = y - tall * (h.church ? 0.82 : 0.68);
  if (!h.church) {
    ctx.fillStyle = lit('#4a3326', p);
    ctx.fillRect(x - u * 0.07, y - tall * 0.44, u * 0.15, tall * 0.44);
    ctx.fillStyle = lit('#f4efe2', p);
    for (let n = 0; n < h.lamps.length; n++) ctx.fillRect(x0 + w * (n ? 0.66 : 0.32) - side * 0.68, wy - side * 0.18, side * 1.36, side * 1.61);
  }
  h.lamps.forEach((dusk, n) => {
    const wx = h.church ? x - side / 2 : x0 + w * (n ? 0.66 : 0.32) - side / 2;
    if (h.church && n) return;
    const on = smoothstep(dusk, dusk + 0.02, p.tintAmount);
    ctx.fillStyle = lit('#5b6b78', p);
    ctx.fillRect(wx, wy, side, side * 1.25);
    if (on <= 0) return;
    ctx.fillStyle = `rgba(255,221,140,${on})`;
    ctx.fillRect(wx, wy, side, side * 1.25);
    drawGlow(ctx, wx + side / 2, wy + side / 2, u * 0.7, on * 0.7);
  });
}

/** Flecken und Halme über dem ganzen Boden. Sie werden zum Betrachter hin deutlicher. */
function texture(ctx: Ctx, cam: Camera, p: Palette, strips: readonly Strip[]) {
  const night = 1 - 0.6 * smoothstep(0.25, 0.6, p.tintAmount);
  ctx.beginPath();
  let started = false;
  for (const s of strips) {
    if (s.lo >= s.hi) continue;
    for (let k = s.lo; k <= s.hi; k++) {
      // Ganz hinten am Horizont ist keine Struktur mehr zu erkennen.
      const d = Math.min(9, floorAt(s, k));
      if (started) ctx.lineTo(px(s, k, d), py(s, k, d));
      else ctx.moveTo(px(s, k, d), py(s, k, d));
      started = true;
    }
  }
  if (!started) return;
  ctx.lineTo(cam.width + 20, cam.height + 20);
  ctx.lineTo(-40 - cam.height * SLANT, cam.height + 20);
  grainFill(ctx, 'ground', cam.sx(0), cam.sy(0), cam.scale, cam.ui, SLANT, 0.64 * night);
}

function items(ctx: Ctx, cam: Camera, s: Strip, p: Palette, unit: number) {
  if (s.lo >= s.hi) return;
  const { heights, highest, index, items: list } = s.seg;
  const limit = (cam.height + unit * 2 - cam.sy(highest)) / cam.ui;
  const from = index * SEG;
  const u = 30 * cam.scale + 4.5 * cam.ui;
  const ground = cam.sy(0);
  const { scale, ui, width, height } = cam;
  const low = lowSun(p);
  // Im dichten Wald fielen Schatten nur auf andere Bäume.
  const open = s.seg.kind !== 'forest' && !(s.seg.kind === 'ridge' && (s.seg.look.wooded || s.seg.look.alpine)) && p.tintAmount < 0.6;
  for (const it of list) {
    if (it.d > limit) break;
    const x = s.x0 + (it.x - from) * scale - it.d * ui * SLANT;
    const h = it.size * unit;
    if (x < -h * 2 || x > width + h * 2) continue;
    const k = clamp((it.x - from) / CELL, 0, CELLS - 0.001);
    const i = Math.floor(k);
    const y = ground - (heights[i] + (heights[i + 1] - heights[i]) * (k - i)) * scale + it.d * ui;
    if (y - h > height) continue;
    // Kleinkram wirft keinen Schatten, den man sähe.
    if (open && h > 11 * ui && !(it.sprite && FLATS.has(it.sprite))) drawShadow(ctx, x, y, it.sprite ? h : u * it.size * it.house!.tall * 1.5, low);
    if (it.sprite) drawDecor(ctx, it.sprite, x, y, h);
    else house(ctx, it.house!, x, y, u * it.size, p);
  }
}

/** Was so flach ist, dass es keinen Schatten wirft */
const FLATS: ReadonlySet<Sprite> = new Set(['tuft0', 'tuft1', 'heather0', 'heather1', 'reed', 'sail0', 'sail1']);

/** Windfahnen dicht über dem Rücken zeigen, wo und wie hoch der Hang trägt. */
export function drawRidgeWind(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, clock: number): void {
  const spacing = TUNING.world.airfieldSpacing;
  ctx.lineCap = 'round';
  for (let leg = Math.floor(cam.left / spacing); leg <= Math.floor(cam.right / spacing); leg++) {
    const ridge = ridgeOnLeg(world, leg);
    if (!ridge) continue;
    const count = Math.round((ridge.to - ridge.from) / 170);
    for (let n = 0; n < count; n++) {
      const life = (hash(seed, n, 507) + clock * 0.42) % 1;
      const x = ridge.from + 350 + ((ridge.to - ridge.from - 900) * (n + hash(seed, n, 508))) / count + life * 260;
      if (x < cam.left - 100 || x > cam.right + 100) continue;
      const up = 35 + 170 * hash(seed, n, 509);
      ctx.strokeStyle = css(p.cloudLight, 0.6 * Math.sin(life * Math.PI));
      ctx.lineWidth = 1.5 * cam.ui;
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) {
        const wx = x + k * 26;
        const alt = world.heightAt(wx) + up + life * 45 + Math.sin(k * 0.9 + clock * 3 + n) * 5;
        k ? ctx.lineTo(cam.sx(wx), cam.sy(alt)) : ctx.moveTo(cam.sx(wx), cam.sy(alt));
      }
      ctx.stroke();
    }
  }
}

export function drawTerrain(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, clock: number): void {
  const deep = cam.height - cam.groundLine;
  const slant = (deep + 60) / cam.scale;
  const from = world.segmentIndex(cam.left - 200);
  const to = world.segmentIndex(cam.right + slant);
  const unit = 62 * cam.scale + 7 * cam.ui;
  prepareDecor(p, unit * (ctx.canvas.width / cam.width));
  const strips: Strip[] = [];
  for (let i = from; i <= to; i++) strips.push(stripOf(cam, segmentOf(world, seed, i), i - from));

  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (const s of strips) {
    if (s.lo >= s.hi) continue;
    const { kind, fields, look } = s.seg;
    if (kind === 'field') {
      for (const f of fields) field(ctx, cam, s, f, p);
      for (const k of s.seg.tracks) track(ctx, cam, s, k, p);
      continue;
    }
    if (kind === 'forest') band(ctx, s, 0, CELLS, 0, Infinity, lit('#2f5539', p));
    else if (kind === 'heath') {
      if (look.heath === 'green') zones(ctx, s, seed, p, '#93a95f', 'greenHeath');
      else zones(ctx, s, seed, p, '#9a86a0', 'purpleHeath');
      const { bloom } = look.heathland;
      if (bloom && bandPath(ctx, s, 0, CELLS, 2, Infinity)) grainFill(ctx, 'bloom', cam.sx(0), cam.sy(0), cam.scale, cam.ui, SLANT, Math.min(1, bloom * seasonLook().bloom) * (1 - 0.5 * p.tintAmount));
      for (const way of s.seg.paths) sandPath(ctx, cam, s, p, ...way);
    }
    else if (kind === 'village') zones(ctx, s, seed, p, '#9cba69', 'village');
    else if (kind === 'water') {
      band(ctx, s, 0, CELLS, 0, Infinity, lit('#8fae62', p));
      openWater(ctx, cam, s, world, p, seed, clock);
    } else if (look.alpine) mountain(ctx, cam, s, seed, p);
    else if (look.wooded) zones(ctx, s, seed, p, '#3f6440', 'woods');
    else {
      zones(ctx, s, seed, p, '#7d9a55', 'meadows');
      const meadow: Field = { a: 0, b: CELLS, d0: 0, d1: Infinity, crop: 'pasture', color: '' };
      rows(ctx, cam, s, meadow, 5, 11, 1.3, lit('#a9c272', p), 0.32, [11, 47]);
      rows(ctx, cam, s, meadow, 10, 13, 1.5, lit('#3f5c38', p), 0.3, [8, 83]);
    }
    for (const f of fields) field(ctx, cam, s, f, p);
    if (kind === 'ridge' || kind === 'forest') {
      drawHill(ctx, cam, s, p, clock);
      const { hill } = look;
      if (hill?.path) for (const way of s.seg.paths) sandPath(ctx, cam, s, p, ...way, hill.path);
    }
  }
  fringe(ctx, cam, p, strips);
  texture(ctx, cam, p, strips);
  strips.forEach((s, i) => drawBounds(ctx, cam, s, p, strips[i - 1]?.seg, strips[i + 1]?.seg));
  // Felswände gehören zu den Bergen und damit zu ihrem Abschnitt, auch kurz vor der nächsten Gegend.
  const cliffs = legScenery(world, cam.left).cliffs ?? legScenery(world, cam.right).cliffs;
  if (cliffs) drawCliffs(ctx, cam, world, seed, p, cliffs, from, to, unit);
  for (const s of strips) if (s.seg.lake) lakeSurface(ctx, cam, world, s.seg.lake, p, seed, clock);
  roads(ctx, cam, world, p, seed, strips, clock);

  // Dunst an der Geländelinie, satter Vordergrund
  const skyline = () => {
    ctx.beginPath();
    let open = false;
    for (const s of strips) {
      if (s.lo >= s.hi) continue;
      trace(ctx, s, s.lo, s.hi, 0, !open);
      open = true;
    }
  };
  const depth = ctx.createLinearGradient(0, cam.groundLine - 40 * cam.ui, 0, cam.height);
  depth.addColorStop(0, css(p.skyLow, 0.16 + 0.34 * p.mist));
  depth.addColorStop(0.45, css(p.skyLow, 0.08 * p.mist));
  depth.addColorStop(0.55, 'rgba(18,40,44,0)');
  depth.addColorStop(1, 'rgba(18,40,44,0.2)');
  ctx.fillStyle = depth;
  skyline();
  ctx.lineTo(cam.width + 20, cam.height + 20);
  ctx.lineTo(-20, cam.height + 20);
  ctx.fill();
  // Helle Kante, damit die Höhe des Bodens immer klar zu erkennen ist
  ctx.strokeStyle = css(p.cloudLight, 0.35);
  ctx.lineWidth = 1.2 * cam.ui;
  skyline();
  ctx.stroke();

  drawAirfields(ctx, cam, world, p, clock);
  drawSights(ctx, cam, world, p, unit);
  for (const s of strips) items(ctx, cam, s, p, unit);
  for (const s of strips) gullies(ctx, cam, p, s);
}
