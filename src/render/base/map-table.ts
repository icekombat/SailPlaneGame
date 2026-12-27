/*
 * Der Kartentisch aus der Nähe: Holzplatte im Freien, darauf die gefaltete Deutschlandkarte
 * und was sonst so herumliegt. Gemalt wird nur, wenn sich die Größe ändert.
 */
import type { Custom, SliderKey, Step } from '../../air/custom';
import type { WeatherKind } from '../../air/weather';
import { hash } from '../../core/random';
import { overlaps, type Box } from '../../ui/flags';
import { BORDER, RIVERS, type Line } from './germany-shape';
import type { Ctx } from './stage';

type Geo = (lon: number, lat: number) => [number, number];
type XY = readonly [number, number];

const rnd = (i: number, k: number) => hash(9137, i, k);
const TAU = Math.PI * 2;

function trace(ctx: Ctx, points: readonly XY[], close = true): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

function dot(ctx: Ctx, x: number, y: number, r: number, color: string | CanvasGradient, ry = r, turn = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, turn, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function linear(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function soft(ctx: Ctx, x: number, y: number, r: number, inner: string, outer: string): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  return g;
}

/** Schlagschatten für alles, was als Nächstes gefüllt wird. Die Sonne steht rechts oben. */
function raise(ctx: Ctx, height: number, alpha = 0.4): void {
  const k = ctx.getTransform().a;
  ctx.shadowColor = `rgba(45,22,6,${alpha})`;
  ctx.shadowBlur = height * 2.2 * k;
  ctx.shadowOffsetX = -height * 0.7 * k;
  ctx.shadowOffsetY = height * k;
}

const flat = (ctx: Ctx) => {
  ctx.shadowColor = 'transparent';
};

// --- Holzplatte -------------------------------------------------------------

function wood(ctx: Ctx, width: number, height: number): void {
  const plank = Math.min(170, Math.max(82, height / 5.3));
  const tones = ['#a9713f', '#9d6737', '#b07a46', '#a26b3b', '#94602f'];
  for (let i = 0, y = -plank * 0.35; y < height; i++, y += plank) {
    ctx.fillStyle = linear(ctx, 0, y, 0, y + plank, tones[i % tones.length], tones[(i + 2) % tones.length]);
    ctx.fillRect(0, y, width, plank);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, width, plank);
    ctx.clip();
    const knot: XY = [width * rnd(i, 1), y + plank * (0.3 + 0.4 * rnd(i, 2))];
    // Maserung: lange Wellenlinien, die um das Astloch herumlaufen
    for (let j = 0; j < plank / 4.5; j++) {
      const base = y + rnd(i * 97 + j, 3) * plank;
      const [wave, amp, phase] = [180 + 380 * rnd(i * 97 + j, 4), 1 + 5 * rnd(i, 5), rnd(i * 97 + j, 6) * TAU];
      ctx.beginPath();
      for (let x = -10; x <= width + 10; x += 14) {
        const near = Math.exp(-(((x - knot[0]) / 70) ** 2));
        const push = near * (base < knot[1] ? -1 : 1) * Math.max(0, 16 - Math.abs(base - knot[1]) * 0.4);
        const yy = base + Math.sin((x / wave) * TAU + phase) * amp + Math.sin(x / 57 + phase * 3) * 0.8 + push;
        x < 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      const dark = rnd(i * 97 + j, 7) < 0.72;
      ctx.strokeStyle = dark ? `rgba(78,40,14,${0.1 + 0.22 * rnd(i * 97 + j, 8)})` : `rgba(255,214,160,${0.08 + 0.12 * rnd(j, 9)})`;
      ctx.lineWidth = 0.6 + 1.8 * rnd(i * 97 + j, 10) ** 2;
      ctx.stroke();
    }
    for (let ring = 4; ring >= 0; ring--) dot(ctx, knot[0], knot[1], 5 + ring * 4, ring ? `rgba(70,34,12,${0.14})` : '#4f2b12', 2.5 + ring * 1.7);
    ctx.restore();
    // Fuge und Stoß
    ctx.fillStyle = 'rgba(40,18,4,0.6)';
    ctx.fillRect(0, y - 1.5, width, 3);
    ctx.fillStyle = 'rgba(255,220,170,0.25)';
    ctx.fillRect(0, y + 1.5, width, 1.5);
    const joint = width * (0.1 + 0.8 * rnd(i, 11));
    ctx.fillStyle = 'rgba(40,18,4,0.45)';
    ctx.fillRect(joint, y, 2.5, plank);
    for (const dy of [0.22, 0.78]) {
      for (const dx of [-13, 14]) {
        dot(ctx, joint + dx, y + plank * dy, 3.2, '#3b2413');
        dot(ctx, joint + dx + 0.8, y + plank * dy - 0.8, 1.3, 'rgba(255,225,180,0.5)');
      }
    }
  }
}

// --- Karte ------------------------------------------------------------------

const NORTH_SEA: Line = [
  [2, 51.6], [3.6, 51.5], [4.1, 52.0], [4.7, 52.9], [5.2, 53.4], [6.2, 53.45], [7.05, 53.6], [8.0, 53.72], [8.2, 53.45], [8.5, 53.55], [8.7, 53.88], [9.1, 53.88],
  [8.85, 54.1], [9.0, 54.45], [8.65, 54.9], [8.15, 55.5], [8.1, 58], [2, 58],
];
const BALTIC: Line = [
  [9.45, 54.83], [10.0, 54.5], [10.2, 54.42], [11.1, 54.4], [10.85, 54.0], [11.5, 54.05], [12.1, 54.2], [12.5, 54.45], [13.4, 54.67], [13.7, 54.3], [14.2, 53.9],
  [15.4, 54.15], [17, 54.6], [19, 54.8], [19, 58], [10.7, 58], [10.2, 56.2], [9.55, 55.5], [9.7, 55.1],
];
/** Zerfranst eine gezeichnete Küste, damit sie nicht wie mit dem Lineal aussieht. */
function rough(line: readonly XY[], amount: number, depth = 3): XY[] {
  let points = [...line];
  for (let d = 0; d < depth; d++, amount *= 0.55) {
    points = points.flatMap((a, i): XY[] => {
      const b = points[(i + 1) % points.length];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const push = (rnd(i + d * 977, 15) - 0.5) * Math.min(amount, Math.hypot(dx, dy) * 0.4);
      const len = Math.hypot(dx, dy) || 1;
      return [a, [(a[0] + b[0]) / 2 - (dy / len) * push, (a[1] + b[1]) / 2 + (dx / len) * push]];
    });
  }
  return points;
}

const ISLES: readonly Line[] = [
  [[11.0, 55.7], [11.2, 55.25], [11.75, 55.2], [11.9, 54.95], [12.15, 55.05], [12.1, 55.3], [12.45, 55.35], [12.2, 55.55], [12.6, 55.7], [12.1, 56.05], [11.7, 55.75], [11.35, 55.95]],
  [[9.9, 55.5], [9.95, 55.25], [10.3, 55.2], [10.6, 55.05], [10.8, 55.3], [10.6, 55.6], [10.25, 55.5]],
  [[11.0, 54.85], [11.15, 54.7], [11.55, 54.75], [11.9, 54.65], [12.1, 54.85], [11.7, 54.9], [11.2, 54.95]],
  [[13.15, 54.55], [13.25, 54.35], [13.45, 54.4], [13.7, 54.3], [13.65, 54.45], [13.45, 54.55], [13.6, 54.65], [13.35, 54.68]],
];
const MORE_RIVERS: readonly Line[] = [
  // Weser, Main, Neckar, Mosel, Oder, Inn, Isar, Ems
  [[9.65, 51.42], [9.4, 51.8], [9.0, 52.3], [9.1, 52.9], [8.8, 53.08], [8.5, 53.5]],
  [[11.9, 50.1], [11.0, 50.0], [10.2, 50.05], [9.9, 49.8], [9.4, 49.9], [9.0, 50.1], [8.25, 50.0]],
  [[8.6, 48.1], [9.2, 48.55], [9.2, 49.1], [8.5, 49.5]],
  [[6.3, 49.3], [6.65, 49.75], [7.1, 50.0], [7.6, 50.35]],
  [[14.7, 50.9], [15.0, 51.5], [14.7, 52.1], [14.6, 52.5], [14.15, 52.85], [14.4, 53.2], [14.25, 53.75]],
  [[11.4, 47.3], [12.1, 47.85], [12.8, 48.2], [13.45, 48.55]],
  [[11.25, 47.45], [11.57, 48.15], [12.2, 48.45], [13.0, 48.8]],
  [[7.4, 52.2], [7.3, 52.7], [7.4, 53.2], [7.0, 53.35]],
];
const LAKES: ReadonlyArray<readonly [number, number, number, number]> = [
  [12.68, 53.4, 0.2, 0.1], [12.2, 53.48, 0.08, 0.1], [13.1, 53.3, 0.12, 0.06], [11.4, 53.7, 0.05, 0.12], [9.35, 47.63, 0.3, 0.07], [12.45, 47.87, 0.13, 0.07], [11.33, 47.92, 0.04, 0.14], [9.33, 52.45, 0.1, 0.07],
];
/** Berge: Mitte, Ausdehnung, Höhe der Zacken und Zahl */
const RANGES: ReadonlyArray<readonly [lon: number, lat: number, dLon: number, dLat: number, high: number, count: number]> = [
  [11.2, 47.3, 3.6, 0.2, 1.25, 26], [13.6, 47.2, 1.8, 0.25, 1.35, 9], [8.4, 47.0, 2.2, 0.25, 1.2, 10],
  [8.15, 48.2, 0.25, 0.5, 0.85, 11], [9.4, 48.45, 0.7, 0.14, 0.55, 8], [10.62, 51.75, 0.35, 0.14, 0.95, 7],
  [9.95, 50.48, 0.25, 0.16, 0.65, 5], [6.95, 50.3, 0.38, 0.2, 0.55, 8], [8.6, 52.05, 0.5, 0.1, 0.45, 7],
  [13.2, 49.05, 0.45, 0.22, 0.75, 7], [12.9, 50.45, 0.75, 0.1, 0.65, 8], [14.2, 50.9, 0.2, 0.08, 0.6, 4],
  [10.9, 50.65, 0.55, 0.18, 0.6, 7], [8.2, 51.15, 0.45, 0.14, 0.5, 6], [7.6, 49.5, 0.45, 0.2, 0.45, 5],
];

function chart(ctx: Ctx, paper: Box, geo: Geo): void {
  const points = (line: Line) => line.map(([lon, lat]) => geo(lon, lat));
  // Ein Grad nach Norden in Bildpunkten, daran hängen alle Strichstärken.
  const deg = geo(10, 50)[1] - geo(10, 51)[1];
  const u = deg / 60;
  ctx.fillStyle = '#ece5c9';
  ctx.fillRect(paper.x, paper.y, paper.w, paper.h);
  // Felder der Nachbarländer nur angedeutet
  for (let i = 0; i < 90; i++) {
    dot(ctx, paper.x + paper.w * rnd(i, 20), paper.y + paper.h * rnd(i, 21), (8 + 26 * rnd(i, 22)) * u, i % 2 ? 'rgba(184,190,130,0.16)' : 'rgba(214,190,140,0.18)', (6 + 14 * rnd(i, 23)) * u, rnd(i, 24) * 3);
  }

  // Meer mit hellem Saum an der Küste
  for (const sea of [NORTH_SEA, BALTIC]) {
    const coast = rough(points(sea), 9 * u);
    trace(ctx, coast);
    ctx.fillStyle = '#b5d6da';
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (const [wide, color] of [[14, 'rgba(232,244,240,0.5)'], [6, 'rgba(240,250,246,0.7)']] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = wide * u;
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#6c98a6';
    ctx.lineWidth = Math.max(0.8, 1.1 * u);
    ctx.stroke();
  }
  for (const isle of ISLES) {
    trace(ctx, rough(points(isle), 7 * u));
    ctx.fillStyle = '#e9e2c4';
    ctx.fill();
    ctx.strokeStyle = '#6c98a6';
    ctx.lineWidth = Math.max(0.6, 0.9 * u);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(92,134,148,0.55)';
  ctx.lineWidth = Math.max(0.8, 1.1 * u);
  for (const [lon, lat] of [[6.4, 54.4], [7.4, 54.1], [6.2, 53.95], [7.7, 54.75], [12.4, 54.85], [13.9, 54.75], [14.6, 54.45], [5.2, 54.1]] as const) {
    const [x, y] = geo(lon, lat);
    ctx.beginPath();
    for (let k = -1; k < 1; k++) ctx.arc(x + (k + 0.5) * 9 * u, y, 4.5 * u, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  // Deutschland: breiter rosa Rand wie im Atlas, darin die Landschaft
  const land = points(BORDER);
  trace(ctx, land);
  ctx.strokeStyle = 'rgba(214,120,96,0.3)';
  ctx.lineWidth = 11 * u;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#d6e0ac';
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Flach im Norden, wärmer zum Süden hin
  ctx.fillStyle = linear(ctx, 0, geo(10, 55)[1], 0, geo(10, 47.3)[1], 'rgba(196,224,170,0.55)', 'rgba(240,226,160,0.35)', 'rgba(222,196,130,0.5)');
  ctx.fillRect(paper.x, paper.y, paper.w, paper.h);
  for (let i = 0; i < 130; i++) {
    const [x, y] = geo(6 + 9 * rnd(i, 30), 47.3 + 7.6 * rnd(i, 31));
    dot(ctx, x, y, (4 + 12 * rnd(i, 32)) * u, ['rgba(240,230,160,0.35)', 'rgba(160,190,110,0.28)', 'rgba(222,208,150,0.3)'][i % 3], (3 + 8 * rnd(i, 33)) * u, rnd(i, 34) * 3);
  }
  ctx.restore();
  trace(ctx, land);
  ctx.strokeStyle = '#96604a';
  ctx.lineWidth = Math.max(1, 1.5 * u);
  ctx.setLineDash([7 * u, 2.5 * u, 1.5 * u, 2.5 * u]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Höhen als braune Schatten
  for (const [lon, lat, dLon, dLat] of RANGES) {
    const [x, y] = geo(lon, lat);
    const r = Math.max(dLon * 0.63, dLat) * deg * 1.25;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, Math.max(0.35, Math.min(1.6, (dLat * 1.5) / (dLon * 0.63))));
    dot(ctx, 0, 0, r, soft(ctx, 0, 0, r, 'rgba(172,128,72,0.5)', 'rgba(172,128,72,0)'));
    ctx.restore();
  }
  // Wälder als kleine Tupfen
  for (const [lon, lat, spread] of [[8.2, 48.2, 0.5], [10.6, 51.75, 0.4], [13.1, 49.0, 0.4], [10.9, 50.65, 0.45], [8.4, 51.1, 0.45], [7.8, 49.3, 0.4], [13.3, 52.1, 0.5], [12.9, 53.2, 0.45], [9.9, 52.9, 0.35]] as const) {
    for (let i = 0; i < 24; i++) {
      const [x, y] = geo(lon + (rnd(i + lon * 40, 40) - 0.5) * spread * 2, lat + (rnd(i + lat * 40, 41) - 0.5) * spread);
      dot(ctx, x, y, 1.9 * u, 'rgba(92,128,74,0.5)');
    }
  }
  const flow = (lines: readonly Line[], wide: number) => {
    ctx.strokeStyle = '#6ea7c6';
    ctx.lineCap = 'round';
    for (const line of lines) {
      const p = points(line);
      // Leicht geschlängelt, Stück für Stück und gegen die Mündung breiter
      ctx.beginPath();
      ctx.moveTo(...p[0]);
      for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
      ctx.lineTo(...p[p.length - 1]);
      ctx.lineWidth = Math.max(0.8, wide * u);
      ctx.stroke();
    }
  };
  flow(RIVERS, 2.4);
  flow(MORE_RIVERS, 1.4);
  for (const [lon, lat, dLon, dLat] of LAKES) {
    const [x, y] = geo(lon, lat);
    dot(ctx, x, y, dLon * 0.63 * deg, '#9ccbd6', dLat * deg, lon === 9.35 ? 0.35 : 0);
    ctx.strokeStyle = '#5f95ac';
    ctx.lineWidth = Math.max(0.6, 0.8 * u);
    ctx.stroke();
  }
  // Gezeichnete Berge: rechts hell, links im Schatten
  RANGES.forEach(([lon, lat, dLon, dLat, high, count], r) => {
    const peaks = Array.from({ length: count }, (_, i) => {
      const along = count > 1 ? i / (count - 1) - 0.5 : 0;
      return geo(lon + along * 2 * dLon + (rnd(r * 50 + i, 50) - 0.5) * 0.16, lat + (rnd(r * 50 + i, 51) - 0.5) * 2 * dLat);
    }).sort((a, b) => a[1] - b[1]);
    peaks.forEach(([x, y], i) => {
      const h = high * (7 + 5 * rnd(r * 50 + i, 52)) * u;
      const w = h * 0.85;
      trace(ctx, [[x - w, y], [x, y - h], [x + w, y]], false);
      ctx.fillStyle = '#d8bb86';
      ctx.fill();
      trace(ctx, [[x - w, y], [x, y - h], [x - w * 0.1, y - h * 0.45], [x + w * 0.15, y]]);
      ctx.fillStyle = '#ab8458';
      ctx.fill();
      trace(ctx, [[x - w, y], [x, y - h], [x + w, y]], false);
      ctx.strokeStyle = '#80603f';
      ctx.lineWidth = Math.max(0.6, 0.9 * u);
      ctx.stroke();
      if (high > 1.2) {
        trace(ctx, [[x - w * 0.3, y - h * 0.7], [x, y - h], [x + w * 0.3, y - h * 0.7], [x + w * 0.05, y - h * 0.62]]);
        ctx.fillStyle = '#fbf8ee';
        ctx.fill();
      }
    });
  });

  // Gradnetz
  ctx.strokeStyle = 'rgba(90,80,60,0.16)';
  ctx.lineWidth = 1;
  for (let lon = 2; lon <= 20; lon += 2) {
    trace(ctx, [geo(lon, 58), geo(lon, 44)], false);
    ctx.stroke();
  }
  for (let lat = 46; lat <= 56; lat += 2) {
    trace(ctx, [geo(0, lat), geo(22, lat)], false);
    ctx.stroke();
  }
  // Meeresnamen wie auf jeder Karte
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 600 ${Math.max(9, 11 * u)}px Georgia, serif`;
  ctx.fillStyle = 'rgba(52,104,122,0.85)';
  for (const [text, lon, lat] of [['Nordsee', 6.9, 54.55], ['Ostsee', 13.2, 55.0]] as const) ctx.fillText(text, ...geo(lon, lat));
}

/** Kompassrose, auf die Karte gedruckt */
function rose(ctx: Ctx, x: number, y: number, r: number): void {
  dot(ctx, x, y - r * 0.12, r * 1.6, soft(ctx, x, y - r * 0.12, r * 1.6, 'rgba(245,239,218,0.97)', 'rgba(245,239,218,0)'));
  ctx.strokeStyle = 'rgba(110,70,45,0.7)';
  ctx.lineWidth = 1;
  for (const k of [0.62, 0.72]) {
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, TAU);
    ctx.stroke();
  }
  for (let i = 7; i >= 0; i--) {
    const [a, long] = [(i * Math.PI) / 4 - Math.PI / 2, i % 2 ? r * 0.55 : r];
    for (const side of [-1, 1]) {
      trace(ctx, [[x, y], [x + Math.cos(a) * long, y + Math.sin(a) * long], [x + Math.cos(a + side * 0.55) * r * 0.2, y + Math.sin(a + side * 0.55) * r * 0.2]]);
      ctx.fillStyle = side < 0 ? (i ? '#7a5236' : '#c4482c') : '#f4ecd6';
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#6d4630';
  ctx.font = `700 ${Math.max(9, r * 0.36)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('N', x, y - r - 1);
}

function map(ctx: Ctx, paper: Box, geo: Geo): void {
  const { x, y, w, h } = paper;
  const ear = Math.min(w, h) * 0.085;
  // Die Ecke unten rechts ist umgeknickt, die Ränder liegen nicht ganz gerade.
  const outline: XY[] = [[x, y + 3], [x + w * 0.33, y], [x + w * 0.67, y + 2.5], [x + w, y], [x + w - 2, y + h * 0.5], [x + w, y + h - ear], [x + w - ear, y + h], [x + w * 0.67, y + h - 2.5], [x + w * 0.33, y + h], [x, y + h - 2], [x + 2, y + h * 0.5]];
  ctx.save();
  raise(ctx, 11, 0.55);
  trace(ctx, outline);
  ctx.fillStyle = '#f3ecd4';
  ctx.fill();
  flat(ctx);
  ctx.clip();
  chart(ctx, paper, geo);

  // Weißer Rand mit Kartenrahmen
  const edge = Math.max(6, Math.min(w, h) * 0.022);
  ctx.strokeStyle = '#f5efda';
  ctx.lineWidth = edge * 2;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = '#5d4a37';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + edge, y + edge, w - 2 * edge, h - 2 * edge);
  ctx.lineWidth = 0.6;
  ctx.strokeRect(x + edge - 3, y + edge - 3, w - 2 * edge + 6, h - 2 * edge + 6);

  if (w > 330) {
    const unit = Math.min(w, h * 0.8) / 520;
    const r = 34 * unit + 6;
    rose(ctx, x + edge + r + 8, y + h - edge - r - 10, r);
    // Maßstab, nur wo er keinem Namen in die Quere kommt
    if (w > 420) {
      const [bx, by, long] = [x + w * 0.68, y + h - edge - 16, geo(1.4, 50)[0] - geo(0, 50)[0]];
      ctx.fillStyle = 'rgba(245,239,218,0.9)';
      ctx.fillRect(bx - 8, by - 17, long + 16, 26);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? '#f5efda' : '#4d3c2d';
        ctx.fillRect(bx + (i * long) / 4, by, long / 4, 4);
      }
      ctx.strokeStyle = '#4d3c2d';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, long, 4);
      ctx.fillStyle = '#4d3c2d';
      ctx.font = `600 ${Math.max(9, 11 * unit)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('100 km', bx + long / 2, by - 2);
    }
  }

  // Falze: Jedes Feld liegt ein wenig anders im Licht.
  const [cols, rows] = [3, 2];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const [px, py, pw, ph] = [x + (i * w) / cols, y + (j * h) / rows, w / cols, h / rows];
      const up = (i + j) % 2 === 0;
      ctx.fillStyle = linear(ctx, px, py, px + pw, py + ph * 0.3, up ? 'rgba(255,253,240,0.2)' : 'rgba(96,70,40,0.13)', up ? 'rgba(96,70,40,0.07)' : 'rgba(255,253,240,0.08)');
      ctx.fillRect(px, py, pw, ph);
    }
  }
  const crease = (x0: number, y0: number, x1: number, y1: number) => {
    const [ox, oy] = x0 === x1 ? [1.4, 0] : [0, 1.4];
    for (const [s, color, wide] of [[0, 'rgba(90,64,36,0.3)', 1.2], [1, 'rgba(255,253,242,0.5)', 1.2]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      trace(ctx, [[x0 + ox * s, y0 + oy * s], [x1 + ox * s, y1 + oy * s]], false);
      ctx.stroke();
    }
  };
  for (let i = 1; i < cols; i++) crease(x + (i * w) / cols, y, x + (i * w) / cols, y + h);
  for (let j = 1; j < rows; j++) crease(x, y + (j * h) / rows, x + w, y + (j * h) / rows);
  // Abgewetzte Kreuzungen und Kanten
  for (let i = 1; i < cols; i++) {
    for (let j = 0; j <= rows; j++) {
      const [px, py] = [x + (i * w) / cols, y + (j * h) / rows];
      dot(ctx, px, py, 9, soft(ctx, px, py, 9, 'rgba(255,250,232,0.55)', 'rgba(255,250,232,0)'));
    }
  }
  // Körnung des Papiers
  for (let i = 0; i < (w * h) / 190; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(110,80,40,0.1)' : 'rgba(255,255,245,0.22)';
    ctx.fillRect(x + w * rnd(i, 60), y + h * rnd(i, 61), 1.2, 1.2);
  }
  // Ein alter Kaffeerand
  const [cx, cy, cr] = [x + w * 0.9, y + h * 0.13, Math.min(w, h) * 0.06];
  ctx.strokeStyle = 'rgba(134,86,40,0.17)';
  for (let i = 0; i < 3; i++) {
    ctx.lineWidth = 2.6 - i * 0.6;
    ctx.beginPath();
    ctx.arc(cx + i, cy - i * 0.7, cr, 0.4 + i * 1.3, 5.2 + i * 0.6);
    ctx.stroke();
  }
  ctx.restore();

  // Umgeknickte Ecke: Rückseite des Blatts
  ctx.save();
  raise(ctx, 5, 0.45);
  ctx.beginPath();
  ctx.moveTo(x + w, y + h - ear);
  ctx.quadraticCurveTo(x + w - ear * 0.25, y + h - ear * 0.8, x + w - ear * 0.92, y + h - ear * 0.95);
  ctx.quadraticCurveTo(x + w - ear * 0.8, y + h - ear * 0.3, x + w - ear, y + h);
  ctx.closePath();
  ctx.fillStyle = linear(ctx, x + w - ear, y + h - ear, x + w - ear * 0.4, y + h - ear * 0.4, '#fdf9ea', '#e3d9ba');
  ctx.fill();
  ctx.restore();
}

// --- Sachen auf dem Tisch ---------------------------------------------------

/** Kaffeebecher auf Untertasse, von schräg oben */
function cup(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  raise(ctx, r * 0.2);
  dot(ctx, x, y, r, '#e9e4d8');
  flat(ctx);
  dot(ctx, x, y, r * 0.82, soft(ctx, x, y, r * 0.82, '#cfc9bb', '#f6f2e8'));
  // Henkel
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c8452f';
  ctx.lineWidth = r * 0.17;
  ctx.beginPath();
  ctx.arc(x + r * 0.56, y + r * 0.26, r * 0.24, -1.3, 2.1);
  ctx.stroke();
  raise(ctx, r * 0.22, 0.45);
  dot(ctx, x, y, r * 0.64, '#d8553a');
  flat(ctx);
  dot(ctx, x, y, r * 0.56, '#f7f1e4');
  dot(ctx, x, y, r * 0.49, soft(ctx, x - r * 0.15, y - r * 0.1, r * 0.66, '#7a4a27', '#3c2010'));
  ctx.strokeStyle = 'rgba(232,190,140,0.55)';
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.43, 2.2, 3.9);
  ctx.stroke();
  // Spiegelung des Himmels und Dampf
  dot(ctx, x + r * 0.2, y - r * 0.2, r * 0.13, 'rgba(255,255,255,0.3)', r * 0.07, 0.7);
  ctx.strokeStyle = 'rgba(255,250,240,0.3)';
  ctx.lineWidth = r * 0.07;
  for (const [dx, lift] of [[-0.14, 1], [0.18, 0.75]] as const) {
    ctx.beginPath();
    ctx.moveTo(x + dx * r, y - r * 0.15);
    ctx.bezierCurveTo(x + (dx - 0.3) * r, y - r * 0.55 * lift, x + (dx + 0.28) * r, y - r * 0.85 * lift, x + (dx - 0.05) * r, y - r * 1.3 * lift);
    ctx.stroke();
  }
  ctx.restore();
}

/** Messingkompass */
function compass(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  // Öse mit Ring
  ctx.strokeStyle = '#a8812f';
  ctx.lineWidth = r * 0.11;
  ctx.beginPath();
  ctx.arc(x - r * 0.86, y - r * 0.86, r * 0.22, 0, TAU);
  ctx.stroke();
  raise(ctx, r * 0.22, 0.5);
  dot(ctx, x, y, r, linear(ctx, x + r, y - r, x - r, y + r, '#fbe7a8', '#c59a3f', '#7d5a1c'));
  flat(ctx);
  dot(ctx, x, y, r * 0.84, '#6f4f17');
  dot(ctx, x, y, r * 0.79, soft(ctx, x, y, r * 0.79, '#fffaf0', '#e8dcc0'));
  ctx.strokeStyle = '#4a3a24';
  for (let i = 0; i < 32; i++) {
    const [a, inner] = [(i * TAU) / 32, i % 4 ? 0.7 : 0.62];
    ctx.lineWidth = i % 4 ? 0.7 : 1.3;
    trace(ctx, [[x + Math.cos(a) * r * inner, y + Math.sin(a) * r * inner], [x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76]], false);
    ctx.stroke();
  }
  ctx.fillStyle = '#4a3a24';
  ctx.font = `700 ${r * 0.2}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ['N', 'O', 'S', 'W'].forEach((t, i) => ctx.fillText(t, x + Math.sin((i * Math.PI) / 2) * r * 0.47, y - Math.cos((i * Math.PI) / 2) * r * 0.47));
  ctx.translate(x, y);
  ctx.rotate(0.55);
  raise(ctx, 2, 0.4);
  for (const [dir, color] of [[-1, '#c4402a'], [1, '#35506b']] as const) {
    trace(ctx, [[-r * 0.09, 0], [0, dir * r * 0.66], [r * 0.09, 0]]);
    ctx.fillStyle = color;
    ctx.fill();
  }
  dot(ctx, 0, 0, r * 0.07, '#d7ab4c');
  flat(ctx);
  ctx.rotate(-0.55);
  // Glas
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = r * 0.06;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, -1.25, -0.2);
  ctx.stroke();
  ctx.restore();
}

function pencil(ctx: Ctx, x: number, y: number, long: number, turn: number): void {
  const t = Math.max(7, long * 0.06);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.translate(-long / 2, 0);
  raise(ctx, 4, 0.5);
  trace(ctx, [[0, -t / 2], [long * 0.86, -t / 2], [long, 0], [long * 0.86, t / 2], [0, t / 2]]);
  ctx.fillStyle = '#d99a1e';
  ctx.fill();
  flat(ctx);
  for (const [i, color] of ['#ffd45a', '#efb12d', '#c98a14'].entries()) {
    ctx.fillStyle = color;
    ctx.fillRect(long * 0.1, -t / 2 + (i * t) / 3, long * 0.76, t / 3);
  }
  trace(ctx, [[long * 0.86, -t / 2], [long, 0], [long * 0.86, t / 2], [long * 0.88, t / 6], [long * 0.86, 0], [long * 0.88, -t / 6]]);
  ctx.fillStyle = '#e9c79a';
  ctx.fill();
  trace(ctx, [[long * 0.955, -t * 0.16], [long, 0], [long * 0.955, t * 0.16]]);
  ctx.fillStyle = '#2f2b28';
  ctx.fill();
  ctx.fillStyle = '#b9c0c4';
  ctx.fillRect(long * 0.05, -t / 2, long * 0.06, t);
  ctx.fillStyle = '#d9707a';
  ctx.fillRect(0, -t / 2, long * 0.05, t);
  ctx.restore();
}

/** Legt die Sachen dorthin, wo nichts anderes liegt. */
function things(ctx: Ctx, width: number, height: number, busy: readonly Box[]): void {
  const taken = [...busy];
  const find = (w: number, h: number, wishX: number, wishY: number): XY | null => {
    let best: XY | null = null;
    let near = Infinity;
    for (let x = w * 0.4; x <= width - w * 0.4; x += 12) {
      for (let y = h * 0.4; y <= height - h * 0.4; y += 12) {
        const away = Math.hypot(x - wishX * width, y - wishY * height);
        if (away >= near) continue;
        const box = { x: x - w / 2, y: y - h / 2, w, h };
        if (taken.some((t) => overlaps(t, box))) continue;
        best = [x, y];
        near = away;
      }
    }
    if (best) taken.push({ x: best[0] - w / 2, y: best[1] - h / 2, w, h });
    return best;
  };
  const u = Math.min(width, height * 1.5);
  // Von groß nach klein, lieber etwas kleiner als gar nicht
  const put = (sizes: number[], ratio: number, wishX: number, wishY: number, draw: (x: number, y: number, size: number) => void) => {
    for (const size of sizes) {
      const at = find(size, size * ratio, wishX, wishY);
      if (at) return draw(at[0], at[1], size);
    }
  };
  put([u * 0.13, u * 0.1, u * 0.08, 46], 1.05, 0.93, 0.93, (x, y, s) => cup(ctx, x, y, s * 0.46));
  put([u * 0.1, u * 0.08, u * 0.064, 40], 1, 0.05, 0.6, (x, y, s) => compass(ctx, x, y, s * 0.42));
  put([u * 0.18, u * 0.14, u * 0.1], 0.3, 0.72, 0.98, (x, y, s) => pencil(ctx, x, y, s * 0.98, -0.16));
}

/** Schatten vom Laub über dem Tisch und warmes Licht von rechts */
function light(ctx: Ctx, width: number, height: number): void {
  const u = Math.max(width, height) / 100;
  ctx.save();
  ctx.filter = `blur(${u * 0.22 * ctx.getTransform().a}px)`;
  for (const [cx, cy, spread, n, seed] of [[0.02, 0, 19, 130, 70], [0.99, 0.04, 17, 120, 71], [0, 1, 10, 40, 72]] as const) {
    // Spitze Blätter in Büscheln, dazwischen blinzelt die Sonne durch.
    for (let i = 0; i < n; i++) {
      const [a, d] = [rnd(i, seed) * TAU, Math.sqrt(rnd(i, seed + 10)) * spread * u];
      const [x, y, long, turn] = [cx * width + Math.cos(a) * d * 1.3, cy * height + Math.sin(a) * d, u * (1.3 + 1.4 * rnd(i, seed + 20)), rnd(i, seed + 40) * TAU];
      const [lx, ly, wx, wy] = [Math.cos(turn) * long, Math.sin(turn) * long, -Math.sin(turn) * long * 0.75, Math.cos(turn) * long * 0.75];
      ctx.beginPath();
      ctx.moveTo(x - lx, y - ly);
      ctx.quadraticCurveTo(x + wx, y + wy, x + lx, y + ly);
      ctx.quadraticCurveTo(x - wx, y - wy, x - lx, y - ly);
      ctx.fillStyle = 'rgba(34,44,10,0.14)';
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.fillStyle = soft(ctx, width * 0.8, -height * 0.1, Math.max(width, height) * 0.9, 'rgba(255,226,150,0.2)', 'rgba(255,226,150,0)');
  ctx.fillRect(0, 0, width, height);
  const far = Math.hypot(width, height) / 2;
  const dusk = ctx.createRadialGradient(width / 2, height / 2, far * 0.55, width / 2, height / 2, far);
  dusk.addColorStop(0, 'rgba(36,16,4,0)');
  dusk.addColorStop(1, 'rgba(36,16,4,0.45)');
  ctx.fillStyle = dusk;
  ctx.fillRect(0, 0, width, height);
}

/** Der ganze Tisch. `busy` sind die Flächen, auf denen schon Zettel und Knöpfe liegen. */
export function paintTable(ctx: Ctx, width: number, height: number, paper: Box, busy: readonly Box[], geo: Geo): void {
  wood(ctx, width, height);
  map(ctx, paper, geo);
  things(ctx, width, height, [paper, ...busy]);
  light(ctx, width, height);
}

// --- Wetterkarten und Flugbuch ----------------------------------------------

function puff(ctx: Ctx, x: number, y: number, r: number, color = '#ffffff', shade = '#c3d4e4'): void {
  const parts = [[-1.1, 0.15, 0.6], [-0.35, -0.3, 0.85], [0.55, -0.1, 0.72], [1.2, 0.25, 0.45], [0.1, 0.2, 0.8]] as const;
  for (const [dy, fill] of [[0.18, shade], [0, color]] as const) {
    for (const [a, b, k] of parts) dot(ctx, x + a * r, y + (b + dy) * r, r * k, fill, r * k * 0.82);
  }
}

/** Kleines Bild zu einer Wetterlage, 120 × 80 */
export function paintWeather(ctx: Ctx, kind: WeatherKind | 'any'): void {
  const sky = { cumulus: ['#3f8bd0', '#cfe6f2'], blue: ['#1f6fc4', '#a8d2f0'], windy: ['#6c93b8', '#dce6ea'], showers: ['#4a5a78', '#b9c6d0'], any: ['#3f8bd0', '#cfe6f2'] }[kind];
  ctx.fillStyle = linear(ctx, 0, 0, 0, 68, ...sky);
  ctx.fillRect(0, 0, 120, 80);
  const hill = (y: number, color: string, bend: number) => {
    ctx.beginPath();
    ctx.moveTo(0, 80);
    ctx.lineTo(0, y);
    ctx.bezierCurveTo(30, y - bend, 70, y + bend, 120, y - bend * 0.5);
    ctx.lineTo(120, 80);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const sun = (x: number, y: number) => {
    dot(ctx, x, y, 20, soft(ctx, x, y, 20, 'rgba(255,238,170,0.9)', 'rgba(255,238,170,0)'));
    dot(ctx, x, y, 8, '#fff2b0');
  };
  if (kind === 'blue') sun(88, 20);
  if (kind === 'cumulus') {
    sun(102, 14);
    puff(ctx, 34, 28, 14);
    puff(ctx, 84, 40, 10);
  }
  if (kind === 'showers') {
    ctx.strokeStyle = 'rgba(220,235,250,0.8)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 26; i++) {
      const [x, y] = [30 + rnd(i, 80) * 62, 34 + rnd(i, 81) * 28];
      trace(ctx, [[x, y], [x - 4, y + 9]], false);
      ctx.stroke();
    }
    puff(ctx, 58, 24, 20, '#8b98ab', '#59667d');
    puff(ctx, 104, 16, 9);
  }
  hill(62, '#8fb46c', 8);
  hill(72, '#5f8f4e', -5);
  if (kind === 'windy') {
    puff(ctx, 86, 20, 9);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const [x, y, l] of [[8, 18, 40], [20, 32, 52], [58, 45, 36]] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + l, y);
      ctx.arc(x + l, y - 5, 5, Math.PI / 2, -Math.PI * 0.7, true);
      ctx.stroke();
    }
    // Windsack
    ctx.fillStyle = '#6d5138';
    ctx.fillRect(20, 46, 2.5, 30);
    for (let i = 0; i < 4; i++) {
      trace(ctx, [[22 + i * 8, 46 + i * 0.8], [30 + i * 8, 46.8 + i * 0.8], [30 + i * 8, 54.6 - i * 0.2], [22 + i * 8, 56 - i * 0.2]]);
      ctx.fillStyle = i % 2 ? '#fff4e4' : '#ea642c';
      ctx.fill();
    }
  }
  if (kind === 'blue') {
    ctx.strokeStyle = '#1d3550';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (const [x, y, r] of [[30, 26, 9], [52, 40, 6]] as const) {
      ctx.beginPath();
      ctx.moveTo(x - r, y - r * 0.4);
      ctx.quadraticCurveTo(x - r * 0.3, y - r * 0.5, x, y);
      ctx.quadraticCurveTo(x + r * 0.3, y - r * 0.5, x + r, y - r * 0.4);
      ctx.stroke();
    }
  }
  if (kind === 'any') {
    ctx.save();
    trace(ctx, [[70, 0], [120, 0], [120, 80], [46, 80]]);
    ctx.clip();
    ctx.fillStyle = linear(ctx, 0, 0, 0, 80, '#4a5a78', '#aebbc8');
    ctx.fillRect(0, 0, 120, 80);
    puff(ctx, 92, 22, 14, '#8b98ab', '#59667d');
    ctx.restore();
    puff(ctx, 26, 30, 12);
    // Würfel
    ctx.save();
    ctx.translate(62, 45);
    ctx.rotate(-0.2);
    raise(ctx, 3, 0.5);
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.roundRect(-17, -17, 34, 34, 8);
    ctx.fill();
    flat(ctx);
    for (const [x, y] of [[-8, -8], [8, -8], [0, 0], [-8, 8], [8, 8]] as const) dot(ctx, x, y, 3.2, '#c4482c');
    ctx.restore();
  }
}

/** Aufgeschlagenes Flugbuch, 240 × 130 */
export function paintLogbook(ctx: Ctx): void {
  const page = (x: number, dir: 1 | -1) => {
    ctx.beginPath();
    ctx.moveTo(120, 14);
    ctx.quadraticCurveTo(120 + dir * 40, 2, x, 9);
    ctx.lineTo(x, 112);
    ctx.quadraticCurveTo(120 + dir * 40, 106, 120, 120);
    ctx.closePath();
  };
  ctx.save();
  raise(ctx, 6, 0.55);
  ctx.fillStyle = '#7c2f28';
  ctx.beginPath();
  ctx.roundRect(3, 8, 234, 116, 7);
  ctx.fill();
  flat(ctx);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,210,150,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(6, 11, 228, 110);
  for (const [x, dir] of [[10, -1], [230, 1]] as const) {
    // Darunter die übrigen Seiten
    for (let i = 3; i > 0; i--) {
      ctx.save();
      ctx.translate(0, i * 1.6);
      page(x, dir);
      ctx.fillStyle = i % 2 ? '#d9ceae' : '#eee5c9';
      ctx.fill();
      ctx.restore();
    }
    page(x, dir);
    ctx.fillStyle = linear(ctx, 120, 0, x, 0, '#c9bd9a', '#fbf6e4', '#f7f0d9');
    ctx.fill();
  }
  // Links die Spalten mit Einträgen, rechts die Flugspur
  ctx.strokeStyle = 'rgba(70,110,150,0.4)';
  ctx.lineWidth = 0.7;
  for (let y = 28; y <= 100; y += 9) {
    trace(ctx, [[17, y], [110, y + 1.5]], false);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(190,70,50,0.45)';
  for (const x of [38, 64, 88]) {
    trace(ctx, [[x, 21], [x, 104]], false);
    ctx.stroke();
  }
  ctx.strokeStyle = '#2b4368';
  ctx.lineWidth = 0.9;
  for (let row = 0; row < 7; row++) {
    for (const [x, long] of [[19, 15], [42, 17], [68, 15], [92, 12]] as const) {
      ctx.beginPath();
      for (let i = 0; i <= long; i += 2) {
        const y = 25 + row * 9 + Math.sin(i * 1.9 + row * 3 + x) * 1.6 * rnd(row * 9 + i + x, 90);
        i ? ctx.lineTo(x + i, y) : ctx.moveTo(x + i, y);
      }
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#c4482c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(136, 98);
  for (const [cx, cy, x, y] of [[146, 70, 160, 80], [178, 92, 172, 72], [162, 56, 188, 56], [204, 60, 196, 42], [196, 28, 218, 24]] as const) ctx.quadraticCurveTo(cx, cy, x, y);
  ctx.stroke();
  dot(ctx, 136, 98, 3, '#2b4368');
  dot(ctx, 218, 24, 3, '#c4482c');
  // Lesebändchen
  trace(ctx, [[119, 14], [127, 15], [131, 128], [126, 123], [121, 129]]);
  ctx.fillStyle = '#e8662d';
  ctx.fill();
}

// --- Wetterstation ------------------------------------------------------------

function ground(ctx: Ctx, width: number, height: number, top: number): void {
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, top);
  ctx.bezierCurveTo(width * 0.25, top - height * 0.08, width * 0.6, top + height * 0.08, width, top - height * 0.03);
  ctx.lineTo(width, height);
  ctx.fillStyle = '#6f9d57';
  ctx.fill();
}

function updraft(ctx: Ctx, x: number, y: number, long: number, wide: number): void {
  ctx.strokeStyle = '#e8662d';
  ctx.lineWidth = wide;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  trace(ctx, [[x, y], [x, y - long]], false);
  ctx.stroke();
  trace(ctx, [[x - wide * 1.4, y - long + wide * 1.6], [x, y - long], [x + wide * 1.4, y - long + wide * 1.6]], false);
  ctx.stroke();
}

function windsock(ctx: Ctx, x: number, foot: number, high: number, step: number): void {
  ctx.fillStyle = '#6d5138';
  ctx.fillRect(x - 0.8, foot - high, 1.6, high);
  // Schlaff, halb gehoben oder waagerecht
  const turn = [1.25, 0.6, 0.05][step];
  ctx.save();
  ctx.translate(x, foot - high + 2);
  ctx.rotate(turn);
  for (let i = 0; i < 3; i++) {
    trace(ctx, [[i * high * 0.24, -high * 0.13 + i], [(i + 1) * high * 0.24, -high * 0.13 + i + 1], [(i + 1) * high * 0.24, high * 0.13 - i - 1], [i * high * 0.24, high * 0.13 - i]]);
    ctx.fillStyle = i % 2 ? '#fff4e4' : '#ea642c';
    ctx.fill();
  }
  ctx.restore();
}

function gust(ctx: Ctx, x: number, y: number, long: number): void {
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + long, y);
  ctx.arc(x + long, y - 2.5, 2.5, Math.PI / 2, -Math.PI * 0.7, true);
  ctx.stroke();
}

function rainfall(ctx: Ctx, x: number, y: number, wide: number, long: number, drops: number): void {
  ctx.strokeStyle = 'rgba(232,242,252,0.95)';
  ctx.lineWidth = 1;
  for (let i = 0; i < drops; i++) {
    const [dx, dy] = [x - wide / 2 + rnd(i, 84) * wide, y + rnd(i, 85) * long];
    trace(ctx, [[dx, dy], [dx - 2.5, dy + 5]], false);
    ctx.stroke();
  }
}

const skyFill = (ctx: Ctx, width: number, height: number, rain: number, clouds: boolean) => {
  const colors = rain === 2 ? ['#4a5a78', '#b9c6d0'] : !clouds ? ['#1f6fc4', '#a8d2f0'] : ['#3f8bd0', '#cfe6f2'];
  ctx.fillStyle = linear(ctx, 0, 0, 0, height, ...colors);
  ctx.fillRect(0, 0, width, height);
};

/** Bild zu einer Stufe eines Reglers, 48 × 32 */
export function paintStep(ctx: Ctx, key: SliderKey, step: Step): void {
  skyFill(ctx, 48, 32, key === 'rain' ? step : 0, true);
  if (key === 'lift') {
    ground(ctx, 48, 32, 28);
    const arrows = [[24], [16, 32], [11, 24, 37]][step];
    for (const x of arrows) updraft(ctx, x, 27, 11 + step * 6, 2 + step * 0.6);
  } else if (key === 'base') {
    const y = [20, 14, 7][step];
    puff(ctx, 24, y, 7);
    ground(ctx, 48, 32, 28);
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = '#1d3550';
    ctx.lineWidth = 1;
    trace(ctx, [[24, y + 6], [24, 27]], false);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (key === 'wind') {
    ground(ctx, 48, 32, 28);
    windsock(ctx, 14, 29, 22, step);
    if (step) gust(ctx, 24, 17, 14);
    if (step === 2) {
      gust(ctx, 18, 7, 20);
      gust(ctx, 27, 24, 13);
    }
  } else if (key === 'gap') {
    for (const x of [[9, 19, 29, 39], [8, 24, 40], [7, 41]][step]) puff(ctx, x, 13, 4.4);
    ground(ctx, 48, 32, 26);
    ctx.strokeStyle = '#1d3550';
    ctx.lineWidth = 1.2;
    const [a, b] = [[19, 29], [8, 24], [7, 41]][step];
    trace(ctx, [[a, 23], [b, 23]], false);
    ctx.stroke();
    for (const x of [a, b]) {
      trace(ctx, [[x, 20.5], [x, 25.5]], false);
      ctx.stroke();
    }
  } else {
    if (step === 0) dot(ctx, 24, 13, 7, '#fff2b0');
    for (const x of step === 0 ? [] : step === 1 ? [24] : [14, 35]) {
      rainfall(ctx, x, 14, 14, 9, 7);
      puff(ctx, x, 10, 7, '#8b98ab', '#59667d');
    }
    ground(ctx, 48, 32, 28);
  }
}

/** Die kleine Vorschau des Himmels, 240 × 96 */
export function paintSky(ctx: Ctx, { lift, base, wind, gap, rain, clouds }: Custom): void {
  skyFill(ctx, 240, 96, rain, clouds);
  if (rain === 0) {
    dot(ctx, 218, 17, 18, soft(ctx, 218, 17, 18, 'rgba(255,238,170,0.9)', 'rgba(255,238,170,0)'));
    dot(ctx, 218, 17, 7, '#fff2b0');
  }
  // Leewellen: Linsenwolken ganz oben
  if (wind === 2) for (const [x, y, r] of [[150, 9, 22], [96, 14, 15]] as const) dot(ctx, x, y, r, 'rgba(255,255,255,0.85)', r * 0.2);
  const y = [60, 45, 29][base];
  const size = [6, 9, 12][lift];
  const space = [38, 62, 102][gap];
  for (let x = 28; x < 230; x += space) {
    if (clouds) puff(ctx, x, y, size);
    else {
      ctx.strokeStyle = '#1d3550';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x - 6, y - 2);
      ctx.quadraticCurveTo(x - 2, y - 3, x, y);
      ctx.quadraticCurveTo(x + 2, y - 3, x + 6, y - 2);
      ctx.stroke();
    }
    updraft(ctx, x, 80, 6 + lift * 5, 1.4 + lift * 0.5);
  }
  for (const x of rain === 0 ? [] : rain === 1 ? [160] : [66, 178]) {
    rainfall(ctx, x, 32, 40, 44, 24);
    puff(ctx, x, 24, 17, '#8b98ab', '#59667d');
  }
  ground(ctx, 240, 96, 82);
  windsock(ctx, 14, 92, 30, wind);
  if (wind) gust(ctx, 36, 68, 26);
  if (wind === 2) {
    gust(ctx, 90, 74, 34);
    gust(ctx, 150, 64, 30);
  }
}

/** Karte für die Wetterstation: ein Messingbarometer, 120 × 80 */
export function paintStation(ctx: Ctx): void {
  ctx.fillStyle = linear(ctx, 0, 0, 0, 80, '#8a5a30', '#6e4322');
  ctx.fillRect(0, 0, 120, 80);
  dot(ctx, 60, 41, 35, linear(ctx, 25, 6, 95, 76, '#f6dc92', '#b98a2f', '#e8c464'));
  dot(ctx, 60, 41, 28, '#fbf5e2');
  ctx.strokeStyle = '#2a3552';
  ctx.lineWidth = 1.6;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (0.85 + (i / 8) * 1.3);
    trace(ctx, [[60 + Math.cos(a) * 21, 41 + Math.sin(a) * 21], [60 + Math.cos(a) * 26, 41 + Math.sin(a) * 26]], false);
    ctx.stroke();
  }
  puff(ctx, 60, 54, 7, '#8fb4d6', '#5d87ad');
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c4482c';
  trace(ctx, [[60, 41], [74, 27]], false);
  ctx.stroke();
  dot(ctx, 60, 41, 3.5, '#2a3552');
}
