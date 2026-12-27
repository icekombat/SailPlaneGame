import type { Mark } from '../school/marks';
import type { Camera } from './camera';

const RING = { next: '#ffd36b', later: 'rgba(255,255,255,0.75)', hit: '#8fe388', missed: 'rgba(255,255,255,0.3)' } as const;
/** Ringe stehen quer zum Flugweg, von der Seite sieht man sie fast von der Kante. */
const THIN = 0.34;

function ringHalf(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, side: 1 | -1): void {
  ctx.beginPath();
  ctx.ellipse(x, y, r * THIN, r, 0, side === 1 ? -Math.PI / 2 : Math.PI / 2, side === 1 ? Math.PI / 2 : (3 * Math.PI) / 2);
  ctx.stroke();
}

function drawRing(ctx: CanvasRenderingContext2D, cam: Camera, m: Mark & { kind: 'ring' }, clock: number, part: 'behind' | 'front'): void {
  const x = cam.sx(m.x);
  const r = m.radius * cam.scale * (m.state === 'next' ? 1 + 0.05 * Math.sin(clock * 5) : 1);
  if (x < -r || x > cam.width + r) return;
  const y = cam.sy(m.alt);
  const side = part === 'behind' ? 1 : -1;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 9 * cam.ui;
  ctx.strokeStyle = 'rgba(20,38,59,0.35)';
  ringHalf(ctx, x, y, r, side);
  ctx.lineWidth = 6 * cam.ui;
  ctx.strokeStyle = RING[m.state];
  ringHalf(ctx, x, y, r, side);
}

function drawColumn(ctx: CanvasRenderingContext2D, cam: Camera, m: Mark & { kind: 'column' }, clock: number): void {
  const x = cam.sx(m.x);
  const half = m.half * cam.scale;
  if (x < -half * 2 || x > cam.width + half * 2) return;
  const top = cam.sy(m.to);
  const bottom = cam.sy(m.from);
  const glow = ctx.createLinearGradient(x - half, 0, x + half, 0);
  glow.addColorStop(0, 'rgba(255,140,60,0)');
  glow.addColorStop(0.5, `rgba(255,140,60,${0.42 * m.lift})`);
  glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - half, top, half * 2, bottom - top);
  // Pfeile, die nach oben wandern
  ctx.strokeStyle = `rgba(255,255,255,${0.85 * m.lift})`;
  ctx.lineWidth = 3 * cam.ui;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const gap = 74 * cam.ui;
  const wing = 9 * cam.ui;
  for (const [dx, shift] of [[-0.45, 0], [0, 0.5], [0.45, 0.2]] as const) {
    const offset = ((clock * 0.8 + shift) % 1) * gap;
    for (let y = bottom - offset; y > top + wing; y -= gap) {
      const ax = x + dx * half;
      ctx.beginPath();
      ctx.moveTo(ax - wing, y + wing);
      ctx.lineTo(ax, y);
      ctx.lineTo(ax + wing, y + wing);
      ctx.stroke();
    }
  }
}

function drawArrow(ctx: CanvasRenderingContext2D, cam: Camera, m: Mark & { kind: 'arrow' }, clock: number): void {
  const x = cam.sx(m.x);
  const u = cam.ui;
  const y = cam.sy(m.alt) - (6 + 4 * Math.sin(clock * 4)) * u;
  ctx.font = `700 ${16 * u}px "Segoe UI", system-ui, sans-serif`;
  const wide = ctx.measureText(m.text).width / 2 + 10 * u;
  if (x < -wide || x > cam.width + wide) return;
  ctx.fillStyle = '#ffd36b';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 10 * u, y - 13 * u);
  ctx.lineTo(x + 10 * u, y - 13 * u);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x - wide, y - 41 * u, wide * 2, 29 * u, 8 * u);
  ctx.fill();
  ctx.fillStyle = '#14263b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(m.text, x, y - 26 * u);
}

/** `behind` liegt hinter dem Flugzeug, `front` davor. So fliegt man wirklich durch die Ringe. */
export function drawMarks(ctx: CanvasRenderingContext2D, cam: Camera, marks: readonly Mark[], clock: number, part: 'behind' | 'front'): void {
  if (!marks.length) return;
  ctx.save();
  for (const m of marks) {
    if (m.kind === 'ring') drawRing(ctx, cam, m, clock, part);
    else if (m.kind === 'column' && part === 'behind') drawColumn(ctx, cam, m, clock);
    else if (m.kind === 'arrow' && part === 'front') drawArrow(ctx, cam, m, clock);
  }
  ctx.restore();
}
