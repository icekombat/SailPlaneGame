import { TUNING } from '../config/tuning';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { drawGlow } from './decor';
import { lit, type Palette } from './palette';

type Ctx = CanvasRenderingContext2D;

function airfield(ctx: Ctx, cam: Camera, world: World, p: Palette, x: number, half: number, clock: number) {
  const y = cam.sy(world.heightAt(x));
  const x0 = cam.sx(x - half);
  const x1 = cam.sx(x + half);
  const u = 26 * cam.scale + 5 * cam.ui;
  const depth = Math.max(7, u * 0.75);
  ctx.fillStyle = lit('#a5d873', p);
  ctx.beginPath();
  ctx.moveTo(x0, y - 1);
  ctx.lineTo(x1, y - 1);
  ctx.lineTo(x1 - depth * 0.6, y + depth);
  ctx.lineTo(x0 - depth * 0.6, y + depth);
  ctx.fill();
  // Mähstreifen
  ctx.fillStyle = lit('#c6ec95', p, 0.4);
  ctx.beginPath();
  const stripes = 18;
  for (let i = 0; i < stripes; i += 2) {
    const a = x0 + ((x1 - x0) * i) / stripes;
    const b = x0 + ((x1 - x0) * (i + 1)) / stripes;
    ctx.moveTo(a, y - 1);
    ctx.lineTo(b, y - 1);
    ctx.lineTo(b - depth * 0.6, y + depth);
    ctx.lineTo(a - depth * 0.6, y + depth);
  }
  ctx.fill();
  ctx.strokeStyle = lit('#5d8b3f', p);
  ctx.lineWidth = Math.max(1, depth * 0.1);
  ctx.beginPath();
  ctx.moveTo(x0 - depth * 0.6, y + depth);
  ctx.lineTo(x1 - depth * 0.6, y + depth);
  ctx.stroke();
  // In der Dämmerung geht die Bahnbefeuerung an.
  const night = p.tintAmount > 0.42;
  ctx.fillStyle = night ? '#ffe7a0' : lit('#ffffff', p);
  const marks = 13;
  for (let i = 0; i <= marks; i++) {
    const mx = x0 + ((x1 - x0) * i) / marks - depth * 0.3;
    if (night) drawGlow(ctx, mx, y + depth * 0.5, u * 0.9, 0.9);
    ctx.fillRect(mx - u * 0.25, y + depth * 0.42, u * 0.5, Math.max(1.4, depth * 0.14));
  }

  // Halle
  const hx = cam.sx(x - half * 0.62);
  ctx.fillStyle = lit('#c9d2d8', p);
  ctx.fillRect(hx - u * 1.5, y - u * 1.1, u * 3, u * 1.1);
  ctx.fillStyle = lit('#7a8c99', p);
  ctx.beginPath();
  ctx.ellipse(hx, y - u * 1.1, u * 1.6, u * 0.55, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = lit('#95a5b0', p);
  ctx.beginPath();
  ctx.ellipse(hx, y - u * 1.1, u * 1.6, u * 0.55, 0, Math.PI * 1.45, 0);
  ctx.lineTo(hx + u * 0.4, y - u * 1.1);
  ctx.fill();
  ctx.fillStyle = lit('#52636f', p);
  ctx.fillRect(hx - u * 0.9, y - u * 0.8, u * 1.8, u * 0.8);
  ctx.strokeStyle = lit('#74858f', p);
  ctx.lineWidth = Math.max(0.6, u * 0.05);
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(hx + i * u * 0.3, y - u * 0.8);
    ctx.lineTo(hx + i * u * 0.3, y);
  }
  ctx.stroke();

  // Windsack
  const wx = cam.sx(x + half * 0.55);
  ctx.strokeStyle = lit('#eef1f2', p);
  ctx.lineWidth = Math.max(1.2, u * 0.08);
  ctx.beginPath();
  ctx.moveTo(wx, y);
  ctx.lineTo(wx, y - u * 2);
  ctx.stroke();
  const flap = Math.sin(clock * 3) * u * 0.14;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = lit(i % 2 ? '#ffffff' : '#ef6a35', p);
    const a = i / 4;
    const b = (i + 1) / 4;
    ctx.beginPath();
    ctx.moveTo(wx + a * u * 1.5, y - u * 2 + a * flap);
    ctx.lineTo(wx + b * u * 1.5, y - u * 1.95 + b * flap);
    ctx.lineTo(wx + b * u * 1.5, y - u * 1.68 + b * flap);
    ctx.lineTo(wx + a * u * 1.5, y - u * 1.5 + a * flap);
    ctx.fill();
  }
}

/** Alle Plätze im Bild, vor der Landschaft und hinter den Bäumen am Rand */
export function drawAirfields(ctx: Ctx, cam: Camera, world: World, p: Palette, clock: number): void {
  const spacing = TUNING.world.airfieldSpacing;
  for (let n = Math.max(0, Math.floor(cam.left / spacing) - 1); n <= Math.ceil(cam.right / spacing) + 1; n++) {
    const f = world.airfield(n);
    if (f.x + f.halfLength > cam.left - 200 && f.x - f.halfLength < cam.right + 200) airfield(ctx, cam, world, p, f.x, f.halfLength, clock);
  }
}
