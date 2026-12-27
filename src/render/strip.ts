import type { Camera } from './camera';
import { CELL, CELLS, type Segment } from './landscape';
import { sway } from './organic';

/** Der Boden ist schräg von der Seite gesehen: je Pixel Tiefe rückt er so weit nach links. */
export const SLANT = 0.35;
/** So weit über den Bildrand hinaus wird gezeichnet, damit auch beim Wackeln nichts fehlt. */
const MARGIN = 24;

type Ctx = CanvasRenderingContext2D;

/** Ein Geländeabschnitt, wie er in diesem Bild auf dem Bildschirm liegt. */
export interface Strip {
  seg: Segment;
  /** Bildpunkt der ersten Stützstelle und Abstand zur nächsten */
  x0: number;
  step: number;
  /** Bildhöhe der Geländelinie je Stützstelle */
  y: Float32Array;
  ui: number;
  /** Bis hierhin wird nach unten gefüllt */
  bottom: number;
  /** Erste und letzte Stützstelle, die in irgendeiner Tiefe zu sehen ist */
  lo: number;
  hi: number;
}

const pool: Strip[] = [];

/** Rechnet einen Abschnitt für dieses Bild um. `slot` zählt die sichtbaren Abschnitte durch. */
export function stripOf(cam: Camera, seg: Segment, slot: number): Strip {
  const s = (pool[slot] ??= { seg, x0: 0, step: 0, y: new Float32Array(CELLS + 1), ui: 1, bottom: 0, lo: 0, hi: 0 });
  s.seg = seg;
  s.x0 = cam.sx(seg.index * CELLS * CELL);
  s.step = CELL * cam.scale;
  s.ui = cam.ui;
  s.bottom = cam.height + 20;
  const ground = cam.sy(0);
  const { scale } = cam;
  for (let k = 0; k <= CELLS; k++) s.y[k] = ground - seg.heights[k] * scale;
  const slide = (s.bottom - (ground - seg.highest * scale)) * SLANT;
  s.lo = Math.max(0, Math.floor((-MARGIN - s.x0) / s.step));
  s.hi = Math.min(CELLS, Math.ceil((cam.width + MARGIN + slide - s.x0) / s.step));
  return s;
}

/** Bildpunkt über Stützstelle k in Tiefe d. Jede Tiefe ist eine verschobene Kopie der Geländelinie. */
export const px = (s: Strip, k: number, d: number) => s.x0 + k * s.step - d * s.ui * SLANT;
export const py = (s: Strip, k: number, d: number) => s.y[k] + d * s.ui;
/** Tiefe, in der Stützstelle k den unteren Bildrand erreicht */
export const floorAt = (s: Strip, k: number) => (s.bottom - s.y[k]) / s.ui;

export function trace(ctx: Ctx, s: Strip, a: number, b: number, d: number, move: boolean): void {
  const step = a < b ? 1 : -1;
  if (move) ctx.moveTo(px(s, a, d), py(s, a, d));
  else ctx.lineTo(px(s, a, d), py(s, a, d));
  for (let k = a; k !== b; ) {
    k += step;
    ctx.lineTo(px(s, k, d), py(s, k, d));
  }
}

/**
 * Seitenkante an Stützstelle k, von Tiefe d0 bis d1. Sie verläuft geschwungen,
 * und beide Nachbarn rechnen dieselbe Linie aus, damit keine Lücke bleibt.
 */
export function side(ctx: Ctx, s: Strip, k: number, d0: number, d1: number, over: number): void {
  const id = s.seg.index * CELLS + k;
  const scale = s.step / CELL;
  const steps = Math.max(2, Math.min(14, Math.ceil(Math.abs(d1 - d0) / 16)));
  for (let n = 0; n <= steps; n++) {
    const d = d0 + ((d1 - d0) * n) / steps;
    ctx.lineTo(px(s, k, d) + sway(id, d) * scale + over, py(s, k, d));
  }
}

export function band(ctx: Ctx, s: Strip, from: number, to: number, d0: number, d1: number, color: string): void {
  if (!bandPath(ctx, s, from, to, d0, d1)) return;
  ctx.fillStyle = color;
  ctx.fill();
}

/** Umriss eines Streifens Boden. false, wenn davon nichts zu sehen ist. */
export function bandPath(ctx: Ctx, s: Strip, from: number, to: number, d0: number, d1: number): boolean {
  const a = Math.max(from, s.lo);
  const b = Math.min(to, s.hi);
  if (a >= b) return false;
  ctx.beginPath();
  trace(ctx, s, a, b, d0, true);
  // Einen Hauch überlappen, sonst blitzt es an den Nahtstellen.
  const far = Number.isFinite(d1) ? d1 : null;
  side(ctx, s, b, d0, far ?? floorAt(s, b), 0.8);
  if (far !== null) trace(ctx, s, b, a, far, false);
  side(ctx, s, a, far ?? floorAt(s, a), d0, 0);
  return true;
}

/** Schicht am Hang: Farbe oder Verlauf und die Tiefe, in der sie je Stützstelle beginnt */
export interface Layer {
  fill: string | CanvasGradient;
  from: Float32Array | null;
  /** Ein Verlauf läuft von 0 bis 1 über den Abschnitt, verschoben auf diese Tiefe. */
  depth?: number;
}

/**
 * Schichten übereinander, jede bis zum unteren Bildrand gedacht. Gemalt wird nur,
 * was die nächste nicht ohnehin verdeckt. `null` heißt: beginnt an der Geländelinie.
 */
export function layers(ctx: Ctx, s: Strip, list: readonly Layer[]): void {
  const { lo, hi } = s;
  if (lo >= hi) return;
  list.forEach(({ fill, from, depth }, n) => {
    const next = list[n + 1]?.from;
    const last = n === list.length - 1;
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let k = lo; k <= hi; k++) {
      const d = from ? Math.min(floorAt(s, k), from[k]) : 0;
      k === lo ? ctx.moveTo(px(s, k, d), py(s, k, d)) : ctx.lineTo(px(s, k, d), py(s, k, d));
    }
    const below = (k: number) => (last || !next ? floorAt(s, k) : Math.min(floorAt(s, k), next[k] + 2));
    const above = (k: number) => (from ? Math.min(floorAt(s, k), from[k]) : 0);
    side(ctx, s, hi, above(hi), below(hi), 0.8);
    if (!last) for (let k = hi - 1; k > lo; k--) ctx.lineTo(px(s, k, below(k)), py(s, k, below(k)));
    side(ctx, s, lo, below(lo), above(lo), 0);
    if (depth === undefined) return ctx.fill();
    // So gilt derselbe Verlauf für jede Kameraposition, statt in jedem Bild neu zu entstehen.
    ctx.save();
    ctx.translate(px(s, 0, depth), 0);
    ctx.scale(CELLS * s.step, 1);
    ctx.fill();
    ctx.restore();
  });
}
