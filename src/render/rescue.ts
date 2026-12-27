/** Das Zeichen für den Rettungsaufwind: ein Staubwirbel mit Heu, darüber zwei Schwalben. */
import type { Air } from '../air/air';
import { thermalPower } from '../air/day';
import { RESCUE, rescuePower, rescuesBetween } from '../air/rescue';
import { hash } from '../core/random';
import type { Camera } from './camera';
import { lit, type Palette } from './palette';

const HEIGHT = 230;

/** Nach oben löst sich der Wirbel auf. */
function fading(ctx: CanvasRenderingContext2D, color: string, p: Palette, top: number, bottom: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, bottom, 0, top);
  g.addColorStop(0, lit(color, p));
  g.addColorStop(0.45, lit(color, p));
  g.addColorStop(1, lit(color, p, 0));
  return g;
}

export function drawRescues(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, air: Air, time: number, clock: number, hour: number): void {
  const { world } = air;
  if (air.plain) return;
  for (const r of rescuesBetween(world, cam.left - 300, cam.right + 300)) {
    const power = rescuePower(thermalPower(hour, world.regionAt(r.x)) * air.sky.thermals * world.regionAt(r.x).thermals * air.sunlight(time));
    if (power < 0.1) continue;
    const ground = world.heightAt(r.x);
    ctx.save();
    ctx.lineCap = 'round';
    // Der Wirbel: unten schmal, oben breit und durchsichtig
    const dust = lit('#c9ad74', p);
    ctx.fillStyle = dust;
    // Ein dunkler Trichter hinter dem Staub hebt den Wirbel auch vor hellen Feldern ab.
    const funnel = (width: number, alpha: number) => {
      ctx.globalAlpha = alpha * power;
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) ctx.lineTo(cam.sx(r.x - width * (8 + k * 4) + Math.sin(clock * 3 + k) * 9), cam.sy(ground + (k / 10) * HEIGHT));
      for (let k = 10; k >= 0; k--) ctx.lineTo(cam.sx(r.x + width * (8 + k * 4) + Math.sin(clock * 3 + k) * 9), cam.sy(ground + (k / 10) * HEIGHT));
      ctx.fill();
    };
    ctx.fillStyle = fading(ctx, '#8a6a3c', p, cam.sy(ground + HEIGHT), cam.sy(ground));
    funnel(1.4, 0.28);
    funnel(0.6, 0.3);
    ctx.globalAlpha = 0.6 * power;
    ctx.beginPath();
    ctx.ellipse(cam.sx(r.x), cam.sy(ground), Math.max(8, 90 * cam.scale), Math.max(2.5, 16 * cam.scale), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dust;
    for (let i = 0; i < 46; i++) {
      const up = (hash(world.seed, r.index * 64 + i, 1102) + clock * 0.22) % 1;
      const a = clock * 3.4 + i * 2.1;
      const wide = RESCUE.radius * (0.08 + 0.3 * up);
      ctx.globalAlpha = 0.75 * power * (1 - up) + 0.1;
      ctx.beginPath();
      ctx.arc(cam.sx(r.x + Math.cos(a) * wide), cam.sy(ground + 6 + up * HEIGHT), Math.max(1.6, (2.4 + 3.2 * up) * cam.ui), 0, Math.PI * 2);
      ctx.fill();
    }
    // Heuhalme, die mitgerissen werden
    ctx.strokeStyle = lit('#e8cf6a', p);
    ctx.lineWidth = 1.6 * cam.ui;
    ctx.globalAlpha = power;
    for (let i = 0; i < 6; i++) {
      const up = (i / 6 + clock * 0.13) % 1;
      const a = clock * 2.6 + i * 1.9;
      const px = cam.sx(r.x + Math.cos(a) * RESCUE.radius * (0.15 + 0.35 * up));
      const py = cam.sy(ground + 20 + up * HEIGHT * 0.8);
      const turn = clock * 5 + i;
      ctx.beginPath();
      ctx.moveTo(px - Math.cos(turn) * 5 * cam.ui, py - Math.sin(turn) * 5 * cam.ui);
      ctx.lineTo(px + Math.cos(turn) * 5 * cam.ui, py + Math.sin(turn) * 5 * cam.ui);
      ctx.stroke();
    }
    // Schwalben jagen Insekten, die der Aufwind mit hochträgt.
    ctx.strokeStyle = lit('#2f3240', p);
    ctx.lineWidth = 1.4 * cam.ui;
    for (let i = 0; i < 2; i++) {
      const a = clock * 1.9 + i * 3 + r.index;
      const px = cam.sx(r.x + Math.cos(a) * 110);
      const py = cam.sy(ground + HEIGHT + 30 + i * 40 + Math.sin(a * 2) * 25);
      const s = 4.5 * cam.ui;
      ctx.beginPath();
      ctx.moveTo(px - s, py - s * 0.5);
      ctx.lineTo(px, py);
      ctx.lineTo(px + s, py - s * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }
}
