import type { InCloud } from '../air/clouds';
import { approach, lerp } from '../core/math';
import { hash } from '../core/random';
import type { Camera } from './camera';
import { css, mix, type Palette, type RGB } from './palette';

/** Dunkle Regenwolke */
const RAIN: RGB = [74, 86, 104];
const WISPS = 14;

/** Die Wolke von innen: Erst verschwindet das Land, dann alles bis auf das eigene Flugzeug. */
export class Fog {
  private x = 0;
  private y = 0;
  private shown = false;

  reset(): void {
    this.shown = false;
  }

  private colors(p: Palette, cloud: InCloud): { grey: RGB; shade: RGB } {
    const shade = cloud.rain ? mix(p.cloudShade, RAIN, 0.7) : p.cloudShade;
    // An der Basis ist es trüb, oben schimmert die Sonne durch.
    return { shade, grey: mix(p.cloudLight, shade, lerp(0.8, 0.2, cloud.height)) };
  }

  /**
   * Dichter Nebel hinter dem Flugzeug, vor ihm zu zeichnen. `px`, `py`: Flugzeug im Bild.
   * `x`, `alt`: sein Ort in der Welt, damit die Schwaden stehen bleiben und man an ihnen vorbeizieht.
   */
  behind(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, cloud: InCloud, px: number, py: number, x: number, alt: number, clock: number, dt: number): void {
    const { fog } = cloud;
    if (fog < 0.004) {
      this.shown = false;
      return;
    }
    // Die Sicht folgt träge, im Kreis bleibt sie so in der Mitte.
    const follow = this.shown ? approach(2.5, dt) : 1;
    this.shown = true;
    this.x += (px - this.x) * follow;
    this.y += (py - this.y) * follow;

    const { grey, shade } = this.colors(p, cloud);
    const wide = Math.hypot(cam.width, cam.height);
    const near = fog ** 1.3;
    const far = 1 - (1 - fog) ** 2.4;
    const veil = ctx.createRadialGradient(this.x, this.y, 60 * cam.ui, this.x, this.y, lerp(wide, 320 * cam.ui, Math.sqrt(fog)));
    veil.addColorStop(0, css(grey, near));
    veil.addColorStop(0.5, css(grey, lerp(near, far, 0.6)));
    veil.addColorStop(1, css(grey, far));
    ctx.fillStyle = veil;
    ctx.fillRect(-20, -20, cam.width + 40, cam.height + 40);
    this.wisps(ctx, cam, 0, WISPS, 0.4 * fog, p.cloudLight, mix(grey, shade, 0.8), x, alt, clock);
  }

  /** Nur ein Hauch vor dem Flugzeug, es muss sich ja noch steuern lassen. */
  before(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, cloud: InCloud, x: number, alt: number, clock: number): void {
    if (cloud.fog < 0.004) return;
    const { grey } = this.colors(p, cloud);
    ctx.fillStyle = css(grey, 0.3 * cloud.fog);
    ctx.fillRect(-20, -20, cam.width + 40, cam.height + 40);
    this.wisps(ctx, cam, WISPS, WISPS + 5, 0.3 * cloud.fog, p.cloudLight, grey, x, alt, clock);
  }

  /** Hellere und dunklere Schwaden zeigen, dass man noch fliegt. */
  private wisps(ctx: CanvasRenderingContext2D, cam: Camera, from: number, to: number, strength: number, light: RGB, dark: RGB, x: number, alt: number, clock: number): void {
    for (let i = from; i < to; i++) {
      const r = (0.6 + 0.7 * hash(3, i, 810)) * 210 * cam.ui;
      const near = 0.7 + 0.7 * hash(3, i, 811);
      const spanX = cam.width + 2 * r;
      const spanY = cam.height + 2 * r;
      const wx = hash(3, i, 812) * spanX - x * cam.scale * near - clock * 9;
      const wy = hash(3, i, 813) * spanY + alt * cam.scale * near;
      const cx = (((wx % spanX) + spanX) % spanX) - r;
      const cy = (((wy % spanY) + spanY) % spanY) - r;
      const color = i % 2 ? light : dark;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, css(color, strength));
      g.addColorStop(0.5, css(color, strength * 0.5));
      g.addColorStop(1, css(color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
}
