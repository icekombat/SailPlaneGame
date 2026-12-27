import { hash } from '../core/random';
import type { Camera } from './camera';
import { CELLS, type Field } from './landscape';
import { dip, wayDepth } from './organic';
import { css, lit, mix, type Palette } from './palette';
import { floorAt, px, py, side, type Strip } from './strip';

type Ctx = CanvasRenderingContext2D;

/** Punkt auf der geschwungenen Längsgrenze in Tiefe `d` über Stützstelle k */
function along(ctx: Ctx, s: Strip, k: number, d: number, move: boolean) {
  const at = Math.min(floorAt(s, k), d + dip(s.seg.index * CELLS + k, d));
  if (move) ctx.moveTo(px(s, k, at), py(s, k, at));
  else ctx.lineTo(px(s, k, at), py(s, k, at));
}

/** Der Umriss eines Felds mit unregelmäßigen Rändern. false, wenn davon nichts zu sehen ist. */
export function outline(ctx: Ctx, s: Strip, f: Field): boolean {
  const a = Math.max(f.a, s.lo);
  const b = Math.min(f.b, s.hi);
  if (a >= b) return false;
  const near = Number.isFinite(f.d1) ? f.d1 : null;
  ctx.beginPath();
  along(ctx, s, a, f.d0, true);
  for (let k = a + 1; k <= b; k++) along(ctx, s, k, f.d0, false);
  const end = (k: number) => (near === null ? floorAt(s, k) : near + dip(s.seg.index * CELLS + k, near));
  side(ctx, s, b, f.d0 + dip(s.seg.index * CELLS + b, f.d0), end(b), 0.8);
  if (near !== null) for (let k = b - 1; k > a; k--) along(ctx, s, k, near, false);
  side(ctx, s, a, end(a), f.d0 + dip(s.seg.index * CELLS + a, f.d0), 0);
  ctx.closePath();
  return true;
}

/** Fahrspuren: zwei schmale Bänder, die sich leicht schlängeln */
function lanes(ctx: Ctx, cam: Camera, s: Strip, f: Field, d: number, color: string) {
  const a = Math.max(f.a, s.lo);
  const b = Math.min(f.b, s.hi);
  if (a >= b) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.9 * cam.ui * (1 + d / 160);
  ctx.beginPath();
  for (const lane of [0, 4.2 * (1 + d / 160)]) {
    for (let k = a; k <= b; k += 1) {
      const id = s.seg.index * CELLS + k;
      const at = d + lane + 2.4 * Math.sin(id * 0.23 + d);
      if (k === a) ctx.moveTo(px(s, k, at), py(s, k, at));
      else ctx.lineTo(px(s, k, at), py(s, k, at));
    }
  }
  ctx.stroke();
}

/**
 * Malt Verlauf, Fahrspuren und Raine eines Felds. `marks` zeichnet dazwischen die Furchen.
 * Was davon über den geschwungenen Rand steht, decken der Rain und das nächste Feld zu.
 * Ein Zuschnitt auf den Umriss wäre am Handy zu teuer.
 */
export function paintField(ctx: Ctx, cam: Camera, s: Strip, f: Field, p: Palette, marks: (inner: Field) => void): void {
  if (!outline(ctx, s, f)) return;
  const k = Math.min(s.hi, Math.max(s.lo, (f.a + f.b) >> 1));
  const top = s.y[k] + f.d0 * cam.ui;
  const bottom = Math.min(cam.height + 10, Number.isFinite(f.d1) ? s.y[k] + f.d1 * cam.ui : cam.height + 10);
  const base = lit(f.color, p);
  if (bottom - top > 14) {
    // Hinten heller und dunstiger, vorn satter
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    const tone = hash(1931, s.seg.index * 8 + f.a + Math.round(f.d0), 1);
    g.addColorStop(0, base);
    g.addColorStop(0.18, css(mix(rgb(base), p.skyLow, 0.09 + 0.08 * tone)));
    g.addColorStop(1, css(mix(rgb(base), [46, 62, 40], 0.1 + 0.1 * tone)));
    ctx.fillStyle = g;
  } else ctx.fillStyle = base;
  ctx.fill();
  // Rain rund um das Feld, ganz hinten bleibt die Geländelinie frei
  if (f.d0 > 0) {
    ctx.strokeStyle = lit('#7d9a50', p, 0.85);
    ctx.lineWidth = Math.min(3.4, 1.1 + f.d0 / 90) * cam.ui;
    ctx.stroke();
  }
  if (bottom - top > 8) {
    // Die Furchen beginnen etwas weiter rechts, damit links nichts über den Rand läuft.
    marks({ ...f, a: f.a + 1 });
    const deep = Math.min(f.d1, (cam.height - top) / cam.ui + f.d0) - f.d0;
    if (f.crop !== 'pasture' && deep > 40 && f.d0 > 20) lanes(ctx, cam, s, f, f.d0 + deep * (0.24 + 0.4 * hash(1931, s.seg.index * 8 + f.a, 2)), lit('#6f6038', p, 0.3));
  }
}

const parsed = new Map<string, [number, number, number]>();
/** Zerlegt, was `lit` liefert, wieder in Zahlen */
function rgb(color: string): [number, number, number] {
  let out = parsed.get(color);
  if (!out) {
    if (parsed.size > 300) parsed.clear();
    const [r, g, b] = color.slice(color.indexOf('(') + 1).split(',').map(Number);
    parsed.set(color, (out = [r, g, b]));
  }
  return out;
}

const SAND = ['#8f8a5c', '#dcc99a', '#f1e2b8'] as const;

/** Sandweg, der sich durch die Heide windet. Er hängt nur vom Ort ab und läuft über Grenzen weiter. */
export function sandPath(ctx: Ctx, cam: Camera, s: Strip, p: Palette, base: number, swing: number, width: number, phase: number, colors: readonly [string, string, string] = SAND): void {
  if (s.lo >= s.hi) return;
  const point = (k: number, extra: number) => {
    const id = s.seg.index * CELLS + k;
    const d = Math.min(floorAt(s, k), wayDepth(id, base, swing, phase) + extra);
    return [px(s, k, d), py(s, k, d)] as const;
  };
  const far = 0.45 + Math.min(1.6, base / 90);
  ctx.lineCap = 'round';
  for (const [grow, color, offset] of [[1.9, colors[0], 0], [1, colors[1], 0], [0.34, colors[2], -0.4]] as const) {
    ctx.strokeStyle = lit(color, p);
    ctx.lineWidth = width * grow * far * cam.ui;
    ctx.beginPath();
    for (let k = s.lo; k <= s.hi; k++) {
      const [x, y] = point(k, offset * width);
      if (k === s.lo) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

