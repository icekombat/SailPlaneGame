import type { Air, Thermal, ThermalStage } from '../air/air';
import { cloudBase, thermalPower } from '../air/day';
import { streetClouds, streetOnLeg } from '../air/streets';
import { TUNING } from '../config/tuning';
import { lerp, smoothstep } from '../core/math';
import { hash } from '../core/random';
import type { Camera } from './camera';
import { css, type Palette } from './palette';

interface Puff {
  /** -1..1 quer, 0..1 hoch */
  u: number;
  v: number;
  r: number;
}

const shapes = new Map<string, Puff[]>();

function shape(seed: number, id: number): Puff[] {
  const name = `${seed}:${id}`;
  let puffs = shapes.get(name);
  if (!puffs) {
    if (shapes.size > 200) shapes.clear();
    puffs = [];
    const count = 15;
    for (let i = 0; i < count; i++) {
      const r = (c: number) => hash(seed, id * 64 + i, 400 + c);
      const u = (i / (count - 1)) * 2 - 1;
      const dome = 1 - u * u;
      puffs.push({ u: u * 0.92 + (r(0) - 0.5) * 0.16, v: dome * (0.1 + 0.75 * r(1)), r: 0.15 + 0.2 * dome * (0.55 + 0.6 * r(2)) });
    }
    // Eine Reihe flacher Ballen schließt die Unterseite.
    for (let i = 0; i < 9; i++) {
      const u = (i / 8) * 2 - 1;
      puffs.push({ u: u * 0.8, v: 0.02, r: 0.24 * (1 - 0.45 * u * u) });
    }
    shapes.set(name, puffs);
  }
  return puffs;
}

/** Frische Wolken sind prall mit glatter Basis, zerfallende lösen sich in Fetzen auf. */
export function drawClouds(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, air: Air, seed: number, time: number, hour: number): void {
  // Bei Blauthermik bleibt der Himmel leer.
  if (air.weather === 'blue') return;
  const base = cloudBase(hour);
  for (const t of air.thermalsBetween(cam.left - 900, cam.right + 900)) drawCloud(ctx, cam, p, seed, base, t, air.stage(t, time));

  const spacing = TUNING.world.airfieldSpacing;
  const alpha = smoothstep(0.05, 0.45, thermalPower(hour));
  for (let leg = Math.floor((cam.left - 900) / spacing); leg <= Math.floor((cam.right + 900) / spacing); leg++) {
    const street = streetOnLeg(seed, leg);
    if (!street) continue;
    streetClouds(street).forEach((x, i) => {
      if (x < cam.left - 900 || x > cam.right + 900) return;
      const id = 100000 + leg * 64 + i;
      drawCloud(ctx, cam, p, seed, base, { id, x, strength: TUNING.air.strength * (0.55 + 0.33 * hash(seed, id, 420)) }, { lift: 1, growth: 0.8, fray: 0, alpha });
    });
  }
}

function drawCloud(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, seed: number, base: number, t: Pick<Thermal, 'id' | 'x' | 'strength'>, stage: ThermalStage) {
  if (stage.alpha <= 0.01) return;
  const k = cam.scale;
  const power = t.strength / TUNING.air.strength;
  const w = (270 + 230 * power) * (0.35 + 0.65 * stage.growth) * (1 + 0.18 * stage.fray) * k;
  const h = (200 + 170 * power) * (0.25 + 0.75 * stage.growth) * (1 - 0.42 * stage.fray) * k;
  const x = cam.sx(t.x);
  const y = cam.sy(base);
  const puffs = shape(seed, t.id);
  const shrink = 1 - 0.45 * stage.fray;
  const ragged = stage.fray * h * 0.42;

  const outline = (dx: number, dy: number, grow: number, count: number) => {
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const q = puffs[i];
      const drift = (hash(seed, t.id * 64 + i, 410) - 0.5) * 2;
      const px = x + q.u * w + dx;
      const py = y - q.v * h - q.r * h * 0.32 + drift * ragged + dy;
      const r = Math.max(0.5, q.r * lerp(w, h * 1.5, 0.5) * shrink * grow);
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, Math.PI * 2);
    }
    ctx.fill();
  };

  ctx.save();
  ctx.beginPath();
  // Die Basis ist glatt, solange die Wolke lebt.
  ctx.rect(x - w * 2, y - h * 4, w * 4, h * 4 + ragged * 1.8);
  ctx.clip();
  const body = ctx.createLinearGradient(0, y - h * 1.1, 0, y);
  body.addColorStop(0, css(p.cloudLight, stage.alpha * (1 - 0.35 * stage.fray)));
  body.addColorStop(0.55, css(p.cloudLight, stage.alpha * (0.96 - 0.4 * stage.fray)));
  body.addColorStop(1, css(p.cloudShade, stage.alpha * (1 - 0.5 * stage.fray)));
  ctx.fillStyle = body;
  outline(0, 0, 1, puffs.length);
  ctx.fillStyle = css(p.cloudLight, stage.alpha * 0.3 * (1 - stage.fray));
  outline(w * 0.04, -h * 0.08, 0.72, 15);
  ctx.restore();
}
