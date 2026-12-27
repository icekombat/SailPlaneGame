import type { Air } from '../air/air';
import { cloudBase, thermalPower } from '../air/day';
import { clamp } from '../core/math';
import { hash } from '../core/random';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { depthOf, rows } from './depth';
import { css, lit, type Palette, type RGB } from './palette';

const RISE: RGB = [255, 122, 48];
const CALM: RGB = [255, 255, 255];
const SINK: RGB = [70, 130, 215];

export const climbColor = (vario: number): RGB => {
  const t = clamp(vario / 90, -1, 1);
  const to = t > 0 ? RISE : SINK;
  const k = Math.min(1, Math.abs(t) * 1.4);
  return [CALM[0] + (to[0] - CALM[0]) * k, CALM[1] + (to[1] - CALM[1]) * k, CALM[2] + (to[2] - CALM[2]) * k];
};

/** Spur hinter dem Flugzeug, gefärbt nach Steigen und Sinken wie im Flugschreiber. */
export class Trail {
  private points: Array<{ x: number; alt: number; vario: number; t: number }> = [];
  private static readonly life = 6;

  clear(): void {
    this.points = [];
  }

  add(x: number, alt: number, vario: number, t: number): void {
    const last = this.points[this.points.length - 1];
    if (!last || t - last.t > 0.03) this.points.push({ x, alt, vario, t });
    while (this.points.length && t - this.points[0].t > Trail.life) this.points.shift();
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera, now: number): void {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1];
      const b = this.points[i];
      const fresh = 1 - (now - b.t) / Trail.life;
      ctx.strokeStyle = css(climbColor(b.vario), 0.6 * fresh);
      ctx.lineWidth = (0.8 + 2 * fresh) * cam.ui;
      ctx.beginPath();
      ctx.moveTo(cam.sx(a.x), cam.sy(a.alt));
      ctx.lineTo(cam.sx(b.x), cam.sy(b.alt));
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Kreisende Bussarde verraten, wo es wirklich steigt, auf Wunsch auch flimmernde Luft. */
export function drawThermalHints(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, air: Air, world: World, seed: number, time: number, hour: number, shimmer: boolean, lane = 0): void {
  // Ohne Wolken sind Bussarde und Flimmern die einzigen Wegweiser.
  const blue = !air.sky.clouds;
  const power = Math.min(1, thermalPower(hour) * air.sunlight(time) * 1.6);
  if (power < 0.1) return;
  for (const row of rows(air.rules.lanes, lane)) for (const t of air.thermalsBetween(cam.left - 300, cam.right + 300, row.lane)) {
    const back = depthOf(cam, row.depth);
    const region = world.regionAt(t.x);
    if (region.thermals <= 0) continue;
    const base = cloudBase(hour, region);
    const stage = air.stage(t, time);
    if (stage.lift <= 0.1) continue;
    const ground = world.heightAt(t.x);
    const span = base - ground - 60;
    ctx.fillStyle = css(p.cloudLight, (blue ? 0.85 : 0.5) * stage.lift * power * (1 - 0.5 * row.depth));
    for (let i = 0; shimmer && i < (blue ? 34 : 16); i++) {
      const speed = 0.07 + 0.05 * hash(seed, i, 600);
      const up = (hash(seed, t.id * 32 + i, 601) + time * speed) % 1;
      const sway = Math.sin(time * 1.3 + i * 2) * 25;
      const x = t.x + (hash(seed, t.id * 32 + i, 602) - 0.5) * t.radius * 1.7 + sway;
      const r = back.size * (blue ? 1.5 : 1) * (0.7 + 1.1 * hash(seed, i, 603)) * cam.ui * Math.sin(up * Math.PI);
      ctx.beginPath();
      ctx.arc(cam.sx(x), cam.sy(ground + 30 + up * span) + back.drop, Math.max(0.1, r), 0, Math.PI * 2);
      ctx.fill();
    }
    if ((blue || t.strength > 165) && stage.lift > 0.5 && power > 0.5) birds(ctx, cam, p, t.x + air.lean(t.x, base * 0.62, time), base * 0.62, time, t.id, back);
  }
}

function birds(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, x: number, alt: number, time: number, id: number, back: { size: number; drop: number }) {
  ctx.strokeStyle = lit('#3c3a3f', p);
  ctx.lineWidth = 1.5 * cam.ui;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = time * 1.5 + i * 2.2 + id;
    const px = cam.sx(x) + Math.cos(a) * 26 * cam.ui * back.size;
    const py = cam.sy(alt + i * 45) + Math.sin(a) * 8 * cam.ui * back.size + back.drop;
    const s = (4.5 + Math.abs(Math.sin(a)) * 2.5) * cam.ui * back.size;
    const lift = Math.sin(time * 5 + i) > 0.85 ? 0.2 : 0.55;
    ctx.beginPath();
    ctx.moveTo(px - s, py - s * lift);
    ctx.quadraticCurveTo(px - s * 0.4, py - s * 0.5, px, py);
    ctx.quadraticCurveTo(px + s * 0.4, py - s * 0.5, px + s, py - s * lift);
    ctx.stroke();
  }
}

/** Kreis um das Flugzeug, der zeigt, in welcher Richtung es am besten stieg. */
export function drawThermalRing(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, samples: ReadonlyArray<number | null>, angle: number, ui: number, alpha: number): void {
  const known = samples.filter((v): v is number => v !== null);
  const top = known.length ? Math.max(...known) : 0;
  const low = known.length ? Math.min(...known) : 0;
  samples.forEach((v, i) => {
    const a = ((i + 0.5) / samples.length) * Math.PI * 2;
    const px = x + Math.sin(a) * rx;
    const py = y + Math.cos(a) * ry;
    const rel = v === null ? 0 : (v - low) / Math.max(20, top - low);
    const passed = ((angle - a + Math.PI * 4) % (Math.PI * 2)) / (Math.PI * 2);
    ctx.fillStyle = v === null ? `rgba(255,255,255,${0.3 * alpha})` : css(climbColor(v), alpha * (0.95 - 0.35 * passed));
    ctx.beginPath();
    ctx.arc(px, py, (v === null ? 1.6 : 1.8 + 4.4 * rel * rel) * ui, 0, Math.PI * 2);
    ctx.fill();
  });
}

interface Bit { x: number; y: number; vx: number; vy: number; life: number; color: string }

/** Staub beim Aufsetzen, in Bildschirmkoordinaten. */
export class Dust {
  private bits: Bit[] = [];

  burst(x: number, y: number, count: number, color: string, force: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.PI + Math.random() * Math.PI;
      const v = force * (0.3 + Math.random());
      this.bits.push({ x, y, vx: Math.cos(a) * v + force * 0.4, vy: Math.sin(a) * v * 0.7, life: 1, color });
    }
  }

  draw(ctx: CanvasRenderingContext2D, dt: number, ui: number): void {
    this.bits = this.bits.filter((b) => (b.life -= dt * 1.1) > 0);
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 220 * dt;
      ctx.globalAlpha = b.life * 0.7;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, (2 + (1 - b.life) * 7) * ui, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
