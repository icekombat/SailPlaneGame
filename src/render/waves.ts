import { cloudBase } from '../air/day';
import { crestsBetween, waveTop } from '../air/waves';
import { TUNING } from '../config/tuning';
import { hash } from '../core/random';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { css, mix, type Palette } from './palette';

type Ctx = CanvasRenderingContext2D;

/** So hoch muss das Bild reichen, damit man die Linsenwolken der Welle sieht. */
export function waveCeiling(world: World, x: number, base: number): number {
  return crestsBetween(world, x - 2200, x + 3800).length ? waveTop(base) + 150 : base;
}

/** Glatte, stillstehende Linsenwolke aus mehreren Schichten */
function lens(ctx: Ctx, p: Palette, x: number, y: number, w: number) {
  for (let n = 0; n < 3; n++) {
    const half = w * (1 - 0.24 * n);
    const h = w * 0.15;
    const cy = y - n * h * 0.62;
    const cx = x + n * w * 0.05;
    const fill = ctx.createLinearGradient(0, cy - h, 0, cy + h * 0.5);
    fill.addColorStop(0, css(p.cloudLight, 0.97));
    fill.addColorStop(0.65, css(mix(p.cloudLight, p.cloudShade, 0.45), 0.95));
    fill.addColorStop(1, css(p.cloudShade, 0.9));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(cx - half, cy);
    ctx.bezierCurveTo(cx - half * 0.5, cy - h * 1.25, cx + half * 0.5, cy - h * 1.25, cx + half, cy);
    ctx.bezierCurveTo(cx + half * 0.5, cy + h * 0.45, cx - half * 0.5, cy + h * 0.45, cx - half, cy);
    ctx.fill();
  }
}

/** Linsenwolken über den Wellen und, wenn Hilfen an sind, die schwingende Luft darunter. */
export function drawWaves(ctx: Ctx, cam: Camera, p: Palette, world: World, seed: number, hour: number, clock: number, shimmer: boolean): void {
  const W = TUNING.wave;
  const base = cloudBase(hour, world.region);
  const top = waveTop(base);
  for (const crest of crestsBetween(world, cam.left - W.length, cam.right + W.length)) {
    lens(ctx, p, cam.sx(crest.x + 80), cam.sy(top - 150), W.width * 1.25 * crest.strength ** 0.5 * cam.scale);
    if (!shimmer) continue;
    // Teilchen ziehen mit dem Wind durch die Welle: vor dem Kamm hinauf, dahinter hinab.
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.5 * cam.ui;
    const ground = world.heightAt(crest.x);
    for (let n = 0; n < 34; n++) {
      const id = Math.round(crest.x) + n;
      const way = (hash(seed, id, 660) + clock * 0.11) % 1;
      const level = ground + W.fullFrom + (top - ground - W.fullFrom - 200) * hash(seed, id, 661);
      const at = (t: number) => {
        const d = (t - 0.4) * W.length;
        // Die Höhe ist die Summe des Steigens, also liegt der höchste Punkt hinter dem Aufwindband.
        return [cam.sx(crest.x + d), cam.sy(level + 190 * crest.strength * Math.sin((d / W.length) * 2 * Math.PI))] as const;
      };
      ctx.strokeStyle = css(p.cloudLight, 0.55 * Math.sin(way * Math.PI));
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) {
        const [x, y] = at(way + k * 0.012);
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
}
