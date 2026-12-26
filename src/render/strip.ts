import type { Camera } from './camera';
import { CELL, CELLS, type Segment } from './landscape';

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

export function band(ctx: Ctx, s: Strip, from: number, to: number, d0: number, d1: number, color: string): void {
  const a = Math.max(from, s.lo);
  const b = Math.min(to, s.hi);
  if (a >= b) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  trace(ctx, s, a, b, d0, true);
  // Einen Hauch überlappen, sonst blitzt es an den Nahtstellen.
  if (Number.isFinite(d1)) {
    ctx.lineTo(px(s, b, d1) + 0.7, py(s, b, d1));
    trace(ctx, s, b, a, d1, false);
  } else {
    ctx.lineTo(px(s, b, d0) + 0.7, py(s, b, d0));
    ctx.lineTo(px(s, b, floorAt(s, b)) + 0.7, s.bottom);
    ctx.lineTo(px(s, a, floorAt(s, a)), s.bottom);
  }
  ctx.fill();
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
      const x = px(s, k, d) + (k === hi ? 0.7 : 0);
      k === lo ? ctx.moveTo(x, py(s, k, d)) : ctx.lineTo(x, py(s, k, d));
    }
    for (let k = hi; k >= lo; k -= last ? hi - lo : 1) {
      const d = last || !next ? floorAt(s, k) : Math.min(floorAt(s, k), next[k] + 2);
      ctx.lineTo(px(s, k, d) + (k === hi ? 0.7 : 0), py(s, k, d));
    }
    if (depth === undefined) return ctx.fill();
    // So gilt derselbe Verlauf für jede Kameraposition, statt in jedem Bild neu zu entstehen.
    ctx.save();
    ctx.translate(px(s, 0, depth), 0);
    ctx.scale(CELLS * s.step, 1);
    ctx.fill();
    ctx.restore();
  });
}
