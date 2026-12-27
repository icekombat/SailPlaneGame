import { showerCloud } from '../air/clouds';
import { cloudBase } from '../air/day';
import { showersOnLeg } from '../air/weather';
import { TUNING } from '../config/tuning';
import { hash } from '../core/random';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { drawCloud } from './clouds';
import { css, mix, type Palette } from './palette';

/** Dunkle Regenwolke mit Fallstreifen bis zum Boden. */
export function drawShowers(ctx: CanvasRenderingContext2D, cam: Camera, world: World, p: Palette, seed: number, time: number, hour: number, amount: number): void {
  const spacing = TUNING.world.airfieldSpacing;
  const half = TUNING.shower.halfWidth;
  for (let leg = Math.floor((cam.left - half * 2) / spacing); leg <= Math.floor((cam.right + half * 2) / spacing); leg++) {
    for (const shower of showersOnLeg(seed, leg, time, amount)) {
      if (shower.strength < 0.02) continue;
      const { x, strength } = shower;
      const base = cloudBase(hour, world.regionAt(x));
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

      // Dieselbe Machart wie die anderen Wolken, nur dunkel, breit und schwer.
      drawCloud(ctx, cam, p, seed, base, hour, showerCloud(shower), mix(p.cloudLight, dark, 0.5), mix(dark, [40, 50, 66], 0.35));
    }
  }
}
