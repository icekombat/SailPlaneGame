import { cloudBase } from '../air/day';
import { showerOnLeg } from '../air/weather';
import { TUNING } from '../config/tuning';
import { hash } from '../core/random';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { css, mix, type Palette } from './palette';

/** Dunkle Regenwolke mit Fallstreifen bis zum Boden. */
export function drawShowers(ctx: CanvasRenderingContext2D, cam: Camera, world: World, p: Palette, seed: number, time: number, hour: number): void {
  const spacing = TUNING.world.airfieldSpacing;
  const half = TUNING.shower.halfWidth;
  const base = cloudBase(hour);
  for (let leg = Math.floor((cam.left - half * 2) / spacing); leg <= Math.floor((cam.right + half * 2) / spacing); leg++) {
    const shower = showerOnLeg(seed, leg, time);
    if (!shower || shower.strength < 0.02) continue;
    const { x, strength } = shower;
    if (x + half * 1.6 < cam.left || x - half * 1.6 > cam.right) continue;
    const dark = mix(p.cloudShade, [62, 74, 92], 0.72);
    const top = cam.sy(base);
    const bottom = cam.sy(world.heightAt(x));

    const curtain = ctx.createLinearGradient(cam.sx(x - half), 0, cam.sx(x + half), 0);
    curtain.addColorStop(0, css(dark, 0));
    curtain.addColorStop(0.25, css(dark, 0.42 * strength));
    curtain.addColorStop(0.75, css(dark, 0.42 * strength));
    curtain.addColorStop(1, css(dark, 0));
    ctx.fillStyle = curtain;
    ctx.fillRect(cam.sx(x - half), top, half * 2 * cam.scale, bottom - top);

    ctx.strokeStyle = css(p.cloudLight, 0.45 * strength);
    ctx.lineWidth = 1.1 * cam.ui;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const u = hash(seed, i, 700);
      const fall = (hash(seed, i, 701) + time * (0.9 + 0.4 * hash(seed, i, 702))) % 1;
      const sx = cam.sx(x + (u - 0.5) * half * 1.75) - fall * 26 * cam.ui;
      const sy = top + (bottom - top) * fall;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 5 * cam.ui, Math.min(bottom, sy + 20 * cam.ui));
    }
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, -cam.height, cam.width, top + cam.height);
    ctx.clip();
    ctx.fillStyle = css(dark, 0.96 * strength);
    ctx.beginPath();
    for (let i = 0; i < 13; i++) {
      const u = (i / 12) * 2 - 1;
      const r = half * cam.scale * (0.24 + 0.24 * (1 - u * u) * (0.7 + 0.6 * hash(seed, leg * 32 + i, 703)));
      const px = cam.sx(x + u * half * 1.05);
      const py = top - r * 0.5 - (1 - u * u) * half * 0.34 * cam.scale * hash(seed, leg * 32 + i, 704);
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }
}
