import { TUNING } from '../config/tuning';
import { clamp, smoothstep } from '../core/math';
import { hash, noise } from '../core/random';
import { ridgeOnLeg } from '../world/ridges';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { drawDecor, drawGlow, prepareDecor } from './decor';
import { CELL, CELLS, levelAt, nearer, ROAD, segmentOf, type Field, type House, type Lake, type Segment } from './landscape';
import { drawSights } from './sights';
import { SCENERY } from './scenery';
import { css, lit, mix, type Palette } from './palette';

const SEG = TUNING.world.segmentSize;
/** Der Boden ist schräg von der Seite gesehen: je Pixel Tiefe rückt er so weit nach links. */
const SLANT = 0.35;

type Ctx = CanvasRenderingContext2D;

/** Bildpunkt über Stützstelle k in Tiefe d. Jede Tiefe ist eine verschobene Kopie der Geländelinie. */
const px = (cam: Camera, seg: Segment, k: number, d: number) => cam.sx((seg.index * CELLS + k) * CELL) - d * cam.ui * SLANT;
const py = (cam: Camera, seg: Segment, k: number, d: number) => cam.sy(seg.heights[k]) + d * cam.ui;
/** Tiefe, in der Stützstelle k den unteren Bildrand erreicht */
const floorAt = (cam: Camera, seg: Segment, k: number) => (cam.height + 20 - cam.sy(seg.heights[k])) / cam.ui;

function trace(ctx: Ctx, cam: Camera, seg: Segment, a: number, b: number, d: number, move: boolean) {
  const step = a < b ? 1 : -1;
  for (let k = a; ; k += step) {
    if (move && k === a) ctx.moveTo(px(cam, seg, k, d), py(cam, seg, k, d));
    else ctx.lineTo(px(cam, seg, k, d), py(cam, seg, k, d));
    if (k === b) break;
  }
}

function band(ctx: Ctx, cam: Camera, seg: Segment, a: number, b: number, d0: number, d1: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  trace(ctx, cam, seg, a, b, d0, true);
  // Einen Hauch überlappen, sonst blitzt es an den Nahtstellen.
  if (Number.isFinite(d1)) {
    ctx.lineTo(px(cam, seg, b, d1) + 0.7, py(cam, seg, b, d1));
    trace(ctx, cam, seg, b, a, d1, false);
  } else {
    ctx.lineTo(px(cam, seg, b, d0) + 0.7, py(cam, seg, b, d0));
    for (const [k, extra] of [[b, 0.7], [a, 0]]) {
      const d = floorAt(cam, seg, k);
      ctx.lineTo(px(cam, seg, k, d) + extra, py(cam, seg, k, d));
    }
  }
  ctx.fill();
}

/** Linien entlang der Feldgrenze. Werden sie zu eng, blendet jede zweite weich aus. */
function furrows(ctx: Ctx, cam: Camera, seg: Segment, f: Field, metres: number, width: number, color: string, alpha: number) {
  const gap = metres * cam.scale;
  const x0 = (seg.index * CELLS + f.a) * CELL;
  const count = Math.floor(((f.b - f.a) * CELL) / metres);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.6, gap * width);
  for (let odd = 0; odd < 2; odd++) {
    const fade = odd ? smoothstep(2.6, 4.6, gap) : 1;
    if (fade <= 0) continue;
    ctx.globalAlpha = alpha * fade;
    ctx.beginPath();
    for (let n = odd; n < count; n += 2) {
      const x = x0 + (n + 0.5) * metres;
      const sx = cam.sx(x);
      const k = f.a + ((n + 0.5) * metres) / CELL;
      const i = Math.floor(k);
      const y = cam.sy(seg.heights[i] + (seg.heights[Math.min(CELLS, i + 1)] - seg.heights[i]) * (k - i));
      const d0 = f.d0 * cam.ui;
      const d1 = Math.min(f.d1 * cam.ui, cam.height + 20 - y);
      if (sx - d0 * SLANT < -5 || sx - d1 * SLANT > cam.width + 5 || d1 <= d0) continue;
      ctx.moveTo(sx - d0 * SLANT, y + d0);
      ctx.lineTo(sx - d1 * SLANT, y + d1);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Reihen parallel zur Geländelinie, nach vorn mit wachsendem Abstand. */
function rows(ctx: Ctx, cam: Camera, seg: Segment, f: Field, first: number, gap: number, width: number, color: string, alpha: number, dash?: readonly [number, number]) {
  const end = Math.min(f.d1 - 1.5, (cam.height - cam.sy(seg.lowest)) / cam.ui + 6);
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
    trace(ctx, cam, seg, f.a, f.b, d, true);
    if (dash) ctx.stroke();
  }
  if (!dash) ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function field(ctx: Ctx, cam: Camera, seg: Segment, f: Field, p: Palette) {
  if (cam.sy(seg.highest) + f.d0 * cam.ui > cam.height + 20) return;
  band(ctx, cam, seg, f.a, f.b, f.d0, f.d1, lit(f.color, p));
  switch (f.crop) {
    case 'plough':
      furrows(ctx, cam, seg, f, 13, 0.42, lit('#6f5638', p), 0.5);
      break;
    case 'mown':
      furrows(ctx, cam, seg, f, 54, 0.5, lit('#d3ec94', p), 0.36);
      break;
    case 'grain':
      furrows(ctx, cam, seg, f, 11, 0.4, lit('#b08f3c', p), 0.26);
      // Fahrgassen
      furrows(ctx, cam, seg, f, 86, 0.05, lit('#8f7434', p), 0.6);
      break;
    case 'rows':
      rows(ctx, cam, seg, f, 3, 5, 1.7, lit('#4f7d38', p), 0.55);
      break;
    case 'stubble':
      rows(ctx, cam, seg, f, 3, 5, 1.1, lit('#a68a48', p), 0.7, [4, 12]);
      break;
    case 'bloom':
      rows(ctx, cam, seg, f, 2.5, 4, 1.6, lit('#fff3a0', p), 0.6, [7, 15]);
      break;
    case 'pasture':
      rows(ctx, cam, seg, f, 5, 9, 1.4, lit('#6c9a45', p), 0.5, [9, 52]);
      break;
  }
  // Schmaler Rain am hinteren Feldrand
  if (f.d0 > 0) {
    ctx.strokeStyle = lit('#6d9048', p, 0.8);
    ctx.lineWidth = 1.6 * cam.ui;
    ctx.beginPath();
    trace(ctx, cam, seg, f.a, f.b, f.d0, true);
    ctx.stroke();
  }
}

function track(ctx: Ctx, cam: Camera, seg: Segment, k: number, p: Palette) {
  const end = Math.min(seg.road ? ROAD : 118, floorAt(cam, seg, k));
  ctx.lineCap = 'butt';
  for (const [w, color] of [[5.5, '#7f9f52'], [3.6, '#cdb98c'], [1, '#a5a868']] as const) {
    ctx.strokeStyle = lit(color, p);
    ctx.lineWidth = w * cam.ui;
    ctx.beginPath();
    ctx.moveTo(px(cam, seg, k, 0), py(cam, seg, k, 0));
    ctx.lineTo(px(cam, seg, k, end), py(cam, seg, k, end));
    ctx.stroke();
  }
}

/** Unregelmäßige hellere und dunklere Zonen gliedern Hang und Dorfwiese. */
function zones(ctx: Ctx, cam: Camera, seg: Segment, seed: number, p: Palette, list: ReadonlyArray<readonly [string | CanvasGradient, number, number]>) {
  list.forEach(([color, depth, wave], n) => {
    ctx.fillStyle = typeof color === 'string' ? lit(color, p) : color;
    ctx.beginPath();
    for (let k = 0; k <= CELLS; k++) {
      const x = seg.index * CELLS + k;
      const d = Math.min(floorAt(cam, seg, k), depth + wave * (noise(seed, x / 17, 570 + n) * 0.75 + noise(seed, x / 5, 580 + n) * 0.25));
      const sx = px(cam, seg, k, d) + (k === CELLS ? 0.7 : 0);
      k ? ctx.lineTo(sx, py(cam, seg, k, d)) : ctx.moveTo(sx, py(cam, seg, k, d));
    }
    for (const k of [CELLS, 0]) {
      const d = floorAt(cam, seg, k);
      ctx.lineTo(px(cam, seg, k, d) + (k ? 0.7 : 0), py(cam, seg, k, d));
    }
    ctx.fill();
  });
}

/** Bodenfarbe im Hochgebirge nach Höhe über dem Tal: Wald, Alm, Geröll, Fels, Schnee. */
const ALPINE = [[170, [78, 114, 62]], [250, [122, 156, 82]], [320, [140, 160, 100]], [390, [134, 134, 132]], [610, [156, 157, 158]], [680, [226, 233, 239]], [820, [250, 252, 254]]] as const;

function alpineColor(level: number, shade: number, p: Palette): string {
  let i = 1;
  while (i < ALPINE.length - 1 && ALPINE[i][0] < level) i++;
  const [low, from] = ALPINE[i - 1];
  const [high, to] = ALPINE[i];
  // Die Sonne steht rechts: Linke Flanken liegen im bläulichen Schatten.
  const ground = mix(mix(from, to, smoothstep(low, high, level)), [52, 66, 98], shade);
  return css(mix(ground, p.tint, p.tintAmount));
}

function mountain(ctx: Ctx, cam: Camera, seg: Segment, seed: number, p: Palette) {
  const shadeAt = (k: number) => 0.4 * smoothstep(-0.3, 0.3, seg.slopes[k]);
  // Jede Schicht weiter vorn liegt tiefer am Berg.
  const layer = (d: number) => {
    const g = ctx.createLinearGradient(px(cam, seg, 0, d), 0, px(cam, seg, CELLS, d), 0);
    for (let k = 0; k <= CELLS; k += 5) {
      const rough = (noise(seed, (seg.index * CELLS + k) / 11, 620) - 0.5) * 110;
      g.addColorStop(k / CELLS, alpineColor(levelAt(seg.heights[k], d) + rough, shadeAt(k), p));
    }
    return g;
  };
  zones(ctx, cam, seg, seed, p, [[layer(0), 0, 0], [layer(14), 6, 18], [layer(34), 22, 30], [layer(62), 46, 40], [layer(100), 78, 60], [layer(160), 130, 80]]);
  // Kanten und Rinnen im Fels: links im Schatten, rechts im Licht
  for (let n = 0; n < 150; n++) {
    const at = hash(seed, seg.index * 64 + n, 621) * (CELLS - 6) + 3;
    const k = Math.round(at);
    const d = 1 + hash(seed, seg.index * 64 + n, 622) ** 1.3 * 130;
    const level = levelAt(seg.heights[k], d);
    if (level < 360) continue;
    const tall = (12 + 40 * hash(seed, seg.index * 64 + n, 623)) * cam.ui;
    const wide = (22 + 45 * hash(seed, seg.index * 64 + n, 624)) * cam.scale;
    const x = px(cam, seg, k, d);
    const y = py(cam, seg, k, d);
    if (x < -60 || x > cam.width + 60) continue;
    ctx.fillStyle = lit('#5f6770', p, 0.34);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - wide, y + tall);
    ctx.lineTo(x - wide * 0.15, y + tall * 0.8);
    ctx.fill();
    ctx.fillStyle = lit('#ffffff', p, 0.26);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - wide * 0.15, y + tall * 0.8);
    ctx.lineTo(x + wide * 0.75, y + tall * 0.9);
    ctx.fill();
  }
}

/** Felswand an steilen Kanten: senkrechte Pfeiler mit Licht und Schatten */
function cliffs(ctx: Ctx, cam: Camera, seg: Segment, seed: number, p: Palette, color: string) {
  for (let k = 0; k < CELLS; k++) {
    const steep = smoothstep(0.13, 0.24, Math.abs(seg.slopes[k]));
    if (steep <= 0) continue;
    const id = seg.index * CELLS + k;
    const x = px(cam, seg, k, 0);
    const w = px(cam, seg, k + 1, 0) - x + 0.8;
    if (x > cam.width || x + w < 0) continue;
    const tall = (20 + 26 * hash(seed, id, 640)) * steep * cam.ui;
    const y0 = py(cam, seg, k, 0);
    const y1 = py(cam, seg, k + 1, 0);
    // Rechte Flanken liegen in der Sonne.
    ctx.fillStyle = lit(color, p);
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + w, y1);
    ctx.lineTo(x + w, y1 + tall * (0.75 + 0.3 * hash(seed, id, 641)));
    ctx.lineTo(x, y0 + tall);
    ctx.fill();
    ctx.fillStyle = lit('#3f4650', p, seg.slopes[k] > 0 ? 0.34 : 0.14);
    ctx.fill();
    ctx.fillStyle = lit('#4a4238', p, 0.32);
    ctx.fillRect(x, y0 + 1, w * (0.25 + 0.3 * hash(seed, id, 642)), tall * 0.95);
  }
}

/** Offenes Wasser bis zu den Nachbarn, mit unruhigem Ufer */
function openWater(ctx: Ctx, cam: Camera, seg: Segment, world: World, p: Palette, seed: number, clock: number) {
  const water = (i: number) => world.segmentSurface(i) === 'water';
  const top = cam.sy(seg.lowest);
  const surface = ctx.createLinearGradient(0, top, 0, cam.height);
  surface.addColorStop(0, css(mix(p.skyLow, [92, 150, 178], 0.45)));
  surface.addColorStop(1, css(mix(p.skyTop, [38, 92, 120], 0.5)));
  const left = water(seg.index - 1) ? 0 : 1.1;
  const right = water(seg.index + 1) ? 0 : 1.1;
  const deep = (cam.height + 20 - top) / cam.ui;
  const shore = (d: number, side: number) => side * (1 + 1.6 * noise(seed, d / 13 + seg.index * 40, side === left ? 645 : 646));
  const outline = (grow: number) => {
    ctx.beginPath();
    const at = (k: number, d: number) => [px(cam, seg, k, d) + (k >= CELLS ? 0.7 : 0), py(cam, seg, Math.round(k), d)] as const;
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
  // Glitzern und kleine Wellen
  ctx.strokeStyle = css(p.sun, 0.55);
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.2 * cam.ui;
  ctx.beginPath();
  for (let n = 0; n < 60; n++) {
    const id = seg.index * 64 + n;
    const d = 5 + hash(seed, id, 647) ** 1.6 * deep * 0.95;
    const k = 4 + hash(seed, id, 648) * (CELLS - 8);
    const len = (4 + 9 * hash(seed, id, 649)) * cam.ui * (1 + d / 120) * (0.6 + 0.4 * Math.sin(clock * 1.5 + n));
    const x = px(cam, seg, k, d);
    if (x < -40 || x > cam.width + 40) continue;
    const y = py(cam, seg, Math.round(k), d);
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

function roads(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, from: number, to: number, clock: number) {
  const seg = (i: number) => segmentOf(world, seed, i);
  // Endet die Straße mitten im Feldland, biegt sie nach vorn ab. Im Wald verschwindet sie einfach.
  const bends = (i: number) => !seg(i).road && seg(i).kind === 'field';
  ctx.beginPath();
  let any = false;
  for (let i = from; i <= to; i++) {
    const s = seg(i);
    if (!s.road) continue;
    any = true;
    const joined = i > from && seg(i - 1).road;
    const start = !joined && bends(i - 1) ? 5 : 0;
    const end = bends(i + 1) ? CELLS - 5 : CELLS;
    if (start) {
      const d = Math.max(ROAD + 16, floorAt(cam, s, 2));
      ctx.moveTo(px(cam, s, 2, d), py(cam, s, 2, d));
      ctx.lineTo(px(cam, s, 2, ROAD + 14), py(cam, s, 2, ROAD + 14));
      ctx.quadraticCurveTo(px(cam, s, 2, ROAD), py(cam, s, 2, ROAD), px(cam, s, start, ROAD), py(cam, s, start, ROAD));
    }
    trace(ctx, cam, s, start, end, ROAD, !joined && !start);
    if (end < CELLS) {
      const k = CELLS - 2;
      const d = Math.max(ROAD + 16, floorAt(cam, s, k));
      ctx.quadraticCurveTo(px(cam, s, k, ROAD), py(cam, s, k, ROAD), px(cam, s, k, ROAD + 14), py(cam, s, k, ROAD + 14));
      ctx.lineTo(px(cam, s, k, d), py(cam, s, k, d));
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

function house(ctx: Ctx, h: House, x: number, y: number, u: number, p: Palette) {
  const w = u * h.wide;
  const tall = u * h.tall;
  const x0 = x - w / 2;
  ctx.fillStyle = 'rgba(16,30,30,0.18)';
  ctx.fillRect(x0 - w * 0.22, y - 1.5, w * 1.2, 3);
  const brick = h.style === 'brick';
  const chalet = h.style === 'chalet';
  const walls = brick ? ['#b4604a', '#a5543f', '#c17f62'] : ['#f3ead8', '#e6d5bb', '#dfe0da'];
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
  const onion = chalet && h.church;
  const rise = u * (h.church ? (onion ? 0.5 : 1.7) : chalet ? 0.42 : 0.62);
  const eave = chalet && !h.church ? 0.72 : 0.62;
  if (!h.church) {
    ctx.fillStyle = lit('#8a7263', p);
    ctx.fillRect(x + w * 0.2, y - tall - rise * 0.92, u * 0.13, rise * 0.6);
  }
  const roof = onion ? ['#4d7a6c', '#6b9c8b'] : h.church ? ['#5d6670', '#76818c'] : brick && h.roof ? ['#6b5a47', '#8f7a5e'] : chalet ? ['#5a4436', '#7a6250'] : h.roof ? ['#8b4236', '#a55243'] : ['#a34c36', '#c4654a'];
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

function items(ctx: Ctx, cam: Camera, seg: Segment, p: Palette, unit: number) {
  const limit = (cam.height + unit * 2 - cam.sy(seg.highest)) / cam.ui;
  const from = seg.index * SEG;
  const u = 30 * cam.scale + 4.5 * cam.ui;
  for (const it of seg.items) {
    if (it.d > limit) break;
    const x = cam.sx(it.x) - it.d * cam.ui * SLANT;
    const h = it.size * unit;
    if (x < -h * 2 || x > cam.width + h * 2) continue;
    const k = clamp((it.x - from) / CELL, 0, CELLS - 0.001);
    const i = Math.floor(k);
    const y = cam.sy(seg.heights[i] + (seg.heights[i + 1] - seg.heights[i]) * (k - i)) + it.d * cam.ui;
    if (y - h > cam.height) continue;
    if (it.sprite) drawDecor(ctx, it.sprite, x, y, h);
    else house(ctx, it.house!, x, y, u * it.size, p);
  }
}

function airfield(ctx: Ctx, cam: Camera, world: World, p: Palette, x: number, half: number, clock: number) {
  const y = cam.sy(world.heightAt(x));
  const x0 = cam.sx(x - half);
  const x1 = cam.sx(x + half);
  const u = 26 * cam.scale + 5 * cam.ui;
  const depth = Math.max(7, u * 0.75);
  ctx.fillStyle = lit('#a5d873', p);
  ctx.beginPath();
  ctx.moveTo(x0, y - 1);
  ctx.lineTo(x1, y - 1);
  ctx.lineTo(x1 - depth * 0.6, y + depth);
  ctx.lineTo(x0 - depth * 0.6, y + depth);
  ctx.fill();
  // Mähstreifen
  ctx.fillStyle = lit('#c6ec95', p, 0.4);
  ctx.beginPath();
  const stripes = 18;
  for (let i = 0; i < stripes; i += 2) {
    const a = x0 + ((x1 - x0) * i) / stripes;
    const b = x0 + ((x1 - x0) * (i + 1)) / stripes;
    ctx.moveTo(a, y - 1);
    ctx.lineTo(b, y - 1);
    ctx.lineTo(b - depth * 0.6, y + depth);
    ctx.lineTo(a - depth * 0.6, y + depth);
  }
  ctx.fill();
  ctx.strokeStyle = lit('#5d8b3f', p);
  ctx.lineWidth = Math.max(1, depth * 0.1);
  ctx.beginPath();
  ctx.moveTo(x0 - depth * 0.6, y + depth);
  ctx.lineTo(x1 - depth * 0.6, y + depth);
  ctx.stroke();
  // In der Dämmerung geht die Bahnbefeuerung an.
  const night = p.tintAmount > 0.42;
  ctx.fillStyle = night ? '#ffe7a0' : lit('#ffffff', p);
  const marks = 13;
  for (let i = 0; i <= marks; i++) {
    const mx = x0 + ((x1 - x0) * i) / marks - depth * 0.3;
    if (night) drawGlow(ctx, mx, y + depth * 0.5, u * 0.9, 0.9);
    ctx.fillRect(mx - u * 0.25, y + depth * 0.42, u * 0.5, Math.max(1.4, depth * 0.14));
  }

  // Halle
  const hx = cam.sx(x - half * 0.62);
  ctx.fillStyle = lit('#c9d2d8', p);
  ctx.fillRect(hx - u * 1.5, y - u * 1.1, u * 3, u * 1.1);
  ctx.fillStyle = lit('#7a8c99', p);
  ctx.beginPath();
  ctx.ellipse(hx, y - u * 1.1, u * 1.6, u * 0.55, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = lit('#95a5b0', p);
  ctx.beginPath();
  ctx.ellipse(hx, y - u * 1.1, u * 1.6, u * 0.55, 0, Math.PI * 1.45, 0);
  ctx.lineTo(hx + u * 0.4, y - u * 1.1);
  ctx.fill();
  ctx.fillStyle = lit('#52636f', p);
  ctx.fillRect(hx - u * 0.9, y - u * 0.8, u * 1.8, u * 0.8);
  ctx.strokeStyle = lit('#74858f', p);
  ctx.lineWidth = Math.max(0.6, u * 0.05);
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(hx + i * u * 0.3, y - u * 0.8);
    ctx.lineTo(hx + i * u * 0.3, y);
  }
  ctx.stroke();

  // Windsack
  const wx = cam.sx(x + half * 0.55);
  ctx.strokeStyle = lit('#eef1f2', p);
  ctx.lineWidth = Math.max(1.2, u * 0.08);
  ctx.beginPath();
  ctx.moveTo(wx, y);
  ctx.lineTo(wx, y - u * 2);
  ctx.stroke();
  const flap = Math.sin(clock * 3) * u * 0.14;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = lit(i % 2 ? '#ffffff' : '#ef6a35', p);
    const a = i / 4;
    const b = (i + 1) / 4;
    ctx.beginPath();
    ctx.moveTo(wx + a * u * 1.5, y - u * 2 + a * flap);
    ctx.lineTo(wx + b * u * 1.5, y - u * 1.95 + b * flap);
    ctx.lineTo(wx + b * u * 1.5, y - u * 1.68 + b * flap);
    ctx.lineTo(wx + a * u * 1.5, y - u * 1.5 + a * flap);
    ctx.fill();
  }
}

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

const GROUND = { forest: '#2f5539', ridge: '#7d9a55', village: '#9cba69', heath: '#9a86a0', water: '#6f9fb8' } as const;

export function drawTerrain(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, clock: number): void {
  const deep = cam.height - cam.groundLine;
  const slant = (deep + 60) / cam.scale;
  const from = world.segmentIndex(cam.left - 200);
  const to = world.segmentIndex(cam.right + slant);
  const unit = 62 * cam.scale + 7 * cam.ui;
  prepareDecor(p, unit * (ctx.canvas.width / cam.width));
  const visible: Segment[] = [];
  for (let i = from; i <= to; i++) visible.push(segmentOf(world, seed, i));

  const look = SCENERY[world.region.id];
  const green = look.heath === 'green';
  const meadows = !look.alpine && !look.wooded;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  for (const s of visible) {
    if (s.kind === 'field') {
      for (const f of s.fields) field(ctx, cam, s, f, p);
      for (const k of s.tracks) track(ctx, cam, s, k, p);
      continue;
    }
    band(ctx, cam, s, 0, CELLS, 0, Infinity, lit(s.kind === 'heath' && green ? '#93a95f' : s.kind === 'water' ? '#8fae62' : s.kind === 'ridge' && look.wooded ? '#3f6440' : GROUND[s.kind], p));
    if (s.kind === 'ridge' && look.alpine) mountain(ctx, cam, s, seed, p);
    if (s.kind === 'heath') zones(ctx, cam, s, seed, p, green ? [['#a3b566', 5, 26], ['#8aa05a', 34, 60], ['#768f50', 100, 110]] : [['#a87fae', 5, 26], ['#93709c', 34, 60], ['#7f6a80', 100, 110]]);
    if (s.kind === 'water') openWater(ctx, cam, s, world, p, seed, clock);
    if (s.kind === 'ridge' && look.wooded) zones(ctx, cam, s, seed, p, [['#36593b', 6, 34], ['#2d4f36', 60, 80]]);
    if (s.kind === 'ridge' && meadows) zones(ctx, cam, s, seed, p, [['#6c8a4d', 6, 34], ['#5d7b48', 40, 70], ['#506e43', 105, 110]]);
    if (s.kind === 'ridge' && meadows) {
      const meadow: Field = { a: 0, b: CELLS, d0: 0, d1: Infinity, crop: 'pasture', color: '' };
      rows(ctx, cam, s, meadow, 5, 11, 1.3, lit('#a9c272', p), 0.32, [11, 47]);
      rows(ctx, cam, s, meadow, 10, 13, 1.5, lit('#3f5c38', p), 0.3, [8, 83]);
    }
    if (s.kind === 'village') zones(ctx, cam, s, seed, p, [['#8dae5d', 8, 22], ['#80a354', 44, 60]]);
    for (const f of s.fields) field(ctx, cam, s, f, p);
  }
  if (look.cliffs) for (const s of visible) cliffs(ctx, cam, s, seed, p, look.cliffs);
  for (const s of visible) if (s.lake) lakeSurface(ctx, cam, world, s.lake, p, seed, clock);
  roads(ctx, cam, world, p, seed, from, to, clock);

  // Dunst an der Geländelinie, satter Vordergrund
  const depth = ctx.createLinearGradient(0, cam.groundLine - 40 * cam.ui, 0, cam.height);
  depth.addColorStop(0, css(p.skyLow, 0.16));
  depth.addColorStop(0.45, css(p.skyLow, 0));
  depth.addColorStop(0.55, 'rgba(18,40,44,0)');
  depth.addColorStop(1, 'rgba(18,40,44,0.2)');
  ctx.fillStyle = depth;
  ctx.beginPath();
  visible.forEach((s, i) => trace(ctx, cam, s, 0, CELLS, 0, i === 0));
  ctx.lineTo(cam.width + 20, cam.height + 20);
  ctx.lineTo(-20, cam.height + 20);
  ctx.fill();
  // Helle Kante, damit die Höhe des Bodens immer klar zu erkennen ist
  ctx.strokeStyle = css(p.cloudLight, 0.35);
  ctx.lineWidth = 1.2 * cam.ui;
  ctx.beginPath();
  visible.forEach((s, i) => trace(ctx, cam, s, 0, CELLS, 0, i === 0));
  ctx.stroke();

  const spacing = TUNING.world.airfieldSpacing;
  for (let n = Math.max(0, Math.floor(cam.left / spacing) - 1); n <= Math.ceil(cam.right / spacing) + 1; n++) {
    const f = world.airfield(n);
    if (f.x + f.halfLength > cam.left - 200 && f.x - f.halfLength < cam.right + 200) airfield(ctx, cam, world, p, f.x, f.halfLength, clock);
  }
  drawSights(ctx, cam, world, p, unit);
  for (const s of visible) items(ctx, cam, s, p, unit);
}
