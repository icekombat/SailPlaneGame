import { clamp, smoothstep } from '../core/math';
import { noise } from '../core/random';
import type { Camera } from './camera';
import { css, type Palette, type RGB } from './palette';

/** 0 am Vormittag, 1 bei Sonnenuntergang */
const sunPath = (hour: number) => clamp((hour - 11) / 9.3, 0, 1);

export function drawSky(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, hour: number): void {
  const { width: w, height: h } = cam;
  const sky = ctx.createLinearGradient(0, 0, 0, cam.groundLine);
  sky.addColorStop(0, css(p.skyTop));
  sky.addColorStop(0.55, css(p.skyMid));
  sky.addColorStop(1, css(p.skyLow));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const t = sunPath(hour);
  const x = w * (0.66 + 0.14 * t);
  const y = h * (0.17 + 0.62 * t * t);
  const r = Math.min(w, h) * (0.035 + 0.03 * t);
  const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 11);
  glow.addColorStop(0, css(p.sun, 0.75));
  glow.addColorStop(0.18, css(p.sun, 0.3));
  glow.addColorStop(1, css(p.sun, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = css(p.sun);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ridge(ctx: CanvasRenderingContext2D, cam: Camera, seed: number, layer: number, parallax: number, size: number, base: number, color: RGB, haze: RGB) {
  const { width: w } = cam;
  // Ferne Ketten zoomen kaum mit, das hält sie optisch weit weg.
  const zoom = cam.ui * (0.75 + 0.6 * cam.scale);
  const offset = cam.centre * 0.4 * parallax;
  const bottom = cam.groundLine - base * cam.ui;
  const heightAt = (sx: number) => {
    const u = (sx / zoom + offset) / size;
    return (noise(seed, u, 300 + layer) * 0.62 + noise(seed, u * 2.3, 310 + layer) * 0.28 + noise(seed, u * 6.1, 320 + layer) * 0.1) * size * 0.62 * zoom;
  };
  const fill = ctx.createLinearGradient(0, bottom - size * 0.5 * zoom, 0, bottom + 40);
  fill.addColorStop(0, css(color));
  fill.addColorStop(1, css([(color[0] + haze[0]) / 2, (color[1] + haze[1]) / 2, (color[2] + haze[2]) / 2]));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, cam.height);
  for (let sx = 0; sx <= w + 8; sx += 8) ctx.lineTo(sx, bottom - heightAt(sx));
  ctx.lineTo(w + 8, cam.height);
  ctx.fill();
}

export function drawRidges(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, seed: number, hour: number): void {
  const haze = p.skyLow;
  ridge(ctx, cam, seed, 1, 0.05, 330, 40, p.hillFar, haze);
  ridge(ctx, cam, seed, 2, 0.13, 230, 18, p.hillMid, haze);
  ridge(ctx, cam, seed, 3, 0.28, 150, 2, p.hillNear, haze);
  const veil = ctx.createLinearGradient(0, cam.groundLine - cam.height * 0.3, 0, cam.groundLine);
  veil.addColorStop(0, css(haze, 0));
  veil.addColorStop(1, css(haze, 0.32 + 0.12 * smoothstep(17, 19.5, hour)));
  ctx.fillStyle = veil;
  ctx.fillRect(0, cam.groundLine - cam.height * 0.3, cam.width, cam.height * 0.3);
}
