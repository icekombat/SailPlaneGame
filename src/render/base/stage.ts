import { hash } from '../../core/random';
import { css, lit, type Palette } from '../palette';

export type Ctx = CanvasRenderingContext2D;
export type V2 = readonly [x: number, y: number];
export type V3 = readonly [x: number, y: number, z: number];

/** Blick über den Platz: so weit weg steht das Auge, so hoch schaut es */
export interface Eye {
  width: number;
  height: number;
  /** Bildzeile des Horizonts und Bildspalte der Blickrichtung */
  horizon: number;
  centre: number;
  /** Brennweite in Bildpunkten */
  focal: number;
  /** Augenhöhe in Metern */
  level: number;
}

/** Die Sonne steht rechts hinter dem Platz, Schatten fallen nach links vorn. */
const SHADOW = { x: -0.75, z: -0.42 };

/** Malgrund des Flugplatzes. Alle Orte in Metern: x nach rechts, y nach oben, z in die Ferne. */
export class Stage {
  constructor(readonly ctx: Ctx, readonly eye: Eye, readonly p: Palette) {}

  scale = (z: number) => this.eye.focal / z;

  at = (x: number, y: number, z: number): V2 => {
    const s = this.scale(z);
    return [this.eye.centre + x * s, this.eye.horizon + (this.eye.level - y) * s];
  };

  c = (hex: string, alpha = 1) => lit(hex, this.p, alpha);

  path(points: readonly V2[], close = true): void {
    const { ctx } = this;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (close) ctx.closePath();
  }

  fill(fill: string | CanvasGradient, ...points: V3[]): void {
    this.path(points.map((v) => this.at(...v)));
    this.ctx.fillStyle = fill;
    this.ctx.fill();
  }

  line(color: string, metres: number, ...points: V3[]): void {
    const { ctx } = this;
    this.path(points.map((v) => this.at(...v)), false);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.7, metres * this.scale(points[0][2]));
    ctx.stroke();
  }

  /** Verlauf zwischen zwei Orten */
  shade(a: V3, b: V3, from: string, to: string): CanvasGradient {
    const g = this.ctx.createLinearGradient(...this.at(...a), ...this.at(...b));
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  }

  /** Rechteck auf einer Wand, die uns anschaut */
  wall(fill: string | CanvasGradient, x0: number, x1: number, y0: number, y1: number, z: number): void {
    this.fill(fill, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
  }

  /** Weicher Schlagschatten eines Körpers, aus seinen Ecken auf den Boden geworfen */
  cast(corners: readonly V3[], alpha = 0.26): void {
    const { ctx } = this;
    const flat = corners.map(([x, y, z]) => this.at(x + y * SHADOW.x, 0, Math.max(6, z + y * SHADOW.z)));
    const outline = hull(flat);
    // Mehrere schwache Lagen geben einen weichen Rand, ganz ohne Filter.
    const [mx, my] = [mean(outline, 0), mean(outline, 1)];
    for (const [grow, part] of [[1.05, 0.3], [1, 0.4], [0.94, 0.3]] as const) {
      this.path(outline.map(([x, y]) => [mx + (x - mx) * grow, my + (y - my) * grow]));
      ctx.fillStyle = `rgba(12,34,42,${alpha * part * this.sun})`;
      ctx.fill();
    }
  }

  /** Dunkler Saum dort, wo etwas auf dem Boden steht */
  contact(x: number, z: number, half: number, deep = half * 0.3, alpha = 0.35): void {
    const { ctx } = this;
    const [px, py] = this.at(x, 0, z);
    const s = this.scale(z);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(half * s, Math.max(1, deep * s));
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(10,28,34,${alpha})`);
    g.addColorStop(0.6, `rgba(10,28,34,${alpha * 0.6})`);
    g.addColorStop(1, 'rgba(10,28,34,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  /** Lichtschein, zum Beispiel einer Lampe */
  glow([x, y]: V2, r: number, rgb: string, alpha: number): void {
    const { ctx } = this;
    if (alpha <= 0.01) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.35, `rgba(${rgb},${alpha * 0.4})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** Wie dunkel es schon ist, 0..1. Dann gehen Fenster und Lampen an. */
  get dusk(): number {
    return Math.min(1, Math.max(0, (this.p.tintAmount - 0.22) / 0.3));
  }

  /** Kraft der Schatten, sie verschwinden mit der Sonne. */
  get sun(): number {
    return 1 - this.dusk * 0.75;
  }

  rim = (alpha: number) => css(this.p.sun, alpha * this.sun);
}

const mean = (list: readonly V2[], i: 0 | 1) => list.reduce((sum, v) => sum + v[i], 0) / list.length;

/** Konvexe Hülle, gegen den Uhrzeiger */
function hull(points: readonly V2[]): V2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly V2[]) => {
    const out: V2[] = [];
    for (const v of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (v[1] - a[1]) - (b[1] - a[1]) * (v[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(v);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

export const box = (x0: number, x1: number, y: number, z0: number, z1: number): V3[] =>
  [0, y].flatMap((h) => [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]] as V3[]);

/** Fester Zufall der Szene */
export const rnd = (n: number, channel: number) => hash(4711, n, 3000 + channel);
