import type { FlightAnalysis } from '../analysis/analyse';
import { kmAt, type AirKind, type FlightLog } from '../analysis/flight-log';
import type { SegmentKind } from '../analysis/segments';
import { clamp } from '../core/math';
import { km, signed } from './format';

/** Auch bei Farbsehschwäche auf dunklem Grund zu unterscheiden. */
export const SEGMENT_COLORS: Record<SegmentKind, string> = { circle: '#e06a26', line: '#2fae86', glide: '#5b8fe6' };
export const SEGMENT_NAMES: Record<SegmentKind, string> = { circle: 'Kreisen', line: 'Geradeaus getragen', glide: 'Gleiten ohne Aufwind' };
export const SIGHT_COLOR = '#ffd36b';
const LINE_NAMES: Record<AirKind, string> = { thermal: 'Thermik', ridge: 'Hang', street: 'Wolkenstraße', wave: 'Welle', shower: 'Schauerfront' };

export const FONT = "'Segoe UI Variable Display', 'Avenir Next', 'Segoe UI', system-ui, sans-serif";
const INK = 'rgb(255 255 255 / 88%)';
const QUIET = 'rgb(255 255 255 / 72%)';

export interface Flight {
  log: FlightLog;
  analysis: FlightAnalysis;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Abstand der Hilfslinien, damit höchstens `most` davon hineinpassen. */
function niceStep(range: number, most: number): number {
  for (let size = 1; ; size *= 10) for (const n of [1, 2, 5]) if (range / (n * size) <= most) return n * size;
}

const leftOf = (box: Box, font: number) => box.x + font * 3.7;

function scaleX({ log }: Flight, box: Box, font: number) {
  const { points } = log;
  const from = Math.min(log.origin ?? Infinity, points[0].x);
  const to = Math.max(points[points.length - 1].x, from + 1);
  const left = leftOf(box, font);
  const width = box.x + box.w - font * 0.8 - left;
  return { from, to, left, width, at: (x: number) => left + ((x - from) / (to - from)) * width };
}

/** Der Punkt des Flugs, der im Bild am nächsten an dieser Stelle liegt. */
export function pointAt(flight: Flight, box: Box, font: number, px: number): number {
  const { points } = flight.log;
  const { from, to, left, width } = scaleX(flight, box, font);
  const x = from + clamp((px - left) / width, 0, 1) * (to - from);
  let best = 0;
  points.forEach((p, i) => {
    if (Math.abs(p.x - x) < Math.abs(points[best].x - x)) best = i;
  });
  return best;
}

/** Höhe über der Strecke mit Gelände, gefärbt nach dem, was gerade geschah. */
export function drawProfile(ctx: CanvasRenderingContext2D, box: Box, flight: Flight, font: number, cursor: number | null = null): void {
  const { log, analysis } = flight;
  const { points, marks = [] } = log;
  if (points.length < 2) return;
  const X = scaleX(flight, box, font);
  /** Unter dem Gelände ist Platz für Plätze und Wahrzeichen, darunter stehen die Kilometer. */
  const soil = font * 3.1;
  const bottom = box.y + box.h - font * 1.7;
  const top = box.y + font * 1.6;
  let low = Infinity;
  let high = 0;
  for (const p of points) {
    low = Math.min(low, p.ground ?? p.alt);
    high = Math.max(high, p.alt, p.ground ?? 0);
  }
  high = Math.max(high, low + 200);
  const Y = (alt: number) => bottom - soil - ((alt - low) / (high - low)) * (bottom - soil - top);

  ctx.save();
  ctx.font = `500 ${font}px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = ctx.lineCap = 'round';

  // Höhenlinien
  ctx.textAlign = 'right';
  const step = niceStep(high - low, 4);
  for (let alt = Math.ceil(low / step) * step; alt <= high; alt += step) {
    ctx.fillStyle = 'rgb(255 255 255 / 14%)';
    ctx.fillRect(X.left, Math.round(Y(alt)), X.width, 1);
    ctx.fillStyle = QUIET;
    ctx.fillText(String(alt), X.left - font * 0.6, Y(alt));
  }

  drawGround(ctx, flight, X, Y, bottom);

  // Kilometer
  ctx.textAlign = 'center';
  ctx.fillStyle = QUIET;
  const total = (X.to - X.from) / 1000;
  const stepKm = niceStep(Math.max(total, 1), Math.max(2, Math.floor(X.width / (font * 6))));
  for (let k = 0; k <= total; k += stepKm) {
    const x = X.at(X.from + k * 1000);
    if (x < box.x + box.w - font * 1.2) ctx.fillText(k ? String(k) : '0 km', x, bottom + font * 0.95);
  }

  drawTrack(ctx, flight, X.at, Y, font);
  drawMarks(ctx, marks.map((m) => ({ ...m, px: X.at(m.x), py: Y(groundAt(log, m.x)) })), font, bottom - soil, [X.left, box.x + box.w]);
  drawLabels(ctx, flight, X.at, Y, font, X.left);

  // Landung
  const last = points[points.length - 1];
  dot(ctx, X.at(last.x), Y(last.alt), font * 0.36, '#fff');

  if (cursor !== null) {
    const p = points[cursor];
    ctx.fillStyle = 'rgb(255 255 255 / 45%)';
    ctx.fillRect(Math.round(X.at(p.x)), top, 1, bottom - top);
    dot(ctx, X.at(p.x), Y(p.alt), font * 0.42, SEGMENT_COLORS[segmentKindAt(analysis, cursor)]);
  }
  ctx.restore();
}

export const segmentKindAt = ({ segments }: FlightAnalysis, i: number): SegmentKind => (segments.find((s) => i <= s.to) ?? segments[segments.length - 1])?.kind ?? 'glide';

function groundAt({ points }: FlightLog, x: number): number {
  let best = points[0];
  for (const p of points) if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
  return best.ground ?? 0;
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = r * 0.5;
  ctx.strokeStyle = '#14263b';
  ctx.stroke();
}

function drawGround(ctx: CanvasRenderingContext2D, { log }: Flight, X: ReturnType<typeof scaleX>, Y: (alt: number) => number, bottom: number): void {
  if (log.points.every((p) => p.ground === undefined)) return;
  ctx.beginPath();
  ctx.moveTo(X.left, bottom);
  let reached = -Infinity;
  for (const p of log.points) {
    // Beim Kreisen geht es auch zurück, das Gelände gibt es aber nur einmal.
    if (p.ground === undefined || p.x <= reached) continue;
    ctx.lineTo(reached === -Infinity ? X.left : X.at(p.x), Y(p.ground));
    reached = p.x;
  }
  ctx.lineTo(X.at(X.to), bottom);
  ctx.closePath();
  ctx.fillStyle = '#3f5a4c';
  ctx.fill();
}

function drawTrack(ctx: CanvasRenderingContext2D, { log, analysis }: Flight, X: (x: number) => number, Y: (alt: number) => number, font: number): void {
  const { points } = log;
  for (const s of analysis.segments) {
    ctx.beginPath();
    for (let i = s.from; i <= s.to; i++) ctx.lineTo(X(points[i].x), Y(points[i].alt));
    ctx.strokeStyle = SEGMENT_COLORS[s.kind];
    ctx.lineWidth = font * (s.kind === 'glide' ? 0.2 : 0.3);
    ctx.stroke();
  }
}

type PlacedMark = NonNullable<FlightLog['marks']>[number] & { px: number; py: number };

/** Plätze als weiße Bahn mit Nummer, Wahrzeichen als Raute. Jeder Name nur einmal und nur, wo er hinpasst. */
function drawMarks(ctx: CanvasRenderingContext2D, marks: PlacedMark[], font: number, soil: number, [from, to]: [number, number]): void {
  let free = from;
  const named = new Set<string>();
  for (const m of marks) {
    if (m.px > to) continue;
    const r = font * 0.42;
    if (m.kind === 'airfield') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(m.px - font * 0.9, m.py - 1, font * 1.8, font * 0.26);
      const number = m.name.replace(/\D/g, '');
      ctx.fillStyle = INK;
      if (number) ctx.fillText(number, m.px, soil + font * 0.95);
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(m.px, m.py - r * 1.3);
    ctx.lineTo(m.px + r, m.py);
    ctx.lineTo(m.px, m.py + r * 1.3);
    ctx.lineTo(m.px - r, m.py);
    ctx.closePath();
    ctx.fillStyle = SIGHT_COLOR;
    ctx.fill();
    const half = ctx.measureText(m.name).width / 2;
    const x = clamp(m.px, from + half, to - half);
    if (x - half < free || named.has(m.name)) continue;
    named.add(m.name);
    ctx.fillStyle = INK;
    ctx.fillText(m.name, x, soil + font * 2.2);
    free = x + half + font;
  }
}

/** Beschriftet nur, was zählt: tragende Linien und den besten Aufwind. */
function drawLabels(ctx: CanvasRenderingContext2D, { log, analysis }: Flight, X: (x: number) => number, Y: (alt: number) => number, font: number, left: number): void {
  const { points } = log;
  ctx.fillStyle = INK;
  for (const s of analysis.segments) {
    if (s.kind !== 'line' || !s.air) continue;
    const [a, b] = [X(points[s.from].x), X(points[s.to].x)];
    const name = LINE_NAMES[s.air];
    if (b - a < ctx.measureText(name).width * 0.6) continue;
    let peak = -Infinity;
    for (let i = s.from; i <= s.to; i++) peak = Math.max(peak, points[i].alt);
    ctx.fillText(name, (a + b) / 2, Y(peak) - font * 0.95);
  }
  const { best } = analysis;
  const climb = best && analysis.segments.find((s) => s.kind === 'circle' && kmAt(log, points[s.from].x) === best.km);
  // Ein kurzer Hüpfer wäre kaum höher als seine Beschriftung.
  if (!best || !climb || best.gain < 100) return;
  const text = `${signed(best.rate, 1)} m/s`;
  const x = X(points[climb.from].x);
  // Links oben neben einem Aufwind ist immer frei, man kam ja tiefer an.
  const fits = x - ctx.measureText(text).width - font * 1.2 > left;
  ctx.textAlign = fits ? 'right' : 'left';
  ctx.fillText(text, x + font * (fits ? -0.7 : 0.9), Y(points[fits ? climb.to : climb.from].alt) + font * (fits ? 0.6 : 0.2));
}

/** Was an einem Punkt des Flugs los war, zum Ablesen unter dem Bild. */
export function describePoint({ log, analysis }: Flight, i: number): string {
  const p = log.points[i];
  const near = log.marks?.find((m) => m.kind === 'sight' && Math.abs(m.x - p.x) < Math.abs(log.points[log.points.length - 1].x - log.points[0].x) * 0.012);
  return [
    `km ${km(kmAt(log, p.x))}`,
    `${Math.round(p.alt)} m hoch`,
    p.ground === undefined ? '' : `${Math.max(0, Math.round(p.alt - p.ground))} m über Grund`,
    near?.name ?? SEGMENT_NAMES[segmentKindAt(analysis, i)],
  ].filter(Boolean).join(' · ');
}
