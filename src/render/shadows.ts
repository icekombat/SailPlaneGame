import { cloudsBetween } from '../air/clouds';
import { showersOnLeg } from '../air/weather';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { smoothstep } from '../core/math';
import type { Camera } from './camera';
import type { Palette } from './palette';

/** Wolkenschatten auf dem Boden. Sie liegen genau unter der Wolke und zeigen so, wo der Bart steht. */
export function drawCloudShadows(ctx: CanvasRenderingContext2D, cam: Camera, _p: Palette, game: Game): void {
  const { seed, time, hour } = game.state;
  const { clouds, showers } = game.air.sky;
  if (!clouds) return;
  // Abends ist das Licht zu flach und zu weich für klare Schatten.
  const sun = (1 - 0.95 * smoothstep(17, 19.4, hour)) * (1 - 0.9 * game.air.cover(time));
  const patch = (x: number, half: number, alpha: number) => {
    const rx = half * cam.scale;
    const cx = cam.sx(x);
    if (alpha < 0.01 || cx + rx * 1.3 < 0 || cx - rx * 1.3 > cam.width) return;
    const ry = Math.min(cam.height - cam.groundLine, 110 * cam.ui) * 0.52;
    const cy = cam.sy(game.world.heightAt(x)) + ry * 0.85;
    // Der Umriss folgt oben dem Gelände, damit kein Schatten in der Luft hängt.
    ctx.beginPath();
    ctx.moveTo(cx - rx * 1.2, cy + ry * 1.1);
    for (let i = -12; i <= 12; i++) {
      const at = x + (i / 12) * half * 1.2;
      ctx.lineTo(cam.sx(at), cam.sy(game.world.heightAt(at)));
    }
    ctx.lineTo(cx + rx * 1.2, cy + ry * 1.1);
    ctx.save();
    // Schräg wie der Boden
    ctx.transform(rx, 0, -0.35 * ry, ry, cx - ry * 0.3, cy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(14,32,54,${alpha})`);
    g.addColorStop(0.6, `rgba(14,32,54,${alpha * 0.8})`);
    g.addColorStop(0.85, `rgba(14,32,54,${alpha * 0.25})`);
    g.addColorStop(1, 'rgba(14,32,54,0)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  };
  for (const c of cloudsBetween(game.air, seed, time, hour, cam.left - 900, cam.right + 900)) patch(c.x, c.w * 0.98, 0.34 * sun * c.alpha * (1 - 0.65 * c.fray));
  if (!showers) return;
  const spacing = TUNING.world.airfieldSpacing;
  const half = TUNING.shower.halfWidth;
  for (let leg = Math.floor((cam.left - half * 2) / spacing); leg <= Math.floor((cam.right + half * 2) / spacing); leg++) {
    for (const shower of showersOnLeg(seed, leg, time, showers)) patch(shower.x, half * 1.35, 0.4 * shower.strength * (0.4 + 0.6 * sun));
  }
}
