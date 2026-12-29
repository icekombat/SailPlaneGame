import { TUNING } from '../config/tuning';
import { approach, clamp, lerp, smoothstep } from '../core/math';
import type { Phase } from '../core/state';
import { sampleGhost, type GhostPose, type GhostTrack } from '../meta/ghost';
import { km } from '../ui/format';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { drawGlider, ELEVATION_SIN } from './glider';
import type { Palette, RGB } from './palette';
import type { Look } from './shape';

export interface Label {
  x: number;
  y: number;
}

const OPACITY = 0.62;
const SIZE = 0.85;
const TINT: RGB = [120, 170, 230];
const FONT = "'Segoe UI Variable Display', 'Avenir Next', 'Segoe UI', system-ui, sans-serif";

/** Ein anderer, der gerade mitfliegt, statt einer Aufzeichnung */
export interface LivePlane {
  name: string;
  color: RGB;
  look: Look;
  /** Lage im gezeichneten Augenblick, 0..1 zwischen den letzten beiden Schritten */
  pose(alpha: number): GhostPose;
  /** 0 = nicht zu sehen, etwa in einer Wolke */
  clear(): number;
}

export interface GhostView {
  /** Spielzeit des gezeichneten Augenblicks */
  time: number;
  phase: Phase;
  /** Flugzeug des Spielers: Strecke in der Welt, Ort auf dem Bildschirm, Größe */
  x: number;
  px: number;
  py: number;
  size: number;
  look: Look;
}

/** Der beste Flug des Spielers auf dieser Strecke oder ein nachgeflogener echter, halb durchsichtig. */
export class GhostPlane {
  private track: GhostTrack | null = null;
  private live: LivePlane | null = null;
  private pose: GhostPose | null = null;
  private fade = 0;
  private sprite: CanvasRenderingContext2D | null = null;
  private readonly touch = matchMedia('(pointer: coarse)').matches;

  /** `ringX`: Halbmesser des gezeichneten Kreises in Pixeln */
  constructor(private readonly ringX: number) {}

  get active(): boolean {
    return this.track !== null;
  }

  setTrack(track: GhostTrack | null): void {
    this.track = track;
    this.reset();
  }

  /** Zeichnet einen Mitflieger. Wo er außerhalb des Bildes ist, zeigt der Streckenbalken. */
  drawLive(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, world: World, view: GhostView, live: LivePlane, alpha: number, labels: Label[]): void {
    this.live = live;
    this.pose = live.pose(alpha);
    this.fade = live.clear();
    if (this.fade < 0.01) return;
    const { px, py, size, grow } = this.place(cam, world, view, this.pose);
    if (Math.max(-px, px - cam.width) > size * (view.look.half + 1)) return;
    ctx.save();
    this.drawPlane(ctx, cam, p, this.pose, px, py, size, view.look);
    const far = Math.hypot(px - view.px, py - view.py) / cam.ui;
    ctx.globalAlpha = this.fade * smoothstep(50, 110, far);
    const at = { x: px, y: py - size * lerp(2.4, 6.5, grow) };
    // Kreisen mehrere im selben Bart, rücken die Namen übereinander.
    while (labels.some((l) => Math.abs(l.x - at.x) < 60 * cam.ui && Math.abs(l.y - at.y) < 16 * cam.ui)) at.y -= 17 * cam.ui;
    if (ctx.globalAlpha > 0.01) {
      labels.push(at);
      drawLabel(ctx, cam.ui, at.x, at.y, live.name, live.color);
    }
    ctx.restore();
  }

  reset(): void {
    this.pose = null;
    this.fade = 0;
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, world: World, view: GhostView, dt: number): void {
    if (!this.track) return;
    const { phase } = view;
    const pose = sampleGhost(this.track, view.time);
    const on = pose && (phase === 'launch' || phase === 'flying' || phase === 'circling');
    this.fade += ((on ? 1 : 0) - this.fade) * approach(on ? 3 : 4, dt);
    // Nach dem Flugende verblasst der Geist dort, wo er zuletzt war.
    if (pose) this.pose = pose;
    if (!this.pose || this.fade < 0.01) return;

    const { ui } = cam;
    const g = this.pose;
    const { px, py, size, grow } = this.place(cam, world, view, g);

    const outside = Math.max(-px, px - cam.width);
    const marker = clamp(outside / (30 * ui), 0, 1);
    ctx.save();
    if (outside < size * (view.look.half + 1)) this.drawPlane(ctx, cam, p, g, px, py, size, view.look);
    if (marker > 0) {
      ctx.globalAlpha = this.fade * marker;
      this.drawMarker(ctx, cam, px < 0, py, this.track.rival ? this.track.name! : `${km(Math.abs(g.x - view.x) / 1000)} km`);
    } else {
      const far = Math.hypot(px - view.px, py - view.py) / ui;
      ctx.globalAlpha = this.fade * smoothstep(70, 150, far) * clamp(-outside / (60 * ui), 0, 1);
      if (ctx.globalAlpha > 0.01) drawLabel(ctx, ui, px, py - size * lerp(2.4, 6.5, grow), this.track.name ?? 'Bester Flug');
    }
    ctx.restore();
  }

  /** Ort und Größe auf dem Bildschirm. `grow`: wie sehr er gerade kreist */
  private place(cam: Camera, world: World, view: GhostView, g: GhostPose): { px: number; py: number; size: number; grow: number } {
    const { ui, scale } = cam;
    const size = view.size * SIZE;
    const agl = g.alt - world.heightAt(g.x);
    // Kreist er, dann wie der Spieler auf dem vergrößerten Kreis. Die Schräglage verrät es.
    // Rechtsherum liegt er andersherum schräg und alles ist gespiegelt.
    const way = Math.sign(g.bank) || 1;
    const grow = smoothstep(0, 0.65, Math.abs(g.bank)) * clamp(agl / 40, 0, 1);
    const flown = TUNING.circle.radius * scale;
    const ring = lerp(flown, this.ringX * ui, grow);
    const px = cam.sx(g.x) + grow * way * (ring - flown) * Math.sin(g.heading);
    const py = cam.sy(g.alt) + grow * way * (ring * Math.cos(g.heading) - flown) * ELEVATION_SIN - size * 0.45 * (1 - clamp(agl / 20, 0, 1));
    return { px, py, size, grow };
  }

  /** Erst deckend auf eine eigene Fläche, sonst schienen die Teile an den Nähten durch. */
  private drawPlane(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, g: GhostPose, px: number, py: number, size: number, look: Look): void {
    const ratio = ctx.canvas.width / cam.width;
    const half = Math.ceil(size * (look.half + 1));
    const pixels = Math.ceil(half * 2 * ratio);
    const sprite = (this.sprite ??= document.createElement('canvas').getContext('2d')!);
    // Nur wachsen: Die Größe ändert sich mit der Kamera fast in jedem Bild.
    if (sprite.canvas.width < pixels) sprite.canvas.width = sprite.canvas.height = pixels;
    sprite.setTransform(ratio, 0, 0, ratio, 0, 0);
    sprite.clearRect(0, 0, half * 2 + 1, half * 2 + 1);
    drawGlider(sprite, half, half, size, { heading: g.heading, pitch: g.pitch, bank: g.bank, brakes: 0, flex: 0.3 }, this.live ? { ...p, tint: this.live.color, tintAmount: 0.5 } : { ...p, tint: TINT, tintAmount: 0.12 }, look);
    ctx.save();
    ctx.globalAlpha = (this.live ? 0.95 : OPACITY) * this.fade;
    // Ein dunkler Saum hebt das blasse Flugzeug vom hellen Himmel ab.
    ctx.shadowColor = 'rgb(16,34,54)';
    ctx.shadowBlur = 5 * ratio * cam.ui;
    ctx.drawImage(sprite.canvas, 0, 0, pixels, pixels, px - half, py - half, pixels / ratio, pixels / ratio);
    ctx.restore();
  }

  /** Zeigt am Bildrand, wie weit der Geist voraus oder zurück ist. */
  private drawMarker(ctx: CanvasRenderingContext2D, cam: Camera, left: boolean, py: number, text: string): void {
    const [top, bottom] = this.freeEdge(cam, left);
    const y = clamp(py, top, Math.max(top, bottom));
    const side = left ? 1 : -1;
    const edge = left ? 8 : cam.width - 8;
    ctx.font = `600 14px ${FONT}`;
    const width = ctx.measureText(text).width + 34;
    ctx.fillStyle = 'rgba(16,34,54,0.55)';
    ctx.beginPath();
    ctx.roundRect(left ? edge : edge - width, y - 13, width, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#e4efff';
    ctx.beginPath();
    ctx.moveTo(edge + side * 7, y);
    ctx.lineTo(edge + side * 16, y - 6);
    ctx.lineTo(edge + side * 16, y + 6);
    ctx.fill();
    ctx.textAlign = left ? 'left' : 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, edge + side * 23, y + 1);
  }

  /** Bereich am Rand ohne Anzeigen und Bildschirmtasten, passend zu style.css. */
  private freeEdge({ width, height }: Camera, left: boolean): [number, number] {
    if (!this.touch) return [116, height - (left ? 185 : 40)];
    const portrait = width <= 760 && height > width;
    return left ? [portrait ? 258 : 192, height - 180] : [portrait ? 156 : 116, height - 218];
  }
}

function drawLabel(ctx: CanvasRenderingContext2D, ui: number, x: number, y: number, text: string, color?: RGB): void {
  ctx.font = `600 ${Math.max(11, 13 * ui)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  // Farbige Namen brauchen vor dem hellen Himmel einen kräftigeren Rand.
  ctx.strokeStyle = `rgba(16,34,54,${color ? 0.85 : 0.45})`;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color ? `rgb(${color.join(',')})` : '#ffffff';
  ctx.fillText(text, x, y);
}
