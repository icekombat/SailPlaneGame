import type { RegionId } from '../config/regions';
import { smoothstep } from '../core/math';
import type { Camera } from './camera';
import { css, type Palette } from './palette';
import { beginPanorama, drawLayer } from './vista/panorama';
import { FAR_CLOUDS } from './vista/plains';
import { SKY_LIFE, VISTAS } from './vista/regions';

/** Alles zwischen Himmel und Boden: die Ferne der jeweiligen Gegend. */
export function drawBackdrop(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, seed: number, hour: number, clock: number, region: RegionId, clouds: boolean): void {
  beginPanorama();
  const scene = { ctx, cam, p, seed, hour, clock };
  if (clouds) drawLayer(ctx, cam, region, seed + region.charCodeAt(0) * 7 + region.length, p, FAR_CLOUDS);
  for (const live of SKY_LIFE) live(scene);
  for (const part of VISTAS[region]) {
    if (typeof part === 'function') part(scene);
    else drawLayer(ctx, cam, region, seed, p, part);
  }
  const deep = cam.height * 0.12;
  const veil = ctx.createLinearGradient(0, cam.groundLine - deep, 0, cam.groundLine);
  veil.addColorStop(0, css(p.skyLow, 0));
  veil.addColorStop(1, css(p.skyLow, 0.1 + 0.14 * smoothstep(17, 19.5, hour)));
  ctx.fillStyle = veil;
  ctx.fillRect(0, cam.groundLine - deep, cam.width, deep);
}
