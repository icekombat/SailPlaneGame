import { TUNING } from '../config/tuning';
import { hash } from '../core/random';
import { ridgeOnLeg } from '../world/ridges';
import type { World } from '../world/world';
import type { Camera } from './camera';
import { css, lit, type Palette } from './palette';

const SEG = TUNING.world.segmentSize;
const FIELDS = ['#8fb85a', '#d9c36a', '#a9c765', '#c7ab5a', '#79a650', '#e2d184'];

type Ctx = CanvasRenderingContext2D;

function band(ctx: Ctx, cam: Camera, world: World, x0: number, x1: number, top: number, bottom: number, color: string) {
  const step = Math.max(20, 6 / cam.scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cam.sx(x0), cam.sy(world.heightAt(x0)) + top);
  for (let x = x0 + step; x < x1; x += step) ctx.lineTo(cam.sx(x), cam.sy(world.heightAt(x)) + top);
  // Einen Hauch überlappen, sonst blitzt es an den Nahtstellen.
  ctx.lineTo(cam.sx(x1) + 0.7, cam.sy(world.heightAt(x1)) + top);
  ctx.lineTo(cam.sx(x1) + 0.7 - bottom * 0.35, bottom + cam.sy(0) + 40);
  ctx.lineTo(cam.sx(x0) - bottom * 0.35, bottom + cam.sy(0) + 40);
  ctx.fill();
}

function tree(ctx: Ctx, x: number, y: number, h: number, conifer: boolean) {
  ctx.beginPath();
  if (conifer) {
    ctx.moveTo(x - h * 0.24, y + 1);
    ctx.lineTo(x, y - h);
    ctx.lineTo(x + h * 0.24, y + 1);
  } else {
    ctx.ellipse(x, y - h * 0.48, h * 0.32, h * 0.46, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}

function forest(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, i: number) {
  const size = 62 * cam.scale + 7 * cam.ui;
  for (let row = 0; row < 2; row++) {
    ctx.fillStyle = lit(row ? '#3b6b41' : '#2d5638', p);
    for (let n = 0; n < 26; n++) {
      const r = hash(seed, i * 64 + n, 500 + row);
      const x = (i + (n + r * 0.8) / 26) * SEG;
      tree(ctx, cam.sx(x), cam.sy(world.heightAt(x)) + row * size * 0.35 + 1, size * (0.7 + 0.5 * r), hash(seed, i * 64 + n, 503) < 0.6);
    }
  }
}

function rocks(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, i: number) {
  const size = 40 * cam.scale + 5 * cam.ui;
  for (let n = 0; n < 15; n++) {
    const r = hash(seed, i * 64 + n, 506);
    const x = (i + (n + r * 0.8) / 15) * SEG;
    const sx = cam.sx(x);
    const sy = cam.sy(world.heightAt(x)) + 2;
    if (r < 0.45) {
      ctx.fillStyle = lit('#2f5a3c', p);
      tree(ctx, sx, sy, size * (0.9 + r), true);
      continue;
    }
    const w = size * (0.5 + r * 0.7);
    ctx.fillStyle = lit(n % 2 ? '#a9a598' : '#8f8d84', p);
    ctx.beginPath();
    ctx.moveTo(sx - w * 0.6, sy);
    ctx.lineTo(sx - w * 0.3, sy - w * 0.5);
    ctx.lineTo(sx + w * 0.1, sy - w * 0.62);
    ctx.lineTo(sx + w * 0.6, sy);
    ctx.fill();
  }
}

/** Windfahnen dicht über dem Rücken zeigen, wo und wie hoch der Hang trägt. */
export function drawRidgeWind(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, clock: number): void {
  const spacing = TUNING.world.airfieldSpacing;
  ctx.lineCap = 'round';
  for (let leg = Math.floor(cam.left / spacing); leg <= Math.floor(cam.right / spacing); leg++) {
    const ridge = ridgeOnLeg(seed, leg);
    if (!ridge) continue;
    const count = Math.round((ridge.to - ridge.from) / 170);
    for (let n = 0; n < count; n++) {
      const life = (hash(seed, n, 507) + clock * 0.42) % 1;
      const x = ridge.from + 350 + ((ridge.to - ridge.from - 900) * (n + hash(seed, n, 508))) / count + life * 260;
      if (x < cam.left - 100 || x > cam.right + 100) continue;
      const up = 35 + 170 * hash(seed, n, 509);
      ctx.strokeStyle = css(p.cloudLight, 0.6 * Math.sin(life * Math.PI));
      ctx.lineWidth = 1.5 * cam.ui;
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) {
        const wx = x + k * 26;
        const alt = world.heightAt(wx) + up + life * 45 + Math.sin(k * 0.9 + clock * 3 + n) * 5;
        k ? ctx.lineTo(cam.sx(wx), cam.sy(alt)) : ctx.moveTo(cam.sx(wx), cam.sy(alt));
      }
      ctx.stroke();
    }
  }
}

function village(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, i: number) {
  const u = 30 * cam.scale + 4.5 * cam.ui;
  for (let n = 0; n < 11; n++) {
    const r = hash(seed, i * 64 + n, 510);
    const x = (i + 0.08 + ((n + r * 0.6) / 11) * 0.88) * SEG;
    const sx = cam.sx(x);
    const sy = cam.sy(world.heightAt(x)) + 2;
    const church = n === 5;
    const w = u * (church ? 0.8 : 0.9 + 0.7 * r);
    const h = u * (church ? 2 : 0.7 + 0.3 * r);
    ctx.fillStyle = lit(church ? '#efe8da' : ['#f3ead8', '#e6d5bb', '#dfe0da'][n % 3], p);
    ctx.fillRect(sx - w / 2, sy - h, w, h);
    ctx.fillStyle = lit(church ? '#5d6670' : r < 0.5 ? '#b5553c' : '#96483a', p);
    ctx.beginPath();
    ctx.moveTo(sx - w * 0.62, sy - h + 0.5);
    ctx.lineTo(sx, sy - h - u * (church ? 1.7 : 0.65));
    ctx.lineTo(sx + w * 0.62, sy - h + 0.5);
    ctx.fill();
  }
}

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
  // In der Dämmerung geht die Bahnbefeuerung an.
  const night = p.tintAmount > 0.42;
  ctx.fillStyle = night ? '#ffe7a0' : lit('#ffffff', p);
  ctx.shadowColor = '#ffc861';
  ctx.shadowBlur = night ? 12 : 0;
  const marks = 13;
  for (let i = 0; i <= marks; i++) ctx.fillRect(x0 + ((x1 - x0) * i) / marks - u * 0.25 - depth * 0.3, y + depth * 0.42, u * 0.5, Math.max(1.4, depth * 0.14));
  ctx.shadowBlur = 0;

  // Halle
  const hx = cam.sx(x - half * 0.62);
  ctx.fillStyle = lit('#c9d2d8', p);
  ctx.fillRect(hx - u * 1.5, y - u * 1.1, u * 3, u * 1.1);
  ctx.fillStyle = lit('#7a8c99', p);
  ctx.beginPath();
  ctx.ellipse(hx, y - u * 1.1, u * 1.6, u * 0.55, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = lit('#52636f', p);
  ctx.fillRect(hx - u * 0.9, y - u * 0.8, u * 1.8, u * 0.8);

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

export function drawTerrain(ctx: Ctx, cam: Camera, world: World, p: Palette, seed: number, clock: number): void {
  const deep = cam.height - cam.groundLine;
  const slant = (deep + 60) / cam.scale;
  const from = world.segmentIndex(cam.left - 200);
  const to = world.segmentIndex(cam.right + slant);
  for (let i = from; i <= to; i++) {
    const kind = world.segmentSurface(i);
    const parts = kind === 'field' ? 3 : 1;
    for (let k = 0; k < parts; k++) {
      const color = kind === 'forest' ? '#416f43' : kind === 'ridge' ? '#5c7a4a' : kind === 'village' ? '#92b063' : FIELDS[Math.floor(hash(seed, i * 8 + k, 520) * FIELDS.length)];
      band(ctx, cam, world, (i + k / parts) * SEG, (i + (k + 1) / parts) * SEG, 0, deep, lit(color, p));
    }
  }
  for (let i = from; i <= to; i++) {
    const kind = world.segmentSurface(i);
    if (kind === 'ridge') rocks(ctx, cam, world, p, seed, i);
    if (kind === 'forest') forest(ctx, cam, world, p, seed, i);
    if (kind === 'village') village(ctx, cam, world, p, seed, i);
  }
  const spacing = TUNING.world.airfieldSpacing;
  for (let n = Math.max(0, Math.floor(cam.left / spacing) - 1); n <= Math.ceil(cam.right / spacing) + 1; n++) {
    const f = world.airfield(n);
    if (f.x + f.halfLength > cam.left - 200 && f.x - f.halfLength < cam.right + 200) airfield(ctx, cam, world, p, f.x, f.halfLength, clock);
  }
}
