import { hash, noise } from '../../core/random';
import { css, mix, type Palette, type RGB } from '../palette';
import { seasonHex } from '../season';

type Ctx = CanvasRenderingContext2D;

const parse = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** Höhe über der Grundlinie an einer Stelle der Landschaft */
export type Crest = (x: number) => number;

/**
 * Malgrund eines Streifens: x läuft durch die Landschaft, y zeigt nach unten,
 * 0 ist die Grundlinie. Alle Farben kommen schon im Licht und Dunst dieser Reihe.
 */
export class Pane {
  private readonly air: RGB;

  constructor(
    readonly ctx: Ctx,
    readonly seed: number,
    readonly id: number,
    readonly p: Palette,
    readonly haze: number,
    readonly from: number,
    readonly to: number,
    readonly up: number,
    readonly down: number,
  ) {
    this.air = mix(p.hillFar, p.skyLow, 0.32);
  }

  /** Farbe dieser Reihe. `extra` legt mehr oder weniger Dunst darüber. */
  tone(hex: string, alpha = 1, extra = 0): string {
    const haze = Math.min(1, Math.max(0, this.haze + extra));
    return css(mix(mix(parse(seasonHex(hex)), this.p.tint, this.p.tintAmount), this.air, haze), alpha);
  }

  rand(n: number, channel: number): number {
    return hash(this.seed, n, 2000 + this.id * 40 + channel);
  }

  noise(x: number, channel: number): number {
    return noise(this.seed, x, 2000 + this.id * 40 + channel);
  }

  /** Ruft `draw` für alles auf, was im Abstand `gap` steht und in den Streifen reicht. */
  each(gap: number, reach: number, draw: (n: number, x: number) => void): void {
    for (let n = Math.floor((this.from - reach) / gap); n <= Math.floor((this.to + reach) / gap); n++) draw(n, n * gap);
  }

  /** Umriss unter einer Kammlinie bis hinab zu `floor` */
  under(crest: Crest, floor = this.down, step = 3): void {
    const { ctx } = this;
    ctx.beginPath();
    const a = Math.floor(this.from / step) * step - step;
    ctx.moveTo(a, floor);
    for (let x = a; x <= this.to + step; x += step) ctx.lineTo(x, -crest(x));
    ctx.lineTo(this.to + step * 2, floor);
    ctx.closePath();
  }

  poly(fill: string, points: ReadonlyArray<readonly [number, number]>): void {
    const { ctx } = this;
    ctx.fillStyle = fill;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  }

  box(fill: string, x: number, y: number, w: number, h: number): void {
    this.ctx.fillStyle = fill;
    this.ctx.fillRect(x, y, w, h);
  }
}
