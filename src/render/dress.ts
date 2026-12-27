import { smoothstep } from '../core/math';
import { hash } from '../core/random';
import type { Camera } from './camera';
import { CELL, CELLS, type Segment } from './landscape';
import { streamCell, sway } from './organic';
import { css, lit, type Palette } from './palette';
import { floorAt, px, py, SLANT, type Strip } from './strip';

type Ctx = CanvasRenderingContext2D;

/** Bildpunkt an der Stelle x (Meter) in Tiefe d */
function spot(s: Strip, x: number, d: number): [number, number] {
  const k = Math.min(CELLS - 0.001, Math.max(0, x / CELL - s.seg.index * CELLS));
  const i = Math.floor(k);
  const y = s.y[i] + (s.y[i + 1] - s.y[i]) * (k - i);
  return [s.x0 + k * s.step - d * s.ui * SLANT, y + d * s.ui];
}

/** Lichtungen und Matten: weiche Flecken mit unregelmäßigem Rand */
function clearings(ctx: Ctx, cam: Camera, s: Strip, p: Palette): void {
  s.seg.clearings.forEach((c, n) => {
    const [x, y] = spot(s, c.x, c.d);
    const wide = c.wide * cam.scale;
    if (x + wide * 1.5 < 0 || x - wide * 1.5 > cam.width || y - c.deep * cam.ui * 2 > cam.height) return;
    for (const [grow, color, alpha] of [[1.34, '#55703f', 0.3], [1.14, c.color, 0.45], [0.94, c.color, 0.9], [0.58, '#d5d98a', 0.26]] as const) {
      ctx.fillStyle = lit(color, p, alpha);
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r = grow * (0.82 + 0.34 * hash(1943, s.seg.index * 16 + n, i));
        // Der helle Fleck liegt oben rechts.
        const shift = grow < 1 ? 0.18 : 0;
        const [ax, ay] = spot(s, c.x + Math.cos(a) * c.wide * r + shift * c.wide, Math.max(2, c.d + Math.sin(a) * c.deep * r - shift * c.deep));
        ctx.lineTo(ax, ay);
      }
      ctx.fill();
    }
  });
}

/** Ein Bach, der in Windungen den Hang herabkommt */
function stream(ctx: Ctx, cam: Camera, s: Strip, p: Palette, clock: number): void {
  if (s.seg.stream < 0) return;
  const at = (d: number) => spot(s, (s.seg.index * CELLS + streamCell(s.seg.stream, d)) * CELL, d);
  const deep = Math.min(420, floorAt(s, s.seg.stream));
  if (deep < 20 || at(deep / 2)[0] < -80 || at(8)[0] > cam.width + 200) return;
  ctx.lineCap = 'round';
  // Unten ist der Bach breiter als oben.
  for (const [from, to, wide] of [[5, 70, 1.6], [66, 180, 2.7], [176, deep, 4]] as const) {
    if (from >= deep) break;
    ctx.beginPath();
    for (let d = from; d <= Math.min(to, deep) + 4; d += 7) ctx.lineTo(...at(d));
    for (const [grow, color] of [[2.8, '#6f8a48'], [1.7, '#c9c2a6'], [1, '#7fb3cc']] as const) {
      ctx.strokeStyle = lit(color, p);
      ctx.lineWidth = wide * grow * cam.ui;
      ctx.stroke();
    }
    ctx.strokeStyle = css(p.cloudLight, 0.8);
    ctx.lineWidth = wide * 0.34 * cam.ui;
    ctx.setLineDash([7 * cam.ui, 19 * cam.ui]);
    ctx.lineDashOffset = -clock * 22;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Holzzaun oder Lesesteinmauer */
function rails(ctx: Ctx, cam: Camera, s: Strip, p: Palette): void {
  for (const f of s.seg.fences) {
    const a = Math.max(f.a, s.lo);
    const b = Math.min(f.b, s.hi);
    if (a >= b) continue;
    const u = cam.ui * (1 + f.d / 150);
    const at = (k: number) => [px(s, k, f.d), py(s, k, f.d) + 2.2 * u * Math.sin((s.seg.index * CELLS + k) * 0.21)] as const;
    if (f.kind === 'stone') {
      for (const [color, wide, lift] of [['#6f6e66', 3.6, 0], ['#b9b5a6', 2.2, 1.1]] as const) {
        ctx.strokeStyle = lit(color, p);
        ctx.lineWidth = wide * u;
        ctx.lineCap = 'round';
        ctx.setLineDash([3.2 * u, 3.4 * u, 1.2 * u, 3.6 * u, 5 * u, 4.2 * u]);
        ctx.beginPath();
        for (let k = a; k <= b; k++) {
          const [x, y] = at(k);
          ctx.lineTo(x, y - lift * u);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      continue;
    }
    ctx.strokeStyle = lit('#7c5c40', p);
    ctx.lineCap = 'butt';
    ctx.lineWidth = Math.max(0.6, 0.9 * u);
    ctx.beginPath();
    for (const high of [2.4, 4.8]) {
      for (let k = a; k <= b; k++) {
        const [x, y] = at(k);
        if (k === a) ctx.moveTo(x, y - high * u);
        else ctx.lineTo(x, y - high * u);
      }
    }
    for (let k = a; k <= b; k++) {
      const [x, y] = at(k);
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 6.2 * u);
    }
    ctx.stroke();
  }
}

/** Grüner Deich quer durchs Land, mit hellem Weg auf der Krone */
function dike(ctx: Ctx, cam: Camera, s: Strip, p: Palette, before: Segment | undefined, after: Segment | undefined): void {
  const d = s.seg.dike;
  if (!d || s.lo >= s.hi) return;
  const high = 17 * cam.ui;
  // Wo er nicht weiterläuft, senkt er sich ins Land.
  const rise = (k: number) => high * smoothstep(0, 16, Math.min(before?.dike ? 16 : k, after?.dike ? 16 : CELLS - k));
  const line = (lift: number, down: number, forward: boolean) => {
    for (let n = 0; n <= s.hi - s.lo; n++) {
      const k = forward ? s.lo + n : s.hi - n;
      ctx.lineTo(px(s, k, d + down), py(s, k, d + down) - rise(k) * lift);
    }
  };
  const face = (color: string, top: readonly [number, number], low: readonly [number, number]) => {
    ctx.fillStyle = lit(color, p);
    ctx.beginPath();
    line(top[0], top[1], true);
    line(low[0], low[1], false);
    ctx.fill();
  };
  face('#6d964c', [1, 0], [0, 12]);
  face('#85ae58', [1, 0], [0.3, 8]);
  face('#a3c86a', [1, 0], [0.64, 4]);
  face('#d9d5ae', [1.02, -0.5], [0.94, 0.5]);
}

/** Was auf den Boden gemalt wird, nachdem die Fläche steht: Lichtungen, Bach, Zäune, Deich */
export function drawHill(ctx: Ctx, cam: Camera, s: Strip, p: Palette, clock: number): void {
  clearings(ctx, cam, s, p);
  stream(ctx, cam, s, p, clock);
}

export function drawBounds(ctx: Ctx, cam: Camera, s: Strip, p: Palette, before: Segment | undefined, after: Segment | undefined): void {
  dike(ctx, cam, s, p, before, after);
  rails(ctx, cam, s, p);
}

/** Heide franst in die Wiese aus, statt an einer schrägen Kante aufzuhören. */
export function fringe(ctx: Ctx, cam: Camera, p: Palette, strips: readonly Strip[]): void {
  for (let i = 1; i < strips.length; i++) {
    const [left, right] = [strips[i - 1], strips[i]];
    const heathLeft = left.seg.kind === 'heath';
    if (heathLeft === (right.seg.kind === 'heath')) continue;
    const other = heathLeft ? right : left;
    if (other.seg.kind !== 'field' && other.seg.kind !== 'village') continue;
    const [heath, grass] = heathLeft ? [left.seg.look.heath, other] : [right.seg.look.heath, other];
    const into = heathLeft ? 1 : -1;
    // Die Grenze selbst, so wie `side` sie zieht
    const id = right.seg.index * CELLS;
    const scale = right.step / CELL;
    for (let d = 3, n = 0; d < 460; d += (3.5 + 3 * hash(1949, id + n, 1)) * (1 + d / 150), n++) {
      const y = py(right, 0, d);
      if (y > cam.height + 10) break;
      const x = px(right, 0, d) + sway(id, d) * scale;
      if (x < -90 || x > cam.width + 90) continue;
      // Abwechselnd greift die Heide in die Wiese und das Gras in die Heide.
      const spill = n % 2 === 0;
      const away = spill ? into : -into;
      const wide = (12 + 34 * hash(1949, id + n, 2)) * cam.scale * (1 + d / 200);
      const tall = (2.6 + 3.4 * hash(1949, id + n, 3)) * cam.ui * (1 + d / 150);
      const field = grass.seg.fields.find((f) => d >= f.d0 && d < f.d1 && (into > 0 ? f.a === 0 : f.b === CELLS));
      const color = spill
        ? heath === 'purple' ? (d < 34 ? '#a87fae' : d < 100 ? '#93709c' : '#7f6a80') : (d < 34 ? '#a3b566' : '#8aa05a')
        : (field?.color ?? '#9cba69');
      ctx.fillStyle = lit(color, p, 0.88);
      ctx.beginPath();
      ctx.ellipse(x + away * wide * 0.45, y, wide, tall, (hash(1949, id + n, 4) - 0.5) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

let soft: [HTMLCanvasElement, HTMLCanvasElement] | null = null;
function softSpot(rgb: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(0.5, `rgba(${rgb},0.55)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return canvas;
}

/** Rinnen und Rippen: Sie liegen auch über dem Wald, sonst sähe jeder Hang gleich platt aus. */
export function gullies(ctx: Ctx, cam: Camera, p: Palette, s: Strip): void {
  if (s.seg.kind !== 'ridge' || s.lo >= s.hi) return;
  soft ??= [softSpot('14,30,62'), softSpot('255,238,170')];
  const day = 1 - 0.6 * Math.min(1, p.tintAmount * 2);
  for (let n = 0; n < 3; n++) {
    const id = s.seg.index * 8 + n;
    const x = (s.seg.index + (n + 0.15 + 0.5 * hash(1951, id, 1)) / 3) * CELLS * CELL;
    const d = 70 + 90 * hash(1951, id, 2);
    const [sx, sy] = spot(s, x, d);
    const wide = (110 + 90 * hash(1951, id, 3)) * cam.scale;
    const tall = (60 + 40 * hash(1951, id, 4)) * cam.ui;
    if (sx + wide * 4 < 0 || sx - wide * 4 > cam.width || sy - tall * 1.4 > cam.height) continue;
    // Rechts liegt die Rippe im Licht, links daneben die Rinne im Schatten.
    for (const [shade, dx, alpha] of [[0, -0.55, 0.36], [1, 0.75, 0.2]] as const) {
      ctx.save();
      ctx.globalAlpha = alpha * day;
      ctx.translate(sx + dx * wide, sy);
      ctx.transform(1, 0, -0.55, 1, 0, 0);
      ctx.drawImage(soft[shade], -wide * 0.7, -tall, wide * 1.4, tall * 2);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}
